"""
Finance Uncensored - Broadcast Vocal Mastering Engine
Applies Hollywood / Radio-grade studio processing to TTS voiceovers:
1. Highpass Sub-Cut (<75Hz): Eliminates inaudible rumble and DC offset
2. Proximity EQ (+3.8dB @ 115Hz): Imparts deep, resonant chest tone (LUME/Fern signature)
3. Clarity Presence (+2.2dB @ 3.2kHz): Ensures pristine consonant intelligibility
4. De-harshing (-1.5dB @ 5.8kHz): Tames digital sibilance
5. Dynamic Range Compression (3.5:1, 5ms attack, 50ms release, +2.5dB makeup)
6. Loudness Normalization (EBU R128 / YouTube standard: -15 LUFS, -1.5dB TP)
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path
from typing import Optional

try:
    import imageio_ffmpeg
    DEFAULT_FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    DEFAULT_FFMPEG = "ffmpeg"

try:
    from utils.logger import setup_logger
except ImportError:
    import logging
    def setup_logger(name, log_dir="logs"):
        l = logging.getLogger(name)
        if not l.handlers:
            l.setLevel(logging.INFO)
            h = logging.StreamHandler()
            h.setFormatter(logging.Formatter("[%(levelname)s] %(name)s: %(message)s"))
            l.addHandler(h)
        return l

logger = setup_logger("audio_mastering")


def get_broadcast_mastering_filter(
    highpass_freq: int = 75,
    warmth_freq: int = 115,
    warmth_gain: float = 3.8,
    clarity_freq: int = 3200,
    clarity_gain: float = 2.2,
    compressor_threshold: float = -20.0,
    compressor_ratio: float = 3.5,
    target_lufs: float = -15.0,
) -> str:
    """Constructs the FFmpeg audio filtergraph for studio broadcast mastering."""
    filters = [
        f"highpass=f={highpass_freq}",
        f"equalizer=f={warmth_freq}:width_type=o:width=1.4:g={warmth_gain}",
        f"equalizer=f={clarity_freq}:width_type=o:width=1.0:g={clarity_gain}",
        "equalizer=f=5800:width_type=o:width=1.2:g=-1.5",
        f"acompressor=threshold={compressor_threshold}dB:ratio={compressor_ratio}:attack=5:release=50:makeup=2.5dB",
        f"loudnorm=I={target_lufs}:TP=-1.5:LRA=7",
    ]
    return ",".join(filters)


def master_vocal_track(
    input_audio: str,
    output_audio: Optional[str] = None,
    ffmpeg_bin: Optional[str] = None,
    bitrate: str = "192k",
) -> str:
    """
    Applies the broadcast vocal mastering filterchain to an audio file.
    If output_audio is not specified, writes to a '_mastered.mp3' sibling.
    """
    ffmpeg_path = ffmpeg_bin or DEFAULT_FFMPEG
    in_p = Path(input_audio)
    if not in_p.exists():
        raise FileNotFoundError(f"Input audio track not found: {input_audio}")

    if output_audio is None:
        out_p = in_p.parent / f"{in_p.stem}_mastered.mp3"
    else:
        out_p = Path(output_audio)

    out_p.parent.mkdir(parents=True, exist_ok=True)
    temp_target = out_p if out_p != in_p else in_p.parent / f"{in_p.stem}_tmp_master.mp3"

    filter_graph = get_broadcast_mastering_filter()

    cmd = [
        ffmpeg_path,
        "-y",
        "-i", str(in_p),
        "-af", filter_graph,
        "-c:a", "libmp3lame",
        "-b:a", bitrate,
        str(temp_target),
    ]

    logger.info(f"Mastering vocal track: {in_p.name} -> {out_p.name}")
    try:
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30)
    except subprocess.TimeoutExpired:
        logger.warning(f"Vocal mastering timed out after 30s for {in_p.name}; returning unmastered audio.")
        if temp_target != in_p and temp_target.exists():
            try:
                temp_target.unlink()
            except OSError:
                pass
        return str(in_p)

    if res.returncode != 0:
        err_msg = res.stderr.decode("utf-8", errors="replace")
        logger.warning(f"Vocal mastering warning/fallback: {err_msg[:200]}")
        return str(in_p)

    if temp_target != out_p:
        os.replace(temp_target, out_p)

    logger.info(f"Vocal track mastered to -15 LUFS broadcast standard: {out_p.name}")
    return str(out_p)
