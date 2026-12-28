---
name: app-store-assets
description: Design an app icon and store screenshots, then export every size the Apple App Store, Google Play and the web need, with bundled Python scripts. Covers icon concepts in popular styles (glassmorphism, liquid glass, flat, gradient, clay 3D, neumorphism, neon, pixel and more) and image-generation prompts (or a hand-written SVG), iOS/macOS asset catalogs, Android adaptive and legacy icons, Play Store icon and feature graphic (the Play cover), favicons and PWA icons, and captioned App Store and Play screenshots at every required size. Use when asked to "make an app icon", "generate icon sizes", "create a favicon", "app store screenshots", "Play Store screenshots", "Play Store cover", "feature graphic", "store listing images", "glassmorphism icon", "icon in a style", or "resize my icon for iOS and Android".
---

# App Store Assets

One master icon and a few raw screenshots in, every file the stores and the web need out.
Two bundled scripts do the exporting; your job is the design and the words.

Needs Python 3 with Pillow (`pip install pillow`). SVG masters also need `cairosvg` (`pip install cairosvg`) or `rsvg-convert`.
Both scripts write only inside the `--out` folder you give them.

If this skill is invoked via `lookup_skill` rather than directly from `.agents/skills/`, load the referenced files under `references/` and `scripts/` using `get_skill_resources` or directly from the skill directory.

## 1. Ask first (one message)

Ask only for what is not already clear from the user's request or workspace:

- **What do you need?** Icon, screenshots, Play cover, or all of them.
- **Platforms:** iOS, iPadOS, macOS, Android, web (favicon and PWA). Default: iOS, Android, web.
- **Icon source:** do they already have a master image? If not, how to make one:
  - **Image generation:** use Antigravity's `generate_image` (`AspectRatio: "1:1"`) directly, or write prompts for ChatGPT/GPT-Image, Gemini, Midjourney, or Firefly.
  - **SVG only:** draw a clean vector icon by hand. Best for flat, geometric marks.
- **Screenshots:** ask for raw screenshots of the app (simulator or device, portrait, the real UI) and what the app does best. Confirm which stores and whether it runs on iPad.
- **Brand details:** brand colours, existing logo mark, or font file (`.ttf`/`.otf`) if required.

## 2. Design the icon

Read [references/icon-design.md](./references/icon-design.md) and [references/styles.md](./references/styles.md) first. Then propose three short concepts (one line each: the symbol, the style, the background, why it fits) and let the user pick. Offer styles that suit the app's category, or the style the user names (glassmorphism, liquid glass, flat, gradient, clay 3D, neumorphism, neon, pixel, paper cutout, metallic).

- **With an image model:** write one prompt per concept using the template in [references/icon-design.md](./references/icon-design.md). Ask for a `1024x1024` square, full-bleed, no rounded corners, no text, no mockup. Generate 2 to 4 candidates with `generate_image` (or give the user the prompts to paste if they prefer an external tool) and compare.
- **SVG:** write a `1024x1024` `viewBox` SVG with a few simple shapes, a solid or gradient background filling the square, and the symbol inside the middle 66% (Android adaptive and PWA maskable safe zones). No multi-letter text (at most one stylized letter converted to path geometry).
- **Small-size check:** before exporting, inspect the selected master downscaled to `32px` and `64px`. If internal details blur or contrast drops, simplify the geometry before moving on.

## 3. Export every icon size

Run [scripts/make_icons.py](./scripts/make_icons.py):

```bash
python3 scripts/make_icons.py icon.png --out app-icons --bg "#RRGGBB"
```

- `--platforms ios,macos,android,web` picks platforms (default: all four).
- `--bg` is the background colour for removing transparency (App Store and Play want opaque icons), for the Android adaptive background, and for the maskable web icon (auto-sampled from edge pixels if omitted).
- `--foreground logo.png` gives Android a separate adaptive foreground (logo on transparent).
- `--dark dark.png` and `--tinted tinted.png` add the iOS 18+ appearance variants.

It writes inside `--out`:

- **iOS (`ios/`):**
  - `AppIcon.appiconset/` with the single `1024x1024` opaque PNG (`Icon-1024.png`, Xcode 14+) and optional `--dark` / `--tinted` variants with `Contents.json`;
  - `AppIcon-Legacy.appiconset/` with every iPhone/iPad/marketing size and `Contents.json` for older Xcode projects.
- **macOS (`macos/`):** `AppIcon.appiconset/` from `16x16` (`1x`) to `512x512@2x` (`1024px`) with `Contents.json`.
- **Android (`android/`):**
  - `res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` with legacy (`ic_launcher.png`), circular (`ic_launcher_round.png`), and adaptive foreground (`ic_launcher_foreground.png`) icons;
  - `res/mipmap-anydpi-v26/` XMLs and `res/values/ic_launcher_background.xml`;
  - `play-store-icon-512.png` (512px Play Store icon).
- **Web (`web/`):**
  - `favicon.ico` (16, 32, and 48), `favicon-16x16.png`, `favicon-32x32.png` (plus `favicon.svg` if the master is SVG);
  - `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, and `icon-maskable-512.png` (safe-zone padded with `--bg`);
  - `head.html` and `manifest-icons.json` snippets to paste.

Full sizes and integration rules: [references/specs.md](./references/specs.md).

## 4. Write the screenshot captions

Read [references/screenshots.md](./references/screenshots.md) first. Then draft one caption per screenshot, in the order they will appear:

- 3 to 7 words, a user benefit, not a feature list. Optional short subline.
- The first three carry the listing: lead with the main value.
- Mark one or two key words with `*stars*` to colour them with the accent.

Confirm the captions and order with the user before rendering.

## 5. Make the screenshots & Play cover

Write `shots.json` next to the raw screenshots (schema in [references/screenshots.md](./references/screenshots.md) or `python3 scripts/make_screenshots.py --help`), with the brand colours, then run [scripts/make_screenshots.py](./scripts/make_screenshots.py):

```bash
python3 scripts/make_screenshots.py shots.json --out store-screenshots
```

- **Default devices:**
  - App Store: `iphone-6.9` (`1320x2868`), `iphone-6.5` (`1242x2688`), and `ipad-13` (`2064x2752`).
  - Google Play: `play-phone` (`1080x1920`), `play-tablet-7` (`1200x1920`), and `play-tablet-10` (`1600x2560`).
  - Override with `--devices` (`--list-devices` shows all options) and `--landscape`.
- **Play cover (`feature_graphic`, `1024x500`):** add a `"feature_graphic"` object to `shots.json` with a short `title` (accent words in `*stars*`), an optional `subtitle`, and either `"icon": "icon.png"` or `"image": "raw/home.png"`. A JSON with only `feature_graphic` renders just the cover. To export custom artwork (no text near edges), run:
  ```bash
  python3 scripts/make_screenshots.py --plain cover.png --devices play-feature-graphic --out store-screenshots
  ```
- **Plain mode:** `--plain raw/*.png [--bg "#RRGGBB"]` skips captions and fits each screenshot to every selected target size.
- All outputs are opaque `RGB` PNGs (no alpha channel), compliant with both App Store Connect and Play Console.
- Pick a cover background that contrasts cleanly with the icon so the icon tile stands out.

## 6. Verify & hand over

Before delivering results:
- Inspect representative outputs visually (at small thumbnail scale for icons and screenshots) to confirm headlines are readable, nothing important is cropped, and captions match the screen below them.
- Verify dimensions and opaque `RGB` format on primary App Store / Play Store deliverables. Fix and re-run if needed.

List what was created, where each folder goes (Xcode `Assets.xcassets`, Android `app/src/main/res/`, website root `public/`, App Store Connect, Play Console), and anything still missing (such as an iPad set when supporting iPad, or localized captions).

## Credits

Sizes and rules are derived from Apple's Human Interface Guidelines and App Store Connect Help, Android Developers Adaptive Icons and Play Console Help, and web.dev / Evil Martians' favicon guide. See [references/specs.md](./references/specs.md) for links.
