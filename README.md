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
- `.agents/mcp_config.json` — Preconfigured **Jitter** (`https://mcp.jitter.video`) and **Envato** (`https://app.envato.com/api/public/v1/mcp`) remote MCP servers.

## Jitter MCP + Exports Workflow

### 1. Jitter MCP connect karein (Antigravity App / CLI / IDE)

Repo mein `.agents/mcp_config.json` pehle se ready hai (`https://mcp.jitter.video`).

- **Antigravity App:** **Plugins → Installed → MCP Servers** mein `jitter` ke saamne **Authenticate** click karke apna Jitter account sign-in karein. *(Agar section na dikhe to **Settings → General → Interface Layout → Software Engineering** select karein.)*
- **Antigravity CLI:** `agy mcp add --type http jitter https://mcp.jitter.video` → `/mcp` → `jitter` → **Authenticate**.

> **Note:** Jitter MCP abhi beta mein hai — isse files banana, edit karna, inspect/screenshot lena aur export prepare karna milta hai. Credit-based native AI features (AI Superagents, Image→Video) abhi sirf Jitter web editor mein hain.

### 2. Jitter exports ko video mein use karein

Jitter se export kiye hue assets (`.mp4`, `.webm`, `.mov`, `.png`, `.jpg`, `.webp`, `.gif`, `.svg`, ya Lottie `.json`) ko `public/jitter/` mein upload karein:

- **Full 9:16 Jitter video par captions:** `data/*.json` mein `"videoFile": "jitter/my-reel.mp4"` set karein (`CaptionedVideo` automatically use hoga).
- **Scene ke background/foreground mein (`ShortVideo`):** kisi bhi scene mein `"media"` add karein.
- **Logo / sticker / transition overlay (`ShortVideo` & `CaptionedVideo`):** top-level `"overlays"` array add karein:

```json
"overlays": [
  {
    "file": "jitter/logo-reveal.json",
    "startSec": 0,
    "durationSec": 2.5,
    "width": 360,
    "y": -620,
    "loop": false
  },
  {
    "file": "jitter/glow-transition.webm",
    "startSec": 3,
    "durationSec": 1.2,
    "transparent": true,
    "fit": "cover"
  }
]
```

## Mixkit Audio / SFX + Envato MCP

- **Envato MCP:** `.agents/mcp_config.json` mein `envato` (`https://app.envato.com/api/public/v1/mcp`) added hai (Mixkit ki parent company; Mixkit ka khud ka official API/MCP nahi hai). Guest mode mein stock search/preview free milta hai; downloads/AI tools ke liye Envato account sign-in lagta hai.
- **Mixkit Free Assets (`public/mixkit/`):** [mixkit.co](https://mixkit.co/) se **Free License** wale videos, background music (`.mp3`), ya SFX (`.mp3`/`.wav`) download karke `public/mixkit/` mein rakhein.
  - Background music (`ShortVideo` aur `CaptionedVideo` dono mein): top-level `"audioTracks"` array (with `volume`, `loop`, `fadeInSec`, `fadeOutSec`, `trimBeforeSec`, `startSec`, `durationSec`).
  - Scene transition SFX (`ShortVideo`): kisi bhi scene ke andar `"sfx"` array:

```json
"audioTracks": [
  {
    "file": "mixkit/bg-music.mp3",
    "volume": 0.18,
    "loop": true,
    "fadeInSec": 0.6,
    "fadeOutSec": 1.0
  }
],
"scenes": [
  {
    "id": "hook",
    "title": "Example",
    "durationSec": 3,
    "sfx": [
      { "file": "mixkit/whoosh.wav", "startSec": 0, "volume": 0.65 }
    ]
  }
]
```

## Kalakar.io Captions Workflow (`.srt` / `.vtt` → JSON)

- Kalakar (`kalakar.io`) ka official public API/MCP nahi hai, par **Kalakar-style templates** (`kalakar`, `kalakarglow`, `kalakarshadow`) is repo mein already built-in hain.
- [app.kalakar.io](https://app.kalakar.io/) se Hindi/Hinglish/Urdu captions generate karke **`.srt` ya `.vtt`** export karein, aur **`scripts/import-srt.mjs`** se word-timed `captions` JSON bana lein:

```bash
# Naya CaptionedVideo JSON banayein
npm run import:srt -- path/to/kalakar.srt data/my-reel.json --video=kalakar/reel.mp4 --template=kalakar

# Existing JSON ke sirf captions update karein (template/overlays/audioTracks preserved rahenge)
npm run import:srt -- path/to/kalakar.vtt data/aadyyy.json --template=kalakarglow

# Direct stdout preview
npm run import:srt -- path/to/kalakar.srt --stdout
```

> **Tip:** VTT inline word timestamps (`<00:00:01.200>`) automatically preserve hote hain; normal SRT/VTT cues length-weighted word timing mein convert hote hain. Burned-in MP4 ya transparent WebM alpha caption exports ko `public/kalakar/` mein upload karke `"videoFile"` ya `"overlays"` mein use kar sakte hain.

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
