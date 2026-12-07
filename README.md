# Voiceover Studio

Private text-to-speech that runs fully on your phone (Kokoro-82M). No API key, no server.

## Files (upload all to the repo root)
index.html, worker.js, vault.js, sw.js, manifest.webmanifest, icon.svg, README.md

## Deploy (GitHub Pages)
1. Upload every file to a repo. 2. Settings, Pages, branch `main`, folder `/ (root)`.
3. Open the page URL, then Add to Home screen. Open it once online so the engine libraries get cached.

## Voice model
- **Download**: Standard (92 MB) or High quality (326 MB) with live percentage, plus 13 male voices you can download one by one or all at once. Each voice has a Preview button.
- **Export to phone**: writes one `voiceover-model.vsm` file (Downloads folder, or the share sheet on iPhone).
- **Import from phone**: accepts `.vsm` packs, or loose Kokoro files: `model.onnx`, `model_fp16.onnx`, `model_quantized.onnx`, voice files like `am_adam.bin`, `config.json`, `tokenizer.json`.
- A model from the previous version is moved into the vault automatically.

## Why it no longer freezes
Inference runs in a separate worker (`worker.js`), long scripts are cut into small passages, and progress, time left and Cancel are shown in the bottom bar.
