#!/usr/bin/env python3
"""Render the instrument samples in assets/samples from a General MIDI soundfont.

Only needed if you want to change the sounds; the results are committed.
Needs fluidsynth, ffmpeg and numpy, plus FluidR3_GM.sf2 (MIT licence, by Frank Wen):
    sudo apt install fluidsynth fluid-soundfont-gm ffmpeg python3-numpy
    python3 tools/build_samples.py

Each instrument becomes one .m4a "sprite". It starts with a click at CLICK_AT, so the
player can measure how much delay the AAC decoder added, followed by one slot per note.
"""
import json
import struct
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

SOUNDFONT = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'samples'
SR = 44100
CLICK_AT = 0.05
HEAD = 0.25      # seconds before the first slot
LEAD = 0.03      # silence at the start of a slot

# name: (GM program or None for drums, notes, seconds kept, sustained?, bitrate)
SETS = {
    'piano':   (0,  [24, 29, 34, 39, 44, 49, 54, 59, 64, 69, 74, 79, 84, 90, 96, 103], 3.6, False, '72k'),
    'guitar':  (24, [40, 46, 52, 58, 64, 70, 76, 82], 2.4, False, '56k'),
    'bass':    (33, [28, 33, 38, 43, 48, 55], 2.2, False, '48k'),
    'mallet':  (11, [53, 60, 67, 74, 81, 88], 2.4, False, '48k'),
    'organ':   (19, [36, 45, 54, 63, 72, 81, 90], 2.6, True, '56k'),
    'strings': (48, [31, 38, 45, 52, 59, 66, 73, 80, 87], 2.8, True, '56k'),
    'choir':   (52, [41, 48, 55, 62, 69, 76, 83], 2.8, True, '56k'),
    'brass':   (61, [38, 45, 52, 59, 66, 73, 80], 2.4, True, '56k'),
    'reed':    (71, [50, 57, 64, 71, 78, 85], 2.4, True, '48k'),
    'flute':   (73, [60, 67, 74, 81, 88, 95], 2.4, True, '48k'),
    'drums':   (None, [35, 36, 37, 38, 39, 42, 44, 45, 46, 48, 49, 50, 51, 54, 70], 1.1, False, '64k'),
}


def varlen(n):
    out = [n & 0x7F]
    while n > 0x7F:
        n >>= 7
        out.insert(0, (n & 0x7F) | 0x80)
    return bytes(out)


def render(program, notes, hold, gap):
    """Play every note once and return mono float audio plus the onset times."""
    ch = 9 if program is None else 0
    ppq, bpm = 1000, 60                       # 1 tick = 1 ms
    trk = b'\x00\xff\x51\x03' + struct.pack('>I', 60000000 // bpm)[1:]
    if program is not None:
        trk += b'\x00' + bytes([0xC0 | ch, program])
    trk += varlen(200) + bytes([0xB0 | ch, 7, 110])
    step = int((hold + gap) * 1000)
    for i, n in enumerate(notes):
        trk += varlen(0 if i == 0 else step - int(hold * 1000)) + bytes([0x90 | ch, n, 96])
        trk += varlen(int(hold * 1000)) + bytes([0x80 | ch, n, 0])
    trk += varlen(1500) + b'\xff\x2f\x00'
    smf = b'MThd' + struct.pack('>IHHH', 6, 0, 1, ppq) + b'MTrk' + struct.pack('>I', len(trk)) + trk
    with tempfile.TemporaryDirectory() as tmp:
        mid, wav = Path(tmp) / 'a.mid', Path(tmp) / 'a.wav'
        mid.write_bytes(smf)
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.8', '-r', str(SR), '-F', str(wav), SOUNDFONT, str(mid)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        with wave.open(str(wav)) as w:
            pcm = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float64) / 32768
    stereo = pcm.reshape(-1, 2)
    onsets = [0.2 + i * step / 1000 for i in range(len(notes))]
    return stereo, onsets


def to_mono(seg):
    """Average the channels unless that cancels energy; then keep the louder one."""
    mix = seg.mean(axis=1)
    louder = seg[:, np.argmax((seg ** 2).sum(axis=0))]
    return mix if (mix ** 2).sum() > 0.5 * (louder ** 2).sum() else louder


def find_onset(x, floor):
    idx = np.nonzero(np.abs(x) > floor)[0]
    return int(idx[0]) if len(idx) else 0


def make_loop(x, end_s):
    """Crossfade a loop into a sustained note. Returns audio and (start, end) in seconds."""
    le, win = int(end_s * SR), int(0.05 * SR)
    ref = x[le - win:le]
    best, best_c = None, -2
    for ls in range(int(0.9 * SR), int((end_s - 0.7) * SR), 7):
        seg = x[ls - win:ls]
        c = float(np.dot(seg, ref) / (np.linalg.norm(seg) * np.linalg.norm(ref) + 1e-9))
        if c > best_c:
            best, best_c = ls, c
    n = int(0.18 * SR)
    fade = np.linspace(0, 1, n)
    y = x.copy()
    y[le - n:le] = x[le - n:le] * np.cos(fade * np.pi / 2) ** 2 + x[best - n:best] * np.sin(fade * np.pi / 2) ** 2
    y[le:le + win] = x[best:best + win]
    return y, (best / SR, le / SR), best_c


def build(name):
    program, notes, keep, sustained, bitrate = SETS[name]
    hold = keep + 0.4
    stereo, onsets = render(program, notes, hold, 1.2 if program is not None else 0.4)
    slot = LEAD + keep + 0.08
    sprite = np.zeros(int((HEAD + slot * len(notes) + 0.1) * SR))
    c = int(CLICK_AT * SR)
    sprite[c:c + 24] = np.hanning(24) * 0.9
    loops, levels, quality = [], [], []
    for i, t in enumerate(onsets):
        a = int((t - 0.01) * SR)
        seg = to_mono(stereo[a:a + int((hold + 0.2) * SR)])
        seg = seg[max(0, find_onset(seg, np.abs(seg).max() * 0.01) - 20):]
        n = int(keep * SR)
        loop = None
        if sustained:
            seg, loop, q = make_loop(seg, keep - 0.06)
            quality.append(round(q, 3))
        seg = seg[:n].copy()
        seg = np.pad(seg, (0, n - len(seg)))
        f = int((0.03 if sustained else 0.25) * SR)
        seg[-f:] *= np.linspace(1, 0, f)
        # Even out the level between notes, the soundfont's own balance is kept to ~50 %.
        rms = np.sqrt((seg[:int(0.5 * SR)] ** 2).mean()) + 1e-9
        levels.append(rms)
        at = int((HEAD + i * slot + LEAD) * SR)
        sprite[at:at + n] = seg
        loops.append([round(v, 5) for v in loop] if loop else None)
    ref = float(np.median(levels))
    for i, rms in enumerate(levels):
        gain = (ref / rms) ** 0.5
        at = int((HEAD + i * slot) * SR)
        sprite[at:at + int(slot * SR)] *= gain
    body = sprite[int(HEAD * SR):]
    body *= 0.89 / np.abs(body).max()
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'a.wav'
        with wave.open(str(wav), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((np.clip(sprite, -1, 1) * 32767).astype('<i2').tobytes())
        dst = OUT / f'{name}.m4a'
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-ac', '1', '-ar', '32000', '-c:a', 'aac', '-b:a', bitrate,
                        '-movflags', '+faststart', '-map_metadata', '-1', '-fflags', '+bitexact', str(dst)], check=True)
    print(f'{name:8} {dst.stat().st_size / 1024:6.0f} KB  {len(notes)} notes' + (f'  loop match {min(quality)}' if quality else ''))
    entry = {'notes': notes, 'slot': round(slot, 5), 'keep': keep}
    if any(loops):
        entry['loops'] = loops
    return name, entry


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    names = sys.argv[1:] or list(SETS)
    index_file = OUT / 'index.json'
    index = json.loads(index_file.read_text()) if index_file.exists() else {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for name, entry in pool.map(build, names):
            index[name] = entry
    index['_'] = {'click': CLICK_AT, 'head': HEAD, 'lead': LEAD}
    index_file.write_text(json.dumps(index, separators=(',', ':')) + '\n')
    total = sum(f.stat().st_size for f in OUT.glob('*.m4a'))
    print(f'total    {total / 1024:6.0f} KB')


if __name__ == '__main__':
    main()
