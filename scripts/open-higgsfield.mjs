import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_BASE_URL = 'https://api.higgsfield.ai';
export const DEFAULT_MODEL = 'bytedance/seedance-2.0/text-to-video';
export const TERMINAL_STATUSES = new Set(['completed', 'failed', 'nsfw', 'canceled']);

const CONTENT_TYPE_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
};

const EXT_BY_CONTENT_TYPE = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
};

export function printUsageAndExit(code = 0) {
  const out = code === 0 ? console.log : console.error;
  out(
    [
      'Open Higgsfield API CLI for video-engine (https://open.higgsfield.ai)',
      '',
      'Usage:',
      '  npm run higgsfield -- [generate] [options]',
      '  npm run higgsfield -- upload <local-file>',
      '  npm run higgsfield -- status <request-id> [--wait] [--out=<path>] [--data=<file.json>]',
      '  npm run higgsfield -- cancel <request-id>',
      '  npm run higgsfield -- delete <request-id>',
      '',
      'Generate Options:',
      `  --model=<id>          Model endpoint path (default: ${DEFAULT_MODEL})`,
      '  --prompt=<text>       Prompt text for the generation',
      '  --input=<file.json>   Base JSON request body for any Open Higgsfield model',
      '  --set=<key=value>     Set/override any JSON parameter (repeatable; supports dot.paths)',
      '  --aspect=<ratio>      Set aspect_ratio (e.g. 9:16, 16:9, 1:1; default 9:16 on default model)',
      '  --duration=<sec>      Set duration in seconds',
      '  --resolution=<res>    Set resolution (e.g. 720p, 1080p, 4k)',
      '  --audio / --no-audio  Set generate_audio true/false',
      '  --seed=<int>          Set deterministic seed',
      '  --image=<path|url>    Set image_url (or image_urls when repeated); local files auto-upload',
      '  --end-image=<path|url> Set end_image_url; local files auto-upload',
      '  --video=<path|url>    Set video_url; local files auto-upload',
      '  --audio-file=<path|url> Set audio_url; local files auto-upload',
      '  --out=<path>          Output file or prefix (default: public/higgsfield/<slug>-<ts>)',
      '  --data=<file.json>    Create/update CaptionedVideo or ShortVideo JSON in data/',
      '  --scene=<scene-id>    Attach output to a scene.media in an existing ShortVideo JSON',
      '  --overlay             Append output to overlays[] in an existing --data JSON',
      '  --template=<id>       Caption template when creating new CaptionedVideo JSON (e.g. kalakar)',
      '  --mute-video          Set muteVideo: true in CaptionedVideo JSON',
      '  --webhook=<url>       Optional HTTPS webhook URL (?hf_webhook=...)',
      '  --idempotency-key=<id> Optional Idempotency-Key UUID',
      '  --timeout=<sec>       Polling timeout in seconds (default: 600)',
      '  --no-wait             Submit and exit immediately with request_id',
      '  --dry-run             Print request details without calling the API',
      '',
      'Environment:',
      '  HF_API_KEY            Complete API key copied from open.higgsfield.ai/api-keys',
      '                        (also supports HF_CREDENTIALS, HF_KEY, or HF_API_KEY_ID + HF_API_KEY_SECRET)',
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
  return raw.trim().replace(/^Key\s+/i, '').trim();
}

export function resolveCredentials(env = process.env) {
  const single =
    normalizeApiKey(env.HF_API_KEY) ||
    normalizeApiKey(env.HF_CREDENTIALS) ||
    normalizeApiKey(env.HF_KEY);
  if (single) return single;

  const keyId = normalizeApiKey(env.HF_API_KEY_ID);
  const keySecret = normalizeApiKey(env.HF_API_KEY_SECRET);
  if (keyId && keySecret) return `${keyId}:${keySecret}`;

  return '';
}

export function resolveBaseUrl(env = process.env) {
  const raw = (env.HF_API_BASE_URL || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid HF_API_BASE_URL: "${raw}"`);
  }
  const isLocalHttp =
    parsed.protocol === 'http:' &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error(`HF_API_BASE_URL must use https:// (got "${raw}")`);
  }
  return raw;
}

export function parseCliArgs(argv) {
  const knownCommands = new Set(['generate', 'upload', 'status', 'cancel', 'delete', 'help']);
  let command = 'generate';
  let startIdx = 0;

  if (argv.length > 0 && !argv[0].startsWith('-') && knownCommands.has(argv[0])) {
    command = argv[0];
    startIdx = 1;
  }

  const positionals = [];
  const flags = {
    set: [],
    image: [],
  };

  const multiFlags = new Set(['set', 'image']);
  const booleanFlags = new Set([
    'help',
    'dry-run',
    'wait',
    'no-wait',
    'audio',
    'no-audio',
    'overlay',
    'mute-video',
    'download',
  ]);

  for (let i = startIdx; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      flags.help = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      positionals.push(arg);
      continue;
    }

    const eq = arg.indexOf('=');
    let key;
    let val;
    if (eq !== -1) {
      key = arg.slice(2, eq);
      val = arg.slice(eq + 1);
    } else {
      key = arg.slice(2);
      if (booleanFlags.has(key)) {
        val = true;
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        val = argv[i + 1];
        i += 1;
      } else {
        val = true;
      }
    }

    if (key === 'no-wait') {
      flags.wait = false;
    } else if (key === 'no-audio') {
      flags.audio = false;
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

export function isHttpUrl(value) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseRetryAfterMs(response, bodyJson) {
  const header = response.headers.get('retry-after');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, 120_000);
    }
    const dateMs = Date.parse(header);
    if (Number.isFinite(dateMs)) {
      return Math.max(0, Math.min(dateMs - Date.now(), 120_000));
    }
  }
  const bodyRetry = bodyJson?.detail?.retry_after_seconds;
  if (typeof bodyRetry === 'number' && Number.isFinite(bodyRetry) && bodyRetry >= 0) {
    return Math.min(bodyRetry * 1000, 120_000);
  }
  return null;
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 30_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function formatApiError(status, bodyText, bodyJson, correlationId) {
  let message = `HTTP ${status}`;
  if (bodyJson && typeof bodyJson === 'object') {
    const detail = bodyJson.detail ?? bodyJson.error ?? bodyJson.message;
    if (typeof detail === 'string') {
      message = `${message}: ${detail}`;
    } else if (detail !== undefined) {
      message = `${message}: ${JSON.stringify(detail)}`;
    }
  } else if (bodyText) {
    message = `${message}: ${bodyText.slice(0, 400)}`;
  }
  if (correlationId) {
    message = `${message} (X-Correlation-ID: ${correlationId})`;
  }
  return message;
}

export async function apiRequest(url, { method = 'GET', apiKey, headers = {}, body, timeoutMs = 30_000, maxRetries = 3, retryOn5xx = true, retryOn429 = true } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const requestHeaders = {
        Authorization: `Key ${apiKey}`,
        ...headers,
      };
      const res = await fetchWithTimeout(
        url,
        {
          method,
          headers: requestHeaders,
          body,
        },
        timeoutMs,
      );

      const correlationId = res.headers.get('x-correlation-id') || '';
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
        return { status: res.status, data: parsedJson, text: rawText, correlationId };
      }

      const is429 = res.status === 429 && retryOn429;
      const is5xx = res.status >= 500 && res.status < 600 && retryOn5xx;
      if ((is429 || is5xx) && attempt < maxRetries) {
        const retryAfter = parseRetryAfterMs(res, parsedJson);
        const backoff = retryAfter ?? Math.min(1000 * 2 ** attempt, 15_000) + Math.random() * 400;
        await sleep(backoff);
        continue;
      }

      const err = new Error(formatApiError(res.status, rawText, parsedJson, correlationId));
      err.statusCode = res.status;
      err.correlationId = correlationId;
      err.body = parsedJson ?? rawText;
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
      throw lastError;
    }
  }
  throw lastError;
}

export async function uploadLocalFile(filePath, { baseUrl, apiKey, dryRun = false } = {}) {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Upload input file not found: ${resolved}`);
  }
  const contentType = inferContentType(resolved);

  if (dryRun) {
    return `<would-upload:${filePath} (${contentType})>`;
  }

  const { data: presign } = await apiRequest(`${baseUrl}/files/generate-upload-url`, {
    method: 'POST',
    apiKey,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content_type: contentType }),
    maxRetries: 2,
  });

  if (!presign?.upload_url || !presign?.public_url) {
    throw new Error('Unexpected response from /files/generate-upload-url (missing upload_url or public_url)');
  }

  const fileBytes = fs.readFileSync(resolved);
  const uploadHeaders = {
    ...(presign.upload_headers ?? {}),
  };
  if (!Object.keys(uploadHeaders).some((k) => k.toLowerCase() === 'content-type')) {
    uploadHeaders['Content-Type'] = contentType;
  }

  // Presigned storage PUT MUST NOT include Higgsfield Authorization headers.
  const putRes = await fetchWithTimeout(
    presign.upload_url,
    {
      method: 'PUT',
      headers: uploadHeaders,
      body: fileBytes,
    },
    120_000,
  );

  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '');
    throw new Error(`Presigned upload failed with HTTP ${putRes.status}${errText ? `: ${errText.slice(0, 200)}` : ''}`);
  }

  return presign.public_url;
}

export async function resolveMediaRef(ref, context) {
  if (isHttpUrl(ref)) return ref.trim();
  return uploadLocalFile(ref, context);
}

export async function buildPayload(flags, context = {}) {
  const explicitModel = typeof flags.model === 'string' && flags.model.trim().length > 0;
  const model = (explicitModel ? flags.model : DEFAULT_MODEL)
    .trim()
    .replace(/^\/+/, '');

  let payload = {};
  if (typeof flags.input === 'string' && flags.input.trim()) {
    const inputPath = path.resolve(flags.input);
    if (!fs.existsSync(inputPath)) {
      throw new Error(`Input JSON file not found: ${inputPath}`);
    }
    const parsed = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`Input JSON must be an object: ${inputPath}`);
    }
    payload = { ...parsed };
  }

  if (typeof flags.prompt === 'string') {
    payload.prompt = flags.prompt;
  }

  if (typeof flags.aspect === 'string' && flags.aspect.trim() && flags.aspect !== 'omit') {
    payload.aspect_ratio = flags.aspect.trim();
  } else if (!explicitModel && payload.aspect_ratio === undefined && flags.aspect !== 'omit') {
    payload.aspect_ratio = '9:16';
  }

  if (flags.duration !== undefined && flags.duration !== true) {
    const durationNum = Number(flags.duration);
    if (!Number.isFinite(durationNum) || durationNum <= 0) {
      throw new Error(`Invalid --duration value: ${flags.duration}`);
    }
    payload.duration = durationNum;
  }

  if (typeof flags.resolution === 'string' && flags.resolution.trim()) {
    payload.resolution = flags.resolution.trim();
  }

  if (typeof flags.audio === 'boolean') {
    payload.generate_audio = flags.audio;
  }

  if (flags.seed !== undefined && flags.seed !== true) {
    const seedNum = Number(flags.seed);
    if (!Number.isInteger(seedNum) || seedNum < 0) {
      throw new Error(`Invalid --seed value: ${flags.seed}`);
    }
    payload.seed = seedNum;
  }

  if (Array.isArray(flags.image) && flags.image.length > 0) {
    const resolvedImages = [];
    for (const imgRef of flags.image) {
      if (typeof imgRef === 'string' && imgRef.trim()) {
        resolvedImages.push(await resolveMediaRef(imgRef, context));
      }
    }
    if (resolvedImages.length === 1) {
      payload.image_url = resolvedImages[0];
    } else if (resolvedImages.length > 1) {
      payload.image_urls = resolvedImages;
    }
  }

  if (typeof flags['end-image'] === 'string' && flags['end-image'].trim()) {
    payload.end_image_url = await resolveMediaRef(flags['end-image'], context);
  }

  if (typeof flags.video === 'string' && flags.video.trim()) {
    payload.video_url = await resolveMediaRef(flags.video, context);
  }

  if (typeof flags['audio-file'] === 'string' && flags['audio-file'].trim()) {
    payload.audio_url = await resolveMediaRef(flags['audio-file'], context);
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

  if (Object.keys(payload).length === 0) {
    throw new Error('Empty request payload. Pass --prompt, --input, or --set parameters.');
  }

  return { model, payload };
}

export function extractOutputUrls(result) {
  if (!result || typeof result !== 'object') return [];
  const items = [];
  const seen = new Set();

  const pushUrl = (url, kind) => {
    if (typeof url === 'string' && url.trim() && !seen.has(url)) {
      seen.add(url);
      items.push({ url: url.trim(), kind });
    }
  };

  if (result.video?.url) pushUrl(result.video.url, 'video');
  if (Array.isArray(result.videos)) {
    for (const v of result.videos) pushUrl(v?.url, 'video');
  }
  if (Array.isArray(result.images)) {
    for (const img of result.images) pushUrl(img?.url, 'image');
  }
  if (result.image?.url) pushUrl(result.image.url, 'image');
  if (result.audio?.url) pushUrl(result.audio.url, 'audio');
  if (Array.isArray(result.audios)) {
    for (const a of result.audios) pushUrl(a?.url, 'audio');
  }

  for (const extraKey of ['mov', 'zip', 'jsx', 'fbx', 'ply', 'output', 'file']) {
    if (result[extraKey]?.url) pushUrl(result[extraKey].url, extraKey);
  }

  return items;
}

export function inferExtensionFromUrlOrType(url, contentType, kind) {
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).toLowerCase();
    if (ext && ext.length <= 6) return ext;
  } catch {
    // fall through
  }
  if (contentType) {
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (EXT_BY_CONTENT_TYPE[mime]) return EXT_BY_CONTENT_TYPE[mime];
  }
  if (kind === 'video') return '.mp4';
  if (kind === 'image') return '.jpg';
  if (kind === 'audio') return '.mp3';
  return '.bin';
}

export function slugifyModel(model) {
  return model
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'asset';
}

export function computeOutputTarget(outFlag, model, index, total, ext) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const baseDefault = path.join('public', 'higgsfield', `${slugifyModel(model)}-${timestamp}`);
  const rawTarget = typeof outFlag === 'string' && outFlag.trim() ? outFlag.trim() : baseDefault;
  const existingExt = path.extname(rawTarget);
  const hasExplicitExt = existingExt.length > 0 && existingExt.length <= 6;
  const stem = hasExplicitExt ? rawTarget.slice(0, -existingExt.length) : rawTarget;
  const chosenExt = hasExplicitExt ? existingExt : ext;
  const suffix = total > 1 ? `-${index + 1}` : '';
  return path.resolve(`${stem}${suffix}${chosenExt}`);
}

export async function downloadOutputs(items, { outFlag, model = 'higgsfield' } = {}) {
  const saved = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!isHttpUrl(item.url)) {
      throw new Error(`Refusing to download non-HTTP(S) output URL: "${item.url}"`);
    }
    const res = await fetchWithTimeout(item.url, { method: 'GET' }, 180_000);
    if (!res.ok) {
      throw new Error(`Failed to download output from ${item.url}: HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') || '';
    const ext = inferExtensionFromUrlOrType(item.url, contentType, item.kind);
    const destPath = computeOutputTarget(outFlag, model, i, items.length, ext);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(destPath, buf);
    saved.push({ path: destPath, kind: item.kind, bytes: buf.length, url: item.url });
  }
  return saved;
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
      `--data requires the saved file to live inside public/ (got "${savedFilePath}"). Use --out=public/higgsfield/...`,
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
      durationSec: durationSec ?? 5,
      accentColor: '#f5c542',
      textColor: '#ffffff',
      wordsPerPage: 4,
      bottomOffset: 310,
      fontSize: 54,
      showProgressBar: true,
      showSafeZone: false,
      ...(muteVideo ? { muteVideo: true } : {}),
      ...(template ? { template } : { template: 'kalakar' }),
      captions: [],
    };
  }

  fs.mkdirSync(path.dirname(resolvedData), { recursive: true });
  fs.writeFileSync(resolvedData, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  return { dataPath: resolvedData, publicRel };
}

export async function pollUntilTerminal(statusUrl, { apiKey, timeoutMs = 600_000, onTick } = {}) {
  const startedAt = Date.now();
  let delayMs = 2000;

  while (true) {
    const { data, correlationId } = await apiRequest(statusUrl, {
      method: 'GET',
      apiKey,
      timeoutMs: 30_000,
      maxRetries: 3,
      retryOn5xx: true,
      retryOn429: true,
    });

    if (onTick) onTick(data);

    if (data && TERMINAL_STATUSES.has(data.status)) {
      return { result: data, correlationId };
    }

    if (Date.now() - startedAt >= timeoutMs) {
      throw new Error(
        `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for request (last status: ${data?.status ?? 'unknown'})`,
      );
    }

    const jitter = Math.random() * 500;
    await sleep(delayMs + jitter);
    delayMs = Math.min(Math.round(delayMs * 1.5), 10_000);
  }
}

export async function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  loadWorkspaceEnv(cwd, process.env);
  const { command, positionals, flags } = parseCliArgs(argv);

  if (flags.help || command === 'help') {
    printUsageAndExit(0);
  }

  const baseUrl = resolveBaseUrl(process.env);
  const apiKey = resolveCredentials(process.env);

  if (command === 'upload') {
    const file = positionals[0];
    if (!file) {
      throw new Error('Usage: npm run higgsfield -- upload <local-file>');
    }
    if (!flags['dry-run'] && !apiKey) {
      throw new Error('Missing HF_API_KEY (or HF_CREDENTIALS / HF_KEY / HF_API_KEY_ID + HF_API_KEY_SECRET).');
    }
    const publicUrl = await uploadLocalFile(file, {
      baseUrl,
      apiKey,
      dryRun: Boolean(flags['dry-run']),
    });
    console.log(JSON.stringify({ public_url: publicUrl }, null, 2));
    return;
  }

  if (command === 'status') {
    const requestId = positionals[0];
    if (!requestId) {
      throw new Error('Usage: npm run higgsfield -- status <request-id> [--wait] [--out=<path>]');
    }
    if (!apiKey) {
      throw new Error('Missing HF_API_KEY (or HF_CREDENTIALS / HF_KEY / HF_API_KEY_ID + HF_API_KEY_SECRET).');
    }
    const statusUrl = `${baseUrl}/requests/${encodeURIComponent(requestId)}/status`;
    const timeoutMs = (Number(flags.timeout ?? 600) || 600) * 1000;
    const result = flags.wait
      ? (await pollUntilTerminal(statusUrl, { apiKey, timeoutMs })).result
      : (await apiRequest(statusUrl, { method: 'GET', apiKey })).data;

    console.log(JSON.stringify(result, null, 2));
    if (result?.status === 'completed' && (flags.out || flags.download)) {
      const items = extractOutputUrls(result);
      const saved = await downloadOutputs(items, { outFlag: flags.out, model: 'higgsfield' });
      console.log('Downloaded:', JSON.stringify(saved, null, 2));
      if (typeof flags.data === 'string' && saved.length > 0) {
        const updated = applyDataUpdate({
          dataPath: flags.data,
          savedFilePath: saved[0].path,
          durationSec: flags.duration !== undefined ? Number(flags.duration) : undefined,
          sceneId: typeof flags.scene === 'string' ? flags.scene : undefined,
          overlay: Boolean(flags.overlay),
          template: typeof flags.template === 'string' ? flags.template : undefined,
          muteVideo: Boolean(flags['mute-video']),
          cwd,
        });
        console.log(`Updated data JSON: ${updated.dataPath} (file: ${updated.publicRel})`);
      }
    }
    return;
  }

  if (command === 'cancel') {
    const requestId = positionals[0];
    if (!requestId) {
      throw new Error('Usage: npm run higgsfield -- cancel <request-id>');
    }
    if (!apiKey) {
      throw new Error('Missing HF_API_KEY.');
    }
    const cancelUrl = `${baseUrl}/requests/${encodeURIComponent(requestId)}/cancel`;
    const res = await apiRequest(cancelUrl, { method: 'POST', apiKey, maxRetries: 1 });
    console.log(`Canceled request ${requestId} (HTTP ${res.status})`);
    return;
  }

  if (command === 'delete') {
    const requestId = positionals[0];
    if (!requestId) {
      throw new Error('Usage: npm run higgsfield -- delete <request-id>');
    }
    if (!apiKey) {
      throw new Error('Missing HF_API_KEY.');
    }
    const deleteUrl = `${baseUrl}/requests/${encodeURIComponent(requestId)}`;
    const res = await apiRequest(deleteUrl, { method: 'DELETE', apiKey, maxRetries: 1 });
    console.log(JSON.stringify(res.data ?? { request_id: requestId, status: 'deleted' }, null, 2));
    return;
  }

  // Default command: generate
  const dryRun = Boolean(flags['dry-run']);
  if (!dryRun && !apiKey) {
    throw new Error(
      'Missing Open Higgsfield API key. Set HF_API_KEY in .env or environment (get one at https://open.higgsfield.ai/api-keys).',
    );
  }

  const { model, payload } = await buildPayload(flags, { baseUrl, apiKey, dryRun });
  const endpointUrl = new URL(`${baseUrl}/${model}`);
  if (typeof flags.webhook === 'string' && flags.webhook.trim()) {
    endpointUrl.searchParams.set('hf_webhook', flags.webhook.trim());
  }
  const idempotencyKey =
    typeof flags['idempotency-key'] === 'string' && flags['idempotency-key'].trim()
      ? flags['idempotency-key'].trim()
      : crypto.randomUUID();

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          dryRun: true,
          method: 'POST',
          url: endpointUrl.toString(),
          headers: {
            Authorization: 'Key <HF_API_KEY>',
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: payload,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`Submitting Open Higgsfield request -> ${model}`);
  const submitRes = await apiRequest(endpointUrl.toString(), {
    method: 'POST',
    apiKey,
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
    maxRetries: 3,
    retryOn5xx: true,
    retryOn429: true,
  });

  const submitted = submitRes.data;
  if (!submitted?.request_id) {
    throw new Error(`Unexpected submit response: ${submitRes.text}`);
  }

  console.log(`  request_id : ${submitted.request_id}`);
  console.log(`  status     : ${submitted.status}`);

  if (flags.wait === false) {
    console.log(JSON.stringify(submitted, null, 2));
    return;
  }

  const statusUrl =
    submitted.status_url || `${baseUrl}/requests/${encodeURIComponent(submitted.request_id)}/status`;
  const timeoutMs = (Number(flags.timeout ?? 600) || 600) * 1000;

  let lastLoggedStatus = submitted.status;
  const { result, correlationId } = await pollUntilTerminal(statusUrl, {
    apiKey,
    timeoutMs,
    onTick: (tick) => {
      if (tick?.status && tick.status !== lastLoggedStatus) {
        lastLoggedStatus = tick.status;
        console.log(`  status     : ${tick.status}`);
      }
    },
  });

  if (result.status !== 'completed') {
    const errMsg = result.error ? ` — ${result.error}` : '';
    const corr = correlationId ? ` (X-Correlation-ID: ${correlationId})` : '';
    throw new Error(`Generation ended with status "${result.status}" for request ${submitted.request_id}${errMsg}${corr}`);
  }

  const items = extractOutputUrls(result);
  if (items.length === 0) {
    throw new Error(`Generation completed but returned no downloadable output URLs (request ${submitted.request_id}).`);
  }

  const saved = await downloadOutputs(items, { outFlag: flags.out, model });
  for (const file of saved) {
    console.log(`  saved      : ${file.path} (${file.bytes} bytes)`);
  }

  if (typeof flags.data === 'string' && flags.data.trim()) {
    const updated = applyDataUpdate({
      dataPath: flags.data,
      savedFilePath: saved[0].path,
      durationSec: typeof payload.duration === 'number' ? payload.duration : undefined,
      sceneId: typeof flags.scene === 'string' ? flags.scene : undefined,
      overlay: Boolean(flags.overlay),
      template: typeof flags.template === 'string' ? flags.template : undefined,
      muteVideo: Boolean(flags['mute-video']),
      cwd,
    });
    console.log(`  data JSON  : ${updated.dataPath} (file: ${updated.publicRel})`);
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  runCli().catch((err) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
