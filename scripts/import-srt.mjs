import fs from 'node:fs';
import path from 'node:path';

function printUsageAndExit(code = 1) {
  console.error(
    [
      'Usage:',
      '  node scripts/import-srt.mjs <input.srt|input.vtt> <target.json> [options]',
      '',
      'Options:',
      '  --video=<file>       Video path inside public/ when creating a new CaptionedVideo JSON',
      '  --template=<id>      Set caption template (e.g. kalakar, kalakarglow, kalakarshadow)',
      '  --duration=<sec>     Override durationSec when creating a new JSON (defaults to last cue + 0.5s)',
      '  --stdout             Print converted captions array JSON without modifying files',
      '',
      'Examples:',
      '  npm run import:srt -- ~/Downloads/hindi.srt data/my-reel.json --video=kalakar/reel.mp4 --template=kalakar',
      '  npm run import:srt -- ~/Downloads/captions.vtt data/aadyyy.json --template=kalakarglow',
    ].join('\n'),
  );
  process.exit(code);
}

function parseTimestamp(raw) {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 3) {
    return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
  }
  if (parts.length === 2) {
    return Math.round((parts[0] * 60 + parts[1]) * 1000);
  }
  return null;
}

function stripTags(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseInlineTimedWords(rawText, cueStartMs, cueEndMs) {
  const inlineTagRe = /<(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})>/g;
  if (!inlineTagRe.test(rawText)) return null;
  inlineTagRe.lastIndex = 0;

  const words = [];
  let cursorMs = cueStartMs;
  let lastIndex = 0;
  let match;

  while ((match = inlineTagRe.exec(rawText)) !== null) {
    const chunk = stripTags(rawText.slice(lastIndex, match.index));
    const ts = parseTimestamp(match[1]);
    if (chunk && ts !== null && ts >= cursorMs) {
      const tokens = chunk.split(' ').filter(Boolean);
      const span = Math.max(tokens.length, ts - cursorMs);
      distributeWords(tokens, cursorMs, cursorMs + span, words);
      cursorMs = ts;
    } else if (ts !== null && ts >= cursorMs) {
      cursorMs = ts;
    }
    lastIndex = inlineTagRe.lastIndex;
  }

  const tail = stripTags(rawText.slice(lastIndex));
  if (tail) {
    const tokens = tail.split(' ').filter(Boolean);
    const end = Math.max(cursorMs + tokens.length, cueEndMs);
    distributeWords(tokens, cursorMs, end, words);
  }

  return words.length > 0 ? words : null;
}

function distributeWords(tokens, startMs, endMs, out) {
  if (tokens.length === 0) return;
  const totalMs = Math.max(tokens.length, endMs - startMs);
  const weights = tokens.map((w) => Math.max(1, Array.from(w).length));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  let cursor = startMs;
  for (let i = 0; i < tokens.length; i++) {
    const isLast = i === tokens.length - 1;
    const share = Math.round((totalMs * weights[i]) / weightSum);
    const next = isLast ? startMs + totalMs : Math.min(startMs + totalMs - (tokens.length - 1 - i), cursor + Math.max(1, share));
    out.push({
      text: tokens[i],
      startMs: cursor,
      endMs: Math.max(cursor + 1, next),
    });
    cursor = Math.max(cursor + 1, next);
  }
}

export function parseSubtitles(content) {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const captions = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);

    if (lines.length === 0) continue;

    const firstTrimmed = lines[0].trim();
    if (
      firstTrimmed.startsWith('WEBVTT') ||
      firstTrimmed.startsWith('NOTE') ||
      firstTrimmed.startsWith('STYLE') ||
      firstTrimmed.startsWith('REGION')
    ) {
      continue;
    }

    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;

    const timingMatch = lines[timingIdx].match(
      /(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/,
    );
    if (!timingMatch) continue;

    const startMs = parseTimestamp(timingMatch[1]);
    const endMs = parseTimestamp(timingMatch[2]);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    const cueRawText = lines.slice(timingIdx + 1).join(' ');
    const inlineWords = parseInlineTimedWords(cueRawText, startMs, endMs);
    if (inlineWords) {
      captions.push(...inlineWords);
      continue;
    }

    const cleanText = stripTags(cueRawText);
    if (!cleanText) continue;

    const tokens = cleanText.split(' ').filter(Boolean);
    distributeWords(tokens, startMs, endMs, captions);
  }

  return captions;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const positionals = [];
  const flags = {};

  for (const arg of process.argv.slice(2)) {
    if (arg === '--help' || arg === '-h') {
      printUsageAndExit(0);
    } else if (arg === '--stdout') {
      flags.stdout = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq === -1) {
        flags[arg.slice(2)] = true;
      } else {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      }
    } else {
      positionals.push(arg);
    }
  }

  const inputFile = positionals[0];
  const targetFile = positionals[1];

  if (!inputFile || (!flags.stdout && !targetFile)) {
    printUsageAndExit(1);
  }

  const resolvedInput = path.resolve(inputFile);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Subtitle file not found: ${resolvedInput}`);
    process.exit(1);
  }

  const rawContent = fs.readFileSync(resolvedInput, 'utf8');
  const captions = parseSubtitles(rawContent);

  if (captions.length === 0) {
    console.error(`No valid subtitle cues found in: ${resolvedInput}`);
    process.exit(1);
  }

  if (flags.stdout) {
    process.stdout.write(`${JSON.stringify(captions, null, 2)}\n`);
    process.exit(0);
  }

  const resolvedTarget = path.resolve(targetFile);
  let data;

  if (fs.existsSync(resolvedTarget)) {
    data = JSON.parse(fs.readFileSync(resolvedTarget, 'utf8'));
    data.captions = captions;
    if (typeof flags.template === 'string' && flags.template.length > 0) {
      data.template = flags.template;
    }
    if (typeof flags.video === 'string' && flags.video.length > 0) {
      data.videoFile = flags.video;
    }
    if (flags.duration !== undefined) {
      const parsedDuration = Number(flags.duration);
      if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
        console.error(`Invalid --duration value: ${flags.duration}`);
        process.exit(1);
      }
      data.durationSec = parsedDuration;
    }
  } else {
    const lastEndMs = captions[captions.length - 1].endMs;
    const autoDurationSec = Number(((lastEndMs + 500) / 1000).toFixed(2));
    const durationSec =
      flags.duration !== undefined ? Number(flags.duration) : Math.max(1, autoDurationSec);

    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      console.error(`Invalid --duration value: ${flags.duration}`);
      process.exit(1);
    }

    if (typeof flags.video !== 'string' || flags.video.length === 0) {
      console.error(
        `Target file does not exist yet (${resolvedTarget}). Pass --video=<path-in-public> to create a new CaptionedVideo JSON.`,
      );
      process.exit(1);
    }

    data = {
      videoFile: flags.video,
      durationSec,
      accentColor: '#c8ff00',
      textColor: '#ffffff',
      wordsPerPage: 4,
      bottomOffset: 310,
      fontSize: 54,
      showProgressBar: true,
      showSafeZone: false,
      template: typeof flags.template === 'string' ? flags.template : 'kalakar',
      captions,
    };
  }

  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
  fs.writeFileSync(resolvedTarget, `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  console.log(`Imported ${captions.length} caption words from ${resolvedInput}`);
  console.log(`  Target  : ${resolvedTarget}`);
  if (data.template) console.log(`  Template: ${data.template}`);
  if (data.durationSec) console.log(`  Duration: ${data.durationSec}s`);
}
