// SilencoreX Reel studio: an editable timeline with 2D and 3D scenes, keyframes, synthesized sound effects, captions and a build agent.
import { vget, vput, vdel, vlist } from "./vault.js?v=8";
import { toDevanagari, hasLatin } from "./hindi.js?v=8";
import * as cloud from "./cloud.js?v=8";

const $ = (id) => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), uid = () => Math.random().toString(36).slice(2, 9);
const fmtT = (s) => { s = Math.max(0, s || 0); return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0") + "." + Math.floor((s % 1) * 10); };
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function toast(kind, title, msg = "", ms = 4200) {
  const el = document.createElement("div"); el.className = "toast " + kind; el.innerHTML = "<i></i><div><b></b><span></span></div>";
  el.querySelector("b").textContent = title; el.querySelector("span").textContent = msg;
  const box = $("toasts"); box.prepend(el); while (box.children.length > 3) box.lastChild.remove();
  requestAnimationFrame(() => el.classList.add("in")); const close = () => { el.classList.remove("in"); setTimeout(() => el.remove(), 400); }; el.onclick = close; if (ms) setTimeout(close, ms);
}

/* ---------- Math: easing and keyframes ---------- */
const EASE = {
  linear: (u) => u, easeIn: (u) => u * u * u, easeOut: (u) => 1 - Math.pow(1 - u, 3),
  easeInOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  backOut: (u) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); },
  bounce: (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; },
};
// Value of a clip property at local time lt: keyframes if present, otherwise the static value.
function val(c, k, lt) {
  const ks = c.keys?.[k]; if (!ks?.length) return c.tf[k];
  if (lt <= ks[0].t) return ks[0].v; const L = ks[ks.length - 1]; if (lt >= L.t) return L.v;
  let i = 0; while (i < ks.length - 2 && lt >= ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1], u = (lt - a.t) / (b.t - a.t || 1); return a.v + (b.v - a.v) * (EASE[a.e] || EASE.linear)(u);
}
function trans(c, lt) {
  let a = 1, dy = 0, sc = 1;
  const fx = (d, u) => {
    u = clamp(u, 0, 1); const e = EASE.easeOut(u);
    if (d.type === "fade") a *= e; else if (d.type === "slide") { a *= e; dy += (1 - e) * 0.12; } else if (d.type === "zoom") { a *= e; sc *= 0.82 + 0.18 * e; } else if (d.type === "pop") { a *= Math.min(1, u * 3); sc *= Math.max(0.01, EASE.backOut(u)); }
  };
  if (c.in && c.in.type !== "none" && lt < c.in.d) fx(c.in, lt / c.in.d);
  const rem = c.dur - lt; if (c.out && c.out.type !== "none" && rem < c.out.d) fx(c.out, rem / c.out.d);
  return { a, dy, sc };
}
const hex = (h) => { const n = parseInt((h || "#ffffff").slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const shade = (h, f, a = 1) => { const [r, g, b] = hex(h); return `rgba(${Math.round(clamp(r * f, 0, 255))},${Math.round(clamp(g * f, 0, 255))},${Math.round(clamp(b * f, 0, 255))},${a})`; };

/* ---------- Scenes ---------- */
const FONT = 'ui-sans-serif,system-ui,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif';
function wrap(g, text, maxW) {
  const out = [];
  for (const para of String(text).split("\n")) { let cur = ""; for (const w of para.split(/\s+/).filter(Boolean)) { const n = cur ? cur + " " + w : w; if (g.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); }
  return out.length ? out : [""];
}
const imgs = {};
function getImg(id) { if (!id) return null; if (imgs[id]) return imgs[id].bmp; imgs[id] = { bmp: null }; vget("img/" + id).then((b) => b && createImageBitmap(b)).then((bm) => { if (bm) { imgs[id].bmp = bm; draw(); } }).catch(() => {}); return null; }
const SCENES = {
  gradient: { name: "Gradient", lane: 0, props: { c1: { t: "color", v: "#0f0c29" }, c2: { t: "color", v: "#6b5bff" }, speed: { t: "num", v: 0.3, min: 0, max: 3, step: 0.1 } },
    draw(g, W, H, lt, p) { const a = lt * p.speed * 0.6, x = Math.cos(a) * H * 0.6, y = Math.sin(a) * H * 0.6, gr = g.createLinearGradient(-x, -y, x, y); gr.addColorStop(0, p.c1); gr.addColorStop(1, p.c2); g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2); } },
  shapes: { name: "Shapes", lane: 0, props: { color: { t: "color", v: "#ffffff" }, count: { t: "num", v: 9, min: 2, max: 30, step: 1 }, speed: { t: "num", v: 1, min: 0, max: 4, step: 0.1 } },
    draw(g, W, H, lt, p, c, s) { for (let i = 0; i < p.count; i++) { const ph = i * 2.399, r = (30 + ((i * 37) % 80)) * s, x = Math.sin(lt * p.speed * 0.6 + ph) * W * 0.42, y = H * 0.62 - ((lt * p.speed * 90 * s + (i * H * 1.7) / p.count) % (H * 1.25)); g.globalAlpha *= 1; g.beginPath(); g.arc(x, y, r, 0, 7); if (i % 2) { g.lineWidth = 4 * s; g.strokeStyle = shade(p.color, 1, 0.35); g.stroke(); } else { g.fillStyle = shade(p.color, 1, 0.14); g.fill(); } } } },
  title: { name: "Title", lane: 2, props: { text: { t: "text", v: "Your title" }, size: { t: "num", v: 110, min: 30, max: 260, step: 5 }, color: { t: "color", v: "#ffffff" }, anim: { t: "sel", v: "words", o: ["words", "pop", "type", "none"] } },
    draw(g, W, H, lt, p, c, s) {
      g.font = `800 ${p.size * s}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = 16 * s; g.fillStyle = p.color;
      const lines = wrap(g, p.text, W * 0.82), lh = p.size * s * 1.16, top = -(lines.length * lh) / 2; let wi = 0;
      lines.forEach((ln, li) => {
        const y = top + lh * (li + 0.5);
        if (p.anim === "words") {
          const ws = ln.split(" "), wd = ws.map((w) => g.measureText(w + " ").width), full = wd.reduce((a, b) => a + b, 0); let x = -full / 2;
          ws.forEach((w, k) => { const u = clamp((lt - wi * 0.12) / 0.28, 0, 1); wi++; if (u > 0) { g.save(); g.translate(x + wd[k] / 2, y); const sc = EASE.backOut(u); g.scale(sc, sc); g.globalAlpha *= u; g.fillText(w, 0, 0); g.restore(); } x += wd[k]; });
        } else if (p.anim === "type") { const used = lines.slice(0, li).join(" ").length; g.fillText(ln.slice(0, Math.max(0, Math.floor(lt * 24) - used)), 0, y); }
        else { const u = p.anim === "pop" ? clamp(lt / 0.4, 0, 1) : 1; g.save(); g.translate(0, y); const sc = p.anim === "pop" ? EASE.backOut(u) : 1; g.scale(sc, sc); g.globalAlpha *= p.anim === "pop" ? Math.min(1, u * 3) : 1; g.fillText(ln, 0, 0); g.restore(); }
      });
    } },
  image: { name: "Image", lane: 0, props: { src: { t: "img", v: "" }, zoom: { t: "num", v: 0.12, min: 0, max: 0.6, step: 0.01 }, drift: { t: "num", v: 0.04, min: 0, max: 0.3, step: 0.01 } },
    draw(g, W, H, lt, p, c) { const b = getImg(p.src); if (!b) { g.fillStyle = "#222"; g.fillRect(-W / 2, -H / 2, W, H); return; } const k = Math.max(W / b.width, H / b.height) * (1 + p.zoom * (lt / Math.max(0.1, c.dur))); g.drawImage(b, -b.width * k / 2 + (lt / c.dur - 0.5) * p.drift * W, -b.height * k / 2, b.width * k, b.height * k); } },
  cube3d: { name: "Cube 3D", lane: 1, props: { color: { t: "color", v: "#6b5bff" }, size: { t: "num", v: 190, min: 40, max: 420, step: 5 }, spin: { t: "num", v: 1, min: 0, max: 5, step: 0.1 } },
    draw(g, W, H, lt, p, c, s) {
      const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], F = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5]];
      const ay = lt * p.spin, ax = lt * p.spin * 0.6 + 0.5, sz = p.size * s;
      const P = V.map(([x, y, z]) => { const x1 = x * Math.cos(ay) + z * Math.sin(ay), z1 = -x * Math.sin(ay) + z * Math.cos(ay), y1 = y * Math.cos(ax) - z1 * Math.sin(ax), z2 = y * Math.sin(ax) + z1 * Math.cos(ax), f = 3.5 / (3.5 + z2); return { x: x1 * f * sz, y: y1 * f * sz, z: z2 }; });
      F.map((f) => ({ f, z: f.reduce((a, i) => a + P[i].z, 0) / 4 })).sort((a, b) => b.z - a.z).forEach(({ f }, k) => {
        g.beginPath(); f.forEach((i, j) => (j ? g.lineTo(P[i].x, P[i].y) : g.moveTo(P[i].x, P[i].y))); g.closePath();
        g.fillStyle = shade(p.color, 0.45 + 0.11 * k, 0.94); g.fill(); g.lineWidth = 3 * s; g.strokeStyle = "rgba(255,255,255,.5)"; g.stroke();
      });
    } },
  tunnel3d: { name: "Tunnel 3D", lane: 0, props: { color: { t: "color", v: "#ffffff" }, speed: { t: "num", v: 1, min: 0, max: 5, step: 0.1 }, count: { t: "num", v: 130, min: 20, max: 400, step: 10 } },
    draw(g, W, H, lt, p, c, s) {
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(-W, -H, W * 2, H * 2); g.lineCap = "round";
      for (let i = 0; i < p.count; i++) { const an = i * 2.399, r0 = 0.12 + ((i % 17) / 17) * 0.88, z = (lt * p.speed * 0.45 + i / p.count) % 1, at = (zz) => { const k = 1 / (zz * 3 + 0.18); return [Math.cos(an) * r0 * W * 0.4 * k, Math.sin(an) * r0 * W * 0.4 * k]; }, a = at(1 - z), b = at(1 - Math.max(0, z - 0.04)); g.strokeStyle = shade(p.color, 1, z); g.lineWidth = (1 + z * 4) * s; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    } },
  text3d: { name: "Text 3D", lane: 1, props: { text: { t: "text", v: "BOLD" }, size: { t: "num", v: 150, min: 40, max: 300, step: 5 }, color: { t: "color", v: "#ffd400" }, depth: { t: "num", v: 16, min: 2, max: 40, step: 1 }, spin: { t: "num", v: 1.2, min: 0, max: 5, step: 0.1 } },
    draw(g, W, H, lt, p, c, s) {
      g.font = `900 ${p.size * s}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; const lines = wrap(g, p.text, W * 0.8), lh = p.size * s * 1.12, top = -(lines.length * lh) / 2, a = lt * p.spin;
      g.transform(1, 0, Math.sin(a) * 0.18, 1, 0, 0);
      for (let d = p.depth; d >= 0; d--) { g.fillStyle = shade(p.color, d ? 0.28 + 0.4 * (1 - d / p.depth) : 1); lines.forEach((ln, li) => g.fillText(ln, Math.cos(a) * d * 1.7 * s, top + lh * (li + 0.5) + Math.abs(Math.sin(a * 0.7)) * d * 1.2 * s)); }
    } },
};
const TF = () => ({ x: 0, y: 0, scale: 1, rot: 0, opacity: 1 });
function mkScene(type, start, dur, props = {}, lane) {
  const d = SCENES[type], p = {}; for (const k in d.props) p[k] = d.props[k].v;
  return { id: uid(), kind: "scene", type, start, dur, lane: lane ?? d.lane, props: { ...p, ...props }, tf: TF(), keys: {}, in: { type: "fade", d: 0.3 }, out: { type: "none", d: 0.3 } };
}
const mkMusic = (start, dur) => ({ id: uid(), kind: "music", name: "Beat", bpm: 100, style: "drive", start, dur, lane: 5, tf: { gain: -12 }, keys: {} });
const mkSfx = (name, start, o = {}) => ({ id: uid(), kind: "sfx", name, start, dur: SFX[name]?.dur || 1, lane: 3, tf: { gain: o.gain ?? 0, pan: o.pan ?? 0 }, keys: {}, spatial: !!o.spatial });

/* ---------- Project state ---------- */
const newProject = () => ({ id: uid(), name: "Untitled reel", dur: 12, voice: { lib: null, gain: 1, offset: 0 }, caps: { on: true, size: 62, color: "#ffffff", hi: "#ffd400", y: 0.68, upper: false }, hud: { on: true, brand: "SILENCOREX", right: "REEL / 2026", handle: "@SILENCOREX", tc: true }, clips: [] });
let P = newProject(), sel = null, t = 0, playing = false, zoom = 70, hist = [], redo = [], voiceBuf = null, marks = [], peaks = null;
const selClip = () => P.clips.find((c) => c.id === sel);
const fitDur = () => { const e = Math.max(...P.clips.map((c) => c.start + (c.kind === "sfx" ? 0.1 : c.dur)), voiceBuf ? P.voice.offset + voiceBuf.duration : 0, 2); P.dur = Math.ceil(e * 10) / 10 + (voiceBuf ? 0.4 : 0); };

/* ---------- Sound effects: declarative recipes, rendered offline ---------- */
const SFX = {
  whoosh: { dur: 1, layers: [{ src: "noise", dur: 1, filter: { type: "bandpass", f: [300, 3500], q: 1.2 }, env: { a: 0.45, peak: 0.9 } }] },
  swoosh: { dur: 0.5, layers: [{ src: "noise", dur: 0.5, filter: { type: "bandpass", f: [900, 5200], q: 1.4 }, env: { a: 0.2, peak: 0.8 } }] },
  impact: { dur: 1.3, layers: [{ src: "sine", f: [130, 35], dur: 1.2, env: { a: 0.005, peak: 1 } }, { src: "noise", dur: 0.35, filter: { type: "lowpass", f: [1800, 200], q: 1 }, env: { a: 0.002, peak: 0.7 } }] },
  riser: { dur: 2, layers: [{ src: "sawtooth", f: [120, 1400], dur: 2, filter: { type: "lowpass", f: [300, 5000], q: 2 }, env: { a: 1.95, peak: 0.3 } }, { src: "noise", dur: 2, filter: { type: "highpass", f: [500, 6000], q: 1 }, env: { a: 1.95, peak: 0.35 } }] },
  pop: { dur: 0.16, layers: [{ src: "sine", f: [700, 260], dur: 0.14, env: { a: 0.004, peak: 0.9 } }] },
  click: { dur: 0.06, layers: [{ src: "noise", dur: 0.04, filter: { type: "highpass", f: [2500, 2500], q: 1 }, env: { a: 0.001, peak: 0.8 } }] },
  ding: { dur: 1.4, layers: [{ src: "sine", f: [1318, 1318], dur: 1.3, env: { a: 0.003, peak: 0.6 } }, { src: "sine", f: [1976, 1976], dur: 0.9, env: { a: 0.003, peak: 0.3 } }] },
  glitch: { dur: 0.4, layers: [{ src: "square", f: [900, 200], dur: 0.05, rep: { n: 6, gap: 0.055 }, env: { a: 0.001, peak: 0.35 } }] },
  heartbeat: { dur: 0.75, layers: [{ src: "sine", f: [70, 45], dur: 0.22, env: { a: 0.01, peak: 1 } }, { src: "sine", f: [70, 45], t0: 0.28, dur: 0.2, env: { a: 0.01, peak: 0.7 } }] },
  boom: { dur: 1.8, layers: [{ src: "sine", f: [95, 26], dur: 1.7, env: { a: 0.004, peak: 1 } }, { src: "noise", dur: 0.5, filter: { type: "lowpass", f: [2400, 120], q: 1 }, env: { a: 0.002, peak: 0.8 } }] },
  hit: { dur: 0.5, layers: [{ src: "sine", f: [210, 55], dur: 0.35, env: { a: 0.002, peak: 1 } }, { src: "noise", dur: 0.12, filter: { type: "bandpass", f: [3000, 900], q: 0.8 }, env: { a: 0.001, peak: 0.7 } }] },
  tick: { dur: 0.08, layers: [{ src: "sine", f: [1900, 1500], dur: 0.05, env: { a: 0.001, peak: 0.6 } }] },
  shimmer: { dur: 1.5, layers: [{ src: "sine", f: [2093, 2093], dur: 1.4, env: { a: 0.01, peak: 0.25 } }, { src: "sine", f: [3136, 3136], t0: 0.08, dur: 1.2, env: { a: 0.01, peak: 0.2 } }, { src: "sine", f: [4186, 4186], t0: 0.16, dur: 1, env: { a: 0.01, peak: 0.15 } }] },
  typewriter: { dur: 1, layers: [{ src: "noise", dur: 0.03, filter: { type: "bandpass", f: [2500, 2500], q: 3 }, rep: { n: 8, gap: 0.11 }, env: { a: 0.001, peak: 0.6 } }] },
};
const SR = 44100, sfxCache = {}, musCache = {}; let noiseData = null;
// A one-bar beat that loops under the reel. Built from the same recipe layers as the sound effects.
function musicBuf(bpm, style) {
  const key = bpm + style; return musCache[key] ??= (async () => {
    const beat = 60 / bpm, ctx = new OfflineAudioContext(2, Math.ceil(SR * beat * 4), SR);
    for (let b = 0; b < 4; b++) {
      if (style === "drive" || b % 2 === 0) addLayer(ctx, { src: "sine", f: [150, 42], dur: 0.22, t0: b * beat, env: { a: 0.003, peak: 0.95 } });
      if (style !== "minimal") addLayer(ctx, { src: "noise", dur: 0.05, t0: (b + 0.5) * beat, filter: { type: "highpass", f: [7000, 7000], q: 1 }, env: { a: 0.001, peak: 0.22 } });
      if (style === "drive") addLayer(ctx, { src: "sawtooth", f: [55, 55], dur: beat * 0.8, t0: b * beat + beat * 0.5, filter: { type: "lowpass", f: [230, 230], q: 1 }, env: { a: 0.01, peak: 0.28 } });
    }
    return ctx.startRendering();
  })();
}
function noiseBuf(ctx) { if (!noiseData) { noiseData = new Float32Array(SR * 3); for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1; } const b = ctx.createBuffer(1, noiseData.length, SR); b.copyToChannel(noiseData, 0); return b; }
function addLayer(ctx, L) {
  const reps = L.rep ? L.rep.n : 1, gap = L.rep ? L.rep.gap : 0;
  for (let r = 0; r < reps; r++) {
    const t0 = (L.t0 || 0) + r * gap, d = Math.max(0.02, L.dur); let src;
    if (L.src === "noise") { src = ctx.createBufferSource(); src.buffer = noiseBuf(ctx); src.loop = true; }
    else { src = ctx.createOscillator(); src.type = L.src; const f = L.f || [440, 440]; src.frequency.setValueAtTime(f[0], t0); src.frequency.exponentialRampToValueAtTime(Math.max(1, f[1]), t0 + d); }
    let node = src;
    if (L.filter) { const b = ctx.createBiquadFilter(); b.type = L.filter.type; b.Q.value = L.filter.q || 1; b.frequency.setValueAtTime(L.filter.f[0], t0); b.frequency.exponentialRampToValueAtTime(Math.max(10, L.filter.f[1]), t0 + d); node.connect(b); node = b; }
    const g = ctx.createGain(), a = Math.max(0.002, L.env?.a ?? 0.005), pk = (L.env?.peak ?? 0.8) * (L.gain ?? 1);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(pk, t0 + Math.min(a, d * 0.98));
    if (a < d - 0.06) g.gain.exponentialRampToValueAtTime(0.0001, t0 + d); else g.gain.linearRampToValueAtTime(0.0001, t0 + d);
    node.connect(g); g.connect(ctx.destination); src.start(t0); src.stop(t0 + d + 0.02);
  }
}
function sfxBuf(name) {
  if (!SFX[name]) name = "pop";
  return sfxCache[name] ??= (async () => {
    const rec = SFX[name], len = Math.ceil(SR * (rec.dur + 0.15)), ctx = new OfflineAudioContext(2, len, SR);
    for (const L of rec.layers) addLayer(ctx, L);
    return ctx.startRendering();
  })();
}

/* ---------- Voiceover ---------- */
async function loadVoice(id) {
  voiceBuf = null; marks = []; peaks = null; if (!id) return;
  const b = await vget("out/" + id), m = await vget("outm/" + id); if (!b) { toast("err", "Voiceover missing", "It was deleted from the Library."); return; }
  try { marks = JSON.parse(await m.text()).marks || []; } catch {}
  const ac = new (window.AudioContext || window.webkitAudioContext)(); voiceBuf = await ac.decodeAudioData(await b.arrayBuffer()); ac.close?.();
  const d = voiceBuf.getChannelData(0), n = Math.ceil(voiceBuf.duration * 100); peaks = new Float32Array(n);
  const step = Math.floor(d.length / n) || 1; for (let i = 0; i < n; i++) { let mx = 0; for (let j = i * step; j < Math.min(d.length, (i + 1) * step); j += 16) mx = Math.max(mx, Math.abs(d[j])); peaks[i] = mx; }
}
const voiceMarks = () => marks.map((m) => ({ ...m, start: m.start + P.voice.offset, end: m.end + P.voice.offset }));

/* ---------- Rendering ---------- */
function drawCaps(g, W, H, tt) {
  const C = P.caps, m = voiceMarks().find((x) => tt >= x.start && tt < x.end + 0.15); if (!C.on || !m || !m.text) return;
  const s = W / 720, size = C.size * s; g.font = `900 ${size}px ${FONT}`; g.textBaseline = "middle"; g.textAlign = "left"; g.lineJoin = "round";
  const text = C.upper ? m.text.toUpperCase() : m.text, words = text.split(/\s+/).filter(Boolean), u = clamp((tt - m.start) / Math.max(0.2, m.end - m.start), 0, 0.999), cur = Math.floor(u * words.length);
  const sp = g.measureText(" ").width + size * 0.14, lines = []; let line = [], lw = 0;
  words.forEach((w, i) => { const ww = g.measureText(w).width; if (lw + ww > W * 0.84 && line.length) { lines.push({ w: line, width: lw - sp }); line = []; lw = 0; } line.push({ w, i, ww }); lw += ww + sp; });
  if (line.length) lines.push({ w: line, width: lw - sp });
  const lh = size * 1.25, y0 = C.y * H - (lines.length * lh) / 2;
  lines.forEach((L, li) => { let x = (W - L.width) / 2; const y = y0 + lh * (li + 0.5); L.w.forEach(({ w, i, ww }) => { const on = i === cur; g.save(); if (on) { g.translate(x + ww / 2, y); g.scale(1.08, 1.08); g.translate(-(x + ww / 2), -y); } g.lineWidth = size * 0.13; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(w, x, y); g.fillStyle = on ? C.hi : C.color; g.fillText(w, x, y); g.restore(); x += ww + sp; }); });
}
const TH = { light: { bg: "#E9E9E5", ink: "#0b0b0b", mut: "rgba(0,0,0,.5)" }, dark: { bg: "#0a0a0a", ink: "#f2f2ee", mut: "rgba(255,255,255,.52)" } };
const MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,"Roboto Mono",monospace';
function themeAt(tt, vis) { for (const c of vis) if (c.props?.theme) return c.props.theme; return "dark"; }
function drawHud(g, W, H, tt, th) {
  const h = P.hud; if (!h?.on) return; const s = W / 720, col = TH[th].mut, ink = th === "light" ? "rgba(0,0,0,.62)" : "rgba(255,255,255,.7)";
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.5 * s; g.textBaseline = "middle"; g.font = `500 ${17 * s}px ${MONO}`; try { g.letterSpacing = 2 * s + "px"; } catch {}
  const mx = 40 * s, top = 86 * s, bot = H - 86 * s, cross = (x, y) => { g.beginPath(); g.moveTo(x - 9 * s, y); g.lineTo(x + 9 * s, y); g.moveTo(x, y - 9 * s); g.lineTo(x, y + 9 * s); g.stroke(); };
  for (const [x, y] of [[mx - 12 * s, top - 40 * s], [W - mx + 12 * s, top - 40 * s], [mx - 12 * s, bot + 40 * s], [W - mx + 12 * s, bot + 40 * s]]) cross(x, y);
  g.fillStyle = ink; g.textAlign = "left"; g.beginPath(); g.arc(mx + 5 * s, top, 4.5 * s, 0, 7); g.fill(); g.fillText(`${h.brand} \u00a9`, mx + 20 * s, top);
  g.textAlign = "right"; g.fillText(h.right, W - mx, top); g.fillStyle = col;
  if (h.tc) { const ss = Math.floor(tt), ff = Math.floor((tt % 1) * 30); g.textAlign = "left"; g.fillText(`00:${String(ss).padStart(2, "0")}:${String(ff).padStart(2, "0")}`, mx, bot); }
  g.textAlign = "right"; g.fillText(h.handle, W - mx, bot); try { g.letterSpacing = "0px"; } catch {} g.restore();
}
function renderFrame(g, W, H, tt) {
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  const vis = P.clips.filter((c) => c.kind === "scene" && tt >= c.start && tt < c.start + c.dur).sort((a, b) => a.lane - b.lane || a.start - b.start), s = W / 720;
  const one = (c, lt, am) => {
    const tr = trans(c, lt); g.save();
    g.translate(W / 2 + val(c, "x", lt) * W, H / 2 + (val(c, "y", lt) + tr.dy) * H); g.rotate(val(c, "rot", lt) * Math.PI / 180); const sc = val(c, "scale", lt) * tr.sc; g.scale(sc, sc); g.globalAlpha = clamp(val(c, "opacity", lt) * tr.a * am, 0, 1);
    try { SCENES[c.type].draw(g, W, H, lt, c.props, c, s); } catch (e) { /* a broken scene never stops the reel */ }
    g.restore();
  };
  for (const c of vis) { const lt = tt - c.start, n = c.fx?.echo | 0; for (let e = n; e >= 1; e--) { const l2 = lt - e * (c.fx.step || 0.035); if (l2 >= 0) one(c, l2, 0.05 + 0.17 * (1 - e / (n + 1))); } one(c, lt, 1); }
  try { drawHud(g, W, H, tt, themeAt(tt, vis)); } catch {}
  try { drawCaps(g, W, H, tt); } catch {}
  g.restore();
}
const cv = $("cv"), cx = cv.getContext("2d");
function draw() { renderFrame(cx, cv.width, cv.height, t); }

/* ---------- Audio: preview and export share one scheduler ---------- */
let actx = null, srcs = [];
const AC = window.AudioContext || window.webkitAudioContext;
async function allBufs() { await Promise.all(P.clips.map((c) => c.kind === "sfx" ? sfxBuf(c.name) : c.kind === "music" ? musicBuf(c.bpm, c.style) : 0)); }
async function scheduleAudio(ctx, dest, from, t0) {
  const out = [];
  if (voiceBuf) {
    const s = ctx.createBufferSource(); s.buffer = voiceBuf; const g = ctx.createGain(); g.gain.value = P.voice.gain; s.connect(g); g.connect(dest);
    const st = P.voice.offset; if (st >= from) s.start(t0 + (st - from)); else if (st + voiceBuf.duration > from) s.start(t0, from - st); out.push(s);
  }
  for (const c of P.clips.filter((x) => x.kind === "sfx")) {
    const buf = await sfxBuf(c.name); if (c.start + buf.duration <= from) continue;
    const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = 10 ** ((c.tf.gain || 0) / 20);
    const pn = c.spatial ? ctx.createPanner() : ctx.createStereoPanner(), when = Math.max(t0, t0 + (c.start - from));
    if (c.spatial) { pn.panningModel = "HRTF"; pn.positionY.value = 0; pn.positionZ.value = -1.2; }
    const par = c.spatial ? pn.positionX : pn.pan, k = c.spatial ? 3 : 1, ks = c.keys?.pan;
    par.setValueAtTime((ks?.length ? ks[0].v : c.tf.pan || 0) * k, when);
    if (ks?.length) for (const kf of ks.slice(1)) par.linearRampToValueAtTime(kf.v * k, t0 + (c.start - from) + kf.t);
    s.connect(g); g.connect(pn); pn.connect(dest); s.start(when, Math.max(0, from - c.start)); out.push(s);
  }
  for (const c of P.clips.filter((x) => x.kind === "music")) {
    if (c.start + c.dur <= from) continue; const b = await musicBuf(c.bpm, c.style), s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 10 ** ((c.tf.gain || 0) / 20);
    const when = Math.max(t0, t0 + (c.start - from)); s.connect(g); g.connect(dest); s.start(when, from > c.start ? (from - c.start) % b.duration : 0); s.stop(t0 + (c.start + c.dur - from)); out.push(s);
  }
  return out;
}
async function play() {
  if (playing) return pause();
  if (t >= P.dur - 0.05) t = 0;
  actx ??= new AC(); await actx.resume(); await allBufs(); const from = t, t0 = actx.currentTime + 0.1;
  srcs = await scheduleAudio(actx, actx.destination, from, t0); playing = true; setPlayIcon();
  try { navigator.wakeLock?.request("screen").then((l) => { wl = l; }).catch(() => {}); } catch {}
  const loop = () => { if (!playing) return; t = from + (actx.currentTime - t0); if (t >= P.dur) { t = P.dur; pause(); } draw(); uiTime(); if (playing) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
let wl = null;
function pause() { playing = false; for (const s of srcs) { try { s.stop(); } catch {} } srcs = []; try { wl?.release(); } catch {} setPlayIcon(); draw(); uiTime(); }
const PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.3"/><rect x="14" y="5" width="4" height="14" rx="1.3"/></svg>';
const setPlayIcon = () => { $("play").innerHTML = playing ? PAUSE : PLAY; };
function seek(v) { t = clamp(v, 0, P.dur); if (playing) { pause(); play(); } else { draw(); uiTime(); } }
function uiTime() { $("tm").textContent = `${fmtT(t)} / ${fmtT(P.dur)}`; $("scrub").value = (t / P.dur) * 1000; $("scrub").style.setProperty("--p", (t / P.dur) * 100 + "%"); placePH(); }

/* ---------- Export: records the canvas and a mixed audio track in real time ---------- */
let exporting = null;
async function exportVideo() {
  if (exporting) return; pause();
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return toast("err", "Export not supported", "This browser cannot record video. Use Chrome on Android or desktop.");
  const mime = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) return toast("err", "Export not supported", "No video format is available in this browser.");
  const W = 720, H = 1280, c2 = document.createElement("canvas"); c2.width = W; c2.height = H; const g = c2.getContext("2d"), ctx = new AC(); await ctx.resume(); await allBufs();
  const dest = ctx.createMediaStreamDestination(), stream = new MediaStream([...c2.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5e6, audioBitsPerSecond: 160e3 }), chunks = []; let cancel = false;
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); const done = new Promise((r) => { rec.onstop = r; });
  exporting = { stop: () => { cancel = true; rec.state !== "inactive" && rec.stop(); } }; $("exp").classList.add("on"); $("expx").onclick = exporting.stop;
  try { wl = await navigator.wakeLock?.request("screen"); } catch {}
  const t0 = ctx.currentTime + 0.25; await scheduleAudio(ctx, dest, 0, t0); rec.start(250);
  await new Promise((res) => {
    const step = () => {
      const tt = ctx.currentTime - t0; renderFrame(g, W, H, clamp(tt, 0, P.dur - 0.001)); const p = clamp(tt / P.dur, 0, 1);
      $("expn").textContent = Math.floor(p * 100) + "%"; $("expb").style.width = p * 100 + "%";
      if (cancel || tt >= P.dur + 0.3) { if (rec.state !== "inactive") rec.stop(); res(); } else requestAnimationFrame(step);
    }; step();
  });
  await done; try { wl?.release(); } catch {} ctx.close(); $("exp").classList.remove("on"); exporting = null;
  if (cancel) return toast("info", "Export cancelled", "Nothing was saved.");
  const ext = mime.startsWith("video/mp4") ? "mp4" : "webm", blob = new Blob(chunks, { type: mime.split(";")[0] }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = `${P.name.replace(/[^\w]+/g, "-").toLowerCase() || "reel"}.${ext}`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast("ok", "Reel exported", `Saved as ${ext.toUpperCase()}, ${(blob.size / 1e6).toFixed(1)} MB. Check your Downloads folder.`, 7000); window.__lastExport = { size: blob.size, ext, mime };
}

/* ---------- History, saving ---------- */
let saveT = 0;
const snap = () => { hist.push(JSON.stringify(P)); if (hist.length > 40) hist.shift(); redo = []; };
function save() { clearTimeout(saveT); saveT = setTimeout(async () => { try { await vput("proj/" + P.id, new Blob([JSON.stringify(P)], { type: "application/json" })); store.set("reel_last", P.id); } catch {} }, 500); }
function changed(refit = true) { if (refit) fitDur(); save(); drawTL(); drawInsp(); draw(); uiTime(); }
const soft = () => { save(); draw(); };
async function restore(json) { P = JSON.parse(json); await loadVoice(P.voice.lib); if (!selClip()) sel = null; syncFields(); changed(); }
const undo = () => { if (hist.length) { redo.push(JSON.stringify(P)); restore(hist.pop()); } };
const redoIt = () => { if (redo.length) { hist.push(JSON.stringify(P)); restore(redo.pop()); } };

/* ---------- Timeline ---------- */
const LANES = [{ y: 30, h: 40 }, { y: 74, h: 40 }, { y: 118, h: 40 }, { y: 162, h: 38 }, { y: 204, h: 46 }, { y: 254, h: 38 }];
function el(tag, cls, css) { const e = document.createElement(tag); if (cls) e.className = cls; if (css) Object.assign(e.style, css); return e; }
function placePH() { const ph = $("ph"); if (!ph) return; ph.style.transform = `translateX(${t * zoom}px)`; if (playing) { const tl = $("tl"), x = t * zoom; if (x < tl.scrollLeft + 20 || x > tl.scrollLeft + tl.clientWidth - 40) tl.scrollLeft = Math.max(0, x - 60); } }
function drawTL() {
  const inn = $("tlin"); inn.innerHTML = ""; inn.style.width = Math.max(P.dur * zoom + 60, $("tl").clientWidth) + "px";
  const ru = el("div", "ruler"); inn.appendChild(ru); const step = zoom >= 140 ? 0.5 : zoom >= 55 ? 1 : zoom >= 28 ? 2 : 5;
  for (let s = 0; s <= P.dur + 0.01; s += step) { const k = el("div", "tick", { left: s * zoom + "px" }); k.textContent = fmtT(s).slice(0, -2); ru.appendChild(k); }
  for (const L of LANES) inn.appendChild(el("div", "lane", { top: L.y + "px", height: L.h + "px" }));
  for (const c of P.clips) {
    const L = LANES[c.kind === "sfx" ? 3 : c.kind === "music" ? 5 : c.lane], e = el("div", "clip" + (c.kind !== "scene" ? " sfx" : "") + (c.id === sel ? " sel" : ""), { left: c.start * zoom + "px", width: Math.max(26, c.dur * zoom) + "px", top: L.y + (L.h - 38) / 2 + "px" });
    e.dataset.id = c.id; e.textContent = c.kind === "sfx" ? c.name : c.kind === "music" ? `Beat ${c.bpm} BPM` : SCENES[c.type].name + (c.props.text ? ": " + c.props.text : ""); if (c.kind === "scene") e.append(el("div", "h l"), el("div", "h r")); inn.appendChild(e);
  }
  if (voiceBuf) {
    const e = el("div", "clip voice", { left: P.voice.offset * zoom + "px", width: voiceBuf.duration * zoom + "px", top: LANES[4].y + "px" }); e.dataset.role = "voice";
    const c2 = document.createElement("canvas"); c2.width = Math.min(4000, Math.max(10, Math.floor(voiceBuf.duration * zoom))); c2.height = 46; const g = c2.getContext("2d"); g.fillStyle = "#222";
    for (let x = 0; x < c2.width; x++) { const h = Math.max(1, peaks[Math.min(peaks.length - 1, Math.floor((x / c2.width) * peaks.length))] * 40); g.fillRect(x, 23 - h / 2, 1, h); }
    e.appendChild(c2); inn.appendChild(e);
  }
  const ph = el("div"); ph.id = "ph"; inn.appendChild(ph); placePH(); $("tlcap").textContent = sel ? "Drag to move, drag the edges to trim" : "Tap a clip to edit it";
}
function snapT(v, self) {
  const th = 8 / zoom, cand = [0, t]; for (const k of P.clips) if (k !== self) cand.push(k.start, k.start + k.dur); for (const m of voiceMarks()) cand.push(m.start, m.end);
  let best = null; for (const c of cand) if (Math.abs(c - v) < th && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c; return best ?? Math.round(v * 20) / 20;
}
let drag = null;
$("tlin").addEventListener("pointerdown", (e) => {
  const rect = $("tlin").getBoundingClientRect();
  if (e.target.closest(".ruler")) { drag = { mode: "scrub" }; $("tlin").setPointerCapture(e.pointerId); seek((e.clientX - rect.left) / zoom); return; }
  const ce = e.target.closest(".clip"); if (!ce) return;
  const isV = ce.dataset.role === "voice", c = isV ? null : P.clips.find((k) => k.id === ce.dataset.id);
  if (c) { sel = c.id; document.querySelectorAll(".clip").forEach((n) => n.classList.toggle("sel", n === ce)); drawInsp(); }
  const h = e.target.classList; drag = { mode: isV ? "voice" : h.contains("l") && h.contains("h") ? "trimL" : h.contains("r") && h.contains("h") ? "trimR" : "move", c, ce, x0: e.clientX, s0: isV ? P.voice.offset : c.start, d0: c?.dur, k0: c ? JSON.stringify(c.keys) : "", moved: false };
  ce.setPointerCapture(e.pointerId);
});
$("tlin").addEventListener("pointermove", (e) => {
  if (!drag) return; const rect = $("tlin").getBoundingClientRect();
  if (drag.mode === "scrub") return seek((e.clientX - rect.left) / zoom);
  if (!drag.moved && Math.abs(e.clientX - drag.x0) < 4 && Math.abs(e.clientY - (drag.y0 ??= e.clientY)) < 4) return;
  if (!drag.moved) snap(); drag.moved = true; const dx = (e.clientX - drag.x0) / zoom, c = drag.c, st = drag.ce.style;
  if (drag.mode === "voice") { P.voice.offset = Math.max(0, snapT(drag.s0 + dx)); st.left = P.voice.offset * zoom + "px"; }
  else if (drag.mode === "move") { c.start = Math.max(0, snapT(drag.s0 + dx, c)); st.left = c.start * zoom + "px"; if (c.kind === "scene") { const ly = clamp(Math.floor((e.clientY - rect.top - 30) / 44), 0, 2); if (ly !== c.lane) { c.lane = ly; st.top = LANES[ly].y + 1 + "px"; } } }
  else if (drag.mode === "trimR") { c.dur = Math.max(0.1, snapT(drag.s0 + drag.d0 + dx, c) - c.start); st.width = c.dur * zoom + "px"; }
  else { const end = drag.s0 + drag.d0, ns = clamp(snapT(drag.s0 + dx, c), 0, end - 0.1), shift = drag.s0 - ns; c.start = ns; c.dur = end - ns; const k = JSON.parse(drag.k0); for (const p in k) k[p].forEach((q) => { q.t += shift; }); c.keys = k; st.left = ns * zoom + "px"; st.width = c.dur * zoom + "px"; }
  draw();
});
const endDrag = () => { const d = drag; drag = null; if (d?.moved) changed(); };
$("tlin").addEventListener("pointerup", endDrag); $("tlin").addEventListener("pointercancel", endDrag);
$("tlin").addEventListener("click", (e) => { if (!e.target.closest(".clip") && !e.target.closest(".ruler") && sel) { sel = null; drawTL(); drawInsp(); } });

/* ---------- Add and edit actions ---------- */
function addScene(type) { snap(); const bg = type === "gradient" || type === "tunnel3d"; const c = mkScene(type, t, bg ? Math.max(3, P.dur - t) : 3); P.clips.push(c); sel = c.id; changed(); }
async function previewSfx(name) { actx ??= new AC(); await actx.resume(); const s = actx.createBufferSource(); s.buffer = await sfxBuf(name); s.connect(actx.destination); s.start(); }
function addSfx(name) { snap(); const c = mkSfx(name, t); P.clips.push(c); sel = c.id; changed(); previewSfx(name); }
function splitAt() {
  const c = selClip(); if (!c || c.kind !== "scene" || t <= c.start + 0.1 || t >= c.start + c.dur - 0.1) return toast("info", "Move the playhead inside the clip", "Select a scene and place the playhead where you want the cut.");
  snap(); const b = JSON.parse(JSON.stringify(c)), cut = t - c.start; b.id = uid(); b.start = t; b.dur = c.dur - cut; c.dur = cut;
  for (const k in b.keys) b.keys[k] = b.keys[k].map((q) => ({ ...q, t: q.t - cut })); c.out = { type: "none", d: 0.3 }; b.in = { type: "none", d: 0.3 }; P.clips.push(b); changed();
}
function dupClip() { const c = selClip(); if (!c) return; snap(); const b = JSON.parse(JSON.stringify(c)); b.id = uid(); b.start = c.start + c.dur; P.clips.push(b); sel = b.id; changed(); }
function delClip() { const c = selClip(); if (!c) return; snap(); P.clips = P.clips.filter((k) => k !== c); sel = null; changed(); }
$("split").onclick = splitAt; $("dup").onclick = dupClip; $("del").onclick = delClip; $("undo").onclick = undo; $("redo").onclick = redoIt;
$("zin").onclick = () => { zoom = clamp(zoom * 1.4, 20, 400); drawTL(); }; $("zout").onclick = () => { zoom = clamp(zoom / 1.4, 20, 400); drawTL(); };
$("play").onclick = play; $("scrub").oninput = () => seek(($("scrub").value / 1000) * P.dur); $("export").onclick = exportVideo;
function drawSfxChips() { $("addSfx").innerHTML = ""; for (const k of Object.keys(SFX)) { const b = el("button", "chip"); b.textContent = k; b.onclick = () => addSfx(k); $("addSfx").appendChild(b); } }

/* ---------- Inspector: look, timing, keyframes, sound ---------- */
let kp = null;
const fld = (label, ...n) => { const d = el("div", "fld"), s = el("span"); s.textContent = label; d.append(s, ...n); return d; };
function numIn(v, step, min, max, fn) { const i = el("input", "in"); i.type = "number"; i.step = step; i.value = +(+v).toFixed(3); i.onchange = () => { snap(); fn(clamp(parseFloat(i.value) || 0, min, max)); }; return i; }
function sliderIn(v, min, max, step, fn) {
  const w = el("div", "two"), r = el("input"), o = el("input", "in"); r.type = "range"; o.type = "number"; for (const x of [r, o]) { x.min = min; x.max = max; x.step = step; x.value = v; }
  const setP = () => r.style.setProperty("--p", ((r.value - min) / (max - min)) * 100 + "%"); setP(); r.onpointerdown = snap; r.oninput = () => { o.value = r.value; setP(); fn(+r.value); };
  o.onchange = () => { snap(); r.value = o.value = clamp(parseFloat(o.value) || 0, min, max); setP(); fn(+r.value); }; w.append(r, o); return w;
}
function selIn(opts, v, fn) { const s = el("select", "in"); for (const o of opts) { const op = el("option"); op.value = op.textContent = o; s.appendChild(op); } s.value = v; s.onchange = () => { snap(); fn(s.value); }; return s; }
function upsertKey(c, k, lt, v) { const ks = (c.keys[k] ||= []), ex = ks.find((q) => Math.abs(q.t - lt) < 0.02); if (ex) ex.v = v; else ks.push({ t: +lt.toFixed(3), v, e: "easeInOut" }); ks.sort((a, b) => a.t - b.t); }
function drawInsp() {
  const box = $("inspbody"), c = selClip(); box.innerHTML = "";
  if (!c) { $("inspcap").textContent = ""; box.innerHTML = '<p class="note">Select a clip on the timeline to change its look, timing, keyframes and sound.</p>'; return; }
  const isS = c.kind === "scene", isM = c.kind === "music"; $("inspcap").textContent = isS ? SCENES[c.type].name : isM ? "Beat" : "Sound effect: " + c.name;
  box.append(fld("Start", numIn(c.start, 0.05, 0, 600, (v) => { c.start = v; changed(); })));
  if (isS || isM) box.append(fld("Duration", numIn(c.dur, 0.05, 0.1, 600, (v) => { c.dur = v; changed(); })));
  if (isS) box.append(fld("Layer", selIn(["1", "2", "3"], String(c.lane + 1), (v) => { c.lane = +v - 1; changed(); })));
  if (isM) { box.append(fld("Tempo", sliderIn(c.bpm, 60, 160, 1, (v) => { c.bpm = v; soft(); })), fld("Style", selIn(["drive", "pulse", "minimal"], c.style, (v) => { c.style = v; changed(false); })), fld("Volume dB", sliderIn(c.tf.gain, -30, 6, 0.5, (v) => { c.tf.gain = v; soft(); }))); return; }
  if (isS) for (const [k, d] of Object.entries(SCENES[c.type].props)) {
    let n;
    if (d.t === "num") n = sliderIn(c.props[k], d.min, d.max, d.step, (v) => { c.props[k] = v; soft(); });
    else if (d.t === "color") { n = el("input"); n.type = "color"; n.value = c.props[k]; let first = true; n.onfocus = () => { first = true; }; n.oninput = () => { if (first) { snap(); first = false; } c.props[k] = n.value; soft(); }; }
    else if (d.t === "text") { n = el("textarea", "in"); n.value = c.props[k]; let first = true; n.onfocus = () => { first = true; }; n.oninput = () => { if (first) { snap(); first = false; } c.props[k] = n.value; soft(); }; n.onchange = () => drawTL(); }
    else if (d.t === "sel") n = selIn(d.o, c.props[k], (v) => { c.props[k] = v; soft(); });
    else { n = el("input", "in"); n.type = "file"; n.accept = "image/*"; n.onchange = async () => { const f = n.files[0]; if (!f) return; const id = uid(); await vput("img/" + id, f); snap(); c.props[k] = id; delete imgs[id]; changed(); }; }
    box.append(fld(k === "c1" ? "Color 1" : k === "c2" ? "Color 2" : k[0].toUpperCase() + k.slice(1), n));
  } else {
    box.append(fld("Sound", selIn(Object.keys(SFX), c.name, (v) => { c.name = v; c.dur = SFX[v].dur; changed(); previewSfx(v); })), fld("Volume dB", sliderIn(c.tf.gain, -30, 12, 0.5, (v) => { c.tf.gain = v; soft(); })));
    const b = el("button", "chip" + (c.spatial ? " on" : "")); b.textContent = "3D positional sound"; b.onclick = () => { snap(); c.spatial = !c.spatial; changed(); }; box.append(fld("Spatial", b));
  }
  if (isS) { for (const w of ["in", "out"]) box.append(fld(w === "in" ? "Enter" : "Exit", selIn(["none", "fade", "slide", "zoom", "pop"], c[w].type, (v) => { c[w].type = v; soft(); }), numIn(c[w].d, 0.05, 0.05, 3, (v) => { c[w].d = v; soft(); }))); box.append(fld("Echo trail", sliderIn(c.fx?.echo || 0, 0, 8, 1, (v) => { (c.fx ||= { step: 0.035 }).echo = v; soft(); }))); }
  // keyframes
  const props = isS ? [["x", "X", -1, 1, 0.01], ["y", "Y", -1, 1, 0.01], ["scale", "Scale", 0.05, 4, 0.01], ["rot", "Rotate", -360, 360, 1], ["opacity", "Opacity", 0, 1, 0.01]] : [["pan", "Pan", -1, 1, 0.01]];
  if (!props.some((p) => p[0] === kp)) kp = props[0][0];
  const lt = clamp(t - c.start, 0, c.dur), cur = props.find((p) => p[0] === kp), row = el("div", "chips", { margin: "16px 0 6px" });
  props.forEach(([k, n]) => { const b = el("button", "chip" + (k === kp ? " on" : "")); b.textContent = n + (c.keys[k]?.length ? " ◆" : ""); b.onclick = () => { kp = k; drawInsp(); }; row.appendChild(b); });
  box.append(el("p", "note", { margin: "14px 0 0" }), row); box.lastChild.previousSibling.textContent = "Motion and keyframes";
  const hasK = !!c.keys[kp]?.length, vIn = numIn(val(c, kp, lt), cur[4], cur[2], cur[3], (v) => { if (hasK) upsertKey(c, kp, lt, v); else c.tf[kp] = v; changed(false); });
  box.append(fld("At playhead", vIn));
  const bar = el("div", "row"), add = el("button", "btn sm"); add.textContent = "Add keyframe here"; add.onclick = () => { snap(); upsertKey(c, kp, lt, +val(c, kp, lt)); changed(false); };
  const clr = el("button", "btn sm txt"); clr.textContent = "Clear keyframes"; clr.onclick = () => { snap(); if (c.keys[kp]?.length) c.tf[kp] = val(c, kp, lt); delete c.keys[kp]; changed(false); }; bar.append(add, clr); box.append(bar);
  for (const [i, q] of (c.keys[kp] || []).entries()) {
    const r = el("div", "kfrow"), ti = el("input", "in"), vi = el("input", "in"), ei = selIn(Object.keys(EASE), q.e || "linear", (v) => { q.e = v; soft(); }), x = el("button", "x"); ti.type = vi.type = "number"; ti.step = 0.05; vi.step = cur[4]; ti.value = q.t; vi.value = q.v; x.textContent = "×";
    ti.onchange = () => { snap(); q.t = Math.max(0, parseFloat(ti.value) || 0); c.keys[kp].sort((a, b) => a.t - b.t); changed(false); }; vi.onchange = () => { snap(); q.v = clamp(parseFloat(vi.value) || 0, cur[2], cur[3]); changed(false); }; x.onclick = () => { snap(); c.keys[kp].splice(i, 1); if (!c.keys[kp].length) delete c.keys[kp]; changed(false); }; r.append(ti, vi, ei, x); box.append(r);
  }
}

/* ---------- Voiceover, captions, projects ---------- */
async function libItems() { const o = []; for (const x of await vlist()) if (x.k.startsWith("outm/")) { try { o.push(JSON.parse(await (await vget(x.k)).text())); } catch {} } return o.sort((a, b) => b.created - a.created); }
async function drawVoiceSel() {
  const s = $("vsel"); s.innerHTML = '<option value="">No voiceover</option>'; for (const m of await libItems()) { const o = el("option"); o.value = m.id; o.textContent = `${m.title} (${fmtT(m.dur).slice(0, -2)})`; s.appendChild(o); } s.value = P.voice.lib || "";
}
function syncFields() {
  P.hud ||= newProject().hud; $("hudb").value = P.hud.brand; $("hudr").value = P.hud.right; $("hudh").value = P.hud.handle; $("hudon").classList.toggle("on", P.hud.on); $("hudtc").classList.toggle("on", P.hud.tc);
  $("pname").value = P.name; $("vgain").value = P.voice.gain; $("capsz").value = P.caps.size; $("capy").value = P.caps.y; $("capc").value = P.caps.color; $("caph").value = P.caps.hi;
  $("capon").classList.toggle("on", P.caps.on); $("capup").classList.toggle("on", P.caps.upper); drawVoiceSel();
  for (const id of ["vgain", "capsz", "capy"]) $(id).style.setProperty("--p", (($(id).value - $(id).min) / ($(id).max - $(id).min)) * 100 + "%");
}
$("hudon").onclick = () => { snap(); P.hud.on = !P.hud.on; syncFields(); soft(); }; $("hudtc").onclick = () => { snap(); P.hud.tc = !P.hud.tc; syncFields(); soft(); };
for (const [id, k] of [["hudb", "brand"], ["hudr", "right"], ["hudh", "handle"]]) $(id).oninput = () => { P.hud[k] = $(id).value; soft(); };
$("pname").onchange = () => { P.name = $("pname").value.trim() || "Untitled reel"; save(); drawProjSel(); };
$("vsel").onchange = async () => { snap(); P.voice.lib = $("vsel").value || null; await loadVoice(P.voice.lib); changed(); };
$("vgain").oninput = () => { P.voice.gain = +$("vgain").value; syncFields(); soft(); };
$("capon").onclick = () => { snap(); P.caps.on = !P.caps.on; syncFields(); soft(); }; $("capup").onclick = () => { snap(); P.caps.upper = !P.caps.upper; syncFields(); soft(); };
for (const [id, k] of [["capsz", "size"], ["capy", "y"]]) $(id).oninput = () => { P.caps[k] = +$(id).value; syncFields(); soft(); };
$("capc").oninput = () => { P.caps.color = $("capc").value; soft(); }; $("caph").oninput = () => { P.caps.hi = $("caph").value; soft(); };
async function projList() { const o = []; for (const x of await vlist()) if (x.k.startsWith("proj/")) { try { const j = JSON.parse(await (await vget(x.k)).text()); o.push({ id: j.id, name: j.name }); } catch {} } return o; }
async function drawProjSel() { const s = $("psel"); s.innerHTML = ""; for (const p of await projList()) { const o = el("option"); o.value = p.id; o.textContent = p.name; s.appendChild(o); } if (![...s.options].some((o) => o.value === P.id)) { const o = el("option"); o.value = P.id; o.textContent = P.name; s.appendChild(o); } s.value = P.id; }
async function openProject(json) { P = typeof json === "string" ? JSON.parse(json) : json; hist = []; redo = []; sel = null; t = 0; await loadVoice(P.voice.lib); syncFields(); changed(false); drawProjSel(); }
$("psel").onchange = async () => { const b = await vget("proj/" + $("psel").value); if (b) openProject(await b.text()); };
$("pnew").onclick = async () => { await openProject(newProject()); save(); };
$("pdup").onclick = async () => { const n = JSON.parse(JSON.stringify(P)); n.id = uid(); n.name += " copy"; await openProject(n); save(); };
$("pdel").onclick = async () => { await vdel("proj/" + P.id); const l = await projList(); if (l.length) { const b = await vget("proj/" + l[0].id); openProject(await b.text()); } else openProject(newProject()); toast("ok", "Project deleted", "The voiceover stays in your Library."); };

/* ---------- Reference-style scenes: monochrome, HUD, 3D cards, stats ---------- */
const THEME = { t: "sel", v: "light", o: ["light", "dark"] };
const DEFAULT_ITEMS = "Premium | Connect. Chat. Create. | Feed, chats, ad-free browsing, AI images and code tools. | ANDROID 6.0+,38-42 MB,FREE | GET IT FREE | v2.9.0\nCodeChecker | Find the error before your app does. | Java, JavaScript, Sketchware. Offline, or cloud compile. | ANDROID 8.0+,JAVA / JS,FREE | GET IT FREE | v2.0\nAPK Builder | Turn any website into an Android app. | URL to signed APK, on phone. No cloud, no PC. | ANDROID 8.0+,11.2 MB,FREE | GET IT FREE | v2.0";
const parseItems = (txt) => String(txt).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const f = l.split("|").map((x) => x.trim()); return { name: f[0] || "App", tag: f[1] || "", desc: f[2] || "", tags: (f[3] || "").split(",").map((x) => x.trim()).filter(Boolean), cta: f[4] || "GET IT FREE", ver: f[5] || "v1.0" }; });
function drawCard(g, w, h, items, i, s, depth) {
  const it = items[i % items.length], n = items.length, x = -w / 2, y = -h / 2, pad = 34 * s; g.save(); g.beginPath(); g.roundRect(x, y, w, h, 38 * s); g.fillStyle = "#F2F2EE"; g.fill(); g.clip();
  g.textBaseline = "top"; g.fillStyle = "rgba(0,0,0,.5)"; g.font = `500 ${19 * s}px ${MONO}`; g.textAlign = "left"; g.fillText(`${String(i % n + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`, x + pad, y + pad); g.textAlign = "right"; g.fillText(it.ver, x + w - pad, y + pad);
  const iy = y + pad + 40 * s, is = 92 * s; g.fillStyle = "#0b0b0b"; g.beginPath(); g.roundRect(x + pad, iy, is, is, 22 * s); g.fill(); g.fillStyle = "#f2f2ee"; g.font = `900 ${54 * s}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.name.slice(0, 1).toUpperCase(), x + pad + is / 2, iy + is / 2 + 2 * s);
  g.textAlign = "left"; g.textBaseline = "top"; g.fillStyle = "#0b0b0b"; g.font = `900 ${60 * s}px ${FONT}`; g.fillText(it.name, x + pad, iy + is + 20 * s); g.fillStyle = "rgba(0,0,0,.5)"; g.font = `500 ${19 * s}px ${MONO}`; g.fillText("by SilencoreX", x + pad, iy + is + 90 * s);
  g.fillStyle = "#0b0b0b"; g.font = `800 ${42 * s}px ${FONT}`; const tl = wrap(g, it.tag, w - pad * 2).slice(0, 3), ty = iy + is + 128 * s; tl.forEach((l, k) => g.fillText(l, x + pad, ty + k * 50 * s));
  const cta = 76 * s, ctaY = y + h - pad - cta, by = ty + tl.length * 50 * s + 16 * s;
  if (depth > 0 && ctaY - by > 160 * s) { const bh = ctaY - by - 150 * s - 16 * s; g.fillStyle = "rgba(0,0,0,.07)"; g.beginPath(); g.roundRect(x + pad, by, w - pad * 2, ctaY - by - 70 * s, 26 * s); g.fill(); g.save(); g.translate(0, by + (ctaY - by - 70 * s) / 2); g.rotate(-0.1); drawPhone(g, (w - pad * 2) * 0.46, (ctaY - by - 70 * s) * 0.92, items, i + 1, s * 0.42, depth - 1); g.restore(); }
  else { g.fillStyle = "rgba(0,0,0,.5)"; g.font = `500 ${19 * s}px ${MONO}`; wrap(g, it.desc, w - pad * 2).slice(0, 2).forEach((l, k) => g.fillText(l, x + pad, by + k * 28 * s)); }
  let px = x + pad; const py = ctaY - 56 * s; g.font = `500 ${15 * s}px ${MONO}`; g.textBaseline = "middle";
  for (const tg of it.tags.slice(0, 3)) { const tw = g.measureText(tg).width + 26 * s, fill = /^free$/i.test(tg); g.beginPath(); g.roundRect(px, py - 15 * s, tw, 30 * s, 15 * s); if (fill) { g.fillStyle = "#0b0b0b"; g.fill(); g.fillStyle = "#f2f2ee"; } else { g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = 1.5 * s; g.stroke(); g.fillStyle = "#0b0b0b"; } g.textAlign = "left"; g.fillText(tg, px + 13 * s, py); px += tw + 8 * s; }
  g.fillStyle = "#0b0b0b"; g.beginPath(); g.roundRect(x + pad, ctaY, w - pad * 2, cta, cta / 2); g.fill(); g.fillStyle = "#f2f2ee"; g.font = `700 ${21 * s}px ${MONO}`; g.textAlign = "left"; g.fillText(it.cta, x + pad + 28 * s, ctaY + cta / 2); g.textAlign = "right"; g.fillText("\u2192", x + w - pad - 28 * s, ctaY + cta / 2);
  g.restore();
}
function drawPhone(g, w, h, items, idx, s, depth) {
  const b = Math.max(6, 12 * s * 1.6);
  g.save(); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 36 * s; g.shadowOffsetY = 20 * s; g.fillStyle = "#0b0b0b"; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 70 * s * 1.1); g.fill(); g.restore();
  g.save(); g.beginPath(); g.roundRect(-w / 2 + b, -h / 2 + b, w - b * 2, h - b * 2, 70 * s * 1.1 - b); g.clip(); g.fillStyle = "#F2F2EE"; g.fillRect(-w / 2, -h / 2, w, h); drawCard(g, w - b * 2, h - b * 2, items, idx, s, depth); g.restore();
  g.fillStyle = "#0b0b0b"; g.beginPath(); g.roundRect(-w * 0.16, -h / 2 + b + 8 * s, w * 0.32, 24 * s, 12 * s); g.fill();
}
Object.assign(SCENES, {
  bg: { name: "Background", lane: 0, props: { theme: THEME, grid: { t: "sel", v: "dots", o: ["none", "dots", "floor"] }, speed: { t: "num", v: 0.5, min: 0, max: 3, step: 0.1 } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], light = p.theme === "light"; g.fillStyle = th.bg; g.fillRect(-W, -H, W * 2, H * 2);
      const gr = g.createRadialGradient(0, 0, H * 0.08, 0, 0, H * 0.75); gr.addColorStop(0, `rgba(255,255,255,${light ? 0.4 : 0.05})`); gr.addColorStop(1, `rgba(0,0,0,${light ? 0.07 : 0.55})`); g.fillStyle = gr; g.fillRect(-W, -H, W * 2, H * 2);
      g.fillStyle = light ? "rgba(0,0,0,.26)" : "rgba(255,255,255,.17)";
      if (p.grid === "dots") { const sp = 44 * s, off = (lt * p.speed * 8 * s) % sp; for (let y = -H / 2 - sp; y < H / 2 + sp; y += sp) for (let x = -W / 2 - sp; x < W / 2 + sp; x += sp) { g.beginPath(); g.arc(x + off, y, 1.5 * s, 0, 7); g.fill(); } }
      else if (p.grid === "floor") { const rows = 15, ph = (lt * p.speed) % 1; for (let i = 0; i < rows; i++) { const z = (i + ph) / rows, k = z * z, y = H * 0.5 * k + H * 0.02, cols = 10, r = (0.8 + k * 3.4) * s; for (let j = -cols; j <= cols; j++) { const x = j * (W * 0.5 / cols) * (0.12 + k * 1.5); g.beginPath(); g.arc(x, y, r, 0, 7); g.arc(x, -y, r, 0, 7); g.fill(); } } }
    } },
  label: { name: "Label", lane: 2, props: { text: { t: "text", v: "[ 01 / 04 ]" }, size: { t: "num", v: 24, min: 10, max: 120, step: 1 }, theme: THEME, align: { t: "sel", v: "center", o: ["left", "center", "right"] }, spacing: { t: "num", v: 3, min: 0, max: 20, step: 0.5 } },
    draw(g, W, H, lt, p, c, s) { g.font = `500 ${p.size * s}px ${MONO}`; g.fillStyle = TH[p.theme].mut; g.textBaseline = "middle"; g.textAlign = p.align; try { g.letterSpacing = p.spacing * s + "px"; } catch {} g.fillText(p.text, p.align === "left" ? -W * 0.42 : p.align === "right" ? W * 0.42 : 0, 0); try { g.letterSpacing = "0px"; } catch {} } },
  bigtext: { name: "Big text", lane: 2, props: { text: { t: "text", v: "16" }, size: { t: "num", v: 420, min: 60, max: 800, step: 10 }, theme: THEME, extrude: { t: "num", v: 14, min: 0, max: 40, step: 1 }, align: { t: "sel", v: "center", o: ["left", "center", "right"] } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], u = clamp(lt / 0.7, 0, 1), e = EASE.backOut(u); g.save(); g.scale(0.75 + 0.25 * e, 0.75 + 0.25 * e); g.rotate((1 - EASE.easeOut(u)) * -0.12); g.globalAlpha *= Math.min(1, u * 3);
      let fs = p.size * s, lines; g.textBaseline = "middle"; g.textAlign = p.align;
      for (let k = 0; k < 14; k++) { g.font = `900 ${fs}px ${FONT}`; lines = wrap(g, p.text, W * 0.86); if (lines.length * fs * 0.98 <= H * 0.44 && lines.every((l) => g.measureText(l).width <= W * 0.86)) break; fs *= 0.88; }
      const x0 = p.align === "left" ? -W * 0.42 : p.align === "right" ? W * 0.42 : 0, lh = fs * 0.98, top = -(lines.length * lh) / 2;
      lines.forEach((ln, li) => { const y = top + lh * (li + 0.5); for (let d = p.extrude; d >= 1; d--) { g.fillStyle = p.theme === "light" ? `rgba(0,0,0,${0.06 + 0.018 * (p.extrude - d)})` : "rgba(255,255,255,.09)"; g.fillText(ln, x0 + d * 1.0 * s, y + d * 0.85 * s); } g.fillStyle = th.ink; g.fillText(ln, x0, y); });
      g.restore();
    } },
  stat: { name: "Stat", lane: 2, props: { value: { t: "num", v: 5, min: 0, max: 1000000, step: 1 }, prefix: { t: "text", v: "" }, suffix: { t: "text", v: "+" }, label: { t: "text", v: "PROJECTS BUILT" }, index: { t: "text", v: "[ 01 / 04 ]" }, theme: THEME, size: { t: "num", v: 380, min: 100, max: 700, step: 10 } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], v = Math.round(p.value * EASE.easeOut(clamp(lt / 1.0, 0, 1))), txt = p.prefix + v.toLocaleString("en-US") + p.suffix, u = clamp(lt / 0.5, 0, 1);
      g.textAlign = "center"; g.textBaseline = "middle"; g.save(); g.scale(0.9 + 0.1 * EASE.backOut(u), 0.9 + 0.1 * EASE.backOut(u)); g.font = `900 ${p.size * s}px ${FONT}`;
      for (let d = 12; d >= 1; d--) { g.fillStyle = p.theme === "light" ? `rgba(0,0,0,${0.05 + 0.02 * (12 - d)})` : "rgba(255,255,255,.08)"; g.fillText(txt, d * 1.1 * s, -H * 0.04 + d * 0.9 * s); } g.fillStyle = th.ink; g.fillText(txt, 0, -H * 0.04); g.restore();
      g.fillStyle = th.ink; g.font = `800 ${Math.max(26, p.size * 0.1) * s}px ${FONT}`; g.fillText(p.label.toUpperCase(), 0, H * 0.17); g.fillStyle = th.mut; g.font = `500 ${24 * s}px ${MONO}`; try { g.letterSpacing = 4 * s + "px"; } catch {} g.fillText(p.index, 0, -H * 0.25); try { g.letterSpacing = "0px"; } catch {}
    } },
  cards3d: { name: "Cards 3D", lane: 1, props: { items: { t: "text", v: DEFAULT_ITEMS }, per: { t: "num", v: 2.4, min: 0.8, max: 8, step: 0.1 } },
    draw(g, W, H, lt, p, c, s) {
      const items = parseItems(p.items), n = items.length; if (!n) return; const cw = W * 0.7, ch = H * 0.62, k = lt / p.per, i0 = Math.floor(k), f = k - i0, pos = i0 + EASE.easeInOut(clamp((f - 0.68) / 0.32, 0, 1));
      items.map((_, i) => { let d = i - (pos % n); d = ((((d + n / 2) % n) + n) % n) - n / 2; return { i, d }; }).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).forEach(({ i, d }) => {
        const ad = Math.min(Math.abs(d), 1), sg = Math.sign(d) || 1, yaw = ad * 1.25, x = sg * (ad * cw * 0.8 + Math.max(0, Math.abs(d) - 1) * cw * 0.2); if (Math.abs(d) > 1.6) return;
        g.save(); g.translate(x, 0); g.transform(Math.max(0.06, Math.cos(yaw)), -sg * Math.sin(yaw) * 0.09, 0, 1, 0, 0); drawCard(g, cw, ch, items, i, s, 0);
        g.fillStyle = `rgba(0,0,0,${Math.min(0.6, ad * 0.55)})`; g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 38 * s); g.fill(); g.restore();
      });
    } },
  phone: { name: "Phone", lane: 1, props: { items: { t: "text", v: DEFAULT_ITEMS }, per: { t: "num", v: 2.4, min: 0.8, max: 8, step: 0.1 }, tilt: { t: "num", v: -6, min: -45, max: 45, step: 1 }, nest: { t: "sel", v: "on", o: ["on", "off"] } },
    draw(g, W, H, lt, p, c, s) { const items = parseItems(p.items); if (!items.length) return; g.rotate((p.tilt * Math.PI) / 180); drawPhone(g, W * 0.62, H * 0.66, items, Math.floor(lt / p.per), s, p.nest === "on" ? 1 : 0); } },
  progress: { name: "Progress", lane: 2, props: { label: { t: "text", v: "UNLOCKS IN" }, value: { t: "num", v: 97, min: 0, max: 100, step: 1 }, theme: { t: "sel", v: "dark", o: ["light", "dark"] } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], v = p.value * EASE.easeInOut(clamp(lt / Math.max(0.5, c.dur * 0.8), 0, 1)), bw = W * 0.76; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = th.mut; g.font = `500 ${22 * s}px ${MONO}`; try { g.letterSpacing = 4 * s + "px"; } catch {} g.fillText(p.label, 0, -34 * s); try { g.letterSpacing = "0px"; } catch {}
      g.fillStyle = p.theme === "dark" ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.12)"; g.fillRect(-bw / 2, 0, bw, 4 * s); g.fillStyle = th.ink; g.fillRect(-bw / 2, 0, (bw * v) / 100, 4 * s); g.font = `500 ${22 * s}px ${MONO}`; g.fillText(Math.round(v) + "%", 0, 40 * s);
    } },
  lockcards: { name: "Locked cards", lane: 1, props: { items: { t: "text", v: "OmniView | Every file. One app. | LOCKED\nSilencoreX Store | Everything SilencoreX, in one place. | LOCKED" }, theme: { t: "sel", v: "dark", o: ["light", "dark"] } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], rows = String(p.items).split("\n").filter(Boolean).map((l) => l.split("|").map((x) => x.trim())), rw = W * 0.84, rh = 150 * s, gap = 28 * s, top = -((rows.length * rh + (rows.length - 1) * gap) / 2);
      rows.forEach((r, i) => {
        const u = EASE.easeOut(clamp((lt - i * 0.25) / 0.5, 0, 1)), y = top + i * (rh + gap) + (1 - u) * 40 * s; g.save(); g.globalAlpha *= u; g.fillStyle = p.theme === "dark" ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)"; g.strokeStyle = p.theme === "dark" ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.14)"; g.lineWidth = 1.5 * s; g.beginPath(); g.roundRect(-rw / 2, y, rw, rh, 30 * s); g.fill(); g.stroke();
        const lx = -rw / 2 + 56 * s, ly = y + rh / 2; g.strokeStyle = th.ink; g.lineWidth = 5 * s; g.beginPath(); g.arc(lx, ly - 12 * s, 13 * s, Math.PI, 0); g.stroke(); g.fillStyle = th.ink; g.beginPath(); g.roundRect(lx - 21 * s, ly - 12 * s, 42 * s, 34 * s, 7 * s); g.fill();
        g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = th.ink; g.font = `800 ${40 * s}px ${FONT}`; g.fillText(r[0] || "", lx + 52 * s, ly - 14 * s); g.fillStyle = th.mut; g.font = `500 ${18 * s}px ${MONO}`; g.fillText(r[1] || "", lx + 52 * s, ly + 26 * s);
        const bt = r[2] || "LOCKED"; g.font = `500 ${16 * s}px ${MONO}`; const bw = g.measureText(bt).width + 34 * s; g.strokeStyle = th.mut; g.beginPath(); g.roundRect(rw / 2 - bw - 30 * s, ly - 17 * s, bw, 34 * s, 17 * s); g.stroke(); g.fillStyle = th.ink; g.textAlign = "center"; g.fillText(bt, rw / 2 - bw / 2 - 30 * s, ly); g.restore();
      });
    } },
  logo: { name: "Logo", lane: 1, props: { src: { t: "img", v: "" }, word: { t: "text", v: "SilencoreX" }, sub: { t: "text", v: "SILENCOREX  /  ANDROID + WEB DEVELOPER\nFREE APPS  \u00b7  CLEAN WEBSITES" }, theme: THEME, size: { t: "num", v: 300, min: 80, max: 600, step: 10 } },
    draw(g, W, H, lt, p, c, s) {
      const th = TH[p.theme], sz = p.size * s, u = EASE.easeOut(clamp(lt / 0.9, 0, 1)); g.save(); g.translate(0, -H * 0.09); g.scale(Math.max(0.03, Math.sin((Math.PI / 2) * u)), 1);
      const bmp = getImg(p.src);
      const glyph = (dx, dy, col) => { g.save(); g.translate(dx, dy); g.strokeStyle = col; g.lineCap = "round"; g.lineWidth = sz * 0.1; g.beginPath(); g.moveTo(-sz * 0.3, -sz * 0.3); g.lineTo(sz * 0.3, sz * 0.3); g.stroke(); g.lineWidth = sz * 0.07; g.setLineDash([sz * 0.07, sz * 0.12]); g.beginPath(); g.moveTo(sz * 0.3, -sz * 0.3); g.lineTo(-sz * 0.3, sz * 0.3); g.stroke(); g.restore(); };
      if (bmp) { const k = Math.min(sz / bmp.width, sz / bmp.height); g.drawImage(bmp, -bmp.width * k / 2, -bmp.height * k / 2, bmp.width * k, bmp.height * k); }
      else { for (let d = 10; d >= 1; d--) glyph(d * 1.3 * s, d * 1.1 * s, p.theme === "light" ? `rgba(0,0,0,${0.05 + 0.02 * (10 - d)})` : "rgba(255,255,255,.08)"); glyph(0, 0, th.ink); }
      g.restore(); g.textAlign = "center"; g.textBaseline = "middle"; g.globalAlpha *= clamp((lt - 0.4) / 0.4, 0, 1);
      g.font = `700 ${sz * 0.27}px ${FONT}`; const a = p.word.slice(0, -1), bb = p.word.slice(-1), wa = g.measureText(a).width; g.font = `300 ${sz * 0.27}px ${FONT}`; const wb = g.measureText(bb).width, x0 = -(wa + wb) / 2, wy = H * 0.09 + sz * 0.16;
      g.textAlign = "left"; g.fillStyle = th.ink; g.font = `700 ${sz * 0.27}px ${FONT}`; g.fillText(a, x0, wy); g.font = `300 ${sz * 0.27}px ${FONT}`; g.fillText(bb, x0 + wa, wy);
      g.textAlign = "center"; g.fillStyle = th.mut; g.font = `500 ${19 * s}px ${MONO}`; try { g.letterSpacing = 3 * s + "px"; } catch {} String(p.sub).split("\n").forEach((l, i) => g.fillText(l, 0, wy + 54 * s + i * 30 * s)); try { g.letterSpacing = "0px"; } catch {}
    } },
});
for (const k of ["stat", "bigtext", "label", "cards3d", "phone", "progress", "lockcards", "logo", "bg"]) { /* ensure chips render for new scenes */ }


/* ---------- 3D objects chosen from the script. Same shapes and keywords as the cloud renderer (ai/shapes.py) ---------- */
const M3 = (() => {
  const TAU = Math.PI * 2, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const grid = (n, m) => { const f = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) f.push([i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m]); return f; };
  const tube = (path, r, n, m) => { const v = []; for (let i = 0; i < n; i++) { const u = TAU * i / n, c = path(u), d = nrm(sub(path(u + 0.01), c)), s = nrm(cross(d, [0, 0, 1.0001])), q = cross(d, s); for (let k = 0; k < m; k++) { const a = TAU * k / m; v.push([0, 1, 2].map((j) => c[j] + r * (Math.cos(a) * s[j] + Math.sin(a) * q[j]))); } } return { v, f: grid(n, m) }; };
  const merge = (ps) => { const v = [], f = []; for (const p of ps) { const o = v.length; v.push(...p.v); for (const x of p.f) f.push(x.map((i) => i + o)); } return { v, f }; };
  const cube = (c, s) => { s = Array.isArray(s) ? s : [s, s, s]; const v = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x * s[0] + c[0], y * s[1] + c[1], z * s[2] + c[2]]); return { v, f: [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] }; };
  const move = (m, c = [0, 0, 0], ry = 0, rz = 0) => ({ v: m.v.map(([x, y, z]) => { if (rz) [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)]; if (ry) [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)]; return [x + c[0], y + c[1], z + c[2]]; }), f: m.f });
  const triangulate = (poly) => {
    const n = poly.length; let ar = 0; for (let i = 0; i < n; i++) ar += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1];
    const idx = [...Array(n).keys()]; if (ar < 0) idx.reverse(); const out = [];
    const ins = (p, a, b, c) => { const d = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]), d1 = d(p, a, b), d2 = d(p, b, c), d3 = d(p, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
    for (let g = 0; idx.length > 3 && g < 5000; g++) { let cl = false; for (let k = 0; k < idx.length; k++) { const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length], A = poly[a], B = poly[b], C = poly[c]; if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) <= 1e-9) continue; if (idx.some((j) => j !== a && j !== b && j !== c && ins(poly[j], A, B, C))) continue; out.push([a, b, c]); idx.splice(k, 1); cl = true; break; } if (!cl) break; }
    if (idx.length === 3) out.push([...idx]); return out;
  };
  const extrude = (poly, depth) => { const n = poly.length, v = [...poly.map(([x, y]) => [x, y, depth / 2]), ...poly.map(([x, y]) => [x, y, -depth / 2])], f = []; for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, (i + 1) % n + n, i + n]); const tr = triangulate(poly); f.push(...tr, ...tr.map(([a, b, c]) => [a + n, b + n, c + n])); return { v, f }; };
  const lathe = (prof, n = 28) => { const v = [], f = []; for (const [r, y] of prof) for (let j = 0; j < n; j++) v.push([r * Math.cos(TAU * j / n), y, r * Math.sin(TAU * j / n)]); for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < n; j++) f.push([i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j]); return { v, f }; };
  const rrect = (w, h, r, k = 6) => { const p = []; for (const [cx, cy, a0] of [[w - r, h - r, 0], [-w + r, h - r, 90], [-w + r, -h + r, 180], [w - r, -h + r, 270]]) for (let i = 0; i <= k; i++) { const a = (a0 + 90 * i / k) * Math.PI / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return p; };
  const fit = (m, r = 1.7, flip = true) => { const mn = [0, 1, 2].map((k) => Math.min(...m.v.map((p) => p[k]))), mx = [0, 1, 2].map((k) => Math.max(...m.v.map((p) => p[k]))), c = mn.map((a, k) => (a + mx[k]) / 2), v0 = m.v.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]), R = Math.max(...v0.map((p) => Math.hypot(p[0], p[1], p[2]))) || 1; return { v: v0.map((p) => [p[0] / R * r, (flip ? -1 : 1) * p[1] / R * r, p[2] / R * r]), f: m.f }; };
  const crystal = () => { const g = (1 + Math.sqrt(5)) / 2, v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map((p) => nrm(p)), F = [], f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]; for (const [a, b, c] of f) { const k = v.length, n = nrm([v[a][0] + v[b][0] + v[c][0], v[a][1] + v[b][1] + v[c][1], v[a][2] + v[b][2] + v[c][2]]); v.push(n.map((x) => x * 1.55)); F.push([a, b, k], [b, c, k], [c, a, k]); } return { v, f: F }; };
  const SHAPES = {
    knot: () => tube((u) => [0.55 * (2 + Math.cos(3 * u)) * Math.cos(2 * u), 0.55 * (2 + Math.cos(3 * u)) * Math.sin(2 * u), 0.7 * Math.sin(3 * u)], 0.24, 60, 8),
    rings: () => merge([[1.6, 0], [1.25, 1], [0.9, 2]].map(([r, k]) => tube((u) => { const a = [r * Math.cos(u), r * Math.sin(u), 0]; return k === 0 ? a : k === 1 ? [a[2], a[0], a[1]] : [a[1], a[2], a[0]]; }, 0.09, 40, 6)).concat([cube([0, 0, 0], 0.32)])),
    crystal,
    helix: () => merge([...Array(23).keys()].flatMap((i) => [0, Math.PI].map((s) => cube([Math.cos(i * 0.55 + s) * 0.9, (i - 11) * 0.15, Math.sin(i * 0.55 + s) * 0.9], 0.13)))),
    cubes: () => merge([-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => cube([x * 0.78, y * 0.78, z * 0.78], 0.27))))),
    coin: () => fit(merge([[-0.62, 0.12], [-0.2, -0.1], [0.22, 0.08]].map(([y, dx]) => move(lathe([[0.001, 0], [1.1, 0], [1.1, 0.3], [0.9, 0.3], [0.001, 0.3]], 30), [dx, y, 0])).concat([move(lathe([[0.001, 0], [0.78, 0], [0.78, 0.05], [0.001, 0.05]], 30), [0.08, 0.52, 0])])), 1.75),
    phone: () => fit(merge([extrude(rrect(0.9, 1.6, 0.28), 0.22), move(extrude(rrect(0.2, 0.05, 0.04, 3), 0.28), [0, 1.38, 0]), move(extrude(rrect(0.28, 0.04, 0.03, 3), 0.26), [0, -1.38, 0])]), 1.75),
    globe: () => { const ring = (tl) => tube((u) => [1.75 * Math.cos(u), 1.75 * Math.sin(u) * Math.sin(tl), 1.75 * Math.sin(u) * Math.cos(tl)], 0.07, 60, 8); return fit(merge([lathe([...Array(13).keys()].map((i) => { const a = 0.0001 + (Math.PI - 0.0002) * i / 12; return [1.2 * Math.sin(a), -1.2 * Math.cos(a)]; }), 22), ring(0.45), ring(-0.5)]), 1.75, false); },
    bolt: () => fit(extrude([[0.35, 1.6], [-0.8, -0.1], [-0.08, -0.1], [-0.45, -1.6], [0.85, 0.3], [0.12, 0.3]], 0.55), 1.75),
    shield: () => { const o = [[-1, 1.1], [0, 1.45], [1, 1.1], [1, 0.1], [0.85, -0.6], [0, -1.55], [-0.85, -0.6], [-1, 0.1]]; return fit(merge([extrude(o, 0.5), extrude(o.map(([x, y]) => [x * 0.6, y * 0.6 - 0.02]), 0.66)]), 1.75); },
    heart: () => fit(extrude([...Array(48).keys()].map((i) => { const a = TAU * i / 48; return [16 * Math.sin(a) ** 3 / 11, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 11]; }), 0.6), 1.75),
    bars: () => fit(merge([cube([0, -1.05, 0], [1.55, 0.08, 0.6])].concat([0.6, 1.0, 0.8, 1.4, 1.95].map((h, i) => cube([-1.2 + i * 0.6, -1.0 + h, 0], [0.22, h, 0.3])))), 1.8),
    rocket: () => { const fin = extrude([[0, 0], [0.7, -0.7], [0.7, -1.15], [0, -0.6]], 0.08); return fit(merge([lathe([[0.001, -1], [0.5, -1], [0.5, 0.7], [0.42, 0.9], [0.001, 1.9]], 24), move(lathe([[0.46, 0], [0.55, 0], [0.55, 0.12], [0.46, 0.12]], 24), [0, -0.1, 0])].concat([0, 2.094, 4.189].map((a) => move(fin, [0.4 * Math.cos(a), -0.05, -0.4 * Math.sin(a)], a)))), 1.8); },
    star: () => { const p = [...Array(10).keys()].map((i) => { const r = i % 2 === 0 ? 1.55 : 0.68, a = Math.PI / 2 + i * Math.PI / 5; return [r * Math.cos(a), r * Math.sin(a)]; }); return fit(merge([extrude(p, 0.5), extrude(p.map(([x, y]) => [x * 0.5, y * 0.5]), 0.64)]), 1.75); },
    play: () => fit(merge([tube((u) => [1.35 * Math.cos(u), 1.35 * Math.sin(u), 0], 0.17, 56, 10), extrude([[-0.45, 0.75], [0.85, 0], [-0.45, -0.75]], 0.4)]), 1.75, false),
    clock: () => fit(merge([tube((u) => [1.3 * Math.cos(u), 1.3 * Math.sin(u), 0], 0.17, 56, 10), extrude(rrect(1.2, 1.2, 1.1, 8), 0.12), move(cube([0, 0.5, 0], [0.07, 0.55, 0.06]), [0, 0, 0.1]), move(cube([0.3, 0, 0], [0.4, 0.07, 0.06]), [0, 0, 0.1])]), 1.75),
    lock: () => fit(merge([cube([0, -0.45, 0], [1.0, 0.8, 0.4]), tube((u) => [0.62 * Math.cos(u), 0.62 * Math.sin(u) + 0.58, 0], 0.13, 44, 8), cube([0, -0.45, 0.42], [0.1, 0.28, 0.02])]), 1.75),
    search: () => fit(merge([tube((u) => [0.95 * Math.cos(u), 0.95 * Math.sin(u) + 0.35, 0], 0.17, 56, 10), move(cube([0, 0, 0], [0.16, 0.75, 0.16]), [0.95, -1.0, 0], 0, 0.78)]), 1.8),
    gear: () => fit(merge([extrude([...Array(48).keys()].map((i) => { const a = TAU * i / 48, r = Math.floor(i / 3) % 2 === 0 ? 1.55 : 1.2; return [r * Math.cos(a), r * Math.sin(a)]; }), 0.5), move(tube((u) => [0.5 * Math.cos(u), 0.5 * Math.sin(u), 0], 0.1, 30, 8), [0, 0, 0.3])]), 1.75, false),
    chat: () => fit(extrude([[-1.5, 0.95], [1.5, 0.95], [1.5, -0.5], [0.2, -0.5], [-0.5, -1.3], [-0.45, -0.5], [-1.5, -0.5]], 0.45), 1.75),
  };
  return { SHAPES, FLAT: new Set(["phone", "bolt", "shield", "heart", "star", "play", "clock", "lock", "search", "gear", "chat", "bars", "rocket"]) };
})();
const KEYS3 = {"coin": "money|rupee|rupay|₹|\\$|price|paisa|paise|cash|earn|income|salary|profit|sell|sale|cost|cheap|budget|invest|rich|dollar|\\bfree\\b|\\bpay\\b|पैसा|पैसे|रुपय|कमाई|कमा|फ्री|मुफ्त|मुफ़्त|कीमत", "phone": "phone|mobile|\\bapps?\\b|android|\\bios\\b|iphone|apk|download|install|screen|notification|ऐप|एप|फोन|मोबाइल|एंड्रॉयड|डाउनलोड", "globe": "world|global|internet|\\bweb\\b|online|website|countr|everyone|worldwide|international|network|nation|दुनिया|विश्व|इंटरनेट|वेबसाइट|देश|ऑनलाइन", "bolt": "\\bfast|speed|quick|instant|power|energy|lightning|turbo|boost|electric|charge|rapid|seconds|तेज़|तेज|जल्दी|पावर|बिजली|ताकत|ताक़त|एनर्जी", "shield": "\\bsafe|secur|protect|privacy|private|hack|virus|trust|guard|password|scam|fraud|सुरक्षा|सुरक्षित|प्राइवेसी|भरोसा|हैक", "lock": "\\block|unlock|secret|hidden|vault|\\bkey\\b|access|exclusive|लॉक|राज़|राज |सीक्रेट|छुपा", "heart": "love|\\blike|heart|health|\\bcare|family|friend|favou?rite|passion|feel|emotion|प्यार|दिल|मोहब्बत|सेहत|परिवार|दोस्त|पसंद", "bars": "\\bgrow|stats|statistic|numbers|result|sales|chart|\\bdata|\\brank|increase|percent|%|analytics|revenue|metric|views|followers|subscribers|ग्रोथ|बढ़|आंकड़े|नतीजे|प्रतिशत|फॉलोअर", "rocket": "launch|\\bstart|begin|rocket|startup|\\bbuil[dt]|\\bship|\\bnew\\b|\\bfirst|future|mission|scale|लॉन्च|शुरू|शुरुआत|नया|नई|भविष्य|बनाया|बनाना", "crystal": "\\bideas?\\b|think|thought|\\bai\\b|brain|smart|learn|knowledge|genius|creativ|insight|\\bmind|magic|आइडिया|सोच|दिमाग|ज्ञान|सीख|जादू", "clock": "\\btime|clock|\\bdays?\\b|hours?\\b|\\byears?\\b|\\bweeks?\\b|month|deadline|waiting|\\blate\\b|today|tomorrow|\\bage\\b|\\bold\\b|समय|घड़ी|दिन|साल|घंटा|महीना|वक़्त|वक्त|उम्र", "star": "\\bwin|\\bbest|\\btop\\b|\\bstars?\\b|rating|quality|premium|gold|champion|number one|perfect|award|success|famous|सबसे|बेस्ट|विजेता|सफल|जीत|सितारा", "play": "\\bplay|video|watch|\\breels?\\b|music|sound|voice|\\bsong|stream|youtube|record|film|movie|listen|वीडियो|रील|गाना|म्यूज़िक|आवाज़|आवाज|सुन|देख", "gear": "setting|\\btools?\\b|engine|system|process|automat|machine|\\bfix|repair|\\bcode|coding|developer|program|software|\\bbug|error|compile|debug|कोड|टूल|मशीन|सिस्टम|एरर|डेवलप", "search": "search|\\bfind|discover|\\blook|explor|research|where|खोज|ढूंढ|तलाश", "chat": "\\bchat|message|\\btalk|comment|reply|communit|conversation|discuss|\\bgroup|बात|चैट|मैसेज|कमेंट|कम्युनिटी|बोल", "knot": "\\bwhy\\b|\\bhow\\b|\\bwhat\\b|question|mystery|puzzle|confus|problem|stuck|\\?|क्यों|कैसे|क्या|सवाल|समस्या|उलझ", "cubes": "blocks?\\b|pieces|\\bsteps?\\b|modules?\\b|\\blist\\b|\\bthree\\b|\\b3\\b|collection|bundle|तीन|पैक", "rings": "connect|together|\\blink|cycle|\\bloop|circle|orbit|\\bteam|unite|balance|जुड़|साथ|चक्र|टीम", "helix": "\\bdna\\b|evolv|chang|transform|journey|बदल|सफर|सफ़र"};
const KRX = Object.fromEntries(Object.entries(KEYS3).map(([k, v]) => [k, new RegExp(v, "gi")]));
const CYCLE3 = ["knot", "crystal", "rings", "cubes", "helix"];
// The shape that best matches the meaning of a line. English, Hinglish and Hindi words.
function shapeFor(text, prev, i = 0) {
  const sc = []; for (const [name, rx] of Object.entries(KRX)) { const hits = [...String(text || "").matchAll(rx)]; if (hits.length) sc.push([-hits.length, hits[0].index, name]); }
  sc.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [, , n] of sc) if (n !== prev) return n; if (sc.length) return sc[0][2];
  return [0, 1, 2, 3, 4].map((k) => CYCLE3[(i + k) % 5]).find((c) => c !== prev);
}
const m3cache = {};
function draw3d(g, name, t, lt, color, size, spin) {
  const m = (m3cache[name] ??= M3.SHAPES[name]()), flat = M3.FLAT.has(name);
  const ay = (flat ? 0.9 * Math.sin(t * 1.1 * spin) : t * 0.9 * spin) + 2.2 * Math.pow(Math.max(0, 1 - lt / 0.6), 3), ax = flat ? 0.18 + 0.12 * Math.sin(t * 0.7) : 0.45 + 0.25 * Math.sin(t * 0.7);
  const k = 0.35 + 0.65 * (1 - Math.pow(Math.max(0, 1 - lt / 0.4), 3)), cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax), sc = size / 1440;
  const V = m.v.map(([x, y, z]) => { const x1 = x * cy + z * sy, z1 = -x * sy + z * cy; return [x1 * k, (y * cx - z1 * sx) * k, (y * sx + z1 * cx) * k]; }), P = V.map(([x, y, z]) => [x * 2500 / (z + 6) * sc, y * 2500 / (z + 6) * sc]);
  const [r0, g0, b0] = hex(color), L1 = nrm3([-0.6, -0.7, -0.5]), L2 = nrm3([0.9, 0.3, -0.15]), faces = m.f.map((f) => { const q = f.map((i) => V[i]), c = [0, 1, 2].map((j) => q.reduce((a, p) => a + p[j], 0) / q.length); return { f, q, c }; }).sort((a, b) => b.c[2] - a.c[2]);
  for (const { f, q, c } of faces) {
    let n = nrm3(crs(sub3(q[1], q[0]), sub3(q[2], q[0]))); const vw = nrm3([-c[0], -c[1], -6 - c[2]]); if (dot(n, vw) < 0) n = n.map((x) => -x);
    const hh = (L) => nrm3([L[0] + vw[0], L[1] + vw[1], L[2] + vw[2]]), d1 = Math.max(0, dot(n, L1)), d2 = Math.max(0, dot(n, L2)), s1 = Math.pow(Math.max(0, dot(n, hh(L1))), 40), s2 = Math.pow(Math.max(0, dot(n, hh(L2))), 12), rim = Math.pow(1 - clamp(dot(n, vw), 0, 1), 3);
    const lite = 0.55 * d2 + 0.8 * rim, hl = s1 * 230 + s2 * 70, col = `rgb(${Math.round(clamp(r0 * (0.07 + 0.75 * d1) + (r0 * 0.5 + 128) * lite + hl, 0, 255))},${Math.round(clamp(g0 * (0.07 + 0.75 * d1) + (g0 * 0.5 + 128) * lite + hl, 0, 255))},${Math.round(clamp(b0 * (0.07 + 0.75 * d1) + (b0 * 0.5 + 128) * lite + hl, 0, 255))})`;
    g.beginPath(); f.forEach((i, j) => (j ? g.lineTo(P[i][0], P[i][1]) : g.moveTo(P[i][0], P[i][1]))); g.closePath(); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.6; g.fill(); g.stroke();
  }
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
SCENES.model3d = { name: "3D object", lane: 1, props: { shape: { t: "sel", v: "crystal", o: Object.keys(M3.SHAPES) }, color: { t: "color", v: "#f2f2ee" }, size: { t: "num", v: 440, min: 80, max: 900, step: 10 }, spin: { t: "num", v: 1, min: 0, max: 4, step: 0.1 } }, draw(g, W, H, lt, p, c, s) { draw3d(g, p.shape, lt, lt, p.color, p.size * s, p.spin); } };

/* ---------- Agent: builds an editable reel in the reference style ---------- */
const keyPhrase = (s, n = 4) => s.replace(/[.!?,\u0964\u2026]+/g, " ").trim().split(/\s+/).slice(0, n).join(" ").toUpperCase();
const bgClip = (theme, a, b, i) => { const c = mkScene("bg", a, b - a, { theme, grid: i % 2 ? "floor" : "dots" }); c.in = { type: "fade", d: 0.2 }; return c; };
const pushKeys = (c, prop, from, to, d = 0.7, e = "easeOut") => { c.keys[prop] = [{ t: 0, v: from, e }, { t: d, v: to, e: "linear" }]; };
function agentLocal(phrases = []) {
  const ms = voiceMarks(); if (!ms.length) return toast("info", "Pick a voiceover first", "Choose one from your Library, or use the Launch reel template.");
  snap(); P.clips = []; const groups = []; let cur = null, prevShape = null;
  for (const m of ms) { if (!cur) cur = { s: m.start, e: m.end, txt: m.text }; else if (cur.e - cur.s >= 2.4) { groups.push(cur); cur = { s: m.start, e: m.end, txt: m.text }; } else { cur.e = m.end; cur.txt += " " + m.text; } }
  if (cur) groups.push(cur); const endT = P.voice.offset + voiceBuf.duration + 0.4, N = groups.length;
  groups.forEach((g, i) => {
    const a = i ? g.s - 0.05 : 0, b = i === N - 1 ? endT : groups[i + 1].s - 0.05, theme = i % 2 ? "dark" : "light", dur = b - a, ph = phrases[i] || {}, idx = `[ ${String(i + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")} ]`;
    P.clips.push(bgClip(theme, a, b, i));
    const lab = mkScene("label", a + 0.1, dur - 0.1, { text: idx, theme }); lab.tf.y = -0.3;
    const num = ph.stat ? null : g.txt.match(/(\d[\d,]*)\s*([+%]?)/), st = ph.stat || (num && +num[1].replace(/,/g, "") > 0 ? { value: +num[1].replace(/,/g, ""), suffix: num[2], label: (g.txt.slice(num.index + num[0].length).replace(/[.!?,\u0964]+/g, " ").trim().split(/\s+/).slice(0, 2).join(" ") || g.txt.slice(0, num.index).replace(/[.!?,\u0964]+/g, " ").trim().split(/\s+/).slice(-2).join(" ")).toUpperCase() } : null);
    if (st) { const c = mkScene("stat", a + 0.05, dur, { value: +st.value || 0, prefix: st.prefix || "", suffix: st.suffix || "", label: String(st.label || "").slice(0, 40), index: idx, theme, size: String(st.value).length > 3 ? 230 : 330 }); c.in = { type: "pop", d: 0.45 }; P.clips.push(c); for (let k = 0; k < 6; k++) P.clips.push(mkSfx("tick", a + 0.12 + k * 0.13, { gain: -14 })); P.clips.push(mkSfx("hit", a + 1.0, { gain: -8 })); }
    else {
      const shape = M3.SHAPES[ph.shape] ? ph.shape : shapeFor(g.txt, prevShape, i); prevShape = shape;
      const big = mkScene("bigtext", a + 0.05, dur, { text: (ph.title || keyPhrase(g.txt, 3)).slice(0, 40), size: i === 0 ? 150 : 120, theme }); big.in = { type: "pop", d: 0.45 }; big.tf.y = -0.2; lab.tf.y = -0.34;
      const obj = mkScene("model3d", a + 0.05, dur, { shape, color: theme === "light" ? "#1c1c1c" : "#f2f2ee", size: 300 }); obj.tf.y = 0.1; obj.in = { type: "pop", d: 0.5 };
      P.clips.push(lab, obj, big); P.clips.push(mkSfx(i % 2 ? "impact" : "hit", a + 0.02, { gain: i % 2 ? -7 : -5 }));
    }
    if (i) P.clips.push(mkSfx("whoosh", Math.max(0, a - 0.12), { gain: -10, spatial: true, pan: i % 2 ? -0.7 : 0.7 }));
  });
  P.clips.push(mkSfx("ding", endT - 0.5, { gain: -10 }), mkMusic(0, endT)); P.caps.on = true; P.caps.y = 0.8; P.hud.on = true; sel = null; changed(); toast("ok", "Reel built", `${N} scenes, sound effects and a beat. Tap any clip to edit it.`);
}
const DEFAULT_SPEC = {
  brand: "SILENCOREX", handle: "@SILENCOREX", right: "REEL / 2026", hook: { value: "16", label: "years old." }, logo: { word: "SilencoreX", sub: "YOUR NAME  /  ANDROID + WEB DEVELOPER\nFREE APPS  \u00b7  CLEAN WEBSITES" },
  cards: DEFAULT_ITEMS, stats: [{ value: 5, suffix: "+", label: "PROJECTS BUILT" }, { value: 0, prefix: "\u20b9", label: "TO DOWNLOAD" }], locked: { title: "TWO NEW LAUNCHES.", items: "OmniView | Every file. One app. | LOCKED\nSilencoreX Store | Everything SilencoreX, in one place. | LOCKED", percent: 97 },
};
function agentLaunch(sp) {
  sp = { ...DEFAULT_SPEC, ...sp }; snap(); P.clips = []; P.hud = { on: true, brand: sp.brand, right: sp.right, handle: sp.handle, tc: true }; P.caps.on = false; P.voice.lib = null; voiceBuf = null; marks = [];
  const S = (type, a, d, props, o = {}) => Object.assign(mkScene(type, a, d, props), o), add = (...c) => P.clips.push(...c), nCards = parseItems(sp.cards).length || 3, cardsDur = Math.max(5, nCards * 2.4);
  let T = 0; const hook = S("bigtext", 0.1, 3.0, { text: String(sp.hook.value), size: 560, theme: "light", extrude: 16 }), hl = S("bigtext", 0.6, 2.5, { text: sp.hook.label, size: 120, theme: "light", extrude: 0, align: "left" }); hl.tf.y = 0.13;
  add(bgClip("light", 0, 3.2, 1), hook, hl, mkSfx("hit", 0.1, { gain: -3 }), mkSfx("shimmer", 0.5, { gain: -12 })); T = 3.2;
  const lg = S("logo", T, 3.4, { word: sp.logo.word, sub: sp.logo.sub, theme: "light" }); add(bgClip("light", T, T + 3.4, 0), lg, mkSfx("impact", T, { gain: -6 }), mkSfx("shimmer", T + 0.5, { gain: -12 })); T += 3.4;
  add(bgClip("dark", T, T + cardsDur, 0), S("cards3d", T, cardsDur, { items: sp.cards }), mkSfx("whoosh", T - 0.1, { gain: -10 })); for (let k = 0; k < nCards - 1; k++) add(mkSfx("whoosh", T + 2.4 * (k + 0.7), { gain: -9, spatial: true, pan: k % 2 ? 0.7 : -0.7 }), mkSfx("tick", T + 2.4 * (k + 1), { gain: -10 })); T += cardsDur;
  sp.stats.slice(0, 4).forEach((s, i, all) => { const c = S("stat", T, 3.6, { value: +s.value || 0, prefix: s.prefix || "", suffix: s.suffix || "", label: s.label || "", index: `[ ${String(i + 1).padStart(2, "0")} / ${String(all.length).padStart(2, "0")} ]`, theme: "light" }); c.in = { type: "pop", d: 0.45 }; add(bgClip("light", T, T + 3.6, 1), c, mkSfx("hit", T + 1.0, { gain: -6 })); for (let k = 0; k < 6; k++) add(mkSfx("tick", T + 0.1 + k * 0.13, { gain: -14 })); T += 3.6; });
  const ttl = S("title", T + 0.1, 4, { text: sp.locked.title, size: 96, color: "#f2f2ee", anim: "words" }); ttl.tf.y = -0.3; const lc = S("lockcards", T, 4.2, { items: sp.locked.items }); lc.tf.y = -0.02; const pg = S("progress", T + 0.3, 3.9, { value: +sp.locked.percent || 97 }); pg.tf.y = 0.3;
  add(bgClip("dark", T, T + 4.2, 0), ttl, lc, pg, mkSfx("whoosh", T - 0.1, { gain: -10 }), mkSfx("riser", T + 1.6, { gain: -14 })); T += 4.2;
  add(bgClip("light", T, T + 2.6, 1), S("logo", T, 2.6, { word: sp.logo.word, sub: "", theme: "light" }), mkSfx("boom", T, { gain: -6 })); T += 2.6; add(mkMusic(0, T)); sel = null; fitDur(); changed(); syncFields(); toast("ok", "Launch reel built", `${fmtT(P.dur).slice(0, -2)} long. Every text, card, number and sound is editable.`);
}
async function askLLM(system, user) {
  const prov = store.get("ai_p", "anthropic"), key = store.get("ai_k", ""), model = store.get("ai_m", ""); if (prov === "device" || !key) throw new Error("Build with AI needs an API key. Save one in the Studio under AI writer, AI settings.");
  if (prov === "anthropic") { const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model: model || "claude-sonnet-5-5", max_tokens: 3000, system, messages: [{ role: "user", content: user }] }) }), j = await r.json(); if (!r.ok) throw new Error(j.error?.message || "The provider returned " + r.status); return j.content.filter((b) => b.type === "text").map((b) => b.text).join(""); }
  const base = (store.get("ai_u", "") || "https://api.openai.com/v1").replace(/\/$/, ""), r = await fetch(base + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key }, body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) }), j = await r.json(); if (!r.ok) throw new Error(j.error?.message || "The provider returned " + r.status); return j.choices?.[0]?.message?.content || "";
}
const parseJSON = (txt) => { const m = String(txt).match(/\{[\s\S]*\}|\[[\s\S]*\]/); if (!m) throw new Error("The AI did not return a usable plan. Try again."); return JSON.parse(m[0]); };
async function agentAI() {
  const brief = $("brief").value.trim(), extra = PACKS.map((p) => p.instructions).filter(Boolean).join("\n"), hasV = voiceMarks().length; $("agentAI").disabled = true; $("agentAI").textContent = "Directing";
  try {
    if (hasV) {
      const groups = []; let cur = null; for (const m of voiceMarks()) { if (!cur) cur = { s: m.start, e: m.end, txt: m.text }; else if (cur.e - cur.s >= 2.4) { groups.push(cur); cur = { s: m.start, e: m.end, txt: m.text }; } else { cur.e = m.end; cur.txt += " " + m.text; } } if (cur) groups.push(cur);
      const out = parseJSON(await askLLM(`You are a motion-graphics director for a monochrome vertical reel. For each numbered section of the voiceover return a short punchy on-screen title (max 4 words, uppercase) or, when the section states a number, a stat. Also choose the 3D object that matches the meaning of the section, one of: coin, phone, globe, bolt, shield, lock, heart, bars, rocket, crystal, clock, star, play, gear, search, chat, knot, cubes, rings, helix, and never the same one twice in a row. Reply with ONLY a JSON array with one object per section: {"title":"...","shape":"...","stat":{"value":number,"prefix":"","suffix":"","label":"..."}|null}. ${extra}`, JSON.stringify({ brief, sections: groups.map((g, i) => ({ i, text: g.txt })) })));
      agentLocal(out.map((o) => ({ title: o?.title, shape: o?.shape, stat: o?.stat && +o.stat.value ? o.stat : null })));
    } else {
      const sp = parseJSON(await askLLM(`You write content for a 28 second monochrome product launch reel. Reply with ONLY a JSON object with keys: brand, handle, right, hook{value,label}, logo{word,sub}, cards (a string, one line per card: Name | headline | description | TAG1,TAG2,FREE | CTA | version), stats (array of 2 to 4 of {value,prefix,suffix,label}), locked{title,items (a string, one line per item: Name | subtitle | LOCKED),percent}. Keep every text short. ${extra}`, brief || "A developer launching free apps"));
      agentLaunch(sp);
    }
  } catch (e) { toast("err", "The agent could not finish", e.message || String(e), 8000); }
  finally { $("agentAI").disabled = false; $("agentAI").textContent = "Build with AI"; }
}
$("agentLocal").onclick = () => (voiceMarks().length ? agentLocal() : agentLaunch({})); $("agentAI").onclick = agentAI;

/* ---------- Skill packs: data-only templates, sound effects and agent notes from GitHub ---------- */
let PACKS = []; const BASE_SFX = new Set(Object.keys(SFX));
function cleanPack(j) {
  if (!j || typeof j !== "object") throw new Error("That file is not a skill pack.");
  const str = (s, n) => String(s ?? "").slice(0, n), num = (v, a, b, d) => { v = +v; return Number.isFinite(v) ? clamp(v, a, b) : d; };
  const tfc = (o = {}) => ({ x: num(o.x, -2, 2, 0), y: num(o.y, -2, 2, 0), scale: num(o.scale, 0.05, 6, 1), rot: num(o.rot, -720, 720, 0), opacity: num(o.opacity, 0, 1, 1) });
  const keys = (o = {}) => { const r = {}; for (const k of ["x", "y", "scale", "rot", "opacity"]) if (Array.isArray(o[k])) r[k] = o[k].slice(0, 16).map((q) => ({ t: num(q.t, 0, 60, 0), v: num(q.v, -10, 10, 0), e: EASE[q.e] ? q.e : "linear" })).sort((a, b) => a.t - b.t); return r; };
  const tr = (o = {}, d) => ({ type: ["none", "fade", "slide", "zoom", "pop"].includes(o.type) ? o.type : d, d: num(o.d, 0.05, 2, 0.3) });
  const out = { id: uid(), name: str(j.name, 60) || "Skill pack", instructions: str(j.instructions, 2000), templates: [], sfx: {} };
  for (const tpl of (j.templates || []).slice(0, 30)) {
    const clips = []; for (const c of (tpl.clips || []).slice(0, 14)) { const d = SCENES[c.type]; if (!d) continue; const props = {}; for (const [k, def] of Object.entries(d.props)) if (c.props && k in c.props) props[k] = def.t === "num" ? num(c.props[k], def.min, def.max, def.v) : def.t === "color" ? (/^#[0-9a-f]{6}$/i.test(c.props[k]) ? c.props[k] : def.v) : def.t === "sel" ? (def.o.includes(c.props[k]) ? c.props[k] : def.v) : def.t === "img" ? "" : str(c.props[k], 600); clips.push({ type: c.type, dt: num(c.dt, 0, 60, 0), dur: num(c.dur, 0.1, 60, 3), lane: c.lane == null ? undefined : clamp(Math.round(+c.lane) || 0, 0, 2), props, tf: tfc(c.tf), keys: keys(c.keys), in: tr(c.in, "fade"), out: tr(c.out, "none") }); }
    if (clips.length) out.templates.push({ name: str(tpl.name, 40) || "Template", clips });
  }
  for (const [name, rec] of Object.entries(j.sfx || {}).slice(0, 30)) {
    if (!/^[\w -]{1,24}$/.test(name)) continue; const layers = [];
    for (const L of (rec.layers || []).slice(0, 6)) { if (!["noise", "sine", "square", "sawtooth", "triangle"].includes(L.src)) continue; const f = Array.isArray(L.f) ? [num(L.f[0], 20, 12000, 440), num(L.f[1], 20, 12000, 440)] : undefined, fl = L.filter && ["lowpass", "highpass", "bandpass"].includes(L.filter.type) && Array.isArray(L.filter.f) ? { type: L.filter.type, f: [num(L.filter.f[0], 20, 16000, 1000), num(L.filter.f[1], 20, 16000, 1000)], q: num(L.filter.q, 0.1, 20, 1) } : undefined; layers.push({ src: L.src, f, dur: num(L.dur, 0.02, 6, 0.3), t0: num(L.t0, 0, 5, 0), filter: fl, env: { a: num(L.env?.a, 0.001, 6, 0.01), peak: num(L.env?.peak, 0, 1.2, 0.8) }, gain: num(L.gain, 0, 1.5, 1), rep: L.rep ? { n: Math.round(num(L.rep.n, 1, 24, 1)), gap: num(L.rep.gap, 0.02, 1, 0.1) } : undefined }); }
    if (layers.length) out.sfx[name] = { dur: num(rec.dur, 0.05, 6, 1), layers };
  }
  return out;
}
function rawUrl(u) {
  u = u.trim(); let m;
  if ((m = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/))) return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`;
  if ((m = u.match(/^(?:https?:\/\/)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/)) && !/\.json$/i.test(u)) return `https://raw.githubusercontent.com/${m[1]}/${m[2]}/HEAD/silencorex-skills.json`;
  if (/^https?:\/\/(raw\.githubusercontent\.com|gist\.githubusercontent\.com)\//.test(u)) return u; throw new Error("Use a GitHub repo like user/repo, or a link to a .json file on GitHub.");
}
async function loadSkills() {
  PACKS = []; for (const k of Object.keys(SFX)) if (!BASE_SFX.has(k)) delete SFX[k];
  for (const x of await vlist()) if (x.k.startsWith("skill/")) { try { const p = JSON.parse(await (await vget(x.k)).text()); PACKS.push(p); Object.assign(SFX, p.sfx); } catch {} }
  drawSfxChips(); drawTpl(); drawSkills();
}
function drawTpl() {
  const box = $("addTpl"); box.innerHTML = ""; const all = PACKS.flatMap((p) => p.templates.map((tp) => ({ tp, p }))); $("tplWrap").hidden = !all.length;
  for (const { tp } of all) { const b = el("button", "chip"); b.textContent = tp.name; b.onclick = () => { snap(); let first = null; for (const d of tp.clips) { const c = mkScene(d.type, t + d.dt, d.dur, d.props, d.lane); c.tf = { ...c.tf, ...d.tf }; c.keys = JSON.parse(JSON.stringify(d.keys)); c.in = { ...d.in }; c.out = { ...d.out }; P.clips.push(c); first ||= c; } sel = first?.id || null; changed(); }; box.appendChild(b); }
}
function drawSkills() {
  const box = $("sklist"); box.innerHTML = ""; if (!PACKS.length) { box.innerHTML = '<p class="note">No skill packs installed yet.</p>'; return; }
  for (const p of PACKS) { const r = el("div", "pack"), d = el("div"), b = el("button", "btn sm txt"); d.innerHTML = "<b></b><small></small>"; d.querySelector("b").textContent = p.name; d.querySelector("small").textContent = `${p.templates.length} templates, ${Object.keys(p.sfx).length} sounds${p.instructions ? ", agent notes" : ""}`; b.textContent = "Remove"; b.onclick = async () => { await vdel("skill/" + p.id); loadSkills(); toast("ok", "Skill pack removed", p.name); }; r.append(d, b); box.appendChild(r); }
}
$("skadd").onclick = async () => {
  const b = $("skadd"); b.disabled = true; b.textContent = "Installing";
  try { const r = await fetch(rawUrl($("skurl").value)); if (!r.ok) throw new Error(r.status === 404 ? "No silencorex-skills.json found there. Add that file to the repo, or paste a direct link to a .json file." : "GitHub returned " + r.status); const pack = cleanPack(await r.json()); await vput("skill/" + pack.id, new Blob([JSON.stringify(pack)], { type: "application/json" })); $("skurl").value = ""; await loadSkills(); toast("ok", "Skill pack installed", `${pack.name}: ${pack.templates.length} templates, ${Object.keys(pack.sfx).length} sounds.`); }
  catch (e) { toast("err", "Could not install", e instanceof TypeError ? "GitHub could not be reached. Check your connection." : e.message, 7000); }
  finally { b.disabled = false; b.textContent = "Install skill pack"; }
};

/* ---------- Cloud reel (GitHub): a full HD render with real 3D objects and AI voice ---------- */
const reelRows = () => $("cscript").value.split("\n").map((l) => l.trim()).filter(Boolean);
function fillRows() {
  let src = voiceMarks().map((m) => m.text).join(" "); if (!src) src = store.get("script", "").replace(/\[[^\]]*\]/g, " ");
  const out = []; for (const s of src.replace(/\s+/g, " ").match(/[^.!?\u0964]+[.!?\u0964]*/g) || []) { const w = s.trim().split(" "); if (w.length < 2) continue; if (w.length <= 9) out.push(s.trim()); else { const mid = Math.ceil(w.length / 2); out.push(w.slice(0, mid).join(" "), w.slice(mid).join(" ")); } }
  $("cscript").value = out.slice(0, 14).map((l) => { const ws = l.replace(/[.!?\u0964]+$/, "").split(" "); let k = 0; ws.forEach((w, i) => { if (w.length > ws[k].length) k = i; }); if (ws[k] && ws[k].length > 3) ws[k] = "*" + ws[k] + "*"; return ws.join(" "); }).join("\n");
  if (!out.length) toast("info", "No script found", "Write lines here, or write a script in the Studio first.");
}
$("cfill").onclick = fillRows; for (const [id, k] of [["cpal", "c_pal"], ["chook", "c_hook"], ["cvoice", "c_voice"], ["cspd", "c_spd"], ["cscript", "c_rows"]]) { $(id).value = store.get(k, $(id).value); $(id).addEventListener("input", () => store.set(k, $(id).value)); }
async function reelList() { const o = []; for (const x of await vlist()) if (x.k.startsWith("vidm/")) { try { o.push(JSON.parse(await (await vget(x.k)).text())); } catch {} } return o.sort((a, b) => b.created - a.created); }
async function drawReels() {
  const box = $("clist"); box.innerHTML = ""; for (const m of await reelList()) {
    const r = el("div", "pack"), d = el("div"), act = el("div", "row"); d.innerHTML = "<b></b><small></small>"; d.querySelector("b").textContent = m.title; d.querySelector("small").textContent = `${(m.size / 1e6).toFixed(1)} MB, ${new Date(m.created).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
    const play = el("button", "btn sm"), save = el("button", "btn sm"), del = el("button", "btn sm txt"); play.textContent = "Play"; save.textContent = "Save"; del.textContent = "Delete";
    play.onclick = async () => { let v = r.querySelector("video"); if (v) return v.remove(); v = el("video"); v.controls = true; v.playsInline = true; v.style.cssText = "width:100%;max-width:260px;border-radius:12px;margin-top:10px;display:block"; v.src = URL.createObjectURL(await vget("vid/" + m.id)); r.appendChild(v); v.play().catch(() => {}); };
    save.onclick = async () => { const u = URL.createObjectURL(await vget("vid/" + m.id)), a = el("a"); a.href = u; a.download = `silencorex-reel-${m.id}.mp4`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
    del.onclick = async () => { await vdel("vid/" + m.id); await vdel("vidm/" + m.id); drawReels(); toast("ok", "Reel deleted", ""); };
    act.append(play, save, del); r.style.flexWrap = "wrap"; r.append(d, act); box.appendChild(r);
  }
}
$("crender").onclick = async () => {
  const rows = reelRows(); if (!rows.length) return toast("info", "Add some lines", "Write one short line per row, or tap Fill from my script.");
  if (!cloud.ready()) return toast("info", "Set up GitHub first", "Open the Studio, then Cloud studio, and add your token and repo.", 6000);
  const v = $("cvoice").value, lines = rows.slice(0, 16).map((r) => { const plain = r.replace(/\*/g, ""); return { t: r, say: v[0] === "h" && hasLatin(plain) ? toDevanagari(plain) : plain, shape: "auto" }; });
  if (v[0] === "h" && rows.every((x) => !/[\u0900-\u097f]/.test(x))) toast("info", "Hindi voice selected", "It reads Hindi or Hinglish. For English lines pick Michael or Heart.", 6000);
  const b = $("crender"); b.disabled = true; const t0 = Date.now(); let label = "Sending to GitHub"; const iv = setInterval(() => { $("cst").textContent = `${label}, ${fmtT((Date.now() - t0) / 1000).slice(0, -2)}`; }, 1000);
  try {
    try { wl = await navigator.wakeLock?.request("screen"); } catch {}
    const blob = await cloud.renderReel({ palette: $("cpal").value, voice: v, hook: $("chook").value, speed: +$("cspd").value, lines }, (s) => { label = s; });
    const id = uid(); await vput("vid/" + id, blob); await vput("vidm/" + id, new Blob([JSON.stringify({ id, title: P.name || "Reel", created: Date.now(), size: blob.size })])); await drawReels();
    toast("ok", "HD reel ready", `${(blob.size / 1e6).toFixed(1)} MB. Tap Play to watch it, or Save to keep it.`, 7000);
  } catch (e) { toast("err", "Cloud render failed", e.message || String(e), 9000); }
  finally { clearInterval(iv); b.disabled = false; $("cst").textContent = "Screen text must use Latin letters. The voice reads Devanagari automatically for Hindi voices."; try { wl?.release(); } catch {} }
};

/* ---------- Boot ---------- */
function drawAddChips() {
  $("addScene").innerHTML = ""; for (const k of Object.keys(SCENES)) { const b = el("button", "chip"); b.textContent = SCENES[k].name; b.onclick = () => addScene(k); $("addScene").appendChild(b); }
}
const addBeat = () => { snap(); const c = mkMusic(t, Math.max(4, P.dur - t)); P.clips.push(c); sel = c.id; changed(); };
(async () => {
  drawAddChips(); drawSfxChips(); const bb = el("button", "chip"); bb.textContent = "Beat"; bb.onclick = addBeat; $("addSfx").prepend(bb); setPlayIcon();
  await loadSkills(); const lib = new URLSearchParams(location.search).get("lib"), last = store.get("reel_last", "");
  if (lib) { P = newProject(); P.voice.lib = lib; await loadVoice(lib); const m = (await libItems()).find((x) => x.id === lib); P.name = m ? m.title.slice(0, 40) : "New reel"; syncFields(); if (voiceBuf) agentLocal(); history.replaceState(null, "", "reel.html"); save(); }
  else if (last && (await vget("proj/" + last))) await openProject(await (await vget("proj/" + last)).text());
  else { P = newProject(); syncFields(); changed(); }
  drawProjSel(); drawVoiceSel(); drawReels(); changed(false); window.__reel = { SCENES, shapeFor, M3, P: () => P, val, SFX, sfxBuf, musicBuf, renderFrame, cleanPack, agentLocal, agentLaunch, exportVideo, setT: (v) => { t = v; draw(); uiTime(); }, packs: () => PACKS, drawTL };
})();
