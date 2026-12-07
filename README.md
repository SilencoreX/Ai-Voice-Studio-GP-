# Voiceover Studio

Personal text-to-speech web app. Runs fully in the browser (Kokoro-82M via kokoro-js). No API key, no server.

## Files (sab repo ke root me upload karo)
- `index.html`
- `sw.js`
- `manifest.webmanifest`
- `icon.svg`
- `README.md`

## GitHub Pages deploy
1. GitHub par naya repo banao (e.g. `voiceover`) aur upar ki saari files upload karo.
2. Settings -> Pages -> Source: `main` branch, `/ (root)` -> Save.
3. 1-2 min baad `https://<username>.github.io/voiceover/` khol lo.
4. Chrome menu -> "Add to Home screen".

## Voice Engine manager
- **Download Engine**: model (~92 MB) + 4 male voices phone me save karta hai. Ek hi baar.
- **Delete**: engine aur voices hata kar space free karta hai.
- Status chips: App / Engine / Voices teeno on ho jayen to poora app offline chalega.
- Download ke time storage "persistent" request hoti hai, taaki browser data auto-delete na kare.

## Notes
- Voices: Michael, Fenrir, George, Onyx (male). Deepness aur Bass sliders se aur deep karo.
- Hinglish: English engine Roman Hinglish padhta hai, isliye auto-spelling map lagta hai. Words badalne ho to `HING` object edit karo.
- Sliders aur script phone me auto-save hote hain.
