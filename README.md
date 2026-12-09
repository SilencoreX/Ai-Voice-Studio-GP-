# Voiceover Studio

Private text-to-speech that runs fully on your phone. No API key, no server.

## Files (upload all to the repo root)
index.html, worker.js, vault.js, hindi.js, sw.js, manifest.webmanifest, icon.svg, README.md

## Deploy (GitHub Pages)
1. Upload every file. 2. Settings, Pages, branch `main`, folder `/ (root)`.
3. Open the page, Add to Home screen, allow notifications. Open it once online so the engine libraries get cached.

## Voices
- **English** (Kokoro): Standard (92 MB) or High quality (326 MB) models, 13 male voices, each with Preview.
- **Hindi and Hinglish** (Piper): Pratham, Rohan, Priyamvada. The first one also installs a shared 19 MB Hindi runtime. Write Devanagari, or Roman Hinglish and tap **Convert to Devanagari**, fix any word, then generate.
- **Pronunciation fixes**: respell any word (`samajh = samuj`, or `video = वीडियो`).
- **Save and restore**: Export writes one `.vsm` file with models, voices and the Hindi runtime. Import accepts `.vsm`, Kokoro files, Piper `.onnx` + `.onnx.json` pairs, and `piper_phonemize.js/.wasm/.data`.

## Pauses and emotions
Type tags inside the script, or tap the chips under the box:
- `[pause]` (0.8 s), `[pause 1.5s]`, `[pause 400ms]`
- `[excited]`, `[happy]`, `[calm]`, `[sad]`, `[serious]`, `[angry]` switch the emotion until `[normal]` or the closing tag, for example `[/sad]`.
- Delivery section: overall emotion, pause between sentences, pause between paragraphs (blank line).
Emotion is simulated with speed, pitch, volume and pause length. The models themselves have no emotion control.

## Speed and background
- The engine warms up in the background. Previews are rendered once and saved.
- Progress, part count and time left update live. The screen stays on, silent audio keeps the tab alive, and a notification arrives when the voiceover is ready.
- Turbo mode (optional) uses more CPU cores and turns itself off if the engine cannot start.
