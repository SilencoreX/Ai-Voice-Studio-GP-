// Voice engine worker: all heavy inference runs here, so the interface never freezes.
import { vget } from "./vault.js";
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

let tts = null;
const post = (m, t) => self.postMessage(m, t || []);
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t === "load") {
      const { KokoroTTS } = await import(KOKORO);
      tts = await KokoroTTS.from_pretrained(MODEL, { dtype: d.dtype, device: "wasm" });
      post({ t: "ready" });
    } else if (d.t === "gen") {
      for (let i = 0; i < d.chunks.length; i++) {
        const a = await tts.generate(d.chunks[i], { voice: d.voice, speed: d.speed });
        const audio = a.audio.slice();
        post({ t: "chunk", i, sr: a.sampling_rate, audio }, [audio.buffer]);
      }
      post({ t: "done" });
    }
  } catch (e) { post({ t: "error", msg: String(e?.message || e) }); }
};
