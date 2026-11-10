"""
Voice Recording System - FREE ($0/month)
Record your own voice for authentic, monetizable content
"""

import os
import sounddevice as sd
import soundfile as sf
import numpy as np
from datetime import datetime
from pydub import AudioSegment
import sys

class VoiceRecorder:
    def __init__(self, output_dir="production/voice/recordings"):
        self.output_dir = output_dir
        self.sample_rate = 44100
        os.makedirs(output_dir, exist_ok=True)
    
    def _record_audio(self):
        """Record audio until Ctrl+C is pressed"""
        print("\n🔴 RECORDING... (Press Ctrl+C to stop)")
        recording = []
        
        try:
            with sd.InputStream(
                samplerate=self.sample_rate,
                channels=1,
                callback=lambda indata, frames, time, status: recording.append(indata.copy())
            ):
                while True:
                    sd.sleep(100)
        except KeyboardInterrupt:
            print("\n⏹️  Recording stopped")
        
        return np.concatenate(recording, axis=0)
    
    def _playback_audio(self, audio_data):
        """Play recorded audio"""
        print("▶️  Playing back...")
        sd.play(audio_data, self.sample_rate)
        sd.wait()
    
    def record_single(self, script_data):
        """Record a single script"""
        video_id = script_data.get('id', f"video_{datetime.now().strftime('%Y%m%d_%H%M%S')}")
        title = script_data.get('title', 'Untitled')
        script_text = script_data.get('script', '')
        
        print("\n" + "=" * 70)
        print(f"🎤 RECORDING: {title}")
        print("=" * 70)
        print("\n📝 SCRIPT:\n")
        print(script_text)
        print("\n" + "=" * 70)
        
        while True:
            input("\n🎬 Press ENTER when ready to record...")
            
            audio_data = self._record_audio()
            
            raw_path = f"{self.output_dir}/{video_id}_raw.wav"
            sf.write(raw_path, audio_data, self.sample_rate)
            
            print("\n📻 PLAYBACK:")
            self._playback_audio(audio_data)
            
            print("\nOptions:")
            print("  [k] Keep this take")
            print("  [r] Record again")
            print("  [s] Skip this script")
            
            choice = input("\nYour choice: ").lower()
            
            if choice == 'k':
                final_path = f"{self.output_dir}/{video_id}.wav"
                os.rename(raw_path, final_path)
                print(f"✅ Saved: {final_path}")
                return final_path
            
            elif choice == 's':
                os.remove(raw_path)
                print("⏭️  Skipped")
                return None
            
            else:
                print("🔄 Recording again...")
                os.remove(raw_path)
                continue
    
    def batch_record(self, scripts_list):
        """Batch record multiple scripts"""
        total = len(scripts_list)
        recorded = {}
        
        print("\n" + "=" * 70)
        print(f"🎬 BATCH RECORDING SESSION")
        print(f"Total scripts: {total}")
        print("=" * 70)
        
        for i, script in enumerate(scripts_list, 1):
            print(f"\n\n📊 Progress: {i}/{total}")
            
            audio_path = self.record_single(script)
            
            if audio_path:
                recorded[script['id']] = audio_path
            
            if i < total:
                cont = input("\n➡️  Continue to next script? (y/n): ").lower()
                if cont != 'y':
                    print(f"\n⏸️  Session paused. Recorded {len(recorded)}/{total} scripts.")
                    break
        
        print("\n" + "=" * 70)
        print(f"✅ BATCH COMPLETE: {len(recorded)}/{total} scripts recorded")
        print("=" * 70)
        
        return recorded


if __name__ == "__main__":
    recorder = VoiceRecorder()
    
    test_script = {
        "id": "test_recording",
        "title": "Test Recording",
        "script": "This is a test recording. Testing one, two, three."
    }
    
    print("🎤 Voice Recording System - Test Mode")
    recorder.record_single(test_script)
    print("\n✅ Test complete!")
