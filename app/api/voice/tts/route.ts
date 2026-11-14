import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CACHE_DIR = path.join(process.cwd(), 'temp', 'tts_cache');

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = (body.text || '').trim();
    const voice = body.voice || 'teacher'; // en-US-AndrewNeural educational teacher voice

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    // Limit on-demand synthesis length to prevent abuse (e.g. 5,000 chars)
    if (text.length > 5000) {
      return NextResponse.json({ error: 'Text exceeds maximum length of 5000 characters' }, { status: 400 });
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
          reject(new Error(`TTS generation exited with code ${code}: ${stderr}`));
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
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'TTS synthesis error', details: msg }, { status: 500 });
  }
}
