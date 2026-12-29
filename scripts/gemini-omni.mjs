import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com';
export const DEFAULT_MODEL = 'gemini-omni-1.2-flash';
export const DEFAULT_ASPECT_RATIO = '9:16';
export const DEFAULT_RESOLUTION = '720p';

export const MIN_DURATION_SECONDS = 3;
export const MAX_DURATION_SECONDS = 15;
export const MAX_INTERPOLATION_OR_EXTEND_SECONDS = 10;
export const MAX_REFERENCE_IMAGES = 6;
export const MAX_REFERENCE_VIDEOS_SHORT = 3;
export const MAX_REFERENCE_VIDEOS_LONG = 1;

export const VALID_ASPECT_RATIOS = new Set(['9:16', '16:9']);
export const VALID_RESOLUTIONS = new Set(['360p', '720p', '1080p', '4k']);
export const VALID_TASKS = new Set([
  'text_to_video',
  'image_to_video',
  'reference_to_video',
  'edit',
  'extend',
]);
export const TERMINAL_INTERACTION_STATUSES = new Set([
  'completed',
  'failed',
  'cancelled',
  'canceled',
  'incomplete',
]);

const CONTENT_TYPE_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

const EXT_BY_CONTENT_TYPE = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export function printUsageAndExit(code = 0) {
  const out = code === 0 ? console.log : console.error;
  out(
    [
      'Gemini Omni 1.2 Flash CLI for video-engine (Official Google AI Interactions API)',
      '',
      'Usage:',
      '  npm run omni -- [generate] [options]',
      '  npm run omni -- upload <local-file>',
      '  npm run omni -- status <interaction-id> [--wait] [--out=<path>] [--data=<file.json>]',
      '  npm run omni -- cancel <interaction-id>',
      '',
      'Generate Options:',
      `  --model=<id>                  Gemini video model ID (default: ${DEFAULT_MODEL})`,
      '  --prompt=<text>               Prompt text (or pass as first positional argument)',
      `  --aspect=<9:16|16:9>          Aspect ratio (default: ${DEFAULT_ASPECT_RATIO}; omitted on --task=extend)`,
      '  --duration=<3..15>            Whole seconds from 3 to 15 (3..10 for interpolation/extend)',
      '  --resolution=<360p|720p|1080p|4k> Output resolution (default: model 720p)',
      '  --first-frame=<path|uri>      Starting keyframe image (auto-uploads local files)',
      '  --last-frame=<path|uri>       Ending transition keyframe (must pair with --first-frame, <=10s)',
      '  --image=<path|uri>            Reference image (repeatable, up to 6 images)',
      '  --video=<path|uri>            Source video for editing (repeatable, <=15s)',
      '  --extend=<path|uri>           Source video to extend (+3s..10s, up to 30s total)',
      '  --video-reference=<path|uri>  Reference video for new gen (repeatable; <=3 short, 1 long)',
      '  --strip-audio                 Strip source audio via ffmpeg before upload to regenerate audio',
      '  --task=<mode>                 Optional fallback: text_to_video|image_to_video|reference_to_video|edit|extend',
      '  --delivery=<uri|base64>       Video delivery mode (default: uri)',
      '  --previous-interaction-id=<id> Multi-turn edit/extend using a prior Interaction ID',
      '  --background / --no-wait      Submit asynchronously in background and return immediately',
      '  --no-store                    Opt out of server-side history (disables multi-turn edits)',
      '  --set=<key=value>             Override any JSON request field (supports dot.paths)',
      '  --out=<path>                  Output MP4 path/prefix (default: public/omni/<slug>-<ts>.mp4)',
      '  --data=<file.json>            Wire saved MP4 into CaptionedVideo or ShortVideo JSON in data/',
      '  --scene=<scene-id>            Attach clip to scene.media in an existing ShortVideo JSON',
      '  --overlay                     Append clip to overlays[] in an existing --data JSON',
      '  --template=<id>               Caption template for new CaptionedVideo JSON (default: kalakar)',
      '  --mute-video                  Set muteVideo: true in CaptionedVideo JSON',
      '  --timeout=<sec>               Request/polling timeout in seconds (default: 600)',
      '  --dry-run                     Print sanitized HTTP request without calling the API',
      '',
      'Environment:',
      '  GEMINI_API_KEY                Gemini API key from https://aistudio.google.com/apikey',
      '                                (Paid tier required for gemini-omni-1.2-flash)',
    ].join('\n'),
  );
  process.exit(code);
}

export function loadEnvFile(filePath, targetEnv = process.env) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = withoutExport.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (targetEnv[key] !== undefined && targetEnv[key] !== '') continue;
    let value = withoutExport.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    targetEnv[key] = value;
  }
}

export function loadWorkspaceEnv(cwd = process.cwd(), targetEnv = process.env) {
  loadEnvFile(path.join(cwd, '.env'), targetEnv);
  loadEnvFile(path.join(cwd, '.env.local'), targetEnv);
}

export function normalizeApiKey(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim();
}

export function resolveCredentials(env = process.env) {
  return normalizeApiKey(env.GEMINI_API_KEY) || normalizeApiKey(env.GOOGLE_API_KEY) || '';
}

export function resolveBaseUrl(env = process.env) {
  const raw = (env.GEMINI_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid GEMINI_API_BASE_URL: "${raw}"`);
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error(`GEMINI_API_BASE_URL must use https:// (got "${raw}")`);
  }
  return raw;
}

export function sanitizeError(err, activeKey = '') {
  if (!err) return '';
  let text = err instanceof Error ? err.message : String(err);

  if (activeKey && activeKey.length >= 8) {
    text = text.split(activeKey).join('[REDACTED_KEY]');
  }
  text = text.replace(/AIza[0-9A-Za-z_-]{30,}/g, '[REDACTED_KEY]');
  text = text.replace(/AQ\.[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]');
  text = text.replace(/ya29\.[0-9A-Za-z_-]+/g, '[REDACTED_TOKEN]');
  text = text.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
  text = text.replace(
    /([?&](?:key|api_key|apiKey|access_token|auth|signature)=)[^&\s"'<>()]+/gi,
    '$1[REDACTED]',
  );
  text = text.replace(/<[^>]+>/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > 600) {
    text = `${text.slice(0, 597)}...`;
  }
  return text;
}

export function stripQueryParams(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url);
    parsed.search = '';
    return parsed.toString();
  } catch {
    return url.split('?')[0];
  }
}

export function parseCliArgs(argv) {
  const knownCommands = new Set(['generate', 'upload', 'status', 'cancel', 'help']);
  let command = 'generate';
  let startIdx = 0;

  if (argv.length > 0 && !argv[0].startsWith('-') && knownCommands.has(argv[0])) {
    command = argv[0];
    startIdx = 1;
  }

  const positionals = [];
  const flags = {
    image: [],
    video: [],
    'video-reference': [],
    set: [],
  };

  const multiFlags = new Set(['image', 'video', 'video-reference', 'set']);
  const aliasToKey = {
    'aspect-ratio': 'aspect',
    'image-reference': 'image',
    'ref-image': 'image',
    'ref-video': 'video-reference',
    vr: 'video-reference',
    res: 'resolution',
    f: 'first-frame',
    l: 'last-frame',
    i: 'image',
    v: 'video',
    e: 'extend',
    o: 'out',
    a: 'strip-audio',
    h: 'help',
  };
  const booleanFlags = new Set([
    'help',
    'dry-run',
    'wait',
    'no-wait',
    'background',
    'no-store',
    'store',
    'strip-audio',
    'overlay',
    'mute-video',
    'download',
  ]);

  for (let i = startIdx; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('-') || arg === '-') {
      positionals.push(arg);
      continue;
    }

    let rawName;
    let val;
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        rawName = arg.slice(2, eq);
        val = arg.slice(eq + 1);
      } else {
        rawName = arg.slice(2);
        const mapped = aliasToKey[rawName] || rawName;
        if (booleanFlags.has(mapped) || booleanFlags.has(rawName)) {
          val = true;
        } else if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
          val = argv[i + 1];
          i += 1;
        } else {
          val = true;
        }
      }
    } else {
      const short = arg.slice(1);
      rawName = aliasToKey[short] || short;
      if (booleanFlags.has(rawName)) {
        val = true;
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
        val = argv[i + 1];
        i += 1;
      } else {
        val = true;
      }
    }

    const key = aliasToKey[rawName] || rawName;
    if (key === 'no-wait') {
      flags.wait = false;
    } else if (key === 'no-store') {
      flags.store = false;
    } else if (multiFlags.has(key)) {
      flags[key].push(val);
    } else {
      flags[key] = val;
    }
  }

  return { command, positionals, flags };
}

export function parseValueLiteral(raw) {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function setNestedProperty(obj, dottedKey, value) {
  const parts = dottedKey.split('.').filter(Boolean);
  if (parts.length === 0) return;
  let curr = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (part === '__proto__' || part === 'constructor' || part === 'prototype') {
      throw new Error(`Unsafe property key: ${part}`);
    }
    if (!curr[part] || typeof curr[part] !== 'object' || Array.isArray(curr[part])) {
      curr[part] = {};
    }
    curr = curr[part];
  }
  const leaf = parts[parts.length - 1];
  if (leaf === '__proto__' || leaf === 'constructor' || leaf === 'prototype') {
    throw new Error(`Unsafe property key: ${leaf}`);
  }
  curr[leaf] = value;
}

export function inferContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = CONTENT_TYPE_BY_EXT[ext];
  if (!contentType) {
    throw new Error(
      `Unsupported upload file extension "${ext || '(none)'}" for "${filePath}". Supported: ${Object.keys(CONTENT_TYPE_BY_EXT).join(', ')}`,
    );
  }
  return contentType;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseDurationOption(raw) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const cleaned = String(raw).trim().toLowerCase();
  if (!cleaned || cleaned === 'none') return undefined;
  const stripped = cleaned.endsWith('s') ? cleaned.slice(0, -1) : cleaned;
  if (!/^\d+$/.test(stripped)) {
    throw new Error(`Invalid --duration value "${raw}". Must be a whole integer between 3 and 15 (e.g. 5, 10, 15).`);
  }
  const sec = Number(stripped);
  if (sec < MIN_DURATION_SECONDS || sec > MAX_DURATION_SECONDS) {
    throw new Error(
      `--duration must be between ${MIN_DURATION_SECONDS} and ${MAX_DURATION_SECONDS} seconds (got ${sec}).`,
    );
  }
  return sec;
}

export function parseResolutionOption(raw) {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const normalized = String(raw).trim().toLowerCase();
  if (!normalized || normalized === 'none') return undefined;
  if (!VALID_RESOLUTIONS.has(normalized)) {
    throw new Error(
      `Invalid --resolution "${raw}". Supported resolutions for ${DEFAULT_MODEL}: 360p, 720p, 1080p, 4k.`,
    );
  }
  return normalized;
}

export function parseAspectOption(raw) {
  if (raw === undefined || raw === null || raw === '') return DEFAULT_ASPECT_RATIO;
  const normalized = String(raw).trim();
  if (!VALID_ASPECT_RATIOS.has(normalized)) {
    throw new Error(
      `Invalid --aspect "${raw}". Supported aspect ratios for ${DEFAULT_MODEL}: 9:16, 16:9.`,
    );
  }
  return normalized;
}

export function validateGenerationConstraints({
  durationSec,
  resolution,
  aspectRatio,
  firstFrame,
  lastFrame,
  images = [],
  videos = [],
  extendVideo,
  videoReferences = [],
  task,
  previousInteractionId,
} = {}) {
  if (aspectRatio && !VALID_ASPECT_RATIOS.has(aspectRatio)) {
    throw new Error(`Invalid aspect ratio "${aspectRatio}". Supported: 9:16, 16:9.`);
  }
  if (resolution && !VALID_RESOLUTIONS.has(resolution)) {
    throw new Error(`Invalid resolution "${resolution}". Supported: 360p, 720p, 1080p, 4k.`);
  }
  if (task && !VALID_TASKS.has(task)) {
    throw new Error(
      `Invalid --task "${task}". Supported: ${[...VALID_TASKS].join(', ')}.`,
    );
  }
  if (lastFrame && !firstFrame) {
    throw new Error(
      '--last-frame must be paired with --first-frame (a starting frame is required when giving a final frame).',
    );
  }
  if (durationSec !== undefined) {
    if (
      durationSec > MAX_INTERPOLATION_OR_EXTEND_SECONDS &&
      firstFrame &&
      lastFrame
    ) {
      throw new Error(
        `First-and-last-frame transitions support ${MIN_DURATION_SECONDS}s-${MAX_INTERPOLATION_OR_EXTEND_SECONDS}s max (got ${durationSec}s).`,
      );
    }
    if (
      durationSec > MAX_INTERPOLATION_OR_EXTEND_SECONDS &&
      (extendVideo || task === 'extend')
    ) {
      throw new Error(
        `Video extensions support ${MIN_DURATION_SECONDS}s-${MAX_INTERPOLATION_OR_EXTEND_SECONDS}s per turn max (got ${durationSec}s).`,
      );
    }
  }
  if (images.length > MAX_REFERENCE_IMAGES) {
    throw new Error(
      `Up to ${MAX_REFERENCE_IMAGES} reference images are supported per request (got ${images.length}).`,
    );
  }
  if (videoReferences.length > 0) {
    if (
      extendVideo ||
      videos.length > 0 ||
      previousInteractionId ||
      task === 'edit' ||
      task === 'extend'
    ) {
      throw new Error(
        '--video-reference is only supported when generating a new video, not during video edit, extension, or previous_interaction_id turns.',
      );
    }
    const maxRefVideos =
      durationSec !== undefined && durationSec > MAX_INTERPOLATION_OR_EXTEND_SECONDS
        ? MAX_REFERENCE_VIDEOS_LONG
        : MAX_REFERENCE_VIDEOS_SHORT;
    if (videoReferences.length > maxRefVideos) {
      throw new Error(
        `Up to ${maxRefVideos} reference video(s) supported for ${durationSec ?? 10}s generation (got ${videoReferences.length}).`,
      );
    }
  }
}

export function isFileUri(ref) {
  if (typeof ref !== 'string') return false;
  const trimmed = ref.trim();
  return /^files\/[A-Za-z0-9_-]+$/.test(trimmed) || /\/files\/[A-Za-z0-9_-]+/.test(trimmed);
}

export function extractFileNameFromUri(uri) {
  if (typeof uri !== 'string') return null;
  const match = uri.match(/\/?(files\/[A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

export function normalizeFileUri(ref, baseUrl = DEFAULT_BASE_URL) {
  const fileName = extractFileNameFromUri(ref);
  if (!fileName) return stripQueryParams(ref);
  return `${baseUrl.replace(/\/+$/, '')}/v1beta/${fileName}`;
}

export function inferMimeFromUriOrHint(ref, fallbackMime) {
  if (typeof ref === 'string') {
    const ext = path.extname(ref.split('?')[0]).toLowerCase();
    if (CONTENT_TYPE_BY_EXT[ext]) return CONTENT_TYPE_BY_EXT[ext];
  }
  return fallbackMime;
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 60_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function formatApiError(status, bodyText, bodyJson, activeKey = '') {
  let msg = `HTTP ${status}`;
  if (bodyJson && typeof bodyJson === 'object') {
    const detail = bodyJson.error?.message ?? bodyJson.error ?? bodyJson.message ?? bodyJson.detail;
    if (typeof detail === 'string') {
      msg = `${msg}: ${detail}`;
    } else if (detail !== undefined) {
      msg = `${msg}: ${JSON.stringify(detail)}`;
    }
  } else if (bodyText) {
    msg = `${msg}: ${bodyText.slice(0, 400)}`;
  }
  return sanitizeError(msg, activeKey);
}

export function parseRetryAfterMs(response) {
  const header = response.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 120_000);
  }
  const parsedDate = Date.parse(header);
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, Math.min(parsedDate - Date.now(), 120_000));
  }
  return null;
}

export async function apiRequest(
  url,
  {
    method = 'GET',
    apiKey,
    headers = {},
    body,
    timeoutMs = 60_000,
    maxRetries = 2,
    retryOn5xx = true,
    retryOn429 = true,
  } = {},
) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const reqHeaders = {
        ...(apiKey ? { 'x-goog-api-key': apiKey } : {}),
        ...headers,
      };
      const res = await fetchWithTimeout(
        url,
        {
          method,
          headers: reqHeaders,
          body,
        },
        timeoutMs,
      );

      const rawText = await res.text();
      let parsedJson = null;
      if (rawText) {
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          parsedJson = null;
        }
      }

      if (res.ok) {
        return { status: res.status, headers: res.headers, data: parsedJson, text: rawText };
      }

      const shouldRetry =
        attempt < maxRetries &&
        ((res.status === 429 && retryOn429) || (res.status >= 500 && res.status < 600 && retryOn5xx));
      if (shouldRetry) {
        const retryAfter = parseRetryAfterMs(res);
        const backoff = retryAfter ?? Math.min(1000 * 2 ** attempt, 15_000) + Math.random() * 400;
        await sleep(backoff);
        continue;
      }

      const err = new Error(formatApiError(res.status, rawText, parsedJson, apiKey));
      err.statusCode = res.status;
      throw err;
    } catch (err) {
      if (err && typeof err.statusCode === 'number') {
        throw err;
      }
      lastError = err;
      if (attempt < maxRetries) {
        const backoff = Math.min(1000 * 2 ** attempt, 15_000) + Math.random() * 400;
        await sleep(backoff);
        continue;
      }
      throw new Error(sanitizeError(lastError, apiKey));
    }
  }
  throw lastError;
}

export function stripAudioTempFile(sourcePath) {
  const ext = path.extname(sourcePath) || '.mp4';
  const tempPath = path.join(os.tmpdir(), `omni-noaudio-${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
  const proc = spawnSync(
    'ffmpeg',
    ['-y', '-i', sourcePath, '-c:v', 'copy', '-an', tempPath],
    { encoding: 'utf8' },
  );
  if (proc.error) {
    throw new Error(`ffmpeg failed to start (--strip-audio requires ffmpeg in PATH): ${proc.error.message}`);
  }
  if (proc.status !== 0) {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    throw new Error(`ffmpeg --strip-audio failed: ${(proc.stderr || '').trim().slice(0, 300)}`);
  }
  return tempPath;
}

export async function waitForFileActive(
  fileName,
  { baseUrl, apiKey, timeoutMs = 300_000, pollIntervalMs = 2000 } = {},
) {
  const normalizedName = fileName.startsWith('files/') ? fileName : `files/${fileName}`;
  const startedAt = Date.now();
  let delayMs = pollIntervalMs;

  while (true) {
    const { data } = await apiRequest(`${baseUrl}/v1beta/${normalizedName}`, {
      method: 'GET',
      apiKey,
      timeoutMs: 30_000,
      maxRetries: 3,
    });
    const fileMeta = data?.file ?? data;
    const state = fileMeta?.state;
    if (state === 'ACTIVE') {
      return fileMeta;
    }
    if (state === 'FAILED') {
      const reason = fileMeta?.error?.message || 'File processing FAILED on Gemini backend';
      throw new Error(`File ${normalizedName} processing failed: ${reason}`);
    }
    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(
        `Timed out waiting for uploaded file ${normalizedName} to become ACTIVE (last state: ${state ?? 'unknown'})`,
      );
    }
    await sleep(delayMs);
    delayMs = Math.min(Math.round(delayMs * 1.3), 10_000);
  }
}

export async function uploadLocalFile(
  filePath,
  { baseUrl, apiKey, dryRun = false, stripAudio = false } = {},
) {
  if (isFileUri(filePath)) {
    if (stripAudio) {
      throw new Error('--strip-audio cannot be applied to an existing remote File URI; pass a local video path.');
    }
    const normalized = normalizeFileUri(filePath, baseUrl);
    return {
      name: extractFileNameFromUri(filePath),
      uri: normalized,
      mimeType: inferMimeFromUriOrHint(filePath, 'video/mp4'),
      state: 'ACTIVE',
    };
  }

  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Input file not found: ${resolved}`);
  }

  const contentType = inferContentType(resolved);
  if (dryRun) {
    return {
      name: `files/<would-upload:${path.basename(filePath)}>`,
      uri: `<would-upload:${filePath}>`,
      mimeType: contentType,
      state: 'ACTIVE',
    };
  }

  let uploadPath = resolved;
  let tempStrippedPath = null;

  try {
    if (stripAudio && contentType.startsWith('video/')) {
      tempStrippedPath = stripAudioTempFile(resolved);
      uploadPath = tempStrippedPath;
    }

    const fileBytes = fs.readFileSync(uploadPath);
    const displayName = path.basename(resolved);

    const startRes = await fetchWithTimeout(
      `${baseUrl}/upload/v1beta/files`,
      {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'X-Goog-Upload-Protocol': 'resumable',
          'X-Goog-Upload-Command': 'start',
          'X-Goog-Upload-Header-Content-Length': String(fileBytes.length),
          'X-Goog-Upload-Header-Content-Type': contentType,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ file: { display_name: displayName } }),
      },
      60_000,
    );

    if (!startRes.ok) {
      const txt = await startRes.text().catch(() => '');
      throw new Error(`Resumable upload start failed (${formatApiError(startRes.status, txt, null, apiKey)})`);
    }

    const uploadUrl = startRes.headers.get('x-goog-upload-url');
    if (!uploadUrl) {
      throw new Error('Missing X-Goog-Upload-URL header from Gemini Files API start response.');
    }

    const uploadRes = await fetchWithTimeout(
      uploadUrl,
      {
        method: 'POST',
        headers: {
          'Content-Length': String(fileBytes.length),
          'X-Goog-Upload-Offset': '0',
          'X-Goog-Upload-Command': 'upload, finalize',
        },
        body: fileBytes,
      },
      300_000,
    );

    const uploadText = await uploadRes.text();
    let uploadJson = null;
    try {
      uploadJson = uploadText ? JSON.parse(uploadText) : null;
    } catch {
      uploadJson = null;
    }

    if (!uploadRes.ok) {
      throw new Error(`Resumable file upload failed (${formatApiError(uploadRes.status, uploadText, uploadJson, apiKey)})`);
    }

    const uploadedMeta = uploadJson?.file ?? uploadJson;
    if (!uploadedMeta?.name && !uploadedMeta?.uri) {
      throw new Error('Unexpected Gemini Files API upload response (missing file name/uri).');
    }

    if (uploadedMeta.state && uploadedMeta.state !== 'ACTIVE' && uploadedMeta.name) {
      const activeMeta = await waitForFileActive(uploadedMeta.name, { baseUrl, apiKey });
      return {
        name: activeMeta.name ?? uploadedMeta.name,
        uri: normalizeFileUri(activeMeta.uri ?? uploadedMeta.uri ?? uploadedMeta.name, baseUrl),
        mimeType: activeMeta.mimeType ?? uploadedMeta.mimeType ?? contentType,
        state: 'ACTIVE',
      };
    }

    return {
      name: uploadedMeta.name,
      uri: normalizeFileUri(uploadedMeta.uri ?? uploadedMeta.name, baseUrl),
      mimeType: uploadedMeta.mimeType ?? contentType,
      state: uploadedMeta.state ?? 'ACTIVE',
    };
  } finally {
    if (tempStrippedPath && fs.existsSync(tempStrippedPath)) {
      fs.unlinkSync(tempStrippedPath);
    }
  }
}

export function appendNaturalRoleHint(prompt, hint) {
  const clean = (prompt || '').trim();
  if (!clean) return hint;
  const sep = /[.!?]$/.test(clean) ? '' : '.';
  return `${clean}${sep} ${hint}`;
}

export async function buildInteractionPayload(flags, positionals = [], context = {}) {
  const model =
    typeof flags.model === 'string' && flags.model.trim()
      ? flags.model.trim()
      : DEFAULT_MODEL;
  const durationSec = parseDurationOption(flags.duration);
  const resolution = parseResolutionOption(flags.resolution);
  const aspectRatio = parseAspectOption(flags.aspect);
  const task = typeof flags.task === 'string' && flags.task.trim() ? flags.task.trim() : undefined;
  const previousInteractionId =
    typeof flags['previous-interaction-id'] === 'string' && flags['previous-interaction-id'].trim()
      ? flags['previous-interaction-id'].trim()
      : undefined;

  const firstFrame =
    typeof flags['first-frame'] === 'string' && flags['first-frame'].trim()
      ? flags['first-frame'].trim()
      : undefined;
  const lastFrame =
    typeof flags['last-frame'] === 'string' && flags['last-frame'].trim()
      ? flags['last-frame'].trim()
      : undefined;
  const extendVideo =
    typeof flags.extend === 'string' && flags.extend.trim() ? flags.extend.trim() : undefined;
  const images = (flags.image || []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
  const videos = (flags.video || []).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
  const videoReferences = (flags['video-reference'] || [])
    .filter((x) => typeof x === 'string' && x.trim())
    .map((x) => x.trim());

  validateGenerationConstraints({
    durationSec,
    resolution,
    aspectRatio,
    firstFrame,
    lastFrame,
    images,
    videos,
    extendVideo,
    videoReferences,
    task,
    previousInteractionId,
  });

  const stripAudio = Boolean(flags['strip-audio']);
  const inputParts = [];

  let firstUploaded = null;
  if (firstFrame) {
    firstUploaded = await uploadLocalFile(firstFrame, context);
    inputParts.push({
      type: 'image',
      uri: firstUploaded.uri,
      mime_type: firstUploaded.mimeType || inferMimeFromUriOrHint(firstFrame, 'image/png'),
    });
  }

  if (lastFrame) {
    if (lastFrame === firstFrame && firstUploaded) {
      inputParts.push({
        type: 'image',
        uri: firstUploaded.uri,
        mime_type: firstUploaded.mimeType || inferMimeFromUriOrHint(lastFrame, 'image/png'),
      });
    } else {
      const lastUploaded = await uploadLocalFile(lastFrame, context);
      inputParts.push({
        type: 'image',
        uri: lastUploaded.uri,
        mime_type: lastUploaded.mimeType || inferMimeFromUriOrHint(lastFrame, 'image/png'),
      });
    }
  }

  for (const imgRef of images) {
    const uploaded = await uploadLocalFile(imgRef, context);
    inputParts.push({
      type: 'image',
      uri: uploaded.uri,
      mime_type: uploaded.mimeType || inferMimeFromUriOrHint(imgRef, 'image/png'),
    });
  }

  if (extendVideo) {
    const uploaded = await uploadLocalFile(extendVideo, { ...context, stripAudio });
    inputParts.push({
      type: 'video',
      uri: uploaded.uri,
      mime_type: uploaded.mimeType || inferMimeFromUriOrHint(extendVideo, 'video/mp4'),
    });
  }

  for (const vidRef of videos) {
    const uploaded = await uploadLocalFile(vidRef, { ...context, stripAudio });
    inputParts.push({
      type: 'video',
      uri: uploaded.uri,
      mime_type: uploaded.mimeType || inferMimeFromUriOrHint(vidRef, 'video/mp4'),
    });
  }

  for (const refVid of videoReferences) {
    const uploaded = await uploadLocalFile(refVid, { ...context, stripAudio });
    inputParts.push({
      type: 'video',
      uri: uploaded.uri,
      mime_type: uploaded.mimeType || inferMimeFromUriOrHint(refVid, 'video/mp4'),
    });
  }

  let promptText =
    typeof flags.prompt === 'string'
      ? flags.prompt.trim()
      : typeof positionals[0] === 'string'
        ? positionals[0].trim()
        : '';

  if (extendVideo) {
    const lower = promptText.toLowerCase();
    if (!/\b(extend|continue|continuation|keep going)\b/.test(lower)) {
      promptText = promptText ? `Extend this video. ${promptText}` : 'Extend this video.';
    }
  } else if (firstFrame && lastFrame) {
    const lower = promptText.toLowerCase();
    if (!lower.includes('starting frame') && !lower.includes('first frame')) {
      const hint =
        firstFrame === lastFrame
          ? `Use ${images.length > 0 ? 'the first image' : 'this image'} as both the starting frame and the final frame.`
          : 'Use the first image as the starting frame and the second image as the final frame.';
      promptText = appendNaturalRoleHint(promptText, hint);
    }
  } else if (firstFrame) {
    const lower = promptText.toLowerCase();
    if (!lower.includes('starting frame') && !lower.includes('first frame')) {
      promptText = appendNaturalRoleHint(
        promptText,
        `Use ${images.length > 0 ? 'the first image' : 'this image'} as the starting frame.`,
      );
    }
  }

  if (!promptText && inputParts.length === 0) {
    throw new Error('Missing prompt or media input. Pass --prompt="..." or positional prompt text.');
  }

  if (inputParts.length > 0 && promptText) {
    inputParts.push({ type: 'text', text: promptText });
  }

  const delivery =
    typeof flags.delivery === 'string' && flags.delivery.trim()
      ? flags.delivery.trim().toLowerCase()
      : 'uri';
  if (delivery !== 'uri' && delivery !== 'base64') {
    throw new Error(`Invalid --delivery "${delivery}". Supported: uri, base64.`);
  }

  const responseFormat = {
    type: 'video',
    ...(delivery === 'uri' ? { delivery: 'uri' } : {}),
  };
  if (task !== 'extend') {
    responseFormat.aspect_ratio = aspectRatio;
  }
  if (durationSec !== undefined) {
    responseFormat.duration = `${durationSec}s`;
  }
  if (resolution !== undefined) {
    responseFormat.resolution = resolution;
  }

  const payload = {
    model,
    input: inputParts.length > 0 ? inputParts : promptText,
    response_format: responseFormat,
  };

  if (task && !previousInteractionId) {
    payload.generation_config = {
      video_config: { task },
    };
  }
  if (previousInteractionId) {
    payload.previous_interaction_id = previousInteractionId;
  }
  if (flags.background === true || flags.wait === false) {
    payload.background = true;
  }
  if (flags.store === false) {
    payload.store = false;
  }

  if (Array.isArray(flags.set)) {
    for (const entry of flags.set) {
      if (typeof entry !== 'string') continue;
      const eq = entry.indexOf('=');
      if (eq <= 0) {
        throw new Error(`Invalid --set="${entry}". Expected key=value`);
      }
      const key = entry.slice(0, eq).trim();
      const rawVal = entry.slice(eq + 1);
      setNestedProperty(payload, key, parseValueLiteral(rawVal));
    }
  }

  return {
    payload,
    promptText,
    durationSec,
    hasSourceVideo: Boolean(extendVideo || videos.length > 0 || videoReferences.length > 0),
  };
}

export function extractVideoOutputs(interaction) {
  if (!interaction || typeof interaction !== 'object') return [];
  const videos = [];
  const seen = new Set();

  const pushVideo = (item) => {
    if (!item || typeof item !== 'object') return;
    const uri = typeof item.uri === 'string' && item.uri.trim() ? item.uri.trim() : null;
    const data = typeof item.data === 'string' && item.data.trim() ? item.data.trim() : null;
    if (!uri && !data) return;
    const dedupeKey = uri || `b64:${data.slice(0, 64)}:${data.length}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    videos.push({
      uri,
      data,
      mimeType: item.mime_type || item.mimeType || 'video/mp4',
    });
  };

  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (!step || step.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (const contentItem of step.content) {
        if (contentItem?.type === 'video') {
          pushVideo(contentItem);
        }
      }
    }
  }

  if (videos.length === 0 && interaction.output_video) {
    pushVideo(interaction.output_video);
  }

  return videos;
}

export function extractTextCommentary(interaction) {
  if (!interaction || !Array.isArray(interaction.steps)) return '';
  const chunks = [];
  for (const step of interaction.steps) {
    if (!step || step.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const item of step.content) {
      if (item?.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
        chunks.push(item.text.trim());
      }
    }
  }
  return chunks.join('\n').trim();
}

export function inferExtensionFromMime(mimeType, fallbackExt = '.mp4') {
  if (!mimeType || typeof mimeType !== 'string') return fallbackExt;
  const clean = mimeType.split(';')[0].trim().toLowerCase();
  return EXT_BY_CONTENT_TYPE[clean] || fallbackExt;
}

export function slugifyPrompt(text) {
  return (
    String(text || 'omni-clip')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'omni-clip'
  );
}

export function computeOutputTarget(outFlag, promptText, index, total, ext = '.mp4') {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const baseDefault = path.join('public', 'omni', `${slugifyPrompt(promptText)}-${timestamp}`);
  const rawTarget = typeof outFlag === 'string' && outFlag.trim() ? outFlag.trim() : baseDefault;
  const existingExt = path.extname(rawTarget);
  const hasExplicitExt = existingExt.length > 0 && existingExt.length <= 6;
  const stem = hasExplicitExt ? rawTarget.slice(0, -existingExt.length) : rawTarget;
  const chosenExt = hasExplicitExt ? existingExt : ext;
  const suffix = total > 1 ? `-${index + 1}` : '';
  return path.resolve(`${stem}${suffix}${chosenExt}`);
}

export function isSameApiOrigin(url, baseUrl) {
  try {
    const targetOrigin = new URL(url).origin;
    return (
      targetOrigin === new URL(baseUrl).origin ||
      targetOrigin === 'https://generativelanguage.googleapis.com'
    );
  } catch {
    return false;
  }
}

export async function downloadVideoOutputs(
  videoOutputs,
  { outFlag, promptText, baseUrl = DEFAULT_BASE_URL, apiKey, timeoutMs = 300_000 } = {},
) {
  const saved = [];
  for (let i = 0; i < videoOutputs.length; i += 1) {
    const item = videoOutputs[i];
    const ext = inferExtensionFromMime(item.mimeType, '.mp4');
    const destPath = computeOutputTarget(outFlag, promptText, i, videoOutputs.length, ext);

    let buffer;
    if (item.data) {
      buffer = Buffer.from(item.data, 'base64');
    } else if (item.uri) {
      const fileName = extractFileNameFromUri(item.uri);
      if (fileName) {
        try {
          await waitForFileActive(fileName, { baseUrl, apiKey, timeoutMs });
        } catch (err) {
          // Proceed to download directly if file metadata state isn't exposed; abort on FAILED.
          if (/processing failed/i.test(err.message)) {
            throw err;
          }
        }
      }

      let downloadUrl = item.uri;
      if (fileName && !item.uri.includes(':download') && !item.uri.includes('alt=media')) {
        downloadUrl = `${baseUrl}/v1beta/${fileName}:download?alt=media`;
      }
      const sendKey = isSameApiOrigin(downloadUrl, baseUrl);
      const res = await fetchWithTimeout(
        downloadUrl,
        {
          method: 'GET',
          headers: sendKey && apiKey ? { 'x-goog-api-key': apiKey } : {},
        },
        180_000,
      );
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Failed to download output video (${formatApiError(res.status, errText, null, apiKey)})`);
      }
      buffer = Buffer.from(await res.arrayBuffer());
    } else {
      throw new Error('Generated video item has neither data nor uri.');
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, buffer);
    saved.push({
      path: destPath,
      bytes: buffer.length,
      mimeType: item.mimeType || 'video/mp4',
      uri: item.uri ? stripQueryParams(item.uri) : null,
    });
  }
  return saved;
}

export async function pollInteractionUntilTerminal(
  interactionId,
  { baseUrl, apiKey, timeoutMs = 600_000, onTick } = {},
) {
  const startedAt = Date.now();
  let delayMs = 3000;

  while (true) {
    const { data } = await apiRequest(
      `${baseUrl}/v1beta/interactions/${encodeURIComponent(interactionId)}`,
      {
        method: 'GET',
        apiKey,
        timeoutMs: 60_000,
        maxRetries: 3,
      },
    );

    if (onTick) onTick(data);

    if (data && TERMINAL_INTERACTION_STATUSES.has(data.status)) {
      return data;
    }

    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(
        `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for interaction ${interactionId} (last status: ${data?.status ?? 'unknown'})`,
      );
    }

    const jitter = Math.random() * 500;
    await sleep(delayMs + jitter);
    delayMs = Math.min(Math.round(delayMs * 1.35), 12_000);
  }
}

export function toPublicRelativePath(absFilePath, cwd = process.cwd()) {
  const publicDir = path.resolve(cwd, 'public');
  const rel = path.relative(publicDir, path.resolve(absFilePath));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return rel.split(path.sep).join('/');
}

export function applyDataUpdate({
  dataPath,
  savedFilePath,
  durationSec,
  sceneId,
  overlay = false,
  template,
  muteVideo = false,
  cwd = process.cwd(),
}) {
  const publicRel = toPublicRelativePath(savedFilePath, cwd);
  if (!publicRel) {
    throw new Error(
      `--data requires the saved file to live inside public/ (got "${savedFilePath}"). Use --out=public/omni/...`,
    );
  }

  const resolvedData = path.resolve(cwd, dataPath);
  let data;

  if (fs.existsSync(resolvedData)) {
    data = JSON.parse(fs.readFileSync(resolvedData, 'utf8'));
    if (overlay) {
      data.overlays = Array.isArray(data.overlays) ? data.overlays : [];
      data.overlays.push({
        file: publicRel,
        placement: 'foreground',
      });
    } else if (sceneId) {
      if (!Array.isArray(data.scenes)) {
        throw new Error(`--scene="${sceneId}" requires a ShortVideo JSON with scenes[] (${resolvedData})`);
      }
      const targetScene = data.scenes.find((s) => s.id === sceneId);
      if (!targetScene) {
        throw new Error(`Scene id "${sceneId}" not found in ${resolvedData}`);
      }
      targetScene.media = {
        file: publicRel,
        placement: 'background',
        loop: true,
        ...(muteVideo ? { muted: true } : {}),
      };
    } else if ('videoFile' in data || !Array.isArray(data.scenes)) {
      data.videoFile = publicRel;
      if (durationSec !== undefined) data.durationSec = durationSec;
      if (template) data.template = template;
      if (muteVideo) data.muteVideo = true;
    } else {
      data.overlays = Array.isArray(data.overlays) ? data.overlays : [];
      data.overlays.push({
        file: publicRel,
        placement: 'background',
      });
    }
  } else {
    data = {
      videoFile: publicRel,
      durationSec: durationSec ?? 10,
      accentColor: '#f5c542',
      textColor: '#ffffff',
      wordsPerPage: 4,
      bottomOffset: 310,
      fontSize: 54,
      showProgressBar: true,
      showSafeZone: false,
      ...(muteVideo ? { muteVideo: true } : {}),
      template: template || 'kalakar',
      captions: [],
    };
  }

  fs.mkdirSync(path.dirname(resolvedData), { recursive: true });
  fs.writeFileSync(resolvedData, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return { dataPath: resolvedData, publicRel };
}

export async function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  loadWorkspaceEnv(cwd, process.env);
  const { command, positionals, flags } = parseCliArgs(argv);

  if (flags.help || command === 'help') {
    printUsageAndExit(0);
  }

  const baseUrl = resolveBaseUrl(process.env);
  const apiKey = resolveCredentials(process.env);
  const dryRun = Boolean(flags['dry-run']);
  const timeoutMs = (Number(flags.timeout ?? 600) || 600) * 1000;

  if (command === 'upload') {
    const file = positionals[0];
    if (!file) {
      throw new Error('Usage: npm run omni -- upload <local-file>');
    }
    if (!dryRun && !apiKey) {
      throw new Error('Missing GEMINI_API_KEY. Set it in .env, environment, or GitHub Secrets.');
    }
    const uploaded = await uploadLocalFile(file, {
      baseUrl,
      apiKey,
      dryRun,
      stripAudio: Boolean(flags['strip-audio']),
    });
    console.log(JSON.stringify(uploaded, null, 2));
    return;
  }

  if (command === 'status') {
    const interactionId = positionals[0];
    if (!interactionId) {
      throw new Error('Usage: npm run omni -- status <interaction-id> [--wait] [--out=<path>] [--data=<file.json>]');
    }
    if (!apiKey) {
      throw new Error('Missing GEMINI_API_KEY.');
    }

    const interaction = flags.wait
      ? await pollInteractionUntilTerminal(interactionId, { baseUrl, apiKey, timeoutMs })
      : (
          await apiRequest(`${baseUrl}/v1beta/interactions/${encodeURIComponent(interactionId)}`, {
            method: 'GET',
            apiKey,
            timeoutMs: 60_000,
          })
        ).data;

    const videos = extractVideoOutputs(interaction);
    const summary = {
      id: interaction?.id ?? interactionId,
      status: interaction?.status ?? 'unknown',
      model: interaction?.model,
      videoCount: videos.length,
      text: extractTextCommentary(interaction) || undefined,
    };
    console.log(JSON.stringify(summary, null, 2));

    if (interaction?.status === 'completed' && videos.length > 0 && (flags.out || flags.download)) {
      const saved = await downloadVideoOutputs(videos, {
        outFlag: flags.out,
        promptText: interactionId,
        baseUrl,
        apiKey,
        timeoutMs,
      });
      for (const file of saved) {
        console.log(`  saved      : ${file.path} (${file.bytes} bytes)`);
      }
      if (typeof flags.data === 'string' && flags.data.trim() && saved.length > 0) {
        const updated = applyDataUpdate({
          dataPath: flags.data,
          savedFilePath: saved[0].path,
          durationSec: parseDurationOption(flags.duration),
          sceneId: typeof flags.scene === 'string' ? flags.scene : undefined,
          overlay: Boolean(flags.overlay),
          template: typeof flags.template === 'string' ? flags.template : undefined,
          muteVideo: Boolean(flags['mute-video']),
          cwd,
        });
        console.log(`  data JSON  : ${updated.dataPath} (file: ${updated.publicRel})`);
      }
    }
    return;
  }

  if (command === 'cancel') {
    const interactionId = positionals[0];
    if (!interactionId) {
      throw new Error('Usage: npm run omni -- cancel <interaction-id>');
    }
    if (!apiKey) {
      throw new Error('Missing GEMINI_API_KEY.');
    }
    const res = await apiRequest(
      `${baseUrl}/v1beta/interactions/${encodeURIComponent(interactionId)}/cancel`,
      { method: 'POST', apiKey, maxRetries: 1 },
    );
    console.log(JSON.stringify(res.data ?? { id: interactionId, status: 'cancelled' }, null, 2));
    return;
  }

  if (!dryRun && !apiKey) {
    throw new Error(
      'Missing GEMINI_API_KEY. Create a paid-tier API key at https://aistudio.google.com/apikey and set GEMINI_API_KEY in .env or GitHub Secrets.',
    );
  }

  const { payload, promptText, durationSec, hasSourceVideo } = await buildInteractionPayload(
    flags,
    positionals,
    { baseUrl, apiKey, dryRun },
  );

  const endpointUrl = `${baseUrl}/v1beta/interactions`;
  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          method: 'POST',
          url: endpointUrl,
          headers: {
            'x-goog-api-key': '<GEMINI_API_KEY>',
            'Content-Type': 'application/json',
          },
          body: payload,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`Submitting Gemini Omni request -> ${payload.model}`);
  console.log(
    `  aspect=${payload.response_format?.aspect_ratio ?? 'inherited'} duration=${payload.response_format?.duration ?? '10s (default)'} resolution=${payload.response_format?.resolution ?? '720p (default)'}`,
  );

  const createRes = await apiRequest(endpointUrl, {
    method: 'POST',
    apiKey,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    timeoutMs,
    maxRetries: 2,
    retryOn5xx: true,
    retryOn429: true,
  });

  let interaction = createRes.data;
  if (!interaction?.id && !interaction?.steps) {
    throw new Error(`Unexpected response from /v1beta/interactions: ${sanitizeError(createRes.text, apiKey)}`);
  }

  console.log(`  interaction_id : ${interaction.id ?? '(none)'}`);
  console.log(`  status         : ${interaction.status ?? 'completed'}`);

  if (flags.wait === false && (interaction.status === 'queued' || interaction.status === 'in_progress')) {
    console.log(JSON.stringify({ id: interaction.id, status: interaction.status }, null, 2));
    return;
  }

  if (interaction.status === 'queued' || interaction.status === 'in_progress') {
    let lastStatus = interaction.status;
    interaction = await pollInteractionUntilTerminal(interaction.id, {
      baseUrl,
      apiKey,
      timeoutMs,
      onTick: (tick) => {
        if (tick?.status && tick.status !== lastStatus) {
          lastStatus = tick.status;
          console.log(`  status         : ${tick.status}`);
        }
      },
    });
  }

  if (interaction.status && interaction.status !== 'completed') {
    const reason = interaction.error?.message || interaction.error || interaction.status;
    throw new Error(`Gemini Omni generation ended with status "${interaction.status}": ${sanitizeError(reason, apiKey)}`);
  }

  const commentary = extractTextCommentary(interaction);
  if (commentary) {
    console.log(`  note           : ${commentary.slice(0, 300)}`);
  }

  const videoOutputs = extractVideoOutputs(interaction);
  if (videoOutputs.length === 0) {
    const regionalHint = hasSourceVideo
      ? ' Note: Uploading videos for edits, extensions, or references is unavailable in EEA, Switzerland, UK, and some US states.'
      : '';
    throw new Error(
      `Gemini Omni interaction ${interaction.id ?? ''} completed without video output.${regionalHint}`,
    );
  }

  const saved = await downloadVideoOutputs(videoOutputs, {
    outFlag: flags.out,
    promptText,
    baseUrl,
    apiKey,
    timeoutMs,
  });

  for (const file of saved) {
    console.log(`  saved          : ${file.path} (${file.bytes} bytes)`);
  }

  if (typeof flags.data === 'string' && flags.data.trim() && saved.length > 0) {
    const updated = applyDataUpdate({
      dataPath: flags.data,
      savedFilePath: saved[0].path,
      durationSec: durationSec ?? 10,
      sceneId: typeof flags.scene === 'string' ? flags.scene : undefined,
      overlay: Boolean(flags.overlay),
      template: typeof flags.template === 'string' ? flags.template : undefined,
      muteVideo: Boolean(flags['mute-video']),
      cwd,
    });
    console.log(`  data JSON      : ${updated.dataPath} (file: ${updated.publicRel})`);
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  runCli().catch((err) => {
    console.error(`Error: ${sanitizeError(err, resolveCredentials(process.env))}`);
    process.exit(1);
  });
}
