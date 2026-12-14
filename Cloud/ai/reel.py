"""python reel.py reel.json out.mp4 : script -> Kokoro voiceover + 3D motion reel."""
import json, math, os, random, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
from kokoro_onnx import Kokoro

W, H, FPS, SR = 1080, 1920, 30, 24000
cfg = json.load(open(sys.argv[1], encoding="utf-8"))
out = sys.argv[2]
PAL = {"ember": ("#0B0708", "#FF5A1F", "#FFC53D"), "neon": ("#05060F", "#00E5FF", "#FF2BD6"),
       "gold": ("#080706", "#D9A441", "#FFF0C2"), "mono": ("#08080A", "#F4F1EA", "#8D8A84"),
       "ocean": ("#04101A", "#2F80FF", "#3DF2C0"), "violet": ("#0C0616", "#8B5CF6", "#F472B6")}
p = cfg.get("palette", "ember")
p = PAL[p] if isinstance(p, str) else p
BG, A, B = [tuple(int(c[i:i+2], 16) for i in (1, 3, 5)) for c in p]
TXT = (248, 246, 240)
HOOK = cfg.get("hook", "slam")
M = os.environ.get("MODELS", "models")
tts = Kokoro(f"{M}/kokoro-v1.0.onnx", f"{M}/voices-v1.0.bin")
FP = next(f for f in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                      "C:/Windows/Fonts/arialbd.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf") if os.path.exists(f))
rnd = random.Random(cfg.get("seed", 7))

# ---------- voice ----------
voice = cfg.get("voice", "hm_omega")
lang = "hi" if voice[0] == "h" else "en-us"
lines, clips, starts, t = cfg["lines"], [], [], 0.25
for l in lines:
    a, sr = tts.create(l.get("say") or l["t"].replace("*", ""), voice=voice, speed=cfg.get("speed", 1.08), lang=lang)
    assert sr == SR
    loud = np.where(np.abs(a) > .01)[0]
    a = a[loud[0]:loud[-1] + 1] if len(loud) else a
    clips.append(a); starts.append(t); t += len(a)/SR + .22
TOTAL = t + .5

# ---------- 3D objects: one per line, chosen from what the line says ----------
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shapes
PICK, prev = [], None
for k, l in enumerate(lines):
    want = (l.get("shape") or "auto").lower()
    prev = want if want in shapes.SHAPES else shapes.pick_shape(l["t"].replace("*", "") + " " + (l.get("say") or ""), prev, k)
    PICK.append(prev)
print("shapes:", ", ".join(PICK))

# ---------- stage ----------
def mix(a, b, k): return tuple(int(x + (y-x)*k) for x, y in zip(a, b))
def glow(color, r):
    m = Image.radial_gradient("L").point(lambda v: max(0, 255 - int(v*1.6))).resize((r*2, r*2))
    return Image.new("RGB", (r*2, r*2), color), m
G1, G2 = glow(mix(BG, A, .45), 800), glow(mix(BG, B, .3), 650)
yy, xx = np.mgrid[0:H, 0:W]
vg = np.clip(1.15 - (((xx-W/2)/W)**2 + ((yy-H/2)/H)**2)*1.7, .25, 1)
VIG = Image.fromarray((vg*255).astype(np.uint8)).convert("RGB")
ng = np.random.default_rng(1)
GRAIN = [Image.fromarray(ng.integers(4, 10, (H//2, W//2), dtype=np.uint8)).resize((W, H)).convert("RGB") for _ in range(5)]
DUST = [(rnd.random()*W, rnd.random()*H, rnd.uniform(1, 5), rnd.uniform(20, 120)) for _ in range(90)]

def stage(t):
    img = Image.new("RGB", (W, H), BG)
    img.paste(G1[0], (int(-260 + 160*math.sin(t*.5)), -150), G1[1])
    img.paste(G2[0], (int(160 - 140*math.sin(t*.4)), 700), G2[1])
    d = ImageDraw.Draw(img)
    hz = 1080
    for k in range(14):
        u = ((k + t*1.4) % 14)/14
        y = hz + u*u*(H-hz)
        d.line((0, y, W, y), fill=mix(BG, A, .06 + .3*u), width=2)
    for i in range(-9, 10):
        d.line((W/2 + i*28, hz, W/2 + i*330, H), fill=mix(BG, A, .14), width=2)
    for x, y, r, sp in DUST:
        yy_ = (y - t*sp) % H
        d.ellipse((x-r, yy_-r, x+r, yy_+r), fill=mix(BG, TXT, r/11))
    return img

# ---------- captions ----------
def caption(img, i, lt, dur):
    words = lines[i]["t"].split()
    clean = [w.strip("*.,?!…") for w in words]
    size = 128 if i == 0 else 92
    while True:
        fn = ImageFont.truetype(FP, size); rows = [[]]
        for k, w in enumerate(words):
            test = " ".join(words[j].replace("*", "") for j in rows[-1] + [k])
            if rows[-1] and fn.getlength(test) > 880: rows.append([k])
            else: rows[-1].append(k)
        if size <= 48 or (len(rows) <= 3 and max(fn.getlength(words[k].replace("*", "")) for k in range(len(words))) <= 880): break
        size -= 6
    wt = np.cumsum([len(c) + 2 for c in clean])
    now = int(np.searchsorted(wt, min(lt/dur, .999)*wt[-1], side="right"))
    d = ImageDraw.Draw(img, "RGBA")
    lh = int(size*1.3); y = 1350 - lh*len(rows)//2
    for row in rows:
        ws = [words[k].replace("*", "") for k in row]
        x = (W - fn.getlength(" ".join(ws)))/2
        for k, w in zip(row, ws):
            a = max(0, min(1, (lt - (k*.04))/.14))
            off = (1-a)**3*70
            wd = fn.getlength(w)
            col = B if words[k].startswith("*") else TXT
            if k == now and lt < dur and a > .5:
                d.rounded_rectangle((x-14, y+off-6, x+wd+14, y+off+size*1.18), 18, fill=A + (255,))
                col = BG
            if a > 0:
                d.text((x, y+off), w, font=fn, fill=col + (int(255*a),),
                       stroke_width=0 if k == now and lt < dur else 5, stroke_fill=BG + (int(230*a),))
            x += wd + fn.getlength(" ")
        y += lh

def split(img, px):
    r, g, b = img.split()
    return Image.merge("RGB", (ImageChops.offset(r, px, 0), g, ImageChops.offset(b, -px, 0)))

def slices(img, amp, seed):
    r = random.Random(seed); src = img.copy()
    for _ in range(14):
        y = r.randrange(H-140); h = r.randrange(20, 140)
        img.paste(ImageChops.offset(src.crop((0, y, W, y+h)), r.randint(-amp, amp), 0), (0, y))
    return split(img, amp//5)

def frame(n):
    t = n/FPS
    i = max([0] + [j for j, s in enumerate(starts) if s <= t + .08])
    lt = max(0, t - starts[i] + .08)
    dur = len(clips[i])/SR
    img = stage(t)
    o = shapes.render(PICK[i], t, lt, A, B)
    if i == 0 and HOOK == "zoom":
        z = 1 + 3*max(0, 1-lt/.7)**3
        o = o.resize((int(960*z),)*2)
    ox, oy = (W - o.width)//2, int(650 - o.height/2 + 18*math.sin(t*2))
    img.paste(o, (ox, oy), o)
    d = ImageDraw.Draw(img)
    k = lt/.55
    if k < 1:
        r = 60 + k*1000
        d.ellipse((540-r, 650-r, 540+r, 650+r), outline=mix(A, BG, k), width=max(1, int((22 if i == 0 else 8)*(1-k))))
    if i == 0 and lt < 1:
        r_ = random.Random(3)
        for _ in range(70):
            an = r_.random()*6.283; r0 = 150 + lt*r_.uniform(900, 1900); r1 = r0 + 330*(1-lt)
            d.line((540+math.cos(an)*r0, 650+math.sin(an)*r0, 540+math.cos(an)*r1, 650+math.sin(an)*r1),
                   fill=r_.choice((A, B, TXT)), width=r_.randint(2, 6))
    small = img.resize((W//8, H//8)).point(lambda v: max(0, v-120)*2).filter(ImageFilter.GaussianBlur(4))
    img = ImageChops.screen(img, small.resize((W, H), Image.BILINEAR))
    img = ImageChops.multiply(img, VIG)
    caption(img, i, lt, dur)
    ImageDraw.Draw(img).rounded_rectangle((90, 1640, 90 + max(12, 900*t/TOTAL), 1650), 5, fill=A)
    if i and lt < .14: img = slices(img, int(90*(1-lt/.14)) + 5, n)
    if i == 0 and lt < .5:
        s = 1 - lt/.5
        if HOOK == "glitch": img = slices(img, int(160*s) + 5, n//2)
        else: img = split(ImageChops.offset(img, int(34*s*math.sin(n*4)), int(34*s*math.cos(n*3))), int(18*s))
    if n < 3: img = Image.blend(img, Image.new("RGB", (W, H), TXT), (.75, .4, .15)[n])
    return ImageChops.add(img, GRAIN[n % 5], 1, -7)

# ---------- sound ----------
def soundtrack(path):
    n = int(TOTAL*SR); vo = np.zeros(n); fx = np.zeros(n)
    def add(buf, at, sig):
        o = max(0, int(at*SR)); m = min(len(sig), n-o)
        if m > 0: buf[o:o+m] += sig[:m]
    def hit(vol):
        s = np.arange(int(.6*SR))/SR
        return vol*np.sin(2*np.pi*(46*s + 7*(1-np.exp(-s*20))))*(1-s/.6)**3
    noise = np.random.default_rng(5)
    def whoosh(d, vol):
        x = noise.uniform(-1, 1, int(d*SR)); x = np.convolve(x, np.ones(6)/6, "same")
        return vol*x*np.linspace(0, 1, len(x))**3
    for i, (a, s) in enumerate(zip(clips, starts)):
        add(vo, s, a); add(fx, s-.08, hit(.55 if i == 0 else .28))
        if i: add(fx, s-.36, whoosh(.3, .2))
    s = np.arange(n)/SR
    beat = (s % .5)
    music = .035*(np.sin(2*np.pi*55*s) + .5*np.sin(2*np.pi*82.4*s) + .3*np.sin(2*np.pi*110*s)) + .09*np.sin(2*np.pi*50*beat)*np.exp(-beat*18)
    env = np.convolve(np.abs(vo), np.ones(2400)/2400, "same")
    mixd = vo + fx + music*(1 - .6*np.clip(env*12, 0, 1))
    sf.write(path, mixd/max(1, np.abs(mixd).max()), SR)

wav = os.path.join(tempfile.mkdtemp(), "a.wav"); soundtrack(wav)
pr = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
    "-r", str(FPS), "-i", "-", "-i", wav, "-af", "loudnorm=I=-14:TP=-1.5", "-ar", "48000", "-c:v", "libx264",
    "-preset", "medium", "-crf", "20", "-maxrate", "8M", "-bufsize", "16M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
for n in range(int(TOTAL*FPS)):
    pr.stdin.write(frame(n).tobytes())
pr.stdin.close()
if pr.wait(): sys.exit("ffmpeg failed")
print(f"OK {out} {TOTAL:.1f}s")
