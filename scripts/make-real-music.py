#!/usr/bin/env python3
"""Arrange original game music from real recorded instruments and real human chant.

Instrument samples: VSCO 2 Community Edition, CC0.
Choir: public-domain Gregorian chant recordings by Membeth on Wikimedia Commons.
Nothing here is taken from Ryan's reference videos.
"""
from __future__ import annotations

import math
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "audio" / "music"
VSCO = Path("/tmp/nvc-samples/vsco")
CHOIR = Path("/tmp/nvc-samples/choir")
SR = 44100
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def midi_of(name: str) -> int | None:
    m = re.search(r"([A-G]#?)(-?\d)", name)
    if not m:
        return None
    return 12 * (int(m.group(2)) + 1) + NOTE[m.group(1)]


def read_audio(path: Path) -> np.ndarray:
    raw = Path("/tmp/nvc-samples/decoded") 
    raw.mkdir(exist_ok=True)
    wav = raw / (path.stem + ".wav")
    if path.suffix.lower() != ".wav" or True:
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), str(wav)],
            check=True,
        )
        path = wav
    with wave.open(str(path), "r") as w:
        frames = w.readframes(w.getnframes())
        data = np.frombuffer(frames, dtype=np.int16).astype(np.float64) / 32768.0
    return data


def pitch_shift(buf: np.ndarray, semitones: float) -> np.ndarray:
    if abs(semitones) < 0.01:
        return buf
    ratio = 2 ** (semitones / 12)
    n = max(1, int(len(buf) / ratio))
    x = np.linspace(0, len(buf) - 1, n)
    return np.interp(x, np.arange(len(buf)), buf)


def fade(buf: np.ndarray, ms=18) -> np.ndarray:
    n = min(len(buf) // 3, int(SR * ms / 1000))
    if n <= 1:
        return buf
    out = buf.copy()
    ramp = np.linspace(0, 1, n)
    out[:n] *= ramp
    out[-n:] *= ramp[::-1]
    return out


class Bank:
    def __init__(self, folder: Path, pattern: str):
        self.notes: dict[int, np.ndarray] = {}
        for path in sorted(folder.glob(pattern)):
            midi = midi_of(path.name)
            if midi is None or midi in self.notes:
                continue
            self.notes[midi] = read_audio(path)
        if not self.notes:
            raise SystemExit(f"no samples in {folder} / {pattern}")

    def render(self, midi: int, dur: float, vel=0.8) -> np.ndarray:
        nearest = min(self.notes, key=lambda n: abs(n - midi))
        sample = pitch_shift(self.notes[nearest], midi - nearest)
        need = int(dur * SR)
        if len(sample) < need:
            # loop the steady middle of a real sustained note
            start = min(len(sample) // 3, max(0, len(sample) - 2))
            end = max(start + 1, int(len(sample) * 0.82))
            loop = sample[start:end]
            if len(loop) < 8:
                loop = sample
            reps = int(math.ceil((need - len(sample)) / max(1, len(loop)))) + 1
            sample = np.concatenate([sample, np.tile(loop, reps)])
        return fade(sample[:need] * vel, 24)


def hit(path: Path, vel=1.0) -> np.ndarray:
    return fade(read_audio(path) * vel, 4)


def add(buf: np.ndarray, start: float, wave_: np.ndarray) -> None:
    i0 = int(start * SR)
    if i0 >= len(buf):
        return
    i1 = min(len(buf), i0 + len(wave_))
    buf[i0:i1] += wave_[: i1 - i0]


def choir_bed(path: Path, seconds: float, semitones=0.0, vel=0.55) -> np.ndarray:
    voice = pitch_shift(read_audio(path), semitones)
    need = int(seconds * SR)
    if len(voice) < need:
        reps = int(math.ceil(need / len(voice)))
        voice = np.tile(voice, reps)
    # start a little in so the first breath is already singing
    start = min(len(voice) // 8, max(0, len(voice) - need))
    bed = voice[start:start + need]
    if len(bed) < need:
        bed = np.pad(bed, (0, need - len(bed)))
    return fade(bed * vel, 80)


def normalize(buf: np.ndarray, peak=0.89) -> np.ndarray:
    fade_n = int(0.04 * SR)
    ramp = np.linspace(0, 1, fade_n)
    buf = buf.copy()
    buf[:fade_n] *= ramp
    buf[-fade_n:] *= ramp[::-1]
    m = np.max(np.abs(buf)) or 1.0
    return np.clip(buf / m * peak, -1, 1)


def write_mp3(name: str, buf: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wav = OUT / f"{name}.wav"
    pcm = (normalize(buf) * 32767).astype(np.int16)
    with wave.open(str(wav), "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    mp3 = OUT / f"{name}.mp3"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "160k", str(mp3)],
        check=True,
    )
    wav.unlink(missing_ok=True)
    print(name, mp3.stat().st_size)


def load_banks():
    return {
        "horn": Bank(VSCO / "Brass/F Horn/sus", "MOHorn_sus_*_v2_1.wav"),
        "horn_stac": Bank(VSCO / "Brass/F Horn/stac", "*.wav"),
        "trombone": Bank(VSCO / "Brass/Tenor Trombone/sus", "tenortbn_sus_*_v2_1.wav"),
        "tuba": Bank(VSCO / "Brass/Tuba/sus", "Tuba3_sus_*_v2_rr1_Mid.wav"),
        "cello": Bank(VSCO / "Strings/Cello Section/susvib", "susvib_*_v3_1.wav"),
        "violin": Bank(VSCO / "Strings/Violin Section/susVib", "VlnEns_susVib_*_v2.wav"),
        "bdrum": [
            hit(VSCO / "Percussion/BDrumNewhit_v4_rr1_Sum.wav"),
            hit(VSCO / "Percussion/BDrumNewhit_v5_rr1_Sum.wav"),
            hit(VSCO / "Percussion/BDrumNewhit_v4_rr2_Sum.wav"),
        ],
        "snare": [
            hit(VSCO / "Percussion/Snare2-HitSN_v5_rr1_Sum.wav"),
            hit(VSCO / "Percussion/Snare2-HitSN_v5_rr2_Sum.wav"),
        ],
        "timp": [
            hit(VSCO / "Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum.wav"),
            hit(VSCO / "Percussion/Timpani/Timpani3_Hit_v3_rr1_Sum.wav"),
        ],
    }


def viking_village(b) -> np.ndarray:
    bpm, bars = 72, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "johannes-hymnus.ogg", seconds, 0, 0.62))
    add(buf, 0, choir_bed(CHOIR / "Veni.creator.spiritus.ogg", seconds, -2, 0.28))
    for bar in range(bars):
        t0 = bar * 4 * beat
        add(buf, t0, b["bdrum"][bar % 3] * 0.7)
        add(buf, t0 + 2 * beat, b["timp"][0] * 0.35)
        add(buf, t0, b["cello"].render(38, beat * 3.6, 0.34))
        add(buf, t0, b["horn"].render(50 + (0 if bar % 2 == 0 else 3), beat * 2.4, 0.28))
        if bar % 2 == 0:
            add(buf, t0 + beat, b["violin"].render(62, beat * 2.2, 0.16))
    return buf


def viking_march(b) -> np.ndarray:
    bpm, bars = 96, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "Ostersequenz.ogg", seconds, 0, 0.5))
    line = [50, 50, 53, 57, 55, 53, 50, 48]
    for i in range(bars * 4):
        t = i * beat
        add(buf, t, b["bdrum"][i % 3] * (0.95 if i % 4 == 0 else 0.62))
        if i % 2 == 1:
            add(buf, t, b["snare"][i % 2] * 0.38)
        add(buf, t, b["cello"].render(38 + (0 if i % 4 < 2 else 3), beat * 0.95, 0.28))
        if i % 2 == 0:
            add(buf, t, b["horn"].render(line[i % 8], beat * 1.3, 0.34))
    return buf


def viking_battle(b) -> np.ndarray:
    bpm, bars = 118, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "Puer.natus.est.ogg", seconds, 1, 0.48))
    add(buf, 0, choir_bed(CHOIR / "Rorate.ogg", seconds, 0, 0.32))
    ost = [50, 50, 53, 57, 58, 57, 53, 50]
    for i in range(bars * 4):
        t = i * beat
        add(buf, t, b["bdrum"][i % 3] * 1.0)
        add(buf, t + beat * 0.5, b["timp"][i % 2] * 0.42)
        if i % 2 == 1:
            add(buf, t, b["snare"][i % 2] * 0.5)
        add(buf, t, b["cello"].render(36, beat * 0.9, 0.3))
        add(buf, t, b["horn"].render(ost[i % 8], beat * 0.85, 0.36))
        if i % 4 == 0:
            add(buf, t, b["violin"].render(ost[i % 8] + 12, beat * 1.6, 0.18))
            add(buf, t, b["horn"].render(ost[i % 8] + 7, beat * 1.2, 0.22))
    return buf


def grog_village(b) -> np.ndarray:
    bpm, bars = 64, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "Ecce.lignum.Crucis.ogg", seconds, -3, 0.55))
    for bar in range(bars):
        t0 = bar * 4 * beat
        add(buf, t0, b["bdrum"][0] * 0.85)
        add(buf, t0 + 2 * beat, b["timp"][1] * 0.45)
        add(buf, t0, b["tuba"].render(29, beat * 3.5, 0.4))
        add(buf, t0 + beat, b["trombone"].render(36, beat * 2.2, 0.28))
    return buf


def grog_march(b) -> np.ndarray:
    bpm, bars = 88, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "Dies.irae.ogg", seconds, -2, 0.5))
    line = [31, 32, 31, 36, 31, 32, 37, 36]
    for i in range(bars * 4):
        t = i * beat
        add(buf, t, b["bdrum"][i % 3] * (1.0 if i % 2 == 0 else 0.7))
        add(buf, t + beat * 0.5, b["snare"][i % 2] * 0.28)
        add(buf, t, b["tuba"].render(line[i % 8], beat * 0.95, 0.42))
        if i % 4 == 0:
            add(buf, t, b["trombone"].render(line[i % 8] + 7, beat * 1.6, 0.32))
    return buf


def grog_battle(b) -> np.ndarray:
    """Heavy Grog army marching to war: real drums, low brass, real chant."""
    bpm, bars = 104, 8
    beat = 60 / bpm
    seconds = bars * 4 * beat
    buf = np.zeros(int(seconds * SR))
    add(buf, 0, choir_bed(CHOIR / "Dies.irae.ogg", seconds, -4, 0.58))
    add(buf, 0, choir_bed(CHOIR / "Ecce.lignum.Crucis.ogg", seconds, -5, 0.3))
    march = [29, 29, 31, 29, 34, 32, 31, 29]
    for i in range(bars * 4):
        t = i * beat
        add(buf, t, b["bdrum"][i % 3] * 1.05)
        add(buf, t + beat * 0.5, b["bdrum"][(i + 1) % 3] * 0.45)
        if i % 2 == 1:
            add(buf, t, b["snare"][i % 2] * 0.42)
        if i % 4 == 0:
            add(buf, t, b["timp"][0] * 0.7)
        add(buf, t, b["tuba"].render(march[i % 8], beat * 0.92, 0.48))
        add(buf, t, b["trombone"].render(march[i % 8] + 12, beat * 0.8, 0.3))
        if i % 4 == 0:
            add(buf, t, b["horn"].render(march[i % 8] + 19, beat * 1.5, 0.26))
            add(buf, t, b["cello"].render(march[i % 8] + 7, beat * 1.8, 0.22))
    return buf


def sting(b, grog: bool, win: bool) -> np.ndarray:
    beat = 60 / (80 if grog else 100)
    seconds = 7.2
    buf = np.zeros(int(seconds * SR))
    chant = CHOIR / ("Dies.irae.ogg" if grog else "Veni.creator.spiritus.ogg")
    add(buf, 0, choir_bed(chant, seconds, -3 if grog else 0, 0.45))
    steps = [0, 3, 7, 12] if win else [12, 7, 3, 0]
    root = 31 if grog else 50
    for i, step in enumerate(steps):
        t = i * beat
        add(buf, t, b["bdrum"][i % 3] * 0.7)
        if grog:
            add(buf, t, b["tuba"].render(root + step, beat * 1.3, 0.45))
            add(buf, t, b["trombone"].render(root + 12 + step, beat * 1.1, 0.3))
        else:
            add(buf, t, b["horn"].render(root + step, beat * 1.3, 0.4))
            add(buf, t, b["cello"].render(root - 12 + step, beat * 1.2, 0.28))
    return buf


def main() -> None:
    banks = load_banks()
    pieces = {
        "village": viking_village(banks),
        "march": viking_march(banks),
        "battle": viking_battle(banks),
        "village-grog": grog_village(banks),
        "march-grog": grog_march(banks),
        "battle-grog": grog_battle(banks),
        "victory-sting": sting(banks, False, True),
        "defeat-sting": sting(banks, False, False),
        "victory-sting-grog": sting(banks, True, True),
        "defeat-sting-grog": sting(banks, True, False),
    }
    for name, buf in pieces.items():
        write_mp3(name, buf)


if __name__ == "__main__":
    main()
