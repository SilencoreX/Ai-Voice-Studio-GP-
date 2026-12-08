# Voiceover Studio

Private text-to-speech that runs fully on your phone (Kokoro-82M). No API key, no server.

## Files (upload all to the repo root)
index.html, worker.js, vault.js, sw.js, manifest.webmanifest, icon.svg, README.md

## Deploy (GitHub Pages)
1. Upload every file. 2. Settings, Pages, branch `main`, folder `/ (root)`.
3. Open the page, Add to Home screen, allow notifications. Open it once online so the engine libraries get cached.

## What it does
- **Models and voices**: Standard (92 MB) or High quality (326 MB), plus 13 male voices, each with Preview. Live download percentage.
- **Save and restore**: Export to phone writes one `.vsm` file. Import accepts `.vsm` packs or loose Kokoro files (`model*.onnx`, voice `.bin`, `config.json`, `tokenizer*.json`).
- **Always warm**: the engine loads in the background, so Preview and Generate start without a cold-start wait.
- **Live progress**: percent, part count and time left update four times a second. Calibrates to your phone's speed.
- **Background**: keeps the screen on, plays silent audio so Android does not freeze the tab, shows progress on the lock screen, and sends a notification when the voiceover is ready.
- **Tuning**: presets (Natural, Warm, Narrator, Deep) and Reset to default.
- **Turbo mode**: optional multi-core mode. If the engine cannot start with it, it turns itself off.
