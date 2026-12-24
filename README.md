# Video Engine (Remotion 9:16 Shorts & Reels)

Programmatic vertical video engine built with **Remotion + React + TypeScript** for **YouTube Shorts / Instagram Reels (1080×1920 @ 30fps, H.264 `yuv420p`)**.

## Phone (Vivo V70 / Android) se kaise use karein

Is repo mein **GitHub Actions auto-render workflow** (`.github/workflows/render-short.yml`) built-in hai — phone par kuch install karne ki zaroorat nahi!

1. **GitHub App / Browser** mein yeh repo kholein.
2. `data/sample-short.json` ko open karke **Edit (pencil icon)** dabayein — apna `hook`, `brandHandle`, `scenes`, aur `captions` badlein.
3. **Commit changes** dabayein → GitHub Actions **automatically** `1080×1920` MP4 render karna shuru kar dega!
4. **Actions** tab → latest **Render Short Video** run kholein → neeche **Artifacts** se `short-sample-short` zip download karein.
5. Unzip karke `.mp4` seedha **YouTube Shorts / Instagram Reels** par upload karein!

> **Manual trigger:** **Actions → Render Short Video → Run workflow** par jaakar kisi bhi `data/*.json` file ko select karke custom output name ke saath render kar sakte hain.

> **Audio / Voiceover:** Apni `.mp3` / `.wav` file `public/` folder mein upload karein aur JSON mein `"audioFile": "voiceover.mp3"` add karein.

## Structure

- `src/compositions/ShortVideo.tsx` — Main 9:16 composition combining scenes, hook banner, animated captions, progress bar, safe-zone overlay, and optional audio.
- `src/components/SceneCard.tsx` — Animated vertical scene card with gradient glow, subtle grid, counter badge, headline, and subtitle.
- `src/components/AnimatedCaptions.tsx` — Word-by-word highlighted Reels/Shorts style captions.
- `src/components/HookBanner.tsx` — Animated top hook pill and optional channel handle.
- `src/components/ProgressBar.tsx` — Bottom playback progress indicator.
- `src/components/SafeZoneOverlay.tsx` — Toggleable platform UI safe-zone guide (`showSafeZone: true`).
- `src/types.ts` — Zod schema (`shortVideoSchema`) and TypeScript types.
- `data/sample-short.json` — Editable JSON config to generate new Shorts without touching React code.
- `scripts/render-short.mjs` — CLI wrapper for JSON-to-MP4 rendering.
- `.github/workflows/render-short.yml` — Cloud auto-render workflow for phone/web usage.
- `public/` — Place audio files (`.mp3`/`.wav`), images, or clips here and reference them by filename.
- `out/` — Rendered MP4 and preview PNG outputs.

## Local / Desktop Commands

```bash
npm install
npx remotion browser ensure

# Type-check
npm run typecheck

# Open Remotion Studio (interactive preview)
npm run studio

# Render the sample Short (1080x1920 MP4)
npm run render:sample

# Render from any JSON file
npm run render -- data/sample-short.json out/my-short.mp4

# Render a quick preview PNG frame
npm run still
```
