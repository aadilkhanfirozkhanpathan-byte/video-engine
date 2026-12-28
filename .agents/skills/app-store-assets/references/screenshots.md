# Store Screenshots & Play Cover Guide

Read this before drafting captions in Step 4 or building `shots.json` in Step 5.

---

## 1. Story Arc (Screenshot Order)

Store browsers usually see only the **first 2–3 screenshots** in search results and listing previews before scrolling:
1. **Frame 1 (Hero Promise):** Your biggest user outcome or magic moment in 3–5 words.
2. **Frame 2 (Speed / Simplicity):** How fast or effortless the core workflow feels.
3. **Frame 3 (Key Differentiator):** What sets the app apart visually or functionally.
4. **Frame 4+ (Supporting Features):** Templates, AI/automation, export quality, collaboration, offline/privacy, or Pro workflows.

---

## 2. Caption Writing Rules

- **Length:** **3 to 7 words** per headline. Never write full-sentence paragraphs in the headline.
- **Benefit over feature:** Say `"Turn Clips Into *Viral* Shorts"` rather than `"Video Editor Timeline View"`.
- **Highlight with `*stars*`:** Wrap 1 or 2 high-impact words in `*asterisks*` (for example, `"Ship *Studio* Reels Daily"`). `make_screenshots.py` renders starred words in your brand's `accent` color.
- **Optional subline (`subtitle`):** Keep under 8–10 words and only add it when it clarifies a tangible detail without shrinking the main headline.
- **Store policy compliance:**
  - Never include fake rankings (`"#1 App"`), price promises (`"Free Forever"`), or `"Download Now"` CTAs inside screenshot artwork.
  - Ensure the UI screenshot below the caption directly demonstrates what the caption claims.

---

## 3. Google Play Feature Graphic (`1024x500` Cover)

- **Required size:** Exactly `1024x500` px, opaque `PNG` (no alpha channel).
- **Safe zone:** Keep text and key elements at least `80px` inside the horizontal edges and `50px` inside top/bottom edges. If you link a promo YouTube video on Google Play, a play button overlays the center—avoid placing small critical text dead-center if a video will be attached.
- **Contrast:** Pick a background color (`feature_graphic.background`) that contrasts cleanly against your icon tile (`feature_graphic.icon`) or screen preview (`feature_graphic.image`).

---

## 4. `shots.json` Schema

Place `shots.json` alongside your raw screenshots (relative paths resolve from the `shots.json` directory):

```json
{
  "theme": {
    "background": "#0B1020",
    "background_end": "#172554",
    "text": "#F8FAFC",
    "subtext": "#CBD5E1",
    "accent": "#38BDF8",
    "device_frame": "#1E293B",
    "font": null
  },
  "screenshots": [
    {
      "image": "raw/01-home.png",
      "name": "01-hero",
      "caption": "Create *Studio* Reels Fast",
      "subtitle": "Pick a template and export in 9:16"
    }
  ],
  "feature_graphic": {
    "title": "Build *Viral* Shorts",
    "subtitle": "Automated captions and crisp 1080p renders",
    "icon": "icon.png",
    "background": "#0B1020",
    "background_end": "#1E1B4B",
    "text": "#F8FAFC",
    "subtext": "#CBD5E1",
    "accent": "#38BDF8"
  }
}
```

### Accepted Aliases & Options
- `theme`: `background` (`bg`), `background_end` (`bg_end`), `text` (`fg`), `subtext`, `accent` (`accent_color`), `device_frame`, `font` (optional path to `.ttf`/`.otf`), `caption_top` (bool, default `true`).
- `screenshots` (or `shots`): each item takes `image` (path), optional `name` (output filename stem), `caption` (or `headline`), optional `subtitle` (or `subline`), and optional per-shot overrides (`background`, `background_end`, `text`, `accent`).
- `feature_graphic`:
  - Can be used together with `screenshots`, or standalone (`{"theme": ..., "feature_graphic": {...}}`) to generate only the `1024x500` Play cover (`play-feature-graphic/feature-graphic.png`).
  - Provide either `"icon"` (renders an icon tile on the right) or `"image"` (renders a tilted/framed screenshot preview on the right), or omit both for a clean typographic cover.
- `--plain`: Pass `--plain raw/*.png` to skip captions and neatly fit/frame raw images at every target size, or `--plain cover.png --devices play-feature-graphic` to export custom `1024x500` artwork as an opaque Play-ready PNG.

---

## 5. Quality Verification Checklist

Before handing over exported screenshots:
1. View at least one exported screenshot per device folder at small thumbnail size (~200px wide) to confirm headlines remain legible.
2. Verify nothing essential is clipped near the bottom edge or rounded device corners.
3. Confirm every caption matches the actual UI shown underneath it.
4. Confirm all output PNGs are `RGB` mode (no alpha channel) and exact target dimensions.
