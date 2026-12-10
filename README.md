# SilencoreX

Private voice studio. English and Hindi voices that run on your phone. No server.

## Files (upload all 8 to the repo root, replacing the old ones)
index.html, worker.js, vault.js, hindi.js, sw.js, manifest.webmanifest, icon.svg, README.md
After uploading, wait one minute, open the site, and pull to refresh once. The footer should read `SilencoreX v7`.

## If the engine will not start
Open Voice model, tap **Check engine**, then **Copy report**. It tests the files, the worker, the library and the model step by step and shows the exact error.

## Voices
- **English** (Kokoro): male and female voices, Standard (92 MB) or High quality (326 MB) models. Every voice has Preview.
- **Hindi and Hinglish** (Piper): Pratham, Rohan, Priyamvada. Write Devanagari, or Roman Hinglish and tap Convert to Devanagari.
- **Voice finish**: Studio (warm), Natural (soft, lightly processed), Crystal clear (bright, clean low end).
- Save and restore: Export writes one `.vsm` file. Import accepts `.vsm`, Kokoro files, Piper `.onnx` + `.onnx.json`, and `piper_phonemize.*`.

## Pauses and emotions
`[pause]`, `[pause 1.5s]`, `[pause 400ms]`, `[happy] [excited] [calm] [sad] [serious] [angry]`, `[normal]` or `[/sad]` to go back. A blank line adds a paragraph pause. The guide inside the app has the same rules. Emotion is simulated with speed, pitch, volume and pause length.

## AI writer
Write a script, add pauses and emotions to your script, or convert it to Hindi. Optional web search first.
Open AI settings, choose Claude (Anthropic) or an OpenAI-compatible provider, and paste your own API key. The key stays on your phone and goes only to that provider. Web search works with Claude (if enabled for your key) or Perplexity (`https://api.perplexity.ai`, model `sonar`).

## Speed and background
The engine warms up in the background and retries once if the first start fails. Previews are rendered once and saved. The screen stays on during a render, progress shows on the lock screen, and a notification arrives when it finishes. Turbo mode is experimental and turns itself off if your phone cannot run it.
