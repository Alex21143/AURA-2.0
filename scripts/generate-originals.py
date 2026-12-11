"""Generate AURA's royalty-free original ambient tracks.

Everything here is synthesized from scratch (sine/triangle oscillators, filtered
noise), so the resulting audio is original work owned by the project and safe to
ship, cache and play offline.

Usage: python3 scripts/generate-originals.py <output-dir>
Requires numpy and ffmpeg on PATH.
"""

import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100


def note(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def envelope(n: int, attack: float, release: float) -> np.ndarray:
    a = int(attack * SR)
    r = int(release * SR)
    env = np.ones(n)
    if a:
        env[:a] = np.linspace(0, 1, a) ** 2
    if r:
        env[-r:] *= np.linspace(1, 0, r) ** 2
    return env


def pad(freqs, seconds, detune=0.0025, brightness=0.25):
    t = np.arange(int(seconds * SR)) / SR
    out = np.zeros((len(t), 2))
    for i, f in enumerate(freqs):
        for side, d in ((0, -detune), (1, detune)):
            ff = f * (1 + d * (1 if i % 2 else -1))
            wave_ = np.sin(2 * np.pi * ff * t)
            wave_ += brightness * np.sin(2 * np.pi * 2 * ff * t + 0.3)
            wave_ += brightness * 0.4 * np.sin(2 * np.pi * 3 * ff * t + 1.1)
            lfo = 0.75 + 0.25 * np.sin(2 * np.pi * (0.05 + 0.013 * i) * t + i)
            out[:, side] += wave_ * lfo
    out /= max(1, len(freqs)) * 1.6
    return out


def bell(freq, seconds, decay=2.2):
    t = np.arange(int(seconds * SR)) / SR
    tone = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.76 * t)
    tone *= np.exp(-t * decay) * envelope(len(t), 0.004, 0.05)
    return tone


def noise_bed(seconds, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    white = rng.standard_normal((n, 2))
    # one-pole low-pass for a soft "air" texture
    out = np.zeros_like(white)
    a = 0.02
    for ch in range(2):
        acc = 0.0
        col = white[:, ch]
        res = out[:, ch]
        for i in range(n):
            acc += a * (col[i] - acc)
            res[i] = acc
    t = np.arange(n) / SR
    return out * (0.6 + 0.4 * np.sin(2 * np.pi * 0.03 * t))[:, None]


def compose(progression, bpm, seconds, seed, arp_pattern, root_shift=0):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    mix = np.zeros((n, 2))
    bar = 4 * 60 / bpm
    chord_len = bar * 2
    pos = 0.0
    idx = 0
    while pos < seconds:
        chord = [m + root_shift for m in progression[idx % len(progression)]]
        length = min(chord_len + 1.5, seconds - pos)
        if length <= 0.1:
            break
        p = pad([note(m) for m in chord], length)
        p *= envelope(len(p), 1.2, 1.4)[:, None]
        start = int(pos * SR)
        end = min(n, start + len(p))
        mix[start:end] += p[: end - start] * 0.55
        # arpeggiated glass bells
        step = 60 / bpm / 2
        k = 0
        while k * step < chord_len and pos + k * step < seconds - 0.5:
            if arp_pattern[k % len(arp_pattern)]:
                m = chord[(k * 2 + idx) % len(chord)] + 12 * (1 + (k % 3 == 0))
                b = bell(note(m), 2.4)
                pan = 0.5 + 0.35 * np.sin(k + idx)
                s = int((pos + k * step) * SR)
                e = min(n, s + len(b))
                vel = 0.10 + 0.05 * rng.random()
                mix[s:e, 0] += b[: e - s] * vel * (1 - pan)
                mix[s:e, 1] += b[: e - s] * vel * pan
            k += 1
        # sub bass
        t = np.arange(int(length * SR)) / SR
        bass = np.sin(2 * np.pi * note(chord[0] - 12) * t) * envelope(len(t), 0.4, 1.0) * 0.22
        mix[start:end] += bass[: end - start, None]
        pos += chord_len
        idx += 1
    mix += noise_bed(seconds, seed) * 0.06
    # simple stereo delay for space
    d = int(0.33 * SR)
    wet = np.zeros_like(mix)
    wet[d:, 0] = mix[:-d, 1]
    wet[d:, 1] = mix[:-d, 0]
    mix = mix + wet * 0.28
    mix *= envelope(n, 2.5, 4.0)[:, None]
    peak = np.max(np.abs(mix)) or 1
    return mix / peak * 0.85


def write_wav(path, data):
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


TRACKS = [
    ("aura-lumen", [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], 72, 64, 1, [1, 0, 1, 1, 0, 1, 0, 0], 0),
    ("aura-glass-horizon", [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 55]], 66, 70, 2, [1, 0, 0, 1, 0, 0, 1, 0], 0),
    ("aura-afterglow-drift", [[52, 55, 59, 62], [48, 52, 55, 59], [53, 57, 60, 64], [50, 53, 57, 60]], 80, 62, 3, [1, 1, 0, 1, 0, 1, 1, 0], 0),
    ("aura-velvet-static", [[49, 52, 56, 59], [45, 49, 52, 56], [47, 51, 54, 57], [44, 47, 51, 54]], 60, 68, 4, [1, 0, 0, 0, 1, 0, 0, 0], 0),
]


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "public/audio"
    os.makedirs(out_dir, exist_ok=True)
    for name, prog, bpm, secs, seed, arp, shift in TRACKS:
        data = compose(prog, bpm, secs, seed, arp, shift)
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, f"{name}.wav")
            write_wav(wav, data)
            mp3 = os.path.join(out_dir, f"{name}.mp3")
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "112k",
                 "-metadata", f"title={name}", "-metadata", "artist=AURA Studio", mp3],
                check=True,
            )
            print("wrote", mp3, os.path.getsize(mp3))


if __name__ == "__main__":
    main()
