"""
Free Text-to-Speech System - Backup TTS (gTTS)
"""

from __future__ import annotations

import os
from gtts import gTTS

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

logger = setup_logger("free_tts")


class FreeTTS:
    """Free Google Text-to-Speech"""

    def __init__(self, output_dir: str = "temp/audio"):
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

    def generate(self, text: str, output_path: str, lang: str = "en", slow: bool = False) -> str:
        logger.info(f"Generating gTTS: {len(text)} chars")
        os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

        tts = gTTS(text=text, lang=lang, slow=slow)
        tts.save(output_path)

        logger.info(f"TTS generated: {output_path}")
        return output_path

    def generate_for_short(self, short_data: dict, video_id: str) -> str:
        """Generate voiceover for shorts"""
        script = (short_data.get("script") or short_data.get("hook") or "").strip()
        output_path = f"{self.output_dir}/short_{video_id}.mp3"
        return self.generate(script, output_path, lang="en", slow=False)

    def generate_for_long(self, script_data: dict, video_id: str) -> str:
        """Generate voiceover for long-form video"""
        if "sections" in script_data and isinstance(script_data["sections"], list):
            full_script = "\n\n".join((s.get("script", "") or "") for s in script_data["sections"])
        else:
            full_script = script_data.get("script", "") or ""

        output_path = f"{self.output_dir}/long_{video_id}.mp3"
        return self.generate(full_script, output_path, lang="en", slow=False)


