import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { checkRateLimit, consumeDailyBudget, getClientIp } from '@/lib/server/rate-limit';
import { verifyMemberOrAdminAuth } from '@/lib/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CACHE_DIR = path.join(process.cwd(), 'temp', 'tts_cache');
const ALLOWED_VOICES = new Set(['teacher', 'photon', 'mentor', 'ict']);
const TTS_PROCESS_TIMEOUT_MS = 15_000;

class TtsTimeoutError extends Error {
  constructor() {
    super('TTS synthesis timed out');
    this.name = 'TtsTimeoutError';
  }
}

export async function POST(req: NextRequest) {
  let tempFilePath: string | null = null;
  try {
    if (!(await verifyMemberOrAdminAuth(req))) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`voice:tts:${ip}`, 12, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds), 'Cache-Control': 'private, no-store' } },
      );
    }

    const body = await req.json().catch(() => ({}));
    const text = (typeof body.text === 'string' ? body.text : '').trim();
    const rawVoice = typeof body.voice === 'string' ? body.voice.trim().toLowerCase() : 'teacher';
    const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'teacher';

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    // Limit on-demand synthesis length to prevent abuse (e.g. 10,000 chars)
    if (text.length > 10000) {
      return NextResponse.json({ error: 'Text exceeds maximum length of 10000 characters' }, { status: 400 });
    }

    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }

    // Compute hash for caching
    const hash = crypto.createHash('sha256').update(`${voice}:${text}`).digest('hex').slice(0, 24);
    const cachedFilePath = path.join(CACHE_DIR, `${hash}.mp3`);

    // Serve from cache if already generated
    if (fs.existsSync(cachedFilePath) && fs.statSync(cachedFilePath).size > 0) {
      const buffer = fs.readFileSync(cachedFilePath);
      return new Response(buffer, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': buffer.length.toString(),
          'Cache-Control': 'private, max-age=3600, no-transform',
        },
      });
    }

    const dailySynthMax = Number(process.env.TTS_DAILY_MAX_SYNTHESIS || 100);
    if (!consumeDailyBudget('voice:tts-synth', dailySynthMax).allowed) {
      return NextResponse.json({ error: 'Daily TTS synthesis budget reached' }, { status: 429 });
    }

    tempFilePath = path.join(CACHE_DIR, `${hash}.${crypto.randomUUID()}.tmp.mp3`);
    const targetTempPath = tempFilePath;

    // Run Python Finance Uncensored Voice Generator with strict timeout
    await new Promise<void>((resolve, reject) => {
      const pyScript = `
import sys
from voice.voice_manager import VoiceManager
text = sys.stdin.read()
vm = VoiceManager()
vm.generate(text, sys.argv[1])
`;
      const child = spawn('python', ['-c', pyScript, targetTempPath], {
        cwd: process.cwd(),
      });

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill('SIGKILL');
        } catch {
          try {
            child.kill();
          } catch {
            // ignore kill error
          }
        }
        reject(new TtsTimeoutError());
      }, TTS_PROCESS_TIMEOUT_MS);

      child.stdin.write(text);
      child.stdin.end();

      let stderr = '';
      child.stderr.on('data', (d) => {
        if (stderr.length < 512) {
          stderr += d.toString();
        }
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(targetTempPath) && fs.statSync(targetTempPath).size > 0) {
          resolve();
        } else {
          reject(new Error(`TTS generation exited with code ${code}: ${stderr.slice(0, 200)}`));
        }
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
    });

    fs.renameSync(targetTempPath, cachedFilePath);
    tempFilePath = null;

    const buffer = fs.readFileSync(cachedFilePath);
    return new Response(buffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'private, max-age=3600, no-transform',
      },
    });
  } catch (err) {
    if (err instanceof TtsTimeoutError) {
      return NextResponse.json(
        { error: 'TTS synthesis timed out' },
        { status: 504, headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    return NextResponse.json(
      { error: 'TTS synthesis unavailable' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } finally {
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // ignore cleanup failure
      }
    }
  }
}
