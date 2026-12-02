"""Composes and renders the game's music (all original, synthesized here with numpy).

Instruments: oud and kinor (plucked strings by additive synthesis), ney (breathy flute),
drone, tof/darbuka (frame drum). Melodies are written in the modes heard in Jewish prayer:
Ahava Rabba (Phrygian dominant), Magen Avot (minor), Adonai Malach (major with flat seventh)
and a lament mode for the destruction. Every track loops seamlessly.

Output: app/audio/<name>.ogg
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 32000
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "audio"
OUT.mkdir(parents=True, exist_ok=True)

MODES = {
    "ahava_rabba": [0, 1, 4, 5, 7, 8, 10],
    "magen_avot": [0, 2, 3, 5, 7, 8, 10],
    "adonai_malach": [0, 2, 4, 5, 7, 9, 10],
    "eicha": [0, 1, 3, 5, 7, 8, 10],
}


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ───────────────────────────── instruments ─────────────────────────────
def env_adsr(n, a, d, s, r, sr=SR):
    a, d, r = int(a * sr), int(d * sr), int(r * sr)
    e = np.full(n, s, dtype=np.float32)
    if a:
        e[:a] = np.linspace(0, 1, a)
    if d:
        e[a:a + d] = np.linspace(1, s, min(d, max(0, n - a)))[: len(e[a:a + d])]
    if r and n > r:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def pluck(f, dur, bright=1.0, decay=1.0, rng=None):
    """Oud / kinor: decaying harmonics, higher ones die faster, plus a short pick noise."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n, dtype=np.float32)
    for k in range(1, 12):
        fk = f * k * (1 + 0.0007 * k * k)  # slight inharmonicity
        if fk > SR / 2.2:
            break
        amp = (1.0 / k ** (1.3 / bright)) * (0.6 if k == 2 else 1)
        out += amp * np.sin(2 * np.pi * fk * t + (rng.random() if rng is not None else 0)) * np.exp(-t * (1.6 + 0.9 * k) / decay)
    # second course slightly detuned (oud strings come in pairs)
    out += 0.35 * np.sin(2 * np.pi * f * 1.003 * t) * np.exp(-t * 2.0 / decay)
    noise = (np.random.default_rng(int(f)).random(n) * 2 - 1) * np.exp(-t * 120)
    out += 0.06 * bright * np.convolve(noise, np.ones(3) / 3, mode="same")
    out *= env_adsr(n, 0.002, 0, 1, 0.03)
    return out


def ney(f, dur, rng):
    """Breathy end-blown flute with delayed vibrato."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + 0.28 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph) + 0.05 * np.sin(4 * ph)
    breath = rng.standard_normal(n).astype(np.float32)
    # crude band-pass of the breath around the note
    k = max(3, int(SR / (f * 2)))
    breath = np.convolve(breath, np.ones(k) / k, mode="same")
    breath = np.convolve(breath, np.ones(5) / 5, mode="same")
    out = tone * 0.8 + breath * 0.12
    out *= env_adsr(n, min(0.12, dur * 0.3), 0.1, 0.85, min(0.15, dur * 0.3))
    return out.astype(np.float32)


def pad(f, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n, dtype=np.float32)
    for det in (-0.004, 0, 0.004):
        for k, a in ((1, 1), (2, 0.4), (3, 0.2), (4, 0.1)):
            out += a * np.sin(2 * np.pi * f * k * (1 + det) * t)
    return out * env_adsr(n, dur * 0.35, 0.2, 0.8, dur * 0.35) / 4


def drum(kind, rng):
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    if kind == "D":  # dum: low pitched body
        f = 95 * np.exp(-t * 7) + 55
        out = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
        out += 0.25 * rng.standard_normal(n) * np.exp(-t * 60)
    elif kind == "T":  # tek: rim slap
        out = rng.standard_normal(n) * np.exp(-t * 55)
        out = np.convolve(np.diff(out, prepend=0), np.ones(4) / 4, mode="same") * 0.6 + 0.4 * np.sin(2 * np.pi * 620 * t) * np.exp(-t * 35)
    else:  # k: soft ghost note
        out = 0.35 * np.diff(rng.standard_normal(n) * np.exp(-t * 80), prepend=0)
    return out.astype(np.float32)


def add(buf, sig, at, gain=1.0):
    """Mix sig into buf at sample index; wraps around so the loop stays seamless."""
    at %= len(buf)
    end = at + len(sig)
    if end <= len(buf):
        buf[at:end] += sig * gain
    else:
        k = len(buf) - at
        buf[at:] += sig[:k] * gain
        rest = sig[k:]
        while len(rest):
            m = min(len(rest), len(buf))
            buf[:m] += rest[:m] * gain
            rest = rest[m:]


def reverb(buf, seconds=2.2, wet=0.28, rng=None):
    """Convolution with a synthetic decaying-noise room, wrapped so the loop has no gap."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t * 6.9 / seconds)
    ir[:int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    ir /= np.sqrt(np.sum(ir ** 2))
    L = len(buf)
    size = 1 << int(np.ceil(np.log2(L + n)))
    wetsig = np.fft.irfft(np.fft.rfft(buf, size) * np.fft.rfft(ir, size), size)[: L + n]
    w = wetsig[:L].copy()
    w[: n] += wetsig[L:L + n]  # fold the tail into the start
    return (buf * (1 - wet) + w * wet * 1.6).astype(np.float32)


# ───────────────────────────── composition ─────────────────────────────
RHYTHMS = {  # one bar of 4 beats
    "calm": [[2, 2], [1, 1, 2], [3, 1], [1.5, 0.5, 2], [2, 1, 1], [4]],
    "flow": [[1, 1, 1, 1], [1, 0.5, 0.5, 2], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1], [2, 1, 1]],
    "dance": [[0.5, 0.5, 1, 0.5, 0.5, 1], [1, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 2], [1, 1, 0.5, 0.5, 1]],
}
DRUMS = {
    "none": "",
    "sparse": "D-------T-------",
    "walk": "D---T---D-D-T---",
    "maqsum": "D-T---T-D---T---",
    "baladi": "D-D-T---D---T---",
    "drive": "D-TkT-TkD-TkT-Tk",
    "war": "D---D---D-D-T---",
}


def compose_melody(rng, bars, style, lo=-2, hi=9):
    """Phrases of 4 bars built from a repeated motif; ends of phrases fall on the tonic or fifth."""
    notes = []  # (beat, length, degree)
    motif = None
    deg = 0
    for b in range(bars):
        pos = b % 4
        if pos == 0 and (motif is None or rng.random() < 0.5):
            motif = (rng.choice(len(RHYTHMS[style])), [int(x) for x in rng.integers(-2, 3, 6)])
        r = RHYTHMS[style][motif[0]] if pos < 2 else RHYTHMS[style][rng.integers(len(RHYTHMS[style]))]
        if pos == 3:
            r = [2, 2] if style != "calm" else [4]
        beat = b * 4
        for i, length in enumerate(r):
            if pos == 3 and i == len(r) - 1:
                deg = 0 if (b // 4) % 2 == 1 or rng.random() < 0.5 else 4
            elif pos < 2:
                step = motif[1][i % len(motif[1])] + (1 if pos == 1 else 0)
                deg = int(np.clip(deg + step, lo, hi))
            else:
                deg = int(np.clip(deg + rng.integers(-2, 3), lo, hi))
            rest = rng.random() < (0.12 if style == "calm" else 0.06)
            if not rest:
                notes.append((beat, length, deg))
            beat += length
    return notes


def deg_midi(root, mode, d):
    s = MODES[mode]
    return root + s[d % 7] + 12 * (d // 7)


def render(spec, seed):
    rng = np.random.default_rng(seed)
    bpm, bars = spec["bpm"], spec["bars"]
    beat_s = 60 / bpm
    L = int(round(bars * 4 * beat_s * SR))
    buf = np.zeros(L, dtype=np.float32)
    root, mode = spec["root"], spec["mode"]
    at = lambda beats: int(round(beats * beat_s * SR))

    # drone tuned so it completes whole cycles over the loop (no click at the seam)
    if spec.get("drone", 0):
        t = np.arange(L) / SR
        for m, a in ((root - 12, 1.0), (root - 5, 0.5)):
            f = round(midi_hz(m) * L / SR) / (L / SR)
            buf += spec["drone"] * a * 0.12 * np.sin(2 * np.pi * f * t) * (0.8 + 0.2 * np.sin(2 * np.pi * t / (L / SR)))
    # harmony: one chord root per bar
    prog = spec.get("prog", [0, 0, 1, 0])
    for b in range(bars):
        croot = deg_midi(root - 12, mode, prog[b % len(prog)])
        if spec.get("pad"):
            add(buf, pad(midi_hz(croot), beat_s * 4.4), at(b * 4), spec["pad"] * 0.12)
        if spec.get("arp"):
            pattern = spec["arp_pattern"]
            for i, dd in enumerate(pattern):
                if dd is None:
                    continue
                m = deg_midi(croot, mode, dd)
                add(buf, pluck(midi_hz(m), beat_s * 1.6, bright=0.8, decay=0.8, rng=rng), at(b * 4 + i * 4 / len(pattern)), spec["arp"] * 0.16)
    # melody
    lead = spec.get("lead", "ney")
    for beat, length, d in compose_melody(rng, bars, spec["style"]):
        m = deg_midi(root + 12 * spec.get("lead_oct", 0), mode, d)
        f = midi_hz(m)
        if lead == "ney":
            sig = ney(f, length * beat_s * 0.98, rng)
            g = 0.2
        elif lead == "kinor":
            sig = pluck(f, max(1.2, length * beat_s * 1.5), bright=1.4, decay=1.6, rng=rng)
            g = 0.22
        else:
            sig = pluck(f, max(0.8, length * beat_s * 1.2), bright=1.0, decay=1.0, rng=rng)
            g = 0.24
        add(buf, sig, at(beat), g * spec.get("lead_gain", 1))
    # second voice: answers the melody an octave lower on kinor
    if spec.get("counter"):
        for beat, length, d in compose_melody(np.random.default_rng(seed + 7), bars, "calm"):
            if (beat // 8) % 2 == 1:
                add(buf, pluck(midi_hz(deg_midi(root - 12, mode, d)), length * beat_s * 1.4, bright=1.3, decay=1.4, rng=rng), at(beat), 0.12 * spec["counter"])
    # percussion on a 16-step grid per bar
    pat = DRUMS[spec.get("drums", "none")]
    if pat:
        hits = {k: drum(k, rng) for k in "DTk"}
        for b in range(bars):
            for i, ch in enumerate(pat):
                if ch in hits:
                    vel = 0.9 + 0.2 * rng.random()
                    add(buf, hits[ch], at(b * 4 + i * 0.25), spec.get("drum_gain", 0.3) * vel * (0.6 if ch == "k" else 1))
    # wind for the desert
    if spec.get("wind"):
        spec_w = np.fft.rfft(rng.standard_normal(L))
        fr = np.fft.rfftfreq(L, 1 / SR)
        w = np.fft.irfft(spec_w * (1 / (1 + (fr / 300) ** 2)), L).astype(np.float32)  # circular, so the loop is seamless
        w /= np.std(w) * 6
        t = np.arange(L) / SR
        w *= 0.5 + 0.5 * np.sin(2 * np.pi * t * 3 / (L / SR)) ** 2
        buf += spec["wind"] * 0.5 * w
    buf = reverb(buf, spec.get("room", 2.2), spec.get("wet", 0.28), rng)
    # warm the mix: gentle circular low-pass (keeps the loop seamless)
    fr = np.fft.rfftfreq(len(buf), 1 / SR)
    buf = np.fft.irfft(np.fft.rfft(buf) / np.sqrt(1 + (fr / 5200) ** 4), len(buf)).astype(np.float32)
    # level: normalise loudness, then soft-limit peaks
    rms = np.sqrt(np.mean(buf ** 2)) + 1e-9
    buf *= (0.12 / rms) * spec.get("level", 1.0)
    buf = np.tanh(buf * 1.1) / 1.1
    return buf


def render_jingle(seed):
    rng = np.random.default_rng(seed)
    L = int(3.6 * SR)
    buf = np.zeros(L, dtype=np.float32)
    root, mode = 62, "adonai_malach"
    for i, d in enumerate([0, 2, 4, 7]):
        add(buf, pluck(midi_hz(deg_midi(root, mode, d)), 2.5, 1.4, 1.6, rng), int(i * 0.14 * SR), 0.3)
    add(buf, ney(midi_hz(deg_midi(root + 12, mode, 0)), 1.6, rng), int(0.6 * SR), 0.18)
    add(buf, pad(midi_hz(root - 12), 3.0), int(0.55 * SR), 0.25)
    out = np.zeros(L + SR, dtype=np.float32)
    out[:L] = buf
    out = reverb(out, 1.8, 0.3, rng)
    out *= 0.35 / (np.max(np.abs(out)) + 1e-9)
    return out


# name: spec. root is a MIDI note (62 = D4).
TRACKS = {
    "title":        dict(bpm=72, bars=16, root=62, mode="ahava_rabba", style="calm", lead="ney", drone=1, arp=0.8, arp_pattern=[0, 4, 7, 4], prog=[0, 1, 0, 0], drums="sparse", drum_gain=0.18, counter=1, room=3, wet=0.35),
    "sinai":        dict(bpm=66, bars=16, root=64, mode="ahava_rabba", style="calm", lead="ney", drone=1.2, arp=0.4, arp_pattern=[0, None, 4, None], prog=[0, 0, 1, 0], drums="sparse", drum_gain=0.2, wind=0.5, room=3.2, wet=0.38),
    "mitzpa":       dict(bpm=84, bars=16, root=57, mode="magen_avot", style="flow", lead="kinor", lead_oct=1, drone=0.6, arp=0.6, arp_pattern=[0, 2, 4, 2], prog=[0, 5, 3, 4], drums="walk", drum_gain=0.18, counter=1),
    "yerushalayim": dict(bpm=96, bars=16, root=62, mode="adonai_malach", style="dance", lead="kinor", lead_oct=1, drone=0.5, arp=0.9, arp_pattern=[0, 4, 7, 4, 2, 4, 7, 4], prog=[0, 3, 4, 0], drums="maqsum", drum_gain=0.24, counter=1),
    "shomron":      dict(bpm=80, bars=16, root=64, mode="eicha", style="flow", lead="oud", drone=1, arp=0.6, arp_pattern=[0, None, 4, 0], prog=[0, 1, 0, 6], drums="walk", drum_gain=0.22, wind=0.25),
    "beitel":       dict(bpm=92, bars=16, root=60, mode="ahava_rabba", style="dance", lead="oud", drone=0.6, arp=0.8, arp_pattern=[0, 4, 0, 4, 7, 4, 0, 4], prog=[0, 1, 0, 3], drums="baladi", drum_gain=0.26, counter=0.8),
    "yehuda":       dict(bpm=76, bars=16, root=62, mode="magen_avot", style="calm", lead="ney", drone=1.2, arp=0.5, arp_pattern=[0, None, None, 4], prog=[0, 5, 6, 0], drums="war", drum_gain=0.3, room=2.6),
    "churban":      dict(bpm=60, bars=12, root=64, mode="eicha", style="calm", lead="ney", drone=1.0, pad=1.0, arp=0.3, arp_pattern=[0, None, None, None], prog=[0, 5, 3, 0], drums="none", room=4, wet=0.45, level=0.9),
    "bavel":        dict(bpm=64, bars=16, root=57, mode="magen_avot", style="calm", lead="kinor", lead_oct=1, drone=0.8, pad=0.7, arp=0.6, arp_pattern=[0, 2, 4, 7, 4, 2], prog=[0, 5, 3, 4], drums="none", counter=1, room=3.6, wet=0.42),
    "bait_sheni":   dict(bpm=88, bars=16, root=55, mode="adonai_malach", style="flow", lead="ney", lead_oct=1, drone=0.6, pad=0.6, arp=0.8, arp_pattern=[0, 4, 7, 9], prog=[0, 3, 4, 0], drums="walk", drum_gain=0.2, counter=1),
    "battle":       dict(bpm=120, bars=16, root=62, mode="ahava_rabba", style="dance", lead="oud", drone=0.7, arp=1.0, arp_pattern=[0, 0, 4, 0, 1, 0, 4, 0], prog=[0, 0, 1, 0], drums="maqsum", drum_gain=0.32, lead_gain=0.9, room=1.6, wet=0.2),
    "boss":         dict(bpm=132, bars=16, root=62, mode="eicha", style="dance", lead="ney", drone=1.0, arp=1.1, arp_pattern=[0, 0, 1, 0, 0, 0, 4, 1], prog=[0, 1, 0, 6], drums="drive", drum_gain=0.34, room=1.8, wet=0.22),
    "epilogue":     dict(bpm=70, bars=12, root=62, mode="magen_avot", style="calm", lead="kinor", lead_oct=1, pad=1.0, drone=0.5, arp=0.5, arp_pattern=[0, 4, 7, 4], prog=[0, 5, 3, 4], drums="none", counter=1, room=3.5, wet=0.4),
}


def write_ogg(name, buf):
    pcm = (np.clip(buf, -1, 1) * 32767).astype(np.int16)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-c:a", "libvorbis", "-q:a", "4", str(OUT / f"{name}.ogg")], check=True)
        Path(tmp.name).unlink()


if __name__ == "__main__":
    import sys
    only = set(sys.argv[1:])
    for i, (name, spec) in enumerate(TRACKS.items()):
        if only and name not in only:
            continue
        buf = render(spec, 1000 + i * 31)
        write_ogg(name, buf)
        print(f"{name}: {len(buf) / SR:.1f}s")
    if not only or "victory" in only:
        write_ogg("victory", render_jingle(77))
        print("victory: jingle")
