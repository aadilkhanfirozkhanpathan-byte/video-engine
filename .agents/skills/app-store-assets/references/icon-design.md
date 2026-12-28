# Icon Design Rules & Prompt Templates

Read this alongside `references/styles.md` before proposing concepts or generating a master icon.

---

## 1. Non-Negotiable Icon Rules

1. **One bold focal symbol:** Choose a single recognizable silhouette instead of a collage or tiny scene.
2. **Full-bleed square canvas (`1024x1024`):** Fill the entire canvas edge-to-edge with the background color or gradient.
   - **Never** draw rounded corners, squircle borders, or floating cards—iOS, Android, and Play Store apply their own masks.
   - **Never** include device frames, hands, or promotional badges.
3. **Respect the 66% safe zone:** Keep the central symbol comfortably inside the middle `66%` (`~174` px margin on a `1024x1024` square). Android adaptive launchers and PWA `maskable` icons crop everything outside the central circle/squircle.
4. **No multi-letter text:** Words become unreadable smudges at `29px`–`60px`. At most, use a single bold letter or custom monogram glyph.
5. **Test small (`32px` and `64px`):** Always inspect a downscaled preview at `32px` and `64px`. If internal lines merge or contrast disappears, simplify the geometry and thicken strokes.
6. **Opaque primary master:** Ensure the exported App Store / Play primary icon has no transparent background pixels.

---

## 2. Proposing Three Concepts

Present three distinct one-line concepts before generating artwork:
- **Format:** `Concept N — [Symbol] in [Style] on [Background] — [Why it fits the app].`
- Vary both the **metaphor** and the **style** across the three options so the user has real choices.

---

## 3. Image Model Prompt Template

Use this structure when calling `generate_image` (or giving prompts to ChatGPT/GPT-Image, Gemini, Midjourney, or Firefly):

```text
[Style from styles.md] app icon design for [app category/purpose], centered [concrete single symbol with clear silhouette] in [foreground colors/materials], set against a [background color or gradient] that fills the entire 1:1 square canvas edge-to-edge. Keep all key artwork centered inside the middle 66% safe area with generous outer margin. Studio lighting, bold geometry, crisp edges, minimal detail so it reads effortlessly at 32px. Full-bleed flat square composition, NO rounded corners, NO border or frame, NO text or letters, NO device mockup, NO drop shadow around the canvas.
```

### Prompt Tips
- **Generate 2–4 candidates** for the chosen concept (`1:1` aspect ratio) and inspect them side-by-side at `64px` and `32px`.
- If an image model sneaks rounded corners or a white border onto the square, crop inward by ~6–10% or regenerate emphasizing `"edge-to-edge flat background color extending into all four corners"`.
- For **Android `--foreground`** or **iOS 18+ `--dark`**, keep the central mark isolated on a clean background (or transparent PNG if generating/extracting a vector mark).

---

## 4. SVG Master Guidelines (Vector-Only Path)

When writing a hand-crafted `icon.svg`:
- Set `viewBox="0 0 1024 1024"` with explicit `width="1024" height="1024"`.
- Start with a full-bleed background `<rect x="0" y="0" width="1024" height="1024" fill="..." />` (using a `<linearGradient>` or `<radialGradient>` in `<defs>` if shaded).
- Keep the primary symbol inside `x: 174..850`, `y: 174..850` (center `66%`).
- Prefer 2–6 clean `<path>`, `<circle>`, `<rect>`, or `<polygon>` elements with rounded joins/caps and bold stroke widths (`>= 48` units in a 1024 coordinate space).
- Avoid `<text>` tags (font rendering varies across renderers)—convert any single monogram letter into explicit `<path>` geometry.
- Export a separate `foreground.svg` without the background `<rect>` if you want a dedicated Android adaptive foreground layer (`--foreground`).
