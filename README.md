# SilencoreX Voice Studio

A static, mobile-first personal TTS web app using MediaPipe Tasks Audio + Kokoro-82M.

## Deploy on GitHub Pages (phone-friendly)

1. Create a public GitHub repository named `SilencoreX-Voice-Studio`.
2. Upload all files and folders from this project to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select branch `main`, folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish, then open the Pages URL in Chrome.

## First run

1. Use a stable Wi-Fi connection and keep the page open.
2. Tap **Load AI Engine**. The Kokoro model is about 295 MB.
3. Wait for “AI engine ready”.
4. Enter a short script, choose a voice, and tap **Generate voice**.
5. Preview and download the WAV file.

## Notes

- Model inference is on-device; the app does not send script text to a voice-generation API.
- The app downloads the MediaPipe browser runtime and model from their official public hosts on first setup.
- The service worker caches the app shell. The browser/runtime/model may still need their first download and browser-managed cache may be cleared by Android.
- This project offers English male voices and Hindi male voices. Hinglish written in Roman letters is not a dedicated Kokoro locale; use Devanagari for Hindi passages and English for English passages.
- GPU/CPU selection is automatic based on `navigator.gpu`. Device compatibility and performance vary. If the browser closes or the OS reclaims memory, reopen and load again.
- The model bundle is ~295 MB; runtime memory is higher. Start with short text.
- No pitch/deepening effect is applied. Voice IDs are different pretrained voices, not guaranteed "deep" presets.
- Kokoro-82M model license: Apache-2.0. MediaPipe Tasks Audio: Apache-2.0. Check upstream terms before redistribution.
