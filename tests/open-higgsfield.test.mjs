import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  applyDataUpdate,
  buildPayload,
  extractOutputUrls,
  loadEnvFile,
  normalizeApiKey,
  parseCliArgs,
  resolveCredentials,
  runCli,
} from '../scripts/open-higgsfield.mjs';

test('parseCliArgs parses commands, multi-flags, booleans, and set overrides', () => {
  const parsed = parseCliArgs([
    'generate',
    '--model=sand/magi-2/text-to-video',
    '--prompt=Sunlit ocean cliff',
    '--aspect',
    '9:16',
    '--duration=5',
    '--no-audio',
    '--image=a.png',
    '--image=b.png',
    '--set=seed=42',
    '--set=enhance_prompt=false',
    '--dry-run',
  ]);

  assert.equal(parsed.command, 'generate');
  assert.equal(parsed.flags.model, 'sand/magi-2/text-to-video');
  assert.equal(parsed.flags.prompt, 'Sunlit ocean cliff');
  assert.equal(parsed.flags.aspect, '9:16');
  assert.equal(parsed.flags.duration, '5');
  assert.equal(parsed.flags.audio, false);
  assert.deepEqual(parsed.flags.image, ['a.png', 'b.png']);
  assert.deepEqual(parsed.flags.set, ['seed=42', 'enhance_prompt=false']);
  assert.equal(parsed.flags['dry-run'], true);
});

test('resolveCredentials normalizes Key prefix and supports single or split env vars', () => {
  assert.equal(normalizeApiKey('Key abc:xyz '), 'abc:xyz');
  assert.equal(resolveCredentials({ HF_API_KEY: 'Key id1:sec1' }), 'id1:sec1');
  assert.equal(resolveCredentials({ HF_CREDENTIALS: 'id2:sec2' }), 'id2:sec2');
  assert.equal(
    resolveCredentials({ HF_API_KEY_ID: 'id3', HF_API_KEY_SECRET: 'sec3' }),
    'id3:sec3',
  );
});

test('loadEnvFile reads .env without overriding existing env values', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-env-'));
  try {
    const envPath = path.join(tmpDir, '.env');
    fs.writeFileSync(
      envPath,
      '# comment\nHF_API_KEY="from-file-key"\nexport OTHER_VAR=hello\n',
      'utf8',
    );
    const target = { HF_API_KEY: 'already-set' };
    loadEnvFile(envPath, target);
    assert.equal(target.HF_API_KEY, 'already-set');
    assert.equal(target.OTHER_VAR, 'hello');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('buildPayload sets 9:16 default for default model and preserves explicit --model minimalism', async () => {
  const def = await buildPayload(
    parseCliArgs(['--prompt=Golden hour desert']).flags,
    { dryRun: true },
  );
  assert.equal(def.model, 'bytedance/seedance-2.0/text-to-video');
  assert.deepEqual(def.payload, {
    prompt: 'Golden hour desert',
    aspect_ratio: '9:16',
  });

  const custom = await buildPayload(
    parseCliArgs([
      '--model=higgsfield/genjutsu/motion-transfer/v1.0',
      '--video=https://example.com/in.mp4',
      '--image=https://example.com/ref.jpg',
      '--set=extra.flag=true',
    ]).flags,
    { dryRun: true },
  );
  assert.equal(custom.model, 'higgsfield/genjutsu/motion-transfer/v1.0');
  assert.deepEqual(custom.payload, {
    video_url: 'https://example.com/in.mp4',
    image_url: 'https://example.com/ref.jpg',
    extra: { flag: true },
  });
});

test('extractOutputUrls extracts video, images, and audio URLs without duplicates', () => {
  const urls = extractOutputUrls({
    video: { url: 'https://cdn.example.com/out.mp4' },
    images: [
      { url: 'https://cdn.example.com/frame1.jpg' },
      { url: 'https://cdn.example.com/out.mp4' },
    ],
    audio: { url: 'https://cdn.example.com/audio.mp3' },
  });
  assert.deepEqual(urls, [
    { url: 'https://cdn.example.com/out.mp4', kind: 'video' },
    { url: 'https://cdn.example.com/frame1.jpg', kind: 'image' },
    { url: 'https://cdn.example.com/audio.mp3', kind: 'audio' },
  ]);
});

test('applyDataUpdate creates CaptionedVideo JSON and updates ShortVideo scene media', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-data-'));
  try {
    const publicClip = path.join(tmpDir, 'public', 'higgsfield', 'reel.mp4');
    fs.mkdirSync(path.dirname(publicClip), { recursive: true });
    fs.writeFileSync(publicClip, 'fake-mp4', 'utf8');

    const captioned = applyDataUpdate({
      dataPath: 'data/new-reel.json',
      savedFilePath: publicClip,
      durationSec: 5,
      template: 'kalakarglow',
      muteVideo: true,
      cwd: tmpDir,
    });
    const createdJson = JSON.parse(fs.readFileSync(captioned.dataPath, 'utf8'));
    assert.equal(createdJson.videoFile, 'higgsfield/reel.mp4');
    assert.equal(createdJson.durationSec, 5);
    assert.equal(createdJson.template, 'kalakarglow');
    assert.equal(createdJson.muteVideo, true);

    const shortPath = path.join(tmpDir, 'data', 'short.json');
    fs.writeFileSync(
      shortPath,
      JSON.stringify({
        accentColor: '#fff',
        backgroundColor: '#000',
        textColor: '#fff',
        showProgressBar: true,
        showSafeZone: false,
        scenes: [{ id: 'hook', title: 'Hi', durationSec: 3 }],
        captions: [],
      }),
      'utf8',
    );
    applyDataUpdate({
      dataPath: 'data/short.json',
      savedFilePath: publicClip,
      sceneId: 'hook',
      cwd: tmpDir,
    });
    const shortJson = JSON.parse(fs.readFileSync(shortPath, 'utf8'));
    assert.deepEqual(shortJson.scenes[0].media, {
      file: 'higgsfield/reel.mp4',
      placement: 'background',
      loop: true,
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('end-to-end CLI flow with mock Open Higgsfield server: upload, idempotent retry, poll, download, cancel', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hf-e2e-'));
  const refImg = path.join(tmpDir, 'ref.png');
  fs.writeFileSync(refImg, Buffer.from([137, 80, 78, 71]));

  let submitCalls = 0;
  let lastIdempotencyKey = null;
  let putAuthHeader = 'unexpected';
  let statusCalls = 0;
  let cancelCalled = false;

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);

    if (req.method === 'POST' && reqUrl.pathname === '/files/generate-upload-url') {
      assert.equal(req.headers.authorization, 'Key test-id:test-secret');
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          upload_url: `http://127.0.0.1:${addr.port}/storage/put/ref.png`,
          public_url: `http://127.0.0.1:${addr.port}/cdn/ref.png`,
          content_type: 'image/png',
          upload_headers: {
            'Content-Type': 'image/png',
            'x-amz-tagging': 'retention=temporary',
          },
        }),
      );
      return;
    }

    if (req.method === 'PUT' && reqUrl.pathname === '/storage/put/ref.png') {
      putAuthHeader = req.headers.authorization;
      assert.equal(req.headers['x-amz-tagging'], 'retention=temporary');
      assert.equal(body.length, 4);
      res.writeHead(200);
      res.end();
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/sand/magi-2/image-to-video') {
      assert.equal(req.headers.authorization, 'Key test-id:test-secret');
      submitCalls += 1;
      const key = req.headers['idempotency-key'];
      assert.ok(key);
      if (submitCalls === 1) {
        lastIdempotencyKey = key;
        res.writeHead(503, {
          'Content-Type': 'application/json',
          'X-Correlation-ID': 'corr-1',
        });
        res.end(JSON.stringify({ detail: { code: 'admission_control_unavailable' } }));
        return;
      }
      assert.equal(key, lastIdempotencyKey);
      const parsedBody = JSON.parse(body.toString('utf8'));
      assert.match(parsedBody.image_url, /\/cdn\/ref\.png$/);
      assert.equal(parsedBody.aspect_ratio, '9:16');
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'queued',
          request_id: 'req-123',
          status_url: `http://127.0.0.1:${addr.port}/requests/req-123/status`,
          cancel_url: `http://127.0.0.1:${addr.port}/requests/req-123/cancel`,
        }),
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/requests/req-123/status') {
      assert.equal(req.headers.authorization, 'Key test-id:test-secret');
      statusCalls += 1;
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (statusCalls === 1) {
        res.end(JSON.stringify({ status: 'in_progress', request_id: 'req-123' }));
      } else {
        res.end(
          JSON.stringify({
            status: 'completed',
            request_id: 'req-123',
            video: { url: `http://127.0.0.1:${addr.port}/cdn/output.mp4` },
          }),
        );
      }
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/cdn/output.mp4') {
      assert.equal(req.headers.authorization, undefined);
      res.writeHead(200, { 'Content-Type': 'video/mp4' });
      res.end(Buffer.from('mock-mp4-bytes'));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/requests/req-cancel/cancel') {
      assert.equal(req.headers.authorization, 'Key test-id:test-secret');
      cancelCalled = true;
      res.writeHead(202);
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const prevEnv = {
    HF_API_BASE_URL: process.env.HF_API_BASE_URL,
    HF_API_KEY: process.env.HF_API_KEY,
  };
  const prevCwd = process.cwd();

  try {
    process.chdir(tmpDir);
    process.env.HF_API_BASE_URL = `http://127.0.0.1:${addr.port}`;
    process.env.HF_API_KEY = 'test-id:test-secret';

    await runCli(
      [
        'generate',
        '--model=sand/magi-2/image-to-video',
        `--image=${refImg}`,
        '--prompt=Slow camera push in',
        '--aspect=9:16',
        '--duration=5',
        '--out=public/higgsfield/test-clip',
        '--data=data/test-clip.json',
      ],
      tmpDir,
    );

    assert.equal(putAuthHeader, undefined);
    assert.equal(submitCalls, 2);
    assert.equal(statusCalls, 2);

    const savedMp4 = path.join(tmpDir, 'public', 'higgsfield', 'test-clip.mp4');
    assert.equal(fs.readFileSync(savedMp4, 'utf8'), 'mock-mp4-bytes');

    const savedJson = JSON.parse(
      fs.readFileSync(path.join(tmpDir, 'data', 'test-clip.json'), 'utf8'),
    );
    assert.equal(savedJson.videoFile, 'higgsfield/test-clip.mp4');
    assert.equal(savedJson.durationSec, 5);
    assert.equal(savedJson.template, 'kalakar');

    await runCli(['cancel', 'req-cancel'], tmpDir);
    assert.equal(cancelCalled, true);
  } finally {
    process.chdir(prevCwd);
    if (prevEnv.HF_API_BASE_URL === undefined) delete process.env.HF_API_BASE_URL;
    else process.env.HF_API_BASE_URL = prevEnv.HF_API_BASE_URL;
    if (prevEnv.HF_API_KEY === undefined) delete process.env.HF_API_KEY;
    else process.env.HF_API_KEY = prevEnv.HF_API_KEY;
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
