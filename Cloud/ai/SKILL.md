---
name: silencorex-reel
description: Creates voiceovers with SilencoreX Voice tags, and interviews the user briefly, writes a hook-driven script and produces a 9:16 3D motion reel with real AI voiceover through GitHub Actions. Use when the user wants text spoken, or gives a topic and wants a reel, short, voiceover video or motion graphics.
---

# SilencoreX Reel
Do not read the .py files. Keep replies short.
For voiceover only, use the Voice section. For a reel, use steps 1 to 4.

## Voice
Write ai/say.json, commit and push (keep `"rid"` if the file already has one):
{"text":"[excited] नमस्ते दोस्तों! [pause 0.5s] [normal] आज की बात सुनो।","voice":"hm_omega","emotion":"normal","speed":1}
- Voices: hm_omega, hm_psi (Hindi male), hf_alpha, hf_beta (Hindi female), am_michael (English male), af_heart (English female).
- Hindi voices need Devanagari; convert Hinglish yourself.
- Tags: [pause 1s] [happy] [excited] [calm] [sad] [serious] [angry] [normal].
- Result: Actions > Make voice > latest run > Artifacts > voice.
The repo may be public: never put private text in a request.

## 1. Ask (one message; user answers like "1a 2b"; "auto" = pick defaults)
Skip anything already answered.
1. Audience and goal: a) reach b) follow c) sell d) teach
2. Language and voice: a) Hinglish male (hm_omega) b) Hinglish female (hf_alpha) c) English male (am_michael) d) English female (af_heart)
3. Palette: a) ember b) neon c) gold d) mono e) ocean f) violet g) own hex [background, accent, accent2]
4. Hook style: a) slam b) glitch c) zoom
5. Hook angle: a) question b) contrarian c) mistake d) secret e) result first
6. Length: a) 15s b) 25s c) 40s
Also ask for any real fact, number or offer to include.

## 2. Script, then get approval
Offer 3 first-line hooks, then the lines. 15s is about 6 lines, max 8 words each.
Every line opens a question; the next answers a little and opens a bigger one. Deliver the real payoff before the end; the last line leads back to line 1. Never invent numbers or claims.

## 3. Write ai/reel.json
{"palette":"gold","voice":"hm_omega","hook":"slam","speed":1.08,"lines":[{"t":"Screen *text*","say":"बोलने वाला टेक्स्ट","shape":"knot"}]}
- t: screen text in Latin script, *word* marks the key word.
- say: what the voice reads. Hindi voices need Devanagari. English voices can omit it.
- shape: the 3D object for that line. Use "auto" (or leave it out) and the renderer picks from the words of the line. To choose it yourself, match the meaning:
  coin (money, free, price) · phone (app, download) · globe (world, internet) · bolt (fast, power) · shield (safe, privacy) · lock (secret, locked) · heart (love, health) · bars (growth, numbers) · rocket (launch, start) · crystal (idea, smart) · clock (time, years) · star (best, win) · play (video, music) · gear (tools, code) · search (find, explore) · chat (talk, community) · knot (a question, a mystery) · cubes (steps, a list) · rings (connect, team) · helix (change, journey).
  Never use the same object on two lines in a row.

## 4. Render
Commit ai/reel.json and push. The "Make reel" workflow renders it, and also publishes the file to the `renders-reel` branch (`renders-voice` for voices) so the SilencoreX app can fetch it.
Tell the user: GitHub repo > Actions > latest run > Artifacts > reel.
If you cannot push, give the JSON to paste. If the run fails, read its log and fix it. Never say a video exists before the run succeeds.
