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

export async function POST(req: NextRequest) {
  try {
    if (!(await verifyMemberOrAdminAuth(req))) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const ip = getClientIp(req);
    const rate = checkRateLimit(`voice:tts:${ip}`, 12, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded' },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } },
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
          'Cache-Control': 'public, max-age=86400, immutable',
        },
      });
    }

    const dailySynthMax = Number(process.env.TTS_DAILY_MAX_SYNTHESIS || 100);
    if (!consumeDailyBudget('voice:tts-synth', dailySynthMax).allowed) {
      return NextResponse.json({ error: 'Daily TTS synthesis budget reached' }, { status: 429 });
    }

    // Run Python Finance Uncensored Voice Generator
    await new Promise<void>((resolve, reject) => {
      const pyScript = `
import sys
from voice.voice_manager import VoiceManager
text = sys.stdin.read()
vm = VoiceManager()
vm.generate(text, sys.argv[1])
`;
      const child = spawn('python', ['-c', pyScript, cachedFilePath], {
        cwd: process.cwd(),
      });

      child.stdin.write(text);
      child.stdin.end();

      let stderr = '';
      child.stderr.on('data', (d) => {
        stderr += d.toString();
      });

      child.on('close', (code) => {
        if (code === 0 && fs.existsSync(cachedFilePath)) {
          resolve();
        } else {
          reject(new Error(`TTS generation exited with code ${code}: ${stderr.slice(0, 200)}`));
        }
      });

      child.on('error', reject);
    });

    const buffer = fs.readFileSync(cachedFilePath);
    return new Response(buffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'public, max-age=86400, immutable',
      },
    });
  } catch {
    return NextResponse.json({ error: 'TTS synthesis unavailable' }, { status: 500 });
  }
}
