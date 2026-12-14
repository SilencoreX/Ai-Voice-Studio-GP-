"""SilencoreX 3D shapes: meshes, choosing a shape from the meaning of a line, and the software renderer.
Used by reel.py. Pure numpy and Pillow, so it also runs without the voice model."""
import math, re
import numpy as np
from PIL import Image, ImageDraw

# ---------- mesh helpers ----------
def grid_faces(n, m):
    return [(i*m+j, ((i+1) % n)*m+j, ((i+1) % n)*m+(j+1) % m, i*m+(j+1) % m) for i in range(n) for j in range(m)]

def tube(path, r, n=110, m=14):
    v = []
    for i in range(n):
        u = 2*math.pi*i/n
        c = np.array(path(u)); d = np.array(path(u+.01)) - c; d /= np.linalg.norm(d)
        s = np.cross(d, (0, 0, 1.0001)); s /= np.linalg.norm(s); q = np.cross(d, s)
        v += [c + r*(math.cos(k)*s + math.sin(k)*q) for k in np.linspace(0, 2*math.pi, m, endpoint=False)]
    return np.array(v), grid_faces(n, m)

def merge(parts):
    V, F, o = [], [], 0
    for v, f in parts:
        V.append(np.asarray(v, float)); F += [tuple(i+o for i in x) for x in f]; o += len(v)
    return np.vstack(V), F

def cube(c, s):
    s = np.broadcast_to(np.asarray(s, float), (3,))
    v = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)*s + c
    return v, [(0,1,3,2), (4,6,7,5), (0,4,5,1), (2,3,7,6), (0,2,6,4), (1,5,7,3)]

def move(mesh, c=(0, 0, 0), ry=0.0, rz=0.0):
    v, f = mesh; v = np.asarray(v, float)
    if rz: cz, sz = math.cos(rz), math.sin(rz); v = v @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]).T
    if ry: cy, sy = math.cos(ry), math.sin(ry); v = v @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]).T
    return v + np.asarray(c, float), f

def triangulate(poly):
    """Ear clipping for a simple polygon (handles non-convex shapes such as a bolt or a heart)."""
    n = len(poly); area = sum(poly[i][0]*poly[(i+1) % n][1] - poly[(i+1) % n][0]*poly[i][1] for i in range(n))
    idx = list(range(n)) if area > 0 else list(range(n))[::-1]; out = []
    def inside(p, a, b, c):
        d = lambda p1, p2, p3: (p1[0]-p3[0])*(p2[1]-p3[1]) - (p2[0]-p3[0])*(p1[1]-p3[1])
        d1, d2, d3 = d(p, a, b), d(p, b, c), d(p, c, a)
        return not ((d1 < 0 or d2 < 0 or d3 < 0) and (d1 > 0 or d2 > 0 or d3 > 0))
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1; clipped = False
        for k in range(len(idx)):
            a, b, c = idx[k-1], idx[k], idx[(k+1) % len(idx)]
            A, B, C = poly[a], poly[b], poly[c]
            if (B[0]-A[0])*(C[1]-A[1]) - (B[1]-A[1])*(C[0]-A[0]) <= 1e-9: continue
            if any(inside(poly[j], A, B, C) for j in idx if j not in (a, b, c)): continue
            out.append((a, b, c)); idx.pop(k); clipped = True; break
        if not clipped: break
    if len(idx) == 3: out.append(tuple(idx))
    return out

def extrude(poly, depth):
    poly = [tuple(p) for p in poly]; n = len(poly)
    v = [(x, y, depth/2) for x, y in poly] + [(x, y, -depth/2) for x, y in poly]
    f = [(i, (i+1) % n, (i+1) % n + n, i + n) for i in range(n)]
    tri = triangulate(poly); f += tri + [(a+n, b+n, c+n) for a, b, c in tri]
    return np.array(v, float), f

def lathe(profile, n=36):
    """Surface of revolution around the y axis from (radius, y) points."""
    v = [(r*math.cos(2*math.pi*j/n), y, r*math.sin(2*math.pi*j/n)) for r, y in profile for j in range(n)]
    f = [(i*n+j, i*n+(j+1) % n, (i+1)*n+(j+1) % n, (i+1)*n+j) for i in range(len(profile)-1) for j in range(n)]
    return np.array(v, float), f

def rrect(w, h, r, k=6):
    pts = []
    for cx, cy, a0 in ((w-r, h-r, 0), (-w+r, h-r, 90), (-w+r, -h+r, 180), (w-r, -h+r, 270)):
        pts += [(cx + r*math.cos(math.radians(a0 + 90*i/k)), cy + r*math.sin(math.radians(a0 + 90*i/k))) for i in range(k+1)]
    return pts

def fit(mesh, r=1.7, flip=True):
    v, f = mesh; v = np.asarray(v, float) - (v.max(0) + v.min(0))/2*np.array([1, 1, 1])
    v = v/np.abs(np.linalg.norm(v, axis=1)).max()*r
    if flip: v[:, 1] *= -1
    return v, f

# ---------- shapes ----------
def crystal():
    g = (1+5**.5)/2
    v = [np.array(x, float) for x in [(-1,g,0),(1,g,0),(-1,-g,0),(1,-g,0),(0,-1,g),(0,1,g),(0,-1,-g),(0,1,-g),(g,0,-1),(g,0,1),(-g,0,-1),(-g,0,1)]]
    v = [x/np.linalg.norm(x) for x in v]
    f = [(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
    F = []
    for a, b, c in f:
        k = len(v); n = v[a]+v[b]+v[c]; v.append(n/np.linalg.norm(n)*1.55)
        F += [(a, b, k), (b, c, k), (c, a, k)]
    return np.array(v), F

def coin_stack():
    parts = []
    for i, (y, dx) in enumerate(((-.62, .12), (-.2, -.1), (.22, .08))):
        parts.append(move(lathe([(.001, 0), (1.1, 0), (1.1, .3), (.9, .3), (.001, .3)], 40), (dx, y, 0)))
    parts.append(move(lathe([(.001, 0), (.78, 0), (.78, .05), (.001, .05)], 40), (.08, .52, 0)))
    return fit(merge(parts), 1.75)

def phone():
    body = extrude(rrect(.9, 1.6, .28), .22); notch = extrude(rrect(.2, .05, .04, 3), .28)
    notch = move(notch, (0, 1.38, 0)); bar = move(extrude(rrect(.28, .04, .03, 3), .26), (0, -1.38, 0))
    return fit(merge([body, notch, bar]), 1.75)

def globe():
    ring = lambda tilt: tube(lambda u: (1.75*math.cos(u), 1.75*math.sin(u)*math.sin(tilt), 1.75*math.sin(u)*math.cos(tilt)), .07, 90, 8)
    sph = lathe([(.001*math.sin(a)+1.2*math.sin(a), -1.2*math.cos(a)) for a in np.linspace(.0001, math.pi-.0001, 15)], 28)
    return fit(merge([sph, ring(.45), ring(-.5)]), 1.75, flip=False)

def bolt():
    return fit(extrude([(.35, 1.6), (-.8, -.1), (-.08, -.1), (-.45, -1.6), (.85, .3), (.12, .3)], .55), 1.75)

def shield():
    outer = [(-1, 1.1), (0, 1.45), (1, 1.1), (1, .1), (.85, -.6), (0, -1.55), (-.85, -.6), (-1, .1)]
    inner = [(x*.6, y*.6 - .02) for x, y in outer]
    return fit(merge([extrude(outer, .5), extrude(inner, .66)]), 1.75)

def heart():
    pts = [(16*math.sin(a)**3/11, (13*math.cos(a) - 5*math.cos(2*a) - 2*math.cos(3*a) - math.cos(4*a))/11) for a in np.linspace(0, 2*math.pi, 64, endpoint=False)]
    return fit(extrude(pts, .6), 1.75)

def bars():
    hs = (.6, 1.0, .8, 1.4, 1.95); parts = [cube((0, -1.05, 0), (1.55, .08, .6))]
    for i, h in enumerate(hs): parts.append(cube((-1.2 + i*.6, -1.0 + h, 0), (.22, h, .3)))
    return fit(merge(parts), 1.8)

def rocket():
    body = lathe([(.001, -1.0), (.5, -1.0), (.5, .7), (.42, .9), (.001, 1.9)], 30)
    fin = extrude([(0, 0), (.7, -.7), (.7, -1.15), (0, -.6)], .08)
    fins = [move(fin, (.4*math.cos(a), -.05, -.4*math.sin(a)), ry=a) for a in (0, 2.094, 4.189)]
    win = move(lathe([(.001, 0), (.2, 0), (.2, .06), (.001, .06)], 20), (0, .3, 0))
    ring = move(lathe([(.46, .0), (.55, .0), (.55, .12), (.46, .12)], 30), (0, -.1, 0))
    return fit(merge([body, ring] + fins), 1.8)

def star():
    pts = [((1.55 if i % 2 == 0 else .68)*math.cos(math.pi/2 + i*math.pi/5), (1.55 if i % 2 == 0 else .68)*math.sin(math.pi/2 + i*math.pi/5)) for i in range(10)]
    return fit(merge([extrude(pts, .5), extrude([(x*.5, y*.5) for x, y in pts], .64)]), 1.75)

def play():
    ring = tube(lambda u: (1.35*math.cos(u), 1.35*math.sin(u), 0), .17, 80, 12)
    tri = extrude([(-.45, .75), (.85, 0), (-.45, -.75)], .4)
    return fit(merge([ring, tri]), 1.75, flip=False)

def clock():
    ring = tube(lambda u: (1.3*math.cos(u), 1.3*math.sin(u), 0), .17, 80, 12)
    face = extrude(rrect(1.2, 1.2, 1.1, 8), .12)
    h1 = move(cube((0, .5, 0), (.07, .55, .06)), (0, 0, .1)); h2 = move(cube((.3, 0, 0), (.4, .07, .06)), (0, 0, .1))
    return fit(merge([ring, face, h1, h2]), 1.75)

def lock():
    body = cube((0, -.45, 0), (1.0, .8, .4))
    sh = tube(lambda u: (.62*math.cos(u), .62*math.sin(u) + .58, 0), .13, 60, 10)
    keyhole = move(cube((0, -.45, .42), (.1, .28, .02)), (0, 0, 0))
    return fit(merge([body, sh, keyhole]), 1.75)

def search():
    ring = tube(lambda u: (.95*math.cos(u), .95*math.sin(u) + .35, 0), .17, 70, 12)
    handle = move(cube((0, 0, 0), (.16, .75, .16)), (.95, -1.0, 0), rz=.78)
    return fit(merge([ring, handle]), 1.8)

def gear():
    pts = []
    for i in range(48):
        a = 2*math.pi*i/48; r = 1.55 if (i // 3) % 2 == 0 else 1.2
        pts.append((r*math.cos(a), r*math.sin(a)))
    hub = tube(lambda u: (.5*math.cos(u), .5*math.sin(u), 0), .1, 40, 8)
    return fit(merge([extrude(pts, .5), move(hub, (0, 0, .3))]), 1.75, flip=False)

def chat():
    return fit(extrude([(-1.5, .95), (1.5, .95), (1.5, -.5), (.2, -.5), (-.5, -1.3), (-.45, -.5), (-1.5, -.5)], .45), 1.75)

SHAPES = {
    "knot": lambda: tube(lambda u: (.55*(2+math.cos(3*u))*math.cos(2*u), .55*(2+math.cos(3*u))*math.sin(2*u), .7*math.sin(3*u)), .24, 150, 14),
    "rings": lambda: merge([tube(lambda u, k=k, r=r: tuple(np.roll((r*math.cos(u), r*math.sin(u), 0), k)), .09, 80, 10) for k, r in enumerate((1.6, 1.25, .9))] + [cube((0, 0, 0), .32)]),
    "crystal": crystal,
    "helix": lambda: merge([cube((math.cos(i*.55+s)*.9, (i-11)*.15, math.sin(i*.55+s)*.9), .13) for i in range(23) for s in (0, math.pi)]),
    "cubes": lambda: merge([cube((x*.78, y*.78, z*.78), .27) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1)]),
    "coin": coin_stack, "phone": phone, "globe": globe, "bolt": bolt, "shield": shield, "heart": heart, "bars": bars,
    "rocket": rocket, "star": star, "play": play, "clock": clock, "lock": lock, "search": search, "gear": gear, "chat": chat,
}
FLAT = {"phone", "bolt", "shield", "heart", "star", "play", "clock", "lock", "search", "gear", "chat", "bars", "rocket"}
_cache = {}
def mesh(name):
    if name not in _cache: _cache[name] = SHAPES[name]()
    return _cache[name]

# ---------- choosing a shape from the meaning of a line ----------
KEYS = {
    "coin": r"money|rupee|rupay|₹|\$|price|paisa|paise|cash|earn|income|salary|profit|sell|sale|cost|cheap|budget|invest|rich|dollar|\bfree\b|\bpay\b|पैसा|पैसे|रुपय|कमाई|कमा|फ्री|मुफ्त|मुफ़्त|कीमत",
    "phone": r"phone|mobile|\bapps?\b|android|\bios\b|iphone|apk|download|install|screen|notification|ऐप|एप|फोन|मोबाइल|एंड्रॉयड|डाउनलोड",
    "globe": r"world|global|internet|\bweb\b|online|website|countr|everyone|worldwide|international|network|nation|दुनिया|विश्व|इंटरनेट|वेबसाइट|देश|ऑनलाइन",
    "bolt": r"\bfast|speed|quick|instant|power|energy|lightning|turbo|boost|electric|charge|rapid|seconds|तेज़|तेज|जल्दी|पावर|बिजली|ताकत|ताक़त|एनर्जी",
    "shield": r"\bsafe|secur|protect|privacy|private|hack|virus|trust|guard|password|scam|fraud|सुरक्षा|सुरक्षित|प्राइवेसी|भरोसा|हैक",
    "lock": r"\block|unlock|secret|hidden|vault|\bkey\b|access|exclusive|लॉक|राज़|राज |सीक्रेट|छुपा",
    "heart": r"love|\blike|heart|health|\bcare|family|friend|favou?rite|passion|feel|emotion|प्यार|दिल|मोहब्बत|सेहत|परिवार|दोस्त|पसंद",
    "bars": r"\bgrow|stats|statistic|numbers|result|sales|chart|\bdata|\brank|increase|percent|%|analytics|revenue|metric|views|followers|subscribers|ग्रोथ|बढ़|आंकड़े|नतीजे|प्रतिशत|फॉलोअर",
    "rocket": r"launch|\bstart|begin|rocket|startup|\bbuil[dt]|\bship|\bnew\b|\bfirst|future|mission|scale|लॉन्च|शुरू|शुरुआत|नया|नई|भविष्य|बनाया|बनाना",
    "crystal": r"\bideas?\b|think|thought|\bai\b|brain|smart|learn|knowledge|genius|creativ|insight|\bmind|magic|आइडिया|सोच|दिमाग|ज्ञान|सीख|जादू",
    "clock": r"\btime|clock|\bdays?\b|hours?\b|\byears?\b|\bweeks?\b|month|deadline|waiting|\blate\b|today|tomorrow|\bage\b|\bold\b|समय|घड़ी|दिन|साल|घंटा|महीना|वक़्त|वक्त|उम्र",
    "star": r"\bwin|\bbest|\btop\b|\bstars?\b|rating|quality|premium|gold|champion|number one|perfect|award|success|famous|सबसे|बेस्ट|विजेता|सफल|जीत|सितारा",
    "play": r"\bplay|video|watch|\breels?\b|music|sound|voice|\bsong|stream|youtube|record|film|movie|listen|वीडियो|रील|गाना|म्यूज़िक|आवाज़|आवाज|सुन|देख",
    "gear": r"setting|\btools?\b|engine|system|process|automat|machine|\bfix|repair|\bcode|coding|developer|program|software|\bbug|error|compile|debug|कोड|टूल|मशीन|सिस्टम|एरर|डेवलप",
    "search": r"search|\bfind|discover|\blook|explor|research|where|खोज|ढूंढ|तलाश",
    "chat": r"\bchat|message|\btalk|comment|reply|communit|conversation|discuss|\bgroup|बात|चैट|मैसेज|कमेंट|कम्युनिटी|बोल",
    "knot": r"\bwhy\b|\bhow\b|\bwhat\b|question|mystery|puzzle|confus|problem|stuck|\?|क्यों|कैसे|क्या|सवाल|समस्या|उलझ",
    "cubes": r"blocks?\b|pieces|\bsteps?\b|modules?\b|\blist\b|\bthree\b|\b3\b|collection|bundle|तीन|पैक",
    "rings": r"connect|together|\blink|cycle|\bloop|circle|orbit|\bteam|unite|balance|जुड़|साथ|चक्र|टीम",
    "helix": r"\bdna\b|evolv|chang|transform|journey|बदल|सफर|सफ़र",
}
_KEYS = {k: re.compile(v, re.I) for k, v in KEYS.items()}
CYCLE = ["knot", "crystal", "rings", "cubes", "helix"]

def pick_shape(text, prev=None, i=0):
    """The shape that best matches the meaning of a line. Falls back to a varied default."""
    scored = []
    for name, rx in _KEYS.items():
        hits = [m.start() for m in rx.finditer(text or "")]
        if hits: scored.append((-len(hits), hits[0], name))
    scored.sort()
    for _, _, name in scored:
        if name != prev: return name
    if scored: return scored[0][2]
    return next(c for c in (CYCLE[(i + k) % len(CYCLE)] for k in range(len(CYCLE))) if c != prev)

# ---------- renderer ----------
def render(shape, t, lt, A, B, S=1440, out=960):
    """Draws one lit 3D object on a transparent square. A and B are the two palette colours."""
    v, F = mesh(shape)
    sway = .9*math.sin(t*1.1) if shape in FLAT else t*.9
    ay, ax = sway + 2.2*max(0, 1-lt/.6)**3, .45 + .25*math.sin(t*.7) if shape not in FLAT else .18 + .12*math.sin(t*.7)
    cy, sy, cx, sx = math.cos(ay), math.sin(ay), math.cos(ax), math.sin(ax)
    R = np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]) @ np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    pop = 1 - max(0, 1-lt/.4)**3
    v = v @ R.T
    if shape == "cubes": v = v*(1 + .12*math.sin(t*3))
    v = v*(.35 + .65*pop)
    z = v[:, 2] + 6
    P = v[:, :2]*(2500/z)[:, None] + S/2
    faces = np.array([f if len(f) == 4 else f + (f[-1],) for f in F])
    q = v[faces]
    n = np.cross(q[:, 1]-q[:, 0], q[:, 2]-q[:, 0])
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    view = np.array((0, 0, -6.0)) - q.mean(1); view /= np.linalg.norm(view, axis=1)[:, None]
    n[(n*view).sum(1) < 0] *= -1
    def lit(d, pw):
        d = np.array(d, float); d /= np.linalg.norm(d)
        h = d + view; h /= np.linalg.norm(h, axis=1)[:, None]
        return np.clip(n @ d, 0, 1), np.clip((n*h).sum(1), 0, 1)**pw
    d1, s1 = lit((-.6, -.7, -.5), 40); d2, s2 = lit((.9, .3, -.15), 12)
    rim = (1 - np.clip((n*view).sum(1), 0, 1))**3
    col = np.outer(.07 + .75*d1, A) + np.outer(.55*d2 + .8*rim, B) + np.outer(s1*230 + s2*70, (1, 1, 1))
    col = np.clip(col, 0, 255).astype(int)
    img = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(img)
    for i in np.argsort(-z[faces].mean(1)):
        d.polygon([tuple(x) for x in P[faces[i]].tolist()], fill=tuple(col[i].tolist()) + (255,))
    return img.resize((out, out), Image.BOX)
