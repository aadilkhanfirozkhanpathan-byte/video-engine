import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const AUTOAE_CLI_PACKAGE = '@autoae/cli@0.2.1';
export const MIN_NODE_MAJOR = 24;

export const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
export const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
export const SUPPORTED_MEDIA_EXTS = new Set([...VIDEO_EXTS, ...IMAGE_EXTS]);

export const PASSTHROUGH_COMMANDS = new Set([
  'auth',
  'templates',
  'fonts',
  'brandkit',
  'assets',
  'preview',
  'render',
  'jobs',
  'credits',
  'feedback',
]);

const VALID_BLEND_MODES = new Set([
  'normal',
  'screen',
  'lighten',
  'multiply',
  'overlay',
  'plus-lighter',
]);

export function printUsageAndExit(code = 0) {
  const out = code === 0 ? console.log : console.error;
  out(
    [
      'AutoAE Skill + Video Engine Helper (https://autoae.online/skill)',
      '',
      'Usage:',
      '  npm run autoae -- doctor [--json]',
      '  npm run autoae -- wire <clip-path> --data=<file.json> [options]',
      `  npm run autoae -- <autoae-cli-command> ...   (requires Node >= ${MIN_NODE_MAJOR})`,
      '',
      'Wire Options:',
      '  --data=<file.json>        Target CaptionedVideo or ShortVideo JSON in data/ (required)',
      '  --out=<public/autoae/...> Destination path inside public/ when copying an external clip',
      '  --force                   Overwrite destination file in public/autoae/ if it already exists',
      '  --scene=<scene-id>        Attach clip to scene.media in an existing ShortVideo JSON',
      '  --overlay                 Append clip to overlays[] in an existing JSON',
      '  --template=<id>           Caption template when creating a new CaptionedVideo JSON (default: kalakar)',
      '  --duration=<sec>          Duration in seconds (auto-probed with ffprobe if omitted on new JSON)',
      '  --start=<sec>             Overlay start offset in seconds (with --overlay)',
      '  --placement=<bg|fg>       Override placement ("background" or "foreground")',
      '  --fit=<cover|contain>     Media fit mode',
      '  --x=<px> / --y=<px>       Overlay/media translation offset in pixels',
      '  --width=<px> / --height=<px> Explicit width/height in pixels',
      '  --scale=<num>             Scale multiplier (> 0)',
      '  --opacity=<0..1>          Layer opacity (0..1)',
      '  --blend=<mode>            normal, screen, lighten, multiply, overlay, plus-lighter',
      '  --transparent             Enable transparent video handling (e.g. WebM alpha)',
      '  --loop / --no-loop        Loop media clip (default: false for AutoAE video clips)',
      '  --mute-video / --muted    Mute video audio track',
      '  --video-volume=<0..2>     CaptionedVideo native audio volume (0..2)',
      '  --dry-run                 Preview JSON changes without writing files',
      '',
      'AutoAE CLI Commands (passed through to @autoae/cli@0.2.1 on Node >= 24):',
      '  auth <login|status|logout>',
      '  templates <search|get|similar> ...',
      '  fonts list [--query <text>]',
      '  brandkit get',
      '  assets upload <local-path>',
      '  preview --input <path|->',
      '  render --input <path|->',
      '  jobs <get|wait|download> ...',
      '  credits get',
      '  feedback submit --input <path> [--attach <path>]...',
    ].join('\n'),
  );
  process.exit(code);
}

export function getNodeMajor(versionString = process.versions.node) {
  const major = Number(String(versionString).split('.')[0]);
  return Number.isInteger(major) ? major : 0;
}

export function parseWireArgs(argv) {
  const positionals = [];
  const flags = {};

  const booleanFlags = new Set([
    'help',
    'dry-run',
    'force',
    'overlay',
    'mute-video',
    'muted',
    'loop',
    'no-loop',
    'transparent',
    'json',
  ]);

  for (let i = 0; i < argv.length; i += 1) {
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

    if (key === 'no-loop') {
      flags.loop = false;
    } else if (key === 'muted') {
      flags['mute-video'] = true;
    } else {
      flags[key] = val;
    }
  }

  return { positionals, flags };
}

export function parseFiniteNumber(raw, label, { min, max, positive = false } = {}) {
  if (raw === undefined || raw === true || raw === '') {
    throw new Error(`${label} requires a numeric value.`);
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid ${label} value: ${raw}`);
  }
  if (positive && num <= 0) {
    throw new Error(`${label} must be > 0 (got ${raw})`);
  }
  if (min !== undefined && num < min) {
    throw new Error(`${label} must be >= ${min} (got ${raw})`);
  }
  if (max !== undefined && num > max) {
    throw new Error(`${label} must be <= ${max} (got ${raw})`);
  }
  return num;
}

export function toPublicRelativePath(absFilePath, cwd = process.cwd()) {
  const publicDir = path.resolve(cwd, 'public');
  const resolved = path.resolve(absFilePath);
  const rel = path.relative(publicDir, resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return rel.split(path.sep).join('/');
}

export function probeMediaDurationSec(filePath) {
  const res = spawnSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ],
    { encoding: 'utf8' },
  );
  if (res.error || res.status !== 0) {
    return null;
  }
  const parsed = Number.parseFloat((res.stdout || '').trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Number(parsed.toFixed(2));
}

export function stageAssetIntoPublic(sourcePath, { outFlag, force = false, dryRun = false, cwd = process.cwd() } = {}) {
  const resolvedSource = path.resolve(cwd, sourcePath);
  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Media file not found: ${resolvedSource}`);
  }
  const stats = fs.statSync(resolvedSource);
  if (!stats.isFile()) {
    throw new Error(`Media path must be a regular file: ${resolvedSource}`);
  }

  const ext = path.extname(resolvedSource).toLowerCase();
  if (!SUPPORTED_MEDIA_EXTS.has(ext)) {
    throw new Error(
      `Unsupported media extension "${ext || '(none)'}" for "${resolvedSource}". Supported: ${[...SUPPORTED_MEDIA_EXTS].join(', ')}`,
    );
  }

  const existingPublicRel = toPublicRelativePath(resolvedSource, cwd);
  let targetAbs = resolvedSource;

  if (outFlag) {
    const candidate = path.resolve(cwd, outFlag);
    if (!toPublicRelativePath(candidate, cwd)) {
      throw new Error(`--out must stay inside public/ (got "${outFlag}")`);
    }
    targetAbs = path.extname(candidate) ? candidate : `${candidate}${ext}`;
  } else if (!existingPublicRel) {
    targetAbs = path.resolve(cwd, 'public', 'autoae', path.basename(resolvedSource));
  }

  const publicRel = toPublicRelativePath(targetAbs, cwd);
  if (!publicRel) {
    throw new Error(`Resolved target must live inside public/: ${targetAbs}`);
  }

  const needsCopy = path.resolve(targetAbs) !== path.resolve(resolvedSource);
  if (needsCopy && !dryRun) {
    if (fs.existsSync(targetAbs) && !force) {
      throw new Error(
        `Destination already exists: ${targetAbs}. Pass --force to overwrite or choose another --out path.`,
      );
    }
    fs.mkdirSync(path.dirname(targetAbs), { recursive: true });
    fs.copyFileSync(resolvedSource, targetAbs);
  }

  return {
    sourcePath: resolvedSource,
    targetPath: targetAbs,
    publicRel,
    copied: needsCopy,
    ext,
  };
}

export function buildAssetConfig(publicRel, flags) {
  const asset = {
    file: publicRel,
  };

  if (typeof flags.placement === 'string' && flags.placement.trim()) {
    const p = flags.placement.trim();
    if (p !== 'background' && p !== 'foreground') {
      throw new Error(`--placement must be "background" or "foreground" (got "${p}")`);
    }
    asset.placement = p;
  }

  if (typeof flags.fit === 'string' && flags.fit.trim()) {
    const fit = flags.fit.trim();
    if (fit !== 'cover' && fit !== 'contain') {
      throw new Error(`--fit must be "cover" or "contain" (got "${fit}")`);
    }
    asset.fit = fit;
  }

  if (flags.x !== undefined) asset.x = parseFiniteNumber(flags.x, '--x');
  if (flags.y !== undefined) asset.y = parseFiniteNumber(flags.y, '--y');
  if (flags.width !== undefined) asset.width = parseFiniteNumber(flags.width, '--width', { positive: true });
  if (flags.height !== undefined) asset.height = parseFiniteNumber(flags.height, '--height', { positive: true });
  if (flags.scale !== undefined) asset.scale = parseFiniteNumber(flags.scale, '--scale', { positive: true });
  if (flags.opacity !== undefined) {
    asset.opacity = parseFiniteNumber(flags.opacity, '--opacity', { min: 0, max: 1 });
  }
  if (flags.start !== undefined) {
    asset.startSec = parseFiniteNumber(flags.start, '--start', { min: 0 });
  }
  if (flags.duration !== undefined && flags.overlay) {
    asset.durationSec = parseFiniteNumber(flags.duration, '--duration', { positive: true });
  }
  if (typeof flags.blend === 'string' && flags.blend.trim()) {
    const blend = flags.blend.trim();
    if (!VALID_BLEND_MODES.has(blend)) {
      throw new Error(`--blend must be one of: ${[...VALID_BLEND_MODES].join(', ')}`);
    }
    asset.blendMode = blend;
  }
  if (flags.transparent) {
    asset.transparent = true;
  }
  if (typeof flags.loop === 'boolean') {
    asset.loop = flags.loop;
  }
  if (flags['mute-video']) {
    asset.muted = true;
  }

  return asset;
}

export function wireAutoAeAsset({
  clipPath,
  dataPath,
  outFlag,
  force = false,
  sceneId,
  overlay = false,
  template,
  flags = {},
  dryRun = false,
  cwd = process.cwd(),
}) {
  if (!clipPath) {
    throw new Error('Usage: npm run autoae -- wire <clip-path> --data=<file.json> [options]');
  }
  if (!dataPath || typeof dataPath !== 'string') {
    throw new Error('--data=<file.json> is required.');
  }

  const staged = stageAssetIntoPublic(clipPath, { outFlag, force, dryRun, cwd });
  const resolvedData = path.resolve(cwd, dataPath);

  const explicitDuration =
    flags.duration !== undefined ? parseFiniteNumber(flags.duration, '--duration', { positive: true }) : undefined;
  const videoVolume =
    flags['video-volume'] !== undefined
      ? parseFiniteNumber(flags['video-volume'], '--video-volume', { min: 0, max: 2 })
      : undefined;
  const muteVideo = Boolean(flags['mute-video']);

  let data;
  let mode;

  if (fs.existsSync(resolvedData)) {
    data = JSON.parse(fs.readFileSync(resolvedData, 'utf8'));

    if (overlay) {
      mode = 'overlay';
      data.overlays = Array.isArray(data.overlays) ? data.overlays : [];
      const asset = buildAssetConfig(staged.publicRel, {
        ...flags,
        overlay: true,
        placement: flags.placement ?? 'foreground',
      });
      data.overlays.push(asset);
    } else if (sceneId) {
      mode = 'scene';
      if (!Array.isArray(data.scenes)) {
        throw new Error(`--scene="${sceneId}" requires a ShortVideo JSON with scenes[] (${resolvedData})`);
      }
      const targetScene = data.scenes.find((s) => s.id === sceneId);
      if (!targetScene) {
        throw new Error(`Scene id "${sceneId}" not found in ${resolvedData}`);
      }
      const asset = buildAssetConfig(staged.publicRel, {
        ...flags,
        overlay: false,
        placement: flags.placement ?? 'background',
        loop: typeof flags.loop === 'boolean' ? flags.loop : false,
      });
      targetScene.media = asset;
      if (explicitDuration !== undefined) {
        targetScene.durationSec = explicitDuration;
      }
    } else if ('videoFile' in data || !Array.isArray(data.scenes)) {
      mode = 'captioned-video';
      data.videoFile = staged.publicRel;
      if (explicitDuration !== undefined) {
        data.durationSec = explicitDuration;
      } else {
        const probed = VIDEO_EXTS.has(staged.ext) ? probeMediaDurationSec(staged.sourcePath) : null;
        if (probed !== null) data.durationSec = probed;
      }
      if (template) data.template = template;
      if (muteVideo) data.muteVideo = true;
      if (videoVolume !== undefined) data.videoVolume = videoVolume;
    } else {
      throw new Error(
        `Target "${resolvedData}" is a ShortVideo JSON. Pass --scene=<scene-id> to attach to a scene, or --overlay to add to overlays[].`,
      );
    }
  } else {
    if (sceneId) {
      throw new Error(`--scene="${sceneId}" requires an existing ShortVideo JSON (${resolvedData})`);
    }
    mode = 'captioned-video-new';
    const probed = VIDEO_EXTS.has(staged.ext) ? probeMediaDurationSec(staged.sourcePath) : null;
    const durationSec = explicitDuration ?? probed ?? 5;
    data = {
      videoFile: staged.publicRel,
      durationSec,
      accentColor: '#f5c542',
      textColor: '#ffffff',
      wordsPerPage: 4,
      bottomOffset: 310,
      fontSize: 54,
      showProgressBar: true,
      showSafeZone: false,
      ...(muteVideo ? { muteVideo: true } : {}),
      ...(videoVolume !== undefined ? { videoVolume } : {}),
      template: template || 'kalakar',
      captions: [],
    };
  }

  if (!dryRun) {
    fs.mkdirSync(path.dirname(resolvedData), { recursive: true });
    fs.writeFileSync(resolvedData, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  }

  return {
    mode,
    dryRun,
    dataPath: resolvedData,
    publicRel: staged.publicRel,
    targetPath: staged.targetPath,
    copied: staged.copied,
    data,
  };
}

export function commandExists(bin) {
  const res = spawnSync('which', [bin], { encoding: 'utf8' });
  return res.status === 0 && Boolean((res.stdout || '').trim());
}

export function detectInteractiveBrowser(env = process.env, platform = process.platform) {
  if (platform === 'darwin' || platform === 'win32') {
    return !env.SSH_CONNECTION && !env.SSH_TTY;
  }
  const hasGui = Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);
  const isRemoteOrVirtual = Boolean(
    env.SSH_CONNECTION ||
      env.SSH_TTY ||
      env.REMOTE_CONTAINERS ||
      env.CODESPACES ||
      env.DISPLAY === ':99' ||
      fs.existsSync('/opt/antigravity'),
  );
  return hasGui && !isRemoteOrVirtual;
}

export function collectDoctorReport({ runAuthCheck = true } = {}) {
  const nodeVersion = process.version;
  const nodeMajor = getNodeMajor(process.versions.node);
  const nodeSupported = nodeMajor >= MIN_NODE_MAJOR;
  const ffmpegInstalled = commandExists('ffmpeg');
  const ffprobeInstalled = commandExists('ffprobe');
  const hasInteractiveBrowser = detectInteractiveBrowser();

  let authStatus = null;
  let authStatusError = null;
  if (runAuthCheck && nodeSupported) {
    const res = spawnSync('npx', ['--yes', AUTOAE_CLI_PACKAGE, 'auth', 'status'], {
      encoding: 'utf8',
    });
    if (res.status === 0 && res.stdout) {
      try {
        authStatus = JSON.parse(res.stdout.trim());
      } catch {
        authStatusError = 'Unable to parse AutoAE CLI auth status output.';
      }
    } else {
      authStatusError = (res.stderr || res.stdout || `Exit ${res.status}`).trim();
    }
  } else if (!nodeSupported) {
    authStatusError = `AutoAE CLI (${AUTOAE_CLI_PACKAGE}) requires Node.js >= ${MIN_NODE_MAJOR} (current: ${nodeVersion}).`;
  }

  const recommendations = [];
  if (!nodeSupported) {
    recommendations.push(
      `Install/activate Node.js >= ${MIN_NODE_MAJOR} (e.g. \`nvm install 24 && nvm use 24\`) to run ${AUTOAE_CLI_PACKAGE} locally.`,
    );
  }
  if (!hasInteractiveBrowser) {
    recommendations.push(
      'Headless/remote environment detected: `@autoae/cli` `auth login` uses a local browser OAuth callback on `127.0.0.1` and cannot complete in a headless remote VM. Authenticate on a local desktop session, or export clips from https://autoae.online/agent into `public/autoae/` and wire them with `npm run autoae -- wire ...`.',
    );
  }
  if (!ffprobeInstalled) {
    recommendations.push(
      'Install FFmpeg/ffprobe to auto-detect MP4 durations when wiring new CaptionedVideo configs (otherwise pass `--duration=<sec>`).',
    );
  }

  return {
    nodeVersion,
    nodeMajor,
    nodeSupported,
    requiredNodeMajor: MIN_NODE_MAJOR,
    cliPackage: AUTOAE_CLI_PACKAGE,
    ffmpegInstalled,
    ffprobeInstalled,
    hasInteractiveBrowser,
    authStatus,
    authStatusError,
    recommendations,
  };
}

export function runCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  if (argv.length === 0 || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    printUsageAndExit(0);
  }

  const command = argv[0];

  if (command === 'doctor' || command === 'check') {
    const { flags } = parseWireArgs(argv.slice(1));
    if (flags.help) printUsageAndExit(0);
    const report = collectDoctorReport();
    if (flags.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`AutoAE Doctor (${report.cliPackage})`);
      console.log(`  Node.js            : ${report.nodeVersion} (${report.nodeSupported ? 'OK >= 24' : `requires >= ${report.requiredNodeMajor}`})`);
      console.log(`  FFmpeg / ffprobe   : ${report.ffmpegInstalled ? 'yes' : 'no'} / ${report.ffprobeInstalled ? 'yes' : 'no'}`);
      console.log(`  Interactive browser: ${report.hasInteractiveBrowser ? 'available' : 'not available (headless/remote)'}`);
      if (report.authStatus) {
        const authenticated = Boolean(report.authStatus?.data?.authenticated);
        console.log(`  AutoAE Auth        : ${authenticated ? 'authenticated' : 'not signed in'}`);
      } else if (report.authStatusError) {
        console.log(`  AutoAE Auth        : unavailable (${report.authStatusError})`);
      }
      if (report.recommendations.length > 0) {
        console.log('Notes:');
        for (const rec of report.recommendations) {
          console.log(`  - ${rec}`);
        }
      }
    }
    return 0;
  }

  if (command === 'wire') {
    const { positionals, flags } = parseWireArgs(argv.slice(1));
    if (flags.help) printUsageAndExit(0);
    const result = wireAutoAeAsset({
      clipPath: positionals[0],
      dataPath: flags.data,
      outFlag: flags.out,
      force: Boolean(flags.force),
      sceneId: flags.scene,
      overlay: Boolean(flags.overlay),
      template: flags.template,
      flags,
      dryRun: Boolean(flags['dry-run']),
      cwd,
    });
    console.log(
      `${result.dryRun ? '[dry-run] ' : ''}Wired AutoAE asset (${result.mode})`,
    );
    console.log(`  Asset    : public/${result.publicRel}`);
    console.log(`  Data JSON: ${result.dataPath}`);
    if (result.copied) {
      console.log(`  Staged to: ${result.targetPath}`);
    }
    return 0;
  }

  if (PASSTHROUGH_COMMANDS.has(command)) {
    const nodeMajor = getNodeMajor(process.versions.node);
    if (nodeMajor < MIN_NODE_MAJOR) {
      console.error(
        `AutoAE CLI (${AUTOAE_CLI_PACKAGE}) requires Node.js >= ${MIN_NODE_MAJOR}, but current runtime is ${process.version}.`,
      );
      console.error(
        'Run `nvm install 24 && nvm use 24` on a desktop session with a local browser, or export clips from https://autoae.online/agent into `public/autoae/` and run `npm run autoae -- wire ...`.',
      );
      return 2;
    }

    const hasInteractiveBrowser = detectInteractiveBrowser();

    if (command === 'auth' && argv[1] === 'login' && !hasInteractiveBrowser) {
      console.error(
        'Warning: headless/remote environment detected. `auth login` opens a local browser and waits on http://127.0.0.1:<port>/autoae/callback; it cannot complete inside a headless remote VM.',
      );
    }

    const res = spawnSync('npx', ['--yes', AUTOAE_CLI_PACKAGE, ...argv], {
      cwd,
      stdio: 'inherit',
    });
    if (res.error) {
      console.error(res.error.message);
      return 2;
    }
    return res.status ?? 1;
  }

  console.error(`Unknown AutoAE command: "${command}". Run \`npm run autoae -- --help\` for usage.`);
  return 1;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  try {
    process.exitCode = runCli(process.argv.slice(2), process.cwd());
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
