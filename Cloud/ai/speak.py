"""python ai/speak.py ai/say.json out.wav : SilencoreX voice with the studio's [pause] and emotion tags."""
import json, os, re, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

EMO = {"normal": (1, 1, 1), "happy": (1.04, 1.03, .95), "excited": (1.08, 1.07, .85), "calm": (.95, .94, 1.1),
       "sad": (.92, .9, 1.15), "serious": (.95, 1, 1.1), "angry": (1.05, 1.1, .9)}  # speed, volume, pause
TAG = re.compile(r"(\[\s*/?\s*(?:pause|normal|happy|excited|calm|sad|serious|angry)(?:\s+[\d.]+\s*(?:ms|s)?)?\s*\])", re.I)

cfg = json.load(open(sys.argv[1], encoding="utf-8"))
M = os.environ.get("MODELS", "models")
tts = Kokoro(f"{M}/kokoro-v1.0.onnx", f"{M}/voices-v1.0.bin")
voice = cfg.get("voice", "hm_omega")
lang = {"h": "hi", "b": "en-gb"}.get(voice[0], "en-us")
base = cfg.get("emotion", "normal")
emo, sr, parts, marks = base, 24000, [], []
def silence(s): parts.append(np.zeros(int(s*sr), np.float32))

for chunk in TAG.split(cfg["text"]):
    if TAG.fullmatch(chunk):
        m = re.match(r"\[\s*(/?)\s*(\w+)\s*([\d.]*)\s*(ms|s)?", chunk, re.I)
        name = m[2].lower()
        if name == "pause":
            v = float(m[3]) if m[3] else .8
            silence(min(8, max(.05, v/1000 if (m[4] or "").lower() == "ms" else v)))
        else:
            emo = base if m[1] and name != "normal" else name
        continue
    for para in re.split(r"\n\s*\n", chunk):
        for s in re.split(r"(?<=[.!?।…])\s+|\n", para):
            if not re.search(r"\w", s): continue
            sp, vol, gap = EMO[emo]
            a, sr = tts.create(s.strip(), voice=voice, speed=max(.5, min(2, cfg.get("speed", 1)*sp)), lang=lang)
            at = sum(len(x) for x in parts)/sr
            parts.append(a*vol); marks.append({"text": s.strip(), "start": round(at, 3), "end": round(at + len(a)/sr, 3), "emo": emo})
            silence(.25*gap)

if not parts: sys.exit("No text to speak")
a = np.concatenate(parts)
sf.write(sys.argv[2], a/max(1, np.abs(a).max()), sr)
json.dump(marks, open(os.path.splitext(sys.argv[2])[0] + ".json", "w", encoding="utf-8"), ensure_ascii=False)
print(f"OK {sys.argv[2]} {len(a)/sr:.1f}s")
