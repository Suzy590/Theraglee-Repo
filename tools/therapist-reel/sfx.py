#!/usr/bin/env python3
"""Sound effects for the therapist reel: small clicks, a snap and a few dings,
synthesized here so the video needs no licensed audio. Music is added in
TikTok, from its own library. Writes a 48 kHz stereo WAV.

    python3 tools/therapist-reel/sfx.py out/sfx.wav
"""
import sys, wave, numpy as np

SR = 48000
# Scene starts, in seconds; keep in step with SCENES in reel.html.
S = [0.0, 4.3, 8.0, 13.5, 17.2, 20.5, 26.0]
END = 30.0

def env(n, decay):
    return np.exp(-np.arange(n) / (SR * decay))

def tick(vol=0.25):
    n = int(SR * 0.025)
    t = np.arange(n) / SR
    return vol * env(n, 0.004) * (np.sin(2*np.pi*2400*t) + 0.5*np.random.default_rng(1).standard_normal(n))

def click(vol=0.35):
    n = int(SR * 0.06)
    t = np.arange(n) / SR
    body = np.sin(2*np.pi*900*t) * env(n, 0.006)
    body += 0.6*np.sin(2*np.pi*300*t) * env(n, 0.02)
    return vol * body

def thud(vol=0.5):
    n = int(SR * 0.35)
    t = np.arange(n) / SR
    f = 150 * np.exp(-t*6) + 55
    return vol * np.sin(2*np.pi*np.cumsum(f)/SR) * env(n, 0.09)

def ding(freq=1046.5, vol=0.32, decay=0.55):
    n = int(SR * 1.6)
    t = np.arange(n) / SR
    x = np.sin(2*np.pi*freq*t) * env(n, decay)
    x += 0.35*np.sin(2*np.pi*freq*2.0*t) * env(n, decay*0.5)
    x += 0.15*np.sin(2*np.pi*freq*2.98*t) * env(n, decay*0.3)
    return vol * x

def whoosh(vol=0.12):
    n = int(SR * 0.4)
    t = np.arange(n) / SR
    noise = np.random.default_rng(2).standard_normal(n)
    # a soft band-limited swell
    k = np.ones(64) / 64
    noise = np.convolve(noise, k, mode="same")
    shape = np.sin(np.pi * t / t[-1]) ** 2
    return vol * noise * shape

out = np.zeros(int(SR * END))
def put(sample, at):
    i = int(at * SR)
    j = min(len(out), i + len(sample))
    out[i:j] += sample[: j - i]

# Scene 1: the receipt ticks up, one month at a time.
for k in range(12):
    put(tick(), S[0] + 0.5 + k * 0.2)
# Scene 2: the total snaps to $0.
put(thud(), S[1] + 0.35)
put(tick(0.3), S[1] + 0.35)
# Scene 3: the match card arrives.
put(whoosh(), S[2] + 0.7)
put(ding(), S[2] + 1.0)
put(whoosh(0.08), S[2] + 2.3)
# Scene 4: the padlock clicks shut.
put(click(), S[3] + 1.25)
# Scene 5: a soft pointer click on the button.
put(click(0.2), S[4] + 1.6)
# Scene 6: the switch flips, then the directory card lands.
put(click(0.4), S[5] + 1.5)
put(whoosh(), S[5] + 2.8)
put(ding(784.0, 0.22, 0.5), S[5] + 3.1)
# Scene 7: the end card.
put(ding(523.25, 0.2, 0.9), S[6] + 0.4)

peak = np.max(np.abs(out)) or 1.0
out = out / peak * 0.5
pcm = (out * 32767).astype(np.int16)
stereo = np.column_stack([pcm, pcm]).ravel()
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(stereo.tobytes())
print("wrote", sys.argv[1], f"{END}s")
