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
- `scripts/import-srt.mjs` — SRT/VTT to word-timed caption JSON importer.
- `scripts/open-higgsfield.mjs` — Open Higgsfield API CLI (`generate`, `upload`, `status`, `cancel`, `delete`) with automatic download to `public/higgsfield/`.
- `scripts/gemini-omni.mjs` — Official Google Gemini Omni 1.2 Flash CLI (`generate`, `upload`, `status`, `cancel`) via the Interactions API with download to `public/omni/`.
- `scripts/autoae.mjs` — AutoAE Skill CLI wrapper (`doctor`, `wire` into `public/autoae/` + `data/*.json`, and `@autoae/cli@0.2.1` passthrough on Node 24+).
- `.github/workflows/render-short.yml` — Cloud auto-render workflow for phone/web usage.
- `.github/workflows/higgsfield-generate.yml` — Cloud Open Higgsfield video/image generator workflow (`HF_API_KEY` secret).
- `.github/workflows/gemini-omni-generate.yml` — Cloud Gemini Omni 1.2 Flash video generator/editor workflow (`GEMINI_API_KEY` secret).
- `.env.example` — Template for `HF_API_KEY` and `GEMINI_API_KEY` local setup.
- `public/` — Place audio files (`.mp3`/`.wav`), images, or clips here (including `public/omni/`, `public/autoae/`, `public/jitter/`, `public/mixkit/`, `public/higgsfield/`) and reference them by filename.
- `out/` — Rendered MP4 and preview PNG outputs.
- `.agents/mcp_config.json` — Preconfigured **Jitter** (`https://mcp.jitter.video`) and **Envato** (`https://app.envato.com/api/public/v1/mcp`) remote MCP servers.
- `.agents/skills/autoae/SKILL.md` — Preconfigured **AutoAE** Agent Skill (`https://autoae.online/skill`).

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

## Open Higgsfield API Workflow (`open.higgsfield.ai`)

[open.higgsfield.ai](https://open.higgsfield.ai/explore) par API key banakar Seedance, MAGI-2, Kling, Happy Wan, Soul 2, etc. se direct 9:16 videos/images generate karke `public/higgsfield/` mein save kar sakte hain.

### 1. API Key setup (Phone / GitHub Actions ya Local)

- **GitHub Actions (Phone workflow):** Repo **Settings → Secrets and variables → Actions → New repository secret** mein name `HF_API_KEY` aur apni complete key (from [open.higgsfield.ai/api-keys](https://open.higgsfield.ai/api-keys)) paste karein.
- **Local / Terminal:** `.env.example` ko `.env` mein copy karke `HF_API_KEY=...` set karein (`.env` already `.gitignore` mein hai).

### 2. GitHub Actions se generate karein (Phone friendly)

1. **Actions → Generate with Open Higgsfield → Run workflow** kholein.
2. `model` (default `bytedance/seedance-2.0/text-to-video`), `prompt`, `aspect_ratio` (`9:16`), `duration`, `resolution`, aur `output_name` bharein.
3. Optional: `create_captioned_json: true` aur `commit_to_repo: true` chalu karein taaki asset + `data/<output_name>.json` repo mein save ho jaye, ya Artifacts se seedha download karein.

### 3. CLI commands (`scripts/open-higgsfield.mjs`)

```bash
# 9:16 video generate karke public/higgsfield/ + data/my-reel.json wire karein
npm run higgsfield -- --prompt="Cinematic neon street rain at night" --duration=5 --out=public/higgsfield/neon-rain --data=data/my-reel.json

# Image-to-video (local image automatically presigned upload hota hai)
npm run higgsfield -- --model=sand/magi-2/image-to-video --image=public/ref.jpg --prompt="Slow push-in camera" --aspect=9:16 --duration=5 --out=public/higgsfield/magi-clip

# Kisi bhi Open Higgsfield model ke custom JSON params ke saath
npm run higgsfield -- --model=kling-video/v2.6/pro/text-to-video --prompt="Sunset drone shot" --aspect=9:16 --set=sound=on --set=cfg_scale=0.5

# Payload preview bina balance spend kiye
npm run higgsfield -- --prompt="Test prompt" --dry-run

# Status / Cancel / Delete / Presigned upload helpers
npm run higgsfield -- upload public/ref.jpg
npm run higgsfield -- status <request_id> --wait --out=public/higgsfield/clip
npm run higgsfield -- cancel <request_id>
npm run higgsfield -- delete <request_id>
```

> **Tip:** `CaptionedVideo` JSON mein `"muteVideo": true` ya `"videoVolume": 0.4` use karke Higgsfield clip ka native audio mute/balance kar sakte hain (agar aap Mixkit `audioTracks` ya alag voiceover use kar rahe hain). `ShortVideo` ke kisi bhi scene mein `"title": ""` aur `"media": { "file": "higgsfield/clip.mp4", "placement": "background", "loop": true }` set karne par full-bleed AI clip bina text card overlay ke play hota hai.

## Gemini Omni 1.2 Flash Workflow (Official Google AI Video API)

Google AI Studio (`gemini-omni-1.2-flash`) ke official **Interactions API** se seedha `9:16` videos generate, animate (`--first-frame` / `--last-frame`), extend (`3s-10s` per turn, up to `30s`), aur multi-turn edit (`--previous-interaction-id`) karke `public/omni/` mein save kar sakte hain — bina kisi local browser extension ya CAPTCHA ke. *(Note: `gemini-omni-1.2-flash` ke liye Google AI Studio Paid Tier API key lagti hai.)*

### 1. API Key setup (Phone / GitHub Actions ya Local)

- **GitHub Actions (Phone workflow):** [aistudio.google.com/apikey](https://aistudio.google.com/apikey) par paid-tier Gemini API key banayein, phir Repo **Settings → Secrets and variables → Actions → New repository secret** mein name `GEMINI_API_KEY` paste karein.
- **Local / Terminal:** `.env.example` ko `.env` mein copy karke `GEMINI_API_KEY=...` set karein.

### 2. GitHub Actions se generate karein (Phone friendly)

1. **Actions → Generate with Gemini Omni 1.2 Flash → Run workflow** kholein.
2. `prompt`, `aspect_ratio` (`9:16`), `duration` (`3`-`15`), aur `resolution` (`720p`, `360p`, `1080p`, `4k`) select karein.
3. Optional inputs: `first_frame` / `last_frame`, `image_ref` (comma-separated, max 6), `video_ref` (`edit` / `extend` / `reference_to_video`), `strip_audio` (naya AI audio generate karne ke liye), ya `previous_interaction_id` (pehle wale run ke Job Summary se copy karke follow-up edit ke liye).
4. Optional: `create_captioned_json: true` aur `commit_to_repo: true` chalu karein taaki clip + `data/<output_name>.json` auto-commit hokar **Render Short Video** trigger kar de, ya Artifacts se seedha MP4 download karein.

### 3. CLI commands (`scripts/gemini-omni.mjs`)

```bash
# 9:16 video generate karke public/omni/ + data/my-reel.json wire karein
npm run omni -- "Cinematic neon street rain at night, slow push-in" --duration=10 --out=public/omni/neon-rain --data=data/my-reel.json

# First-frame & Last-frame smooth keyframe transition (3s-10s max)
npm run omni -- "Smooth golden-hour transition" --first-frame=public/start.jpg --last-frame=public/end.jpg --duration=8 --out=public/omni/morph

# Multi-turn edit bina re-upload kiye (previous Interaction ID use karke)
npm run omni -- "Change jacket to crimson silk, keep camera motion same" --previous-interaction-id=v1_... --out=public/omni/edited

# Existing clip restyle with fresh AI audio (--strip-audio requires ffmpeg)
npm run omni -- "Transform to watercolor animation" --video=public/clip.mp4 --strip-audio --out=public/omni/watercolor

# Video extension (+3s to 10s per turn, up to 30s total)
npm run omni -- "Continue the camera glide out toward the sea" --extend=public/omni/neon-rain.mp4 --duration=8 --out=public/omni/neon-extended

# Offline payload preview bina credit kharch kiye
npm run omni -- "Test prompt" --dry-run

# Upload / Status / Cancel helpers
npm run omni -- upload public/ref.jpg
npm run omni -- status v1_... --wait --out=public/omni/resumed.mp4
npm run omni -- cancel v1_...
```

## AutoAE Skill + Motion Clips Workflow (`autoae.online`)

Repo mein **AutoAE Agent Skill** (`.agents/skills/autoae/SKILL.md`, source: [autoae.online/skill](https://autoae.online/skill)) preconfigured hai, saath mein `scripts/autoae.mjs` helper aur `public/autoae/` folder bhi ready hai.

> **Important Note (MCP vs Skill + Runtime):** AutoAE ka MCP server nahi hai — yeh **Agent Skill + `@autoae/cli@0.2.1`** use karta hai. `@autoae/cli` ko **Node.js 24+** aur local browser OAuth callback (`http://127.0.0.1:<port>/autoae/callback`) chahiye hota hai, isliye CLI login/render **local desktop/laptop** par chalta hai (headless remote VM ya phone browser mein nahi).

### 1. Phone / Web Workflow (No Node 24 required)

1. [autoae.online/agent](https://autoae.online/agent) ya [autoae.online/hooks](https://autoae.online/hooks) par apna 9:16 hook / intro / product showcase MP4 export karein.
2. Exported `.mp4` ko GitHub mein `public/autoae/` folder mein upload karein (ya local CLI se `public/autoae/clip.mp4` mein save karein).
3. `data/*.json` mein `"videoFile": "autoae/my-hook.mp4"` (ya scene `media` / `overlays`) add karke commit karein — **Render Short Video** workflow automatically captions + Mixkit audio ke saath final MP4 render kar dega!

### 2. Local / Desktop Agent CLI Workflow (Node.js 24+)

```bash
# Check Node 24+, ffmpeg/ffprobe, and AutoAE auth readiness
npm run autoae -- doctor

# Node 24 active karke AutoAE browser OAuth login karein (desktop/local browser required)
nvm install 24 && nvm use 24
npm run autoae -- auth login

# Templates search, inspect, render, aur download directly to public/autoae/
npm run autoae -- templates search --query "product launch" --orientation portrait --limit 10
npm run autoae -- templates get <template-id>
npm run autoae -- jobs download <job-id> --output public/autoae/launch-hook.mp4
```

### 3. AutoAE clip ko `data/*.json` mein wire karein (`npm run autoae -- wire`)

```bash
# Naya CaptionedVideo JSON banayein (kalakar captions + optional Mixkit audioTracks ke liye)
npm run autoae -- wire public/autoae/launch-hook.mp4 --data=data/launch-hook.json --template=kalakar

# Kisi external clip ko public/autoae/ mein copy karke ShortVideo ke specific scene mein lagayein
npm run autoae -- wire ~/Downloads/intro.mp4 --data=data/sample-short.json --scene=hook

# Overlay clip (e.g. CTA / transition) kisi bhi existing video JSON par lagayein
npm run autoae -- wire public/autoae/cta.mp4 --data=data/aadyyy.json --overlay --start=5 --duration=3
```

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
