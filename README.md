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

> **Google Drive + Badi MB / GB Video + Auto-Captions:** Ab video GitHub par upload karne ki zaroorat nahi! **Actions → Caption Google Drive Video → Run workflow** par jaakar Google Drive link paste karein — AI auto-captions (Hindi/Urdu/English/Arabic) + fast FFmpeg/Remotion rendering + optional Google Drive auto-upload built-in hai! Poora guide dekhein: [`GOOGLE_DRIVE_SETUP.md`](GOOGLE_DRIVE_SETUP.md).

> **Audio / Voiceover:** Apni `.mp3` / `.wav` file `public/` folder mein upload karein aur JSON mein `"audioFile": "voiceover.mp3"` add karein.

## Structure

- `src/compositions/ShortVideo.tsx` — Main 9:16 composition combining scenes, hook banner, animated captions, progress bar, safe-zone overlay, and optional audio.
- `src/compositions/CaptionedVideo.tsx` — Animated word-by-word captioned vertical video composition (supports RTL/LTR & Devanagari/Arabic fonts).
- `src/components/SceneCard.tsx` — Animated vertical scene card with gradient glow, subtle grid, counter badge, headline, and subtitle.
- `src/components/AnimatedCaptions.tsx` — Word-by-word highlighted Reels/Shorts style captions.
- `src/components/HookBanner.tsx` — Animated top hook pill and optional channel handle.
- `src/components/ProgressBar.tsx` — Bottom playback progress indicator.
- `src/components/SafeZoneOverlay.tsx` — Toggleable platform UI safe-zone guide (`showSafeZone: true`).
- `src/types.ts` — Zod schemas (`shortVideoSchema`, `captionedVideoSchema`) and TypeScript types.
- `data/sample-short.json` — Editable JSON config to generate new Shorts without touching React code.
- `scripts/render-short.mjs` — CLI wrapper for JSON-to-MP4 Remotion rendering.
- `scripts/drive-download.py` — Resumable Google Drive downloader (Service Account + public share link via `gdown`).
- `scripts/drive-upload.py` — Resumable Google Drive uploader (`rclone` personal Drive + Service Account Shared Drive).
- `scripts/auto-caption.py` — CPU-friendly `faster-whisper` auto-captioner + `.srt`/`.json` converter (extracts tiny 16kHz audio from large videos).
- `scripts/render-large-video.py` — Large-video render engine (`auto` / `ffmpeg` ASS burn-in / `remotion` with safe pre-normalization).
- `.github/workflows/drive-caption.yml` — Cloud Google Drive large-video auto-captioning workflow (disk cleanup, Whisper AI, FFmpeg/Remotion, optional Drive upload).
- `.github/workflows/render-short.yml` — Cloud auto-render workflow for phone/web usage (also supports `driveUrl` / `driveFileId` in JSON).
- `GOOGLE_DRIVE_SETUP.md` — Step-by-step Hindi/Hinglish setup guide for Google Drive & large MB videos.
- `public/` — Place audio files (`.mp3`/`.wav`), images, or clips here and reference them by filename.
- `out/` — Rendered MP4, SRT, JSON, and preview PNG outputs.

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
