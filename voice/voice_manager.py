# production/voice/voice_manager.py
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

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

logger = setup_logger("voice_manager")


@dataclass
class VoiceManager:
    """
    Unified interface used by renderers:

      generate(text, out_path, **kwargs) -> writes MP3

    - Prefers your current Edge TTS voice (en-GB-RyanNeural 'lume' or en-US-BrianNeural)
    - Falls back to FreeTTS
    - Accepts and ignores extra kwargs so callers won't break
    """

    def __post_init__(self) -> None:
        try:
            from voice.edge_tts_voice import EdgeTTS
            from voice.free_tts import FreeTTS
        except ImportError:
            from production.voice.edge_tts_voice import EdgeTTS
            from production.voice.free_tts import FreeTTS

        self._edge = EdgeTTS(voice="teacher", rate="+0%", pitch="+0Hz", output_dir="temp/audio")
        self._free = FreeTTS(output_dir="temp/audio")

    def generate(self, text: str, out_path: str, **kwargs: Any) -> str:
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)

        # Try Edge first (keep your current voice)
        try:
            self._edge.generate(text=text, output_path=str(out))
            if out.exists() and out.stat().st_size > 0:
                return str(out)
        except Exception as e:
            logger.warning(f"Edge TTS failed, falling back to FreeTTS: {e}")

        # Fallback
        self._free.generate(text=text, output_path=str(out), lang="en", slow=False)
        return str(out)

    def get_voiceover(self, video_id: str, script_data: dict, content_type: str = "long") -> str:
        """
        Unified voiceover generator for long videos and shorts.
        Compatible with legacy renderers.
        """
        out_path = f"temp/audio/{content_type}_{video_id}.mp3"

        if content_type == "long":
            if "sections" in script_data and isinstance(script_data["sections"], list):
                full_script = "\n\n".join(
                    (s.get("script", "") or "") for s in script_data["sections"]
                )
            else:
                full_script = script_data.get("script", "") or ""
        else:
            full_script = (
                script_data.get("script") or script_data.get("hook") or ""
            ).strip()

        return self.generate(full_script, out_path)


