"""Driving 114 BPM synth bed + crisp mechanical UI click/snap SFX for AI BPMN 2.0 Explainer.
Produces data/mix.wav (48 kHz stereo).
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

P = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
SR = 48000
rng = np.random.default_rng(7)
cj = json.loads((P / 'data/cues.json').read_text())
DUR = float(cj['duration'])
N = int(DUR * SR) + SR // 10


def lp(x, f, o=2):
    b, a = signal.butter(o, min(f, SR / 2 - 100) / (SR / 2), 'low')
    return signal.lfilter(b, a, x)

def hp(x, f, o=2):
    b, a = signal.butter(o, f / (SR / 2), 'high')
    return signal.lfilter(b, a, x)

def bp(x, f0, f1, o=2):
    b, a = signal.butter(o, [f0 / (SR / 2), f1 / (SR / 2)], 'band')
    return signal.lfilter(b, a, x)

def db(x): return 10 ** (x / 20)
def tt(d): return np.arange(int(d * SR)) / SR
def env(n, a=0.003, r=6.0):
    e = np.ones(n); na = max(1, int(a * SR))
    e[:na] = np.linspace(0, 1, na)
    rest = n - na
    if rest > 0: e[na:] = np.exp(-np.linspace(0, r, rest))
    return e

def noise(d): return rng.standard_normal(int(d * SR))


# ---------- crisp mechanical & tech UI SFX ----------
def snap(**_):
    """soft mechanical shape snap (woody click + gentle sine pop)"""
    d = 0.085; t = tt(d)
    f = 420 * np.exp(-t * 28) + 190
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(t), 0.001, 14)
    clk = bp(noise(d), 1400, 4200) * env(len(t), 0.0005, 32) * 0.45
    return lp(tone * 0.8 + clk, 4800)

def click(**_):
    """clean mouse/UI click"""
    d = 0.055; t = tt(d)
    c1 = bp(noise(d), 1800, 5200) * env(len(t), 0.0004, 48)
    c2 = np.sin(2 * np.pi * 1100 * t) * env(len(t), 0.0005, 34) * 0.35
    return lp(c1 * 0.85 + c2, 5600)

def keytap(**_):
    """subtle keyboard tap"""
    d = 0.032; t = tt(d)
    return lp(bp(noise(d), 1200, 3800) * env(len(t), 0.0004, 52), 4200) * 0.6

def whoosh(d=0.36, **_):
    n = noise(d)
    lo, hi = lp(n, 480), bp(n, 600, 2600)
    k = np.sin(np.pi * np.linspace(0, 1, len(n)))
    x = (lo * (1 - k) + hi * k) * (k ** 1.6)
    return x / (np.abs(x).max() + 1e-9) * 0.65

def ping(**_):
    """subtle glass tech highlight ping"""
    d = 0.55; t = tt(d)
    x = (np.sin(2 * np.pi * 880 * t) + 0.35 * np.sin(2 * np.pi * 1320 * t)) * env(len(t), 0.003, 7)
    return lp(x, 4200) * 0.55

def ping_hi(**_):
    d = 0.65; t = tt(d)
    x = (np.sin(2 * np.pi * 1046.5 * t) + 0.4 * np.sin(2 * np.pi * 1568 * t)) * env(len(t), 0.003, 6.5)
    return lp(x, 4600) * 0.55

def warn(**_):
    """subtle amber warning double-pulse"""
    t1 = tt(0.14); p1 = (np.sin(2 * np.pi * 523 * t1) + 0.25 * np.sin(2 * np.pi * 1046 * t1)) * env(len(t1), 0.004, 8)
    t2 = tt(0.18); p2 = (np.sin(2 * np.pi * 440 * t2) + 0.25 * np.sin(2 * np.pi * 880 * t2)) * env(len(t2), 0.004, 7)
    return lp(np.concatenate([p1, np.zeros(int(0.05 * SR)), p2]), 2600) * 0.55

def resolve(**_):
    """clean bright major-7 resolution chord for Approved badge"""
    d = 1.4; t = tt(d)
    notes = [523.25, 659.25, 783.99, 987.77]
    x = np.zeros(len(t))
    for i, f in enumerate(notes):
        st = int(i * 0.045 * SR)
        nt = tt(d - i * 0.045)
        seg = (np.sin(2 * np.pi * f * nt) + 0.2 * np.sin(4 * np.pi * f * nt)) * env(len(nt), 0.008, 4.2)
        x[st:st + len(seg)] += seg * 0.28
    return lp(x, 4400)


FX = dict(snap=snap, click=click, key=keytap, whoosh=whoosh, ping=ping, ping_hi=ping_hi, warn=warn, resolve=resolve)
LEVEL = dict(snap=-13, click=-14, key=-22, whoosh=-18, ping=-16, ping_hi=-16, warn=-15, resolve=-13)


# ---------- understated driving synth bed (~114 BPM) ----------
def music_synth():
    bpm = 114
    beat = 60.0 / bpm
    step = beat / 2.0  # 8th-note grid
    bar = beat * 4.0
    x = np.zeros(N)
    # Modern clean corporate/tech progression: Fmaj7 -> G6 -> Em7 -> Am7
    prog = [
        (87.31, [174.61, 220.00, 261.63, 329.63]),
        (98.00, [196.00, 246.94, 293.66, 329.63]),
        (82.41, [164.81, 196.00, 246.94, 293.66]),
        (110.00, [220.00, 261.63, 329.63, 392.00]),
    ]
    n_bars = int(np.ceil(DUR / bar)) + 1
    for b in range(n_bars):
        root, ch = prog[b % 4]
        st = int(b * bar * SR)
        if st >= N: break
        # Warm airy pad
        d_pad = min(int(bar * SR), N - st)
        tp = np.arange(d_pad) / SR
        ep = np.minimum(1.0, tp / 0.25) * np.minimum(1.0, (bar - tp) / 0.3)
        pad = sum(np.sin(2 * np.pi * f * tp) * 0.25 + np.sin(2 * np.pi * (f * 1.003) * tp) * 0.12 for f in ch[:3]) * ep
        x[st:st + d_pad] += lp(pad, 1400) * 0.18

        # Driving muffled kick on every beat
        for k in range(4):
            ks = st + int(k * beat * SR)
            if ks >= N: break
            kd = int(0.18 * SR)
            tk = tt(0.18)
            kf = 95 * np.exp(-tk * 26) + 46
            kick = np.sin(2 * np.pi * np.cumsum(kf) / SR) * env(kd, 0.002, 10) * 0.42
            n_k = min(kd, N - ks)
            x[ks:ks + n_k] += kick[:n_k]

        # Crisp muted synth bass pulse on 8th notes (ducked on beat downswing)
        for s in range(8):
            bs = st + int(s * step * SR)
            if bs >= N: break
            bd = int(step * 0.88 * SR)
            tb = np.arange(bd) / SR
            f_bass = root * (1.0 if s % 2 == 0 else 2.0)
            # Soft triangle-like bass
            wave = 0.7 * np.sin(2 * np.pi * f_bass * tb) + 0.25 * np.sin(4 * np.pi * f_bass * tb)
            g = 0.18 if s % 2 == 0 else 0.28
            seg = lp(wave * env(bd, 0.006, 7.5), 620) * g
            n_b = min(bd, N - bs)
            x[bs:bs + n_b] += seg[:n_b]

        # Subtle bright tech arp on 8th notes
        arp_idx = [0, 2, 1, 3, 2, 1, 3, 2]
        for s in range(8):
            as_ = st + int(s * step * SR)
            if as_ >= N: break
            ad = int(0.24 * SR)
            ta = tt(0.24)
            fa = ch[arp_idx[s]] * 2.0
            arp = (np.sin(2 * np.pi * fa * ta) + 0.28 * np.sin(4 * np.pi * fa * ta)) * env(ad, 0.003, 9.5) * 0.09
            n_a = min(ad, N - as_)
            x[as_:as_ + n_a] += arp[:n_a]

        # Soft brushed tick hat on off-beats
        for s in [1, 3, 5, 7]:
            hs = st + int(s * step * SR)
            if hs >= N: break
            hd = int(0.04 * SR)
            hat = bp(noise(0.04), 4000, 9000) * env(hd, 0.001, 24) * 0.055
            n_h = min(hd, N - hs)
            x[hs:hs + n_h] += hat[:n_h]

    x = lp(x, 4200)
    fade = np.ones(N)
    fi = int(0.45 * SR); fo = int(1.35 * SR)
    fade[:fi] = np.linspace(0, 1, fi)
    fade[-fo:] = np.linspace(1, 0, fo)
    return x / (np.abs(x).max() + 1e-9) * fade


def load_audio(f):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32).reshape(-1, 2).astype(np.float64)


mix = np.zeros((N, 2))
vf = P / 'data/narration.wav'
voice = None
if vf.exists():
    v = load_audio(vf)[:N]
    voice = np.zeros((N, 2))
    voice[:len(v)] = v
    rms = np.sqrt(np.mean(voice ** 2) + 1e-12)
    voice *= db(-18.5) / rms
    mix += voice

# Music bed ducked cleanly under voice
m = music_synth()
m = np.stack([m, m], 1) * db(-22.5 if voice is not None else -18)
if voice is not None:
    lev = np.abs(voice.mean(1))
    lev = signal.lfilter([1 - 0.9994], [1, -0.9994], lev)
    lev /= lev.max() + 1e-9
    m *= (1.0 - 0.52 * np.clip(lev * 3.2, 0, 1))[:, None]
mix += m

# SFX cues
for c in cj['cues']:
    fn = FX.get(c['type'])
    if not fn: continue
    x = fn(**({'d': c['dur']} if c.get('dur') else {}))
    x = x * db(LEVEL[c['type']]) * c.get('gain', 1.0) / (np.abs(x).max() + 1e-9) * 0.92
    i = int(c['t'] * SR)
    n = min(len(x), N - i)
    if n > 0 and i >= 0:
        pan = c.get('pan', 0.0)
        mix[i:i + n, 0] += x[:n] * (1 - max(0, pan))
        mix[i:i + n, 1] += x[:n] * (1 + min(0, pan))

# Master soft-clip to -1 dBFS
mix = np.tanh(mix * 1.18) / 1.18
mix *= db(-1) / (np.abs(mix).max() + 1e-9)
wavfile.write(P / 'data/mix.wav', SR, (mix * 32767).astype(np.int16))
print(f"data/mix.wav: {DUR:.2f} s · voice: {'yes' if voice is not None else 'no'} · music: synth 114 BPM · {len(cj['cues'])} cues")
