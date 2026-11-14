#!/usr/bin/env python3
"""
Generate Educational Teacher Lesson Audio for Velarion Forex Academy.
Uses a natural instructional teacher voice profile:
1. Microsoft Edge Neural Voice: en-US-GuyNeural (natural conversational teacher/instructor)
2. Natural instructional pacing (rate +0%, pitch +0Hz)
3. Full HTML / diagram / markup stripping so tags like <strong>, <em>, <h3> are never spoken aloud
4. Educational vocal mastering filterchain:
   - Highpass Sub-Cut (<80Hz) to remove table/mic rumble
   - Vocal Presence (+1.2dB @ 2.5kHz) for crisp phoneme intelligibility
   - Gentle, transparent compression (2.2:1, attack 10ms, release 100ms, makeup +1.5dB)
   - EBU R128 Loudness Normalization (-16 LUFS, -1.5dB TP)
"""

import asyncio
import json
import os
import re
import html
import subprocess
import sys
from pathlib import Path

try:
    import edge_tts
except ImportError:
    print("edge-tts not installed. Install via: pip install edge-tts")
    sys.exit(1)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CURRICULUM_PATH = PROJECT_ROOT / "lib" / "curriculum-data.json"
OUTPUT_DIR = PROJECT_ROOT / "public" / "audio" / "lessons"

# Teacher Voice Configuration (Natural Fluid Andrew Neural)
VOICE = "en-US-AndrewNeural"  # Fluid, natural conversational educator with lifelike inflection
RATE = "+0%"
PITCH = "+0Hz"

def clean_for_speech(raw: str) -> str:
    """Strip all HTML tags, illustrations, diagrams, markdown, and format financial terms for natural speech with human cadence."""
    if not raw:
        return ""
    # Remove script, style, svg, iframe elements completely
    t = re.sub(r"<(script|style|svg|iframe)[^>]*>.*?</\1>", "", raw, flags=re.DOTALL | re.IGNORECASE)
    # Remove figure / illustration / diagram placeholders
    t = re.sub(r"\[(Diagram|Illustration|Figure|Chart|Teaser)[^\]]*\]", "", t, flags=re.IGNORECASE)
    t = re.sub(r"Figure\s+\d+[:\.\-][^\.\n]*[\.\n]", "", t, flags=re.IGNORECASE)
    # Convert block tags to clean sentence breaks with breathing room
    t = re.sub(r"</(p|h\d|li|tr|div|blockquote)>", "... ", t, flags=re.IGNORECASE)
    t = re.sub(r"<br\s*/?>", ", ", t, flags=re.IGNORECASE)
    # Strip all remaining HTML tags (like <strong>, <em>, <span>, <code>)
    t = re.sub(r"<[^>]+>", " ", t)
    # Decode HTML entities
    t = html.unescape(t)
    # Strip markdown symbols
    t = re.sub(r"[*_#`~]", "", t)
    # Clean URLs
    t = re.sub(r"https?://\S+", "", t)
    # Clean currency: $50 -> 50 dollars, $7.5 Trillion -> 7.5 Trillion dollars
    t = re.sub(r"\$([0-9,]+(?:\.[0-9]+)?)\s*(Trillion|Billion|Million)?", r"\1 \2 dollars", t)
    # Natural pronunciation of major currency pairs
    t = t.replace("EUR/USD", "Euro U-S Dollar")
    t = t.replace("GBP/USD", "British Pound U-S Dollar")
    t = t.replace("USD/JPY", "U-S Dollar Japanese Yen")
    t = t.replace("AUD/USD", "Australian Dollar U-S Dollar")
    t = t.replace("USD/CHF", "U-S Dollar Swiss Franc")
    t = t.replace("USD/CAD", "U-S Dollar Canadian Dollar")
    t = t.replace("NZD/USD", "New Zealand Dollar U-S Dollar")
    t = t.replace("XAU/USD", "Gold versus U-S Dollar")
    t = t.replace("XAUUSD", "Gold versus U-S Dollar")
    t = t.replace("&rarr;", " to ").replace("->", " to ")
    t = t.replace("&bull;", ". ")
    # Clean ratios: 1:2 -> 1 to 2, 1:3 -> 1 to 3
    t = re.sub(r"\b(\d+):(\d+)\b", r"\1 to \2", t)
    # Clean whitespace and repeated punctuation
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\s*([,\.\?!])", r"\1", t)
    t = re.sub(r"\.+", ".", t)
    return t.strip()

def build_teacher_script(lesson: dict) -> str:
    """Build a natural, engaging teacher lecture script from curriculum lesson data."""
    num = lesson.get("globalNum", 1)
    title = clean_for_speech(lesson.get("title", ""))
    
    sections = []
    # Warm instructional welcome
    sections.append(f"Welcome to Lesson {num}: {title}.")
    
    summary = clean_for_speech(lesson.get("summary", ""))
    if summary:
        sections.append(f"In this lesson, {summary}")
        
    objectives = lesson.get("objectives", [])
    if objectives:
        cleaned_objs = [clean_for_speech(o).rstrip(".") for o in objectives]
        sections.append("Our core learning objectives are: " + ", ".join(cleaned_objs) + ".")
        
    content = clean_for_speech(lesson.get("content", ""))
    if content:
        sections.append(f"Let us dive into the core concepts. {content}")
        
    example = clean_for_speech(lesson.get("example", ""))
    if example:
        sections.append(f"To see how this applies in the market, consider this practical example. {example}")
        
    takeaways = lesson.get("takeaways", [])
    if takeaways:
        cleaned_takes = [clean_for_speech(t).rstrip(".") for t in takeaways]
        sections.append("To wrap up, keep these key takeaways in mind: " + ". ".join(cleaned_takes) + ".")
        
    sections.append("Thank you for listening. You can now proceed to the next section or test your understanding with the review quiz below.")
    return "\n\n".join(sections)

def apply_teacher_mastering(input_path: Path, output_path: Path):
    """
    Applies clean educational vocal mastering:
    - 80Hz rumble cut
    - 220Hz chest warmth (+1.5dB) for natural vocal body
    - 6000Hz gentle de-essing cut (-2.0dB) to eliminate synthetic harshness
    - Transparent dynamic vocal leveling
    - EBU R128 broadcast/audiobook loudness normalization
    """
    filter_graph = ",".join([
        "highpass=f=80",
        "equalizer=f=220:width_type=o:width=1.2:g=1.5",
        "equalizer=f=6000:width_type=o:width=1.0:g=-2.0",
        "acompressor=threshold=-16.0dB:ratio=2.0:attack=15:release=120:makeup=1.5dB",
        "loudnorm=I=-16:LRA=8:TP=-1.5",
    ])
    temp_out = output_path.parent / f"{output_path.stem}_tmp.mp3"
    cmd = [
        "ffmpeg", "-y",
        "-i", str(input_path),
        "-af", filter_graph,
        "-c:a", "libmp3lame",
        "-b:a", "192k",
        str(temp_out),
    ]
    
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if res.returncode == 0 and temp_out.exists():
        if input_path == output_path:
            input_path.unlink(missing_ok=True)
        os.replace(temp_out, output_path)
    else:
        # If ffmpeg mastering failed, preserve raw audio
        if temp_out.exists():
            temp_out.unlink()

async def generate_lesson_audio(lesson: dict, target_path: Path):
    """Synthesize speech using teacher voice and apply educational mastering."""
    script_text = build_teacher_script(lesson)
    raw_path = target_path.parent / f"{target_path.stem}_raw.mp3"
    
    comm = edge_tts.Communicate(script_text, voice=VOICE, rate=RATE, pitch=PITCH)
    await comm.save(str(raw_path))
    
    # Master via FFmpeg
    apply_teacher_mastering(raw_path, target_path)
    if raw_path.exists() and raw_path != target_path:
        raw_path.unlink(missing_ok=True)

async def main(start: int = 1, limit: int = 30):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    
    if not CURRICULUM_PATH.exists():
        print(f"Curriculum file not found: {CURRICULUM_PATH}")
        sys.exit(1)
        
    with open(CURRICULUM_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
        
    lessons = data if isinstance(data, list) else data.get("lessons", [])
    selected = [l for l in lessons if start <= l.get("globalNum", 0) <= limit]
    print(f"Generating educational teacher audio for {len(selected)} lessons with voice '{VOICE}'...")
    
    for lesson in selected:
        num = lesson.get("globalNum")
        out_file = OUTPUT_DIR / f"lesson-{num}.mp3"
        print(f"Synthesizing Lesson {num}: {lesson.get('title')}...", flush=True)
        try:
            await generate_lesson_audio(lesson, out_file)
            size_kb = out_file.stat().st_size / 1024
            print(f"   -> Success: {out_file.name} ({size_kb:.1f} KB)", flush=True)
        except Exception as e:
            print(f"   -> Error on lesson-{num}: {e}", flush=True)

if __name__ == "__main__":
    start_num = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    end_num = int(sys.argv[2]) if len(sys.argv) > 2 else 30
    asyncio.run(main(start_num, end_num))
