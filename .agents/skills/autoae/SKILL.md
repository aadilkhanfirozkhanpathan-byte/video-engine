---
name: autoae
description: Use AutoAE when the user wants to find or customize a video template for an animated segment—such as an intro, outro, transition, title, lower third, logo animation, or product showcase—using their own text, images, or videos; or wants to preview, render, download, inspect Credits, or report feedback in an existing AutoAE workflow.
---

Load and follow the current AutoAE Skill body for this environment:

https://autoae.online/.well-known/agent-skills/body.md

## `video-engine` Integration Notes

- **Runtime & Auth Requirements:** `@autoae/cli@0.2.1` requires **Node.js >= 24** and local browser OAuth PKCE (`http://127.0.0.1:<port>/autoae/callback`).
  - Run `npm run autoae -- doctor` to check Node version, `ffprobe`, and auth readiness before starting CLI commands.
  - In a remote or headless VM without Node 24+ or an interactive local browser, `auth login` cannot complete interactively; instruct the user to run AutoAE CLI from a local desktop session (Node 24+) or export clips from [AutoAE Web](https://autoae.online/agent) into `public/autoae/`.
- **Saving & Wiring Clips:**
  - Save finished AutoAE exports under `public/autoae/` (never commit temporary request JSONs or unapproved preview files).
  - Wire an exported clip into a `CaptionedVideo` or `ShortVideo` config using:
    - `npm run autoae -- wire public/autoae/<clip>.mp4 --data=data/<name>.json`
    - `npm run autoae -- wire public/autoae/<clip>.mp4 --data=data/<short>.json --scene=<scene-id>`
    - `npm run autoae -- wire public/autoae/<clip>.mp4 --data=data/<name>.json --overlay --start=0 --duration=3`
