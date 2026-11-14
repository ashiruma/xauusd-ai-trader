"""
Edge TTS - Microsoft's high-quality free Text-to-Speech
"""

from __future__ import annotations

import asyncio
import os
import edge_tts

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

logger = setup_logger("edge_tts")


class EdgeTTS:
    """Microsoft Edge TTS - Free, high quality"""

    VOICES = {
        "teacher": "en-US-AndrewNeural",        # Fluid, natural conversational educator with lifelike inflection
        "teacher_alt": "en-US-ChristopherNeural", # Patient male educator
        "teacher_female": "en-US-JennyNeural",   # Articulate female educator
        "lume": "en-GB-RyanNeural",          # Lume-style measured true crime
        "fern": "en-GB-ThomasNeural",        # Fern-style analytical investigative
        "deep_doc": "en-US-BrianNeural",     # Deep US documentary baritone
        "male_uk": "en-GB-RyanNeural",
        "male_us": "en-US-ChristopherNeural",
        "female_us": "en-US-JennyNeural",
        "male_deep": "en-US-EricNeural",
        "male_news": "en-US-AndrewNeural",
    }

    def __init__(
        self,
        voice: str = "teacher",
        rate: str = "+0%",
        pitch: str = "+0Hz",
        output_dir: str = "temp/audio",
    ):
        self.voice = self.VOICES.get(voice, voice)
        self.rate = rate
        self.pitch = pitch
        self.output_dir = output_dir
        os.makedirs(output_dir, exist_ok=True)

    async def _generate_async(self, text: str, output_path: str) -> None:
        communicate = edge_tts.Communicate(
            text=text, voice=self.voice, rate=self.rate, pitch=self.pitch
        )
        await communicate.save(output_path)

    def generate(self, text: str, output_path: str) -> str:
        """
        Generate speech from text into output_path (mp3).
        Safe for sync callers.
        """
        logger.info(f"Generating Edge TTS ({self.voice}): {len(text)} chars")

        os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

        # Robust event loop handling
        try:
            asyncio.get_running_loop()
            # If we're already in an event loop, run in a new loop.
            loop = asyncio.new_event_loop()
            try:
                loop.run_until_complete(self._generate_async(text, output_path))
            finally:
                loop.close()
        except RuntimeError:
            # No running loop
            asyncio.run(self._generate_async(text, output_path))

        # Apply studio broadcast vocal mastering
        try:
            try:
                from voice.audio_mastering import master_vocal_track
            except ImportError:
                from production.voice.audio_mastering import master_vocal_track
            master_vocal_track(output_path, output_path)
        except Exception as e:
            logger.warning(f"Studio vocal mastering skipped in EdgeTTS: {e}")

        logger.info(f"TTS generated and mastered: {output_path}")
        return output_path

    def generate_for_long(self, script_data: dict, video_id: str) -> str:
        full_script = ""
        if "sections" in script_data and isinstance(script_data["sections"], list):
            for section in script_data["sections"]:
                full_script += (section.get("script", "") or "") + "\n\n"
        else:
            full_script = script_data.get("script", "") or ""

        output_path = f"{self.output_dir}/long_{video_id}.mp3"
        return self.generate(full_script, output_path)

    def generate_for_short(self, short_data: dict, video_id: str) -> str:
        script = short_data.get("script") or short_data.get("hook") or ""
        output_path = f"{self.output_dir}/short_{video_id}.mp3"
        return self.generate(script, output_path)


# Compatibility alias
try:
    from voice.voice_manager import VoiceManager
except ImportError:
    try:
        from production.voice.voice_manager import VoiceManager
    except ImportError:
        VoiceManager = None

__all__ = ["EdgeTTS", "VoiceManager"]


