# Google Drive Setup (Badi MB / GB Video + Auto-Captions)

Ab aapko **video GitHub ke `public/` folder mein upload karne ki zaroorat nahi** hai (jahan 25MB limit hoti hai).  
Aap **50 MB, 200 MB, 500 MB, 1 GB ya usse bhi badi video** seedha Google Drive par daal kar **auto-captions** lagwa sakte hain — phone (Android) se bina kuch install kiye!

---

## Tarika 1: Zero-Setup (Sabse Aasaan — 2 Minute mein Start!)

1. **Google Drive** app kholein aur apni badi video upload karein.
2. Video ke **3 dots (`⋮`) → Manage access** → **Anyone with the link (Viewer)** select karein → **Copy link** dabayein.
3. **GitHub** repo kholein → **Actions** tab → **Caption Google Drive Video** → **Run workflow** dabayein.
4. Ye settings bharein:
   - **`drive_url`**: Google Drive ka copied link paste karein.
   - **`output_name`**: Output video ka naam (e.g. `meri-video`).
   - **`captions_source`**:
     - `auto` — AI (`faster-whisper`) khud audio sun kar Hindi / Urdu / English / Arabic captions bana dega!
     - `srt_drive_url` — Agar aapke paas Google Drive par `.srt` ya `.json` file hai to uska link de sakte hain.
     - `props_file` — Agar repo mein pehle se JSON file hai (e.g. `data/aadyyy.json`).
   - **`language`**: `auto` (ya `hi`, `ur`, `en`, `ar`).
   - **`engine`**:
     - `auto` *(Recommended)* — Chhoti Shorts (`<= 90s` & `<= 150MB`) par **Remotion** animated pill captions, aur badi MB/lambi videos par fast **FFmpeg ASS** captions!
     - `ffmpeg` — Badi se badi video (500MB–2GB+) ke liye sabse fast!
     - `remotion` — Animated React pill highlight style (pehle video ko auto-normalize karta hai).
   - **`fit_mode`**:
     - `cover` — Full 9:16 vertical Reels/Shorts crop.
     - `pad` — Puri video dikhegi (upar/neeche black border).
     - `keep` — Original size & resolution (landscape 16:9 videos ke liye best!).
5. **Run workflow** dabayein → Complete hone par neeche **Artifacts** se `drive-<output_name>` zip download karein (is mein `.mp4`, `.srt`, `.json`, aur preview PNG milenge!).

---

## Tarika 2: Auto-Upload Wapas Google Drive Mein (Optional Full Connect)

Agar aap chahte hain ki **final captioned MP4 automatically aapke Google Drive folder mein wapas save ho jaye** (aur GitHub Artifacts se zip download na karna pade), to **dono mein se koi ek** secret set karein (**Repo → Settings → Secrets and variables → Actions → New repository secret**):

### Option A: Personal Gmail Google Drive ke liye (`rclone` — Recommended!)
> Kyunki Google personal Gmail Drive par Service Account ko 0 GB upload quota deta hai, **rclone** aapke apne 15GB+ personal Drive mein directly upload karta hai.

1. Kisi PC/Termux par `rclone config` chala kar `gdrive` naam se apna Google Drive remote banayein.
2. Config file ko base64 encode karein:
   ```bash
   base64 -w0 ~/.config/rclone/rclone.conf
   ```
3. GitHub Secrets mein ye add karein:
   - `RCLONE_CONFIG_GDRIVE_BASE64` = base64 output
   - `GDRIVE_OUTPUT_FOLDER_ID` = Drive output folder ka link ya ID (e.g. `1AbC...`)

### Option B: Google Workspace Shared Drive ke liye (Service Account)
1. Google Cloud Console mein ek **Service Account** banayein aur **Google Drive API** enable karein.
2. UsService Account ki **JSON key** download karein.
3. Apne Google Drive folder (ya private input video) ko us Service Account email ke saath **Editor** (upload ke liye) / **Viewer** (download ke liye) share karein.
4. GitHub Secrets mein ye add karein:
   - `GDRIVE_SERVICE_ACCOUNT_JSON` = JSON key ka pura text
   - `GDRIVE_OUTPUT_FOLDER_ID` = Drive output folder ka link ya ID

Secrets set hote hi workflow **automatically** rendered MP4 aur `.srt` aapke Drive folder mein upload karega aur **Summary** page par seedha Drive link dikhayega!

---

## Tarika 3: Existing `data/*.json` mein Drive Link Use Karein

Ab aap kisi bhi `data/*.json` file mein `videoFile` ki jagah `"driveUrl"` ya `"driveFileId"` likh sakte hain:

```json
{
  "driveUrl": "https://drive.google.com/file/d/YOUR_FILE_ID/view",
  "videoFile": "_drive_short.mp4",
  "durationSec": 45.0,
  "accentColor": "#f5c542",
  "textColor": "#ffffff",
  "showProgressBar": true,
  "showSafeZone": false,
  "captions": []
}
```

Isse GitHub repo ka size hamesha chhota rahega aur badi videos git mein commit nahi hongi (`public/_drive_*` `.gitignore` mein hai).

---

## Badi Video (500 MB – 2 GB+) Tips

- **`free_disk_space`** ko hamesha `true` rakhein (runner par ~20–30 GB extra space free ho jata hai).
- **`engine: auto`** ya **`ffmpeg`** rakhein — 1 GB+ video ko Remotion frame-by-frame render karne mein timeout aa sakta hai, jabki FFmpeg usse kuch minutes mein caption burn-in kar deta hai.
- **`whisper_model: small`** Hindi/Urdu/English ke liye best balance hai; bahut lambi video (30+ min) ho to `base` chunein taaki jaldi transcribe ho.
- Output MP4 **`+faststart` H.264 `yuv420p` AAC** format mein banta hai, isliye phone, YouTube Shorts, Instagram Reels, aur WhatsApp sab par smoothly chalta hai!
