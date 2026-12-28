# Platform Specifications & Export Layout

Verified dimensions, file formats, and Xcode/Android/Web integration targets for `make_icons.py` and `make_screenshots.py`.

---

## 1. Apple App Store (iOS & iPadOS)

### App Icon (`ios/AppIcon.appiconset/`)
- **Modern Xcode 14+ single-size catalog:**
  - `Icon-1024.png` — `1024x1024` px, sRGB/RGB PNG, **no alpha channel / transparency**.
  - `Contents.json` sets `"idiom": "universal"`, `"platform": "ios"`, `"size": "1024x1024"`.
- **iOS 18+ appearance variants (optional, via `--dark` / `--tinted`):**
  - `Icon-Dark-1024.png` — `1024x1024` px PNG (RGBA permitted so the system dark background shows through, or deep dark background).
  - `Icon-Tinted-1024.png` — `1024x1024` px opaque grayscale PNG (no alpha) on a dark/black backing for home-screen tinting.
  - Declared in `Contents.json` under `"appearances": [{"appearance": "luminosity", "value": "dark"}]` and `"tinted"`.
- **Legacy multi-size catalog (`ios/AppIcon-Legacy.appiconset/`):**
  - iPhone: `40` (`20@2x`), `60` (`20@3x`), `58` (`29@2x`), `87` (`29@3x`), `80` (`40@2x`), `120` (`40@3x`, `60@2x`), `180` (`60@3x`).
  - iPad: `20` (`20@1x`), `40` (`20@2x`, `40@1x`), `29` (`29@1x`), `58` (`29@2x`), `80` (`40@2x`), `76` (`76@1x`), `152` (`76@2x`), `167` (`83.5@2x`).
  - App Store Marketing: `1024` (`ios-marketing@1x`).
- **Critical App Store Connect rules:**
  - Never include an alpha channel or transparent corners on the primary light icon (`RGB` mode only).
  - Do not bake rounded corners into the PNG; iOS applies its continuous squircle mask automatically.

### App Store Screenshots
- **Formats:** Opaque `PNG` or `JPEG` (RGB, no alpha channel). 1 to 10 screenshots per localization.
- **Canonical sizes:**
  - `iphone-6.9`: **`1320x2868`** portrait (`2868x1320` landscape) — required base iPhone size; App Store Connect scales down to smaller iPhones automatically. (`1290x2796` and `1260x2736` are also accepted in the 6.9" slot.)
  - `iphone-6.5`: **`1242x2688`** portrait (`2688x1242` landscape) — optional when 6.9" is provided; required otherwise (`1284x2778` also accepted).
  - `ipad-13`: **`2064x2752`** portrait (`2752x2064` landscape) — required whenever the app supports iPad.
  - Optional legacy/extra presets in `make_screenshots.py`: `iphone-6.7` (`1290x2796`), `iphone-6.1` (`1179x2556`), `iphone-5.5` (`1242x2208`), `ipad-11` (`1668x2388`).

---

## 2. macOS (`macos/AppIcon.appiconset/`)

- Standard multi-scale macOS `AppIcon.appiconset`:
  - `16x16` (`1x` = `16px`, `2x` = `32px`)
  - `32x32` (`1x` = `32px`, `2x` = `64px`)
  - `128x128` (`1x` = `128px`, `2x` = `256px`)
  - `256x256` (`1x` = `256px`, `2x` = `512px`)
  - `512x512` (`1x` = `512px`, `2x` = `1024px`)
- Includes `Contents.json` with `"idiom": "mac"`. Drop directly into `Assets.xcassets`.
- Optional macOS store screenshot preset (`mac-desktop`): `2880x1800` (16:10 landscape).

---

## 3. Android & Google Play

### Launcher Icons (`android/res/`)
Drop the contents of `android/res/` into `app/src/main/res/`:
- **Legacy (`ic_launcher.png`) & Round (`ic_launcher_round.png`):**
  - `mipmap-mdpi`: `48x48` px
  - `mipmap-hdpi`: `72x72` px
  - `mipmap-xhdpi`: `96x96` px
  - `mipmap-xxhdpi`: `144x144` px
  - `mipmap-xxxhdpi`: `192x192` px
- **Adaptive Icon Foreground (`ic_launcher_foreground.png`, `108dp` canvas):**
  - `mipmap-mdpi`: `108x108` px
  - `mipmap-hdpi`: `162x162` px
  - `mipmap-xhdpi`: `216x216` px
  - `mipmap-xxhdpi`: `324x324` px
  - `mipmap-xxxhdpi`: `432x432` px
  - **Safe zone:** Keep the central mark inside the inner `66dp` (`~61%` of `108dp`, or `~66%` diameter circle) so circular/teardrop/squircle launcher masks never clip artwork.
- **Adaptive XML & Background Color:**
  - `mipmap-anydpi-v26/ic_launcher.xml` and `ic_launcher_round.xml`
  - `values/ic_launcher_background.xml` (`<color name="ic_launcher_background">#RRGGBB</color>`)

### Google Play Store Assets
- **Hi-res App Icon (`android/play-store-icon-512.png`):** `512x512` px PNG, under `1024 KB` (Play Console rounds corners automatically).
- **Feature Graphic / Play Cover (`play-feature-graphic`):**
  - Exactly **`1024x500`** px, opaque `PNG` or `JPEG` (**no alpha channel**), under `15 MB`.
  - Required on Google Play; also acts as the preview backdrop if a promo video is linked.
- **Play Store Screenshots:**
  - Minimum `2` and maximum `8` per device type, opaque `PNG` or `JPEG` (no alpha), sides `320`–`3840` px, aspect ratio at most `2:1`.
  - `play-phone`: **`1080x1920`** portrait (`1920x1080` landscape).
  - `play-tablet-7`: **`1200x1920`** portrait (`1920x1200` landscape).
  - `play-tablet-10`: **`1600x2560`** portrait (`2560x1600` landscape).

---

## 4. Web (Favicons & PWA)

Copy the files inside `web/` to your site root (`public/` or `static/`):
- `favicon.ico` — multi-size `.ico` bundling `16x16`, `32x32`, and `48x48`.
- `favicon-16x16.png` (`16x16`) and `favicon-32x32.png` (`32x32`).
- `favicon.svg` — copied automatically when the master icon is an `.svg`.
- `apple-touch-icon.png` — `180x180` opaque PNG (`RGB`).
- `icon-192.png` (`192x192`) and `icon-512.png` (`512x512`) — standard manifest icons (`purpose: "any"`).
- `icon-maskable-512.png` — `512x512` opaque PNG (`RGB`) with artwork scaled inside the center ~80% safe area on `--bg`.
- `head.html` — `<link>` tags for `<head>`.
- `manifest-icons.json` — `"icons"` array ready to paste into `site.webmanifest` / `manifest.json`.

---

## 5. Official References

- Apple Human Interface Guidelines — App Icons: https://developer.apple.com/design/human-interface-guidelines/app-icons
- Apple App Store Connect — Screenshot Specifications: https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications
- Android Developers — Adaptive Icons: https://developer.android.com/develop/ui/views/launch/icon_design_adaptive
- Google Play Console Help — Preview Assets (Icons, Screenshots, Feature Graphic): https://support.google.com/googleplay/android-developer/answer/9866151
- web.dev — Add a Web App Manifest & Maskable Icons: https://web.dev/learn/pwa/web-app-manifest
- Evil Martians — How to Favicon in the modern web: https://evilmartians.com/chronicles/how-to-favicon-in-2021-six-files-that-fit-most-needs
