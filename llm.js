// On-device script writer (experimental). Qwen2.5 0.5B Instruct, 8-bit, runs on the CPU in this worker.
const MODEL = "onnx-community/Qwen2.5-0.5B-Instruct", LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/+esm";
let gen = null;
const post = (m) => self.postMessage(m);
self.onmessage = async ({ data: d }) => {
  try {
    if (d.t !== "run") return;
    const { pipeline, TextStreamer } = await import(LIB);
    if (!gen) gen = await pipeline("text-generation", MODEL, { dtype: "q8", device: "wasm", progress_callback: (p) => { if (p.status === "progress" && p.total) post({ t: "dl", file: p.file, loaded: p.loaded, total: p.total }); } });
    const streamer = new TextStreamer(gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (text) => post({ t: "tok", text }) });
    const out = await gen(d.messages, { max_new_tokens: d.max || 600, do_sample: true, temperature: 0.7, top_p: 0.9, repetition_penalty: 1.1, streamer });
    post({ t: "done", text: out[0].generated_text.at(-1).content });
  } catch (e) { post({ t: "error", msg: String(e?.message || e) }); }
};
