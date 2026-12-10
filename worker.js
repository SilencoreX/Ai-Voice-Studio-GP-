// Voice engine worker: all heavy inference runs here, so the interface never freezes.
import { vget } from "./vault.js?v=7";
const KOKORO = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm", MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

// Model files are served from the on-device vault, never from the network.
const realFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || String(input);
  const m = /Kokoro/i.test(url) && url.match(/\/resolve\/[^/]+\/(.+?)(\?.*)?$/);
  if (!m) return realFetch(input, init);
  const b = await vget(decodeURIComponent(m[1]));
  return b ? new Response(b, { status: 200, headers: { "content-type": b.type || "application/octet-stream", "content-length": String(b.size) } })
           : new Response(null, { status: 404 });
};
// The vault is the single source of truth, so the library's own cache is switched off.
const nop = { match: async () => undefined, put: async () => {}, delete: async () => false, keys: async () => [] };
Object.defineProperty(self, "caches", { configurable: true, value: { open: async () => nop, match: async () => undefined, has: async () => false, delete: async () => false, keys: async () => [] } });

// Piper (Hindi and other voices): ONNX voice model plus its config, both read from the vault.
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/esm/ort.min.js", ORT_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/";
let ort = null, psess = null, pid = null, pcfg = null;
async function pload(id) {
  if (pid === id && psess) return;
  if (!ort) { ort = await import(ORT); ort.env.wasm.wasmPaths = ORT_BASE; }
  const model = await vget(`piper/${id}.onnx`), cfg = await vget(`piper/${id}.json`);
  if (!model || !cfg) throw new Error("Voice files are missing. Download or import the voice again.");
  pcfg = JSON.parse(await cfg.text());
  psess = await ort.InferenceSession.create(new Uint8Array(await model.arrayBuffer()), { executionProviders: ["wasm"] }); pid = id;
}
async function psay(ids, speed, sid) {
  const inf = pcfg.inference || {}, big = (a) => BigInt64Array.from(a, BigInt);
  const feeds = {
    input: new ort.Tensor("int64", big(ids), [1, ids.length]), input_lengths: new ort.Tensor("int64", big([ids.length]), [1]),
    scales: new ort.Tensor("float32", Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) / (speed || 1), inf.noise_w ?? 0.8]), [3]),
  };
  if ((pcfg.num_speakers || 1) > 1) feeds.sid = new ort.Tensor("int64", big([sid || 0]), [1]);
  const out = await psess.run(feeds), audio = Float32Array.from(out[Object.keys(out)[0]].data);
  return { audio, sr: pcfg.audio?.sample_rate || 22050 };
}

let tts = null;
const post = (m, t) => self.postMessage(m, t || []);
// One passage per request, tagged with an id. The UI can cancel without restarting the engine.
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === "ping") {
      post({ t: "pong", id: d.id });
    } else if (d.t === "imp") {
      const t0 = performance.now(); await import(KOKORO); post({ t: "pong", id: d.id, ms: Math.round(performance.now() - t0) });
    } else if (d.t === "load") {
      const { KokoroTTS } = await import(KOKORO);
      tts = await KokoroTTS.from_pretrained(MODEL, { dtype: d.dtype, device: "wasm" });
      post({ t: "ready", id: d.id });
    } else if (d.t === "pvoice") {
      await pload(d.voice); post({ t: "ready", id: d.id });
    } else if (d.t === "psay") {
      await pload(d.voice);
      const { audio, sr } = await psay(d.ids, d.speed, d.sid);
      post({ t: "audio", id: d.id, sr, audio }, [audio.buffer]);
    } else if (d.t === "say") {
      const o = { voice: d.voice, speed: d.speed };
      // Hindi arrives as phonemes: the library's own text step only reads English.
      const a = d.ipa ? await tts.generate_from_ids(tts.tokenizer(d.ipa, { truncation: true }).input_ids, o) : await tts.generate(d.text, o);
      const audio = a.audio.slice();
      post({ t: "audio", id: d.id, sr: a.sampling_rate, audio }, [audio.buffer]);
    }
  } catch (e) { post({ t: "error", id: d.id, msg: String(e?.message || e), stack: String(e?.stack || "").split("\n").slice(0, 3).join(" | ") }); }
};
