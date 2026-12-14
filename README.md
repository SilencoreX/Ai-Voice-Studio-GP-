# SilencoreX

Private voice and reel studio. Runs on your phone. Optional cloud rendering on your own GitHub.

## Files (upload everything, keep the folder structure)
index.html, reel.html, reel.js, cloud.js, hindi.js, vault.js, worker.js, llm.js, sw.js, manifest.webmanifest, icon.svg,
the `cloud/` folder, silencorex-skills.example.json, README.md.
After uploading, wait a minute and refresh once. The footer should read `SilencoreX v8`.

## Studio (index.html)
- **Voices on your phone**: English (Kokoro) and Hindi (Piper). Presets, emotions, pauses, library that survives a refresh.
- **Cloud voices (ElevenLabs)**: real Hindi and real emotion with your own key. Tags like `[excited]` are sent to the `eleven_v3` model.
- **Cloud studio (GitHub)**: add a token and your repo, tap *Install into my repo*, then *Make voice in the cloud*. The Kokoro model runs on GitHub with the Hindi voices, and the result lands in your Library.
- **AI writer**: Claude, an OpenAI-compatible API, or a small model on the phone (experimental).
- **Engine check** if anything will not start.

## Reel studio (reel.html)
- Editable timeline: scenes, 3D objects, sound effects, a beat, captions, keyframes, cuts, undo. Exports MP4 or WebM on the phone in real time.
- **3D objects follow your script.** Each line gets an object chosen from its meaning: money is a coin, an app is a phone, safe is a shield, launch is a rocket, and so on (20 shapes, English, Hinglish and Hindi words).
- **Reel agent**: *Auto-build* from your voiceover, or the *Launch reel* template. *Build with AI* uses your API key.
- **Skill packs from GitHub**: data-only JSON with templates, sounds and agent notes. See `silencorex-skills.example.json`.
- **Cloud reel**: renders a 1080 by 1920 reel on your GitHub with the same 3D objects, an AI voice, captions and sound design.

## GitHub token
Create a fine-grained token for one repo with Contents and Workflows set to read and write, and Actions set to read. Use a private repo for private scripts, because your text is committed to it. Results are published to the `renders-voice` and `renders-reel` branches, so the Actions artifacts are not needed.
