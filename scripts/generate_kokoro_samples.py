import os
import subprocess
import soundfile as sf
from kokoro_onnx import Kokoro

MODEL_PATH = "temp/kokoro/kokoro-v1.0.onnx"
VOICES_PATH = "temp/kokoro/voices-v1.0.bin"
OUTPUT_DIR = "public/audio/samples"
os.makedirs(OUTPUT_DIR, exist_ok=True)
os.makedirs("temp/audio", exist_ok=True)

print("Initializing Kokoro ONNX engine...")
kokoro = Kokoro(MODEL_PATH, VOICES_PATH)
print("Kokoro loaded successfully.")

# Available voices
voices = kokoro.get_voices()
print(f"Available voices ({len(voices)}): {voices}")

samples = [
    {
        "id": "kokoro_michael_ict",
        "voice": "am_michael",
        "speed": 0.95,
        "lang": "en-us",
        "sentence_pause": 0.4,
        "clause_pause": 0.2,
        "text": (
            "Welcome to the Velarion Trading Desk. Look closely at the chart in front of you. "
            "Retail traders believe price moves because of trendlines and moving averages. That is an illusion. "
            "Price moves for one reason, and one reason only: to seek out liquidity and rebalance institutional fair value gaps. "
            "When you see equal highs forming during the Asian session, understand that retail buy stops are resting right above them. "
            "Smart money will engineer a run above those highs to pair their sell orders with impatient buyers. "
            "Once the liquidity is swept, displacement follows. "
            "If you want consistency, you stop chasing candles, and you wait for the market structure shift."
        )
    },
    {
        "id": "kokoro_george_photon",
        "voice": "bm_george",
        "speed": 0.95,
        "lang": "en-gb",
        "sentence_pause": 0.45,
        "clause_pause": 0.22,
        "text": (
            "Right, welcome to Velarion. Before you take any position on your MetaTrader 5 terminal, "
            "you need a repeatable mechanical framework. We start by mapping market structure on the four-hour chart "
            "to identify our directional bias. When price pulls back into our key supply or demand zone, we don't rush. "
            "We drop down to the fifteen-minute timeframe and look for a clean break of structure with an aggressive candle body, not just a wick. "
            "We calculate our exact stop-loss distance, size our position to risk exactly one percent, and aim for a minimum of one to three risk-to-reward. "
            "It is entirely rule-based, objective, and stress-free."
        )
    },
    {
        "id": "kokoro_lewis_photon",
        "voice": "bm_lewis",
        "speed": 0.95,
        "lang": "en-gb",
        "sentence_pause": 0.45,
        "clause_pause": 0.22,
        "text": (
            "Welcome to the Velarion Forex Academy. In this session, we examine trade execution and spreads. "
            "When executing through an ECN broker like JustMarkets, you receive raw interbank pricing. "
            "This ensures your stop loss is not prematurely triggered by artificial broker markups during high-volatility news releases. "
            "Mastering execution mechanics is what protects your capital over hundreds of trades."
        )
    }
]

for item in samples:
    target_voice = item["voice"]
    if target_voice not in voices:
        print(f"Voice {target_voice} not found in model! Skipping.")
        continue
    
    print(f"\nGenerating sample for '{item['id']}' using voice '{target_voice}'...")
    wav_path = f"temp/audio/{item['id']}.wav"
    mp3_path = f"{OUTPUT_DIR}/{item['id']}.mp3"
    
    samples_arr, sample_rate = kokoro.create(
        text=item["text"],
        voice=target_voice,
        speed=item["speed"],
        lang=item["lang"],
        sentence_pause=item["sentence_pause"],
        clause_pause=item["clause_pause"]
    )
    
    sf.write(wav_path, samples_arr, sample_rate)
    print(f"WAV saved: {wav_path} ({len(samples_arr)} samples at {sample_rate}Hz)")
    
    # Convert to high-quality MP3 via ffmpeg
    cmd = [
        "ffmpeg", "-y", "-i", wav_path,
        "-codec:a", "libmp3lame", "-qscale:a", "2",
        mp3_path
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"MP3 generated successfully: {mp3_path}")

print("\nAll Kokoro samples generated successfully!")
