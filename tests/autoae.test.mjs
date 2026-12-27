import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  buildAssetConfig,
  collectDoctorReport,
  detectInteractiveBrowser,
  getNodeMajor,
  parseWireArgs,
  runCli,
  stageAssetIntoPublic,
  toPublicRelativePath,
  wireAutoAeAsset,
} from '../scripts/autoae.mjs';

test('parseWireArgs parses wire options, booleans, and offsets', () => {
  const parsed = parseWireArgs([
    'public/autoae/hook.mp4',
    '--data=data/hook.json',
    '--scene=hook',
    '--duration',
    '4.5',
    '--start=1.2',
    '--x=0',
    '--y=-420',
    '--scale=0.85',
    '--opacity=0.9',
    '--blend=screen',
    '--transparent',
    '--no-loop',
    '--muted',
    '--dry-run',
  ]);

  assert.deepEqual(parsed.positionals, ['public/autoae/hook.mp4']);
  assert.equal(parsed.flags.data, 'data/hook.json');
  assert.equal(parsed.flags.scene, 'hook');
  assert.equal(parsed.flags.duration, '4.5');
  assert.equal(parsed.flags.start, '1.2');
  assert.equal(parsed.flags.x, '0');
  assert.equal(parsed.flags.y, '-420');
  assert.equal(parsed.flags.scale, '0.85');
  assert.equal(parsed.flags.opacity, '0.9');
  assert.equal(parsed.flags.blend, 'screen');
  assert.equal(parsed.flags.transparent, true);
  assert.equal(parsed.flags.loop, false);
  assert.equal(parsed.flags['mute-video'], true);
  assert.equal(parsed.flags['dry-run'], true);
});

test('getNodeMajor extracts major integer version', () => {
  assert.equal(getNodeMajor('24.1.0'), 24);
  assert.equal(getNodeMajor('22.23.5'), 22);
  assert.equal(getNodeMajor('invalid'), 0);
});

test('stageAssetIntoPublic copies external clip into public/autoae/ and prevents accidental overwrite', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoae-stage-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'public', 'autoae'), { recursive: true });
    const srcClip = path.join(tmpDir, 'downloads', 'intro.mp4');
    fs.mkdirSync(path.dirname(srcClip), { recursive: true });
    fs.writeFileSync(srcClip, 'fake-mp4-v1', 'utf8');

    const staged = stageAssetIntoPublic(srcClip, { cwd: tmpDir });
    assert.equal(staged.copied, true);
    assert.equal(staged.publicRel, 'autoae/intro.mp4');
    assert.equal(
      fs.readFileSync(path.join(tmpDir, 'public', 'autoae', 'intro.mp4'), 'utf8'),
      'fake-mp4-v1',
    );

    // Without --force, attempting to overwrite an existing file throws
    assert.throws(
      () => stageAssetIntoPublic(srcClip, { cwd: tmpDir }),
      /Destination already exists/,
    );

    // With --force, overwrite succeeds
    fs.writeFileSync(srcClip, 'fake-mp4-v2', 'utf8');
    const forced = stageAssetIntoPublic(srcClip, { force: true, cwd: tmpDir });
    assert.equal(forced.publicRel, 'autoae/intro.mp4');
    assert.equal(
      fs.readFileSync(path.join(tmpDir, 'public', 'autoae', 'intro.mp4'), 'utf8'),
      'fake-mp4-v2',
    );

    // Rejects --out escaping public/
    assert.throws(
      () => stageAssetIntoPublic(srcClip, { outFlag: 'data/escape.mp4', cwd: tmpDir }),
      /must stay inside public/,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('wireAutoAeAsset creates CaptionedVideo JSON, attaches ShortVideo scene media, and appends overlays', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoae-wire-'));
  try {
    const publicClip = path.join(tmpDir, 'public', 'autoae', 'launch.mp4');
    fs.mkdirSync(path.dirname(publicClip), { recursive: true });
    fs.writeFileSync(publicClip, 'fake-mp4', 'utf8');

    // 1. Create new CaptionedVideo JSON
    const captioned = wireAutoAeAsset({
      clipPath: 'public/autoae/launch.mp4',
      dataPath: 'data/launch.json',
      template: 'kalakarglow',
      flags: { duration: '6.5', 'mute-video': true, 'video-volume': '0.4' },
      cwd: tmpDir,
    });
    assert.equal(captioned.mode, 'captioned-video-new');
    assert.equal(captioned.copied, false);
    const createdJson = JSON.parse(fs.readFileSync(captioned.dataPath, 'utf8'));
    assert.equal(createdJson.videoFile, 'autoae/launch.mp4');
    assert.equal(createdJson.durationSec, 6.5);
    assert.equal(createdJson.template, 'kalakarglow');
    assert.equal(createdJson.muteVideo, true);
    assert.equal(createdJson.videoVolume, 0.4);

    // 2. Wire into ShortVideo scene.media
    const shortPath = path.join(tmpDir, 'data', 'short.json');
    fs.writeFileSync(
      shortPath,
      JSON.stringify({
        accentColor: '#fff',
        backgroundColor: '#000',
        textColor: '#fff',
        showProgressBar: true,
        showSafeZone: false,
        scenes: [{ id: 'hook', title: '', durationSec: 3 }],
        captions: [],
      }),
      'utf8',
    );

    const sceneResult = wireAutoAeAsset({
      clipPath: 'public/autoae/launch.mp4',
      dataPath: 'data/short.json',
      sceneId: 'hook',
      flags: { duration: '4', fit: 'cover' },
      cwd: tmpDir,
    });
    assert.equal(sceneResult.mode, 'scene');
    const updatedShort = JSON.parse(fs.readFileSync(shortPath, 'utf8'));
    assert.deepEqual(updatedShort.scenes[0].media, {
      file: 'autoae/launch.mp4',
      placement: 'background',
      fit: 'cover',
      loop: false,
    });
    assert.equal(updatedShort.scenes[0].durationSec, 4);

    // 3. Require --scene or --overlay when updating a ShortVideo without either
    assert.throws(
      () =>
        wireAutoAeAsset({
          clipPath: 'public/autoae/launch.mp4',
          dataPath: 'data/short.json',
          cwd: tmpDir,
        }),
      /Pass --scene=<scene-id>/,
    );

    // 4. Append overlay with startSec + durationSec
    const overlayResult = wireAutoAeAsset({
      clipPath: 'public/autoae/launch.mp4',
      dataPath: 'data/short.json',
      overlay: true,
      flags: { start: '1.5', duration: '2.5', y: '-500', width: '480', transparent: true },
      cwd: tmpDir,
    });
    assert.equal(overlayResult.mode, 'overlay');
    const withOverlay = JSON.parse(fs.readFileSync(shortPath, 'utf8'));
    assert.equal(withOverlay.overlays.length, 1);
    assert.deepEqual(withOverlay.overlays[0], {
      file: 'autoae/launch.mp4',
      placement: 'foreground',
      y: -500,
      width: 480,
      startSec: 1.5,
      durationSec: 2.5,
      transparent: true,
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildAssetConfig validates bounds and toPublicRelativePath checks containment', () => {
  assert.throws(
    () => buildAssetConfig('autoae/a.mp4', { opacity: '1.5' }),
    /--opacity must be <= 1/,
  );
  assert.throws(
    () => buildAssetConfig('autoae/a.mp4', { blend: 'invalid' }),
    /--blend must be one of/,
  );
  assert.equal(toPublicRelativePath('/tmp/proj/public/autoae/a.mp4', '/tmp/proj'), 'autoae/a.mp4');
  assert.equal(toPublicRelativePath('/tmp/proj/data/a.json', '/tmp/proj'), null);
});

test('detectInteractiveBrowser detects headless/remote/virtual displays', () => {
  assert.equal(detectInteractiveBrowser({ DISPLAY: ':99' }, 'linux'), false);
  assert.equal(detectInteractiveBrowser({ SSH_CONNECTION: '1 2 3 4', DISPLAY: ':0' }, 'linux'), false);
  assert.equal(detectInteractiveBrowser({}, 'linux'), false);
  assert.equal(detectInteractiveBrowser({}, 'darwin'), true);
  assert.equal(detectInteractiveBrowser({ SSH_TTY: '/dev/pts/0' }, 'darwin'), false);
});

test('collectDoctorReport reports current Node status and runCli blocks passthrough on Node < 24', () => {
  const report = collectDoctorReport({ runAuthCheck: false });
  assert.equal(report.nodeVersion, process.version);
  assert.equal(report.requiredNodeMajor, 24);
  assert.equal(typeof report.nodeSupported, 'boolean');

  if (report.nodeMajor < 24) {
    const code = runCli(['templates', 'search', '--query', 'launch']);
    assert.equal(code, 2);
  }
});
