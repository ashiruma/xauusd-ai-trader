import asyncio
import edge_tts

# In edge-tts, if text starts with <speak>, does it treat it as SSML or plain text?
# Let's test standard plain text with natural punctuation vs SSML

text_photon = (
    "Welcome to Velarion Academy. "
    "Now... before you enter any position on your charts... ask yourself one simple question: "
    "Where is the liquidity resting in this market? "
    "Notice how price sweeps the previous swing high, clears the buy stops, and immediately shifts direction. "
    "That is not a coincidence. That is institutional order flow."
)

async def test():
    print("Testing Ryan (en-GB-RyanNeural) with natural punctuation pauses...")
    c = edge_tts.Communicate(text_photon, voice="en-GB-RyanNeural", rate="-2%")
    await c.save("public/audio/samples/sample_ryan_photon_paced.mp3")
    print("Saved sample_ryan_photon_paced.mp3")

    print("Testing Thomas (en-GB-ThomasNeural) - Analytical British...")
    c2 = edge_tts.Communicate(text_photon, voice="en-GB-ThomasNeural", rate="-2%")
    await c2.save("public/audio/samples/sample_thomas_photon_paced.mp3")
    print("Saved sample_thomas_photon_paced.mp3")

    print("Testing Brian (en-US-BrianNeural) - Documentary style...")
    c3 = edge_tts.Communicate(text_photon, voice="en-US-BrianNeural", rate="-2%")
    await c3.save("public/audio/samples/sample_brian_mentor_paced.mp3")
    print("Saved sample_brian_mentor_paced.mp3")

if __name__ == "__main__":
    asyncio.run(test())
