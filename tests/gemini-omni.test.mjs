import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  applyDataUpdate,
  buildInteractionPayload,
  extractVideoOutputs,
  loadEnvFile,
  parseCliArgs,
  parseDurationOption,
  resolveCredentials,
  runCli,
  sanitizeError,
} from '../scripts/gemini-omni.mjs';

test('parseCliArgs handles positional prompts, multi-flags, aliases, and overrides', () => {
  const parsed = parseCliArgs([
    'A neon Tokyo street in rain',
    '--aspect=9:16',
    '--duration',
    '12',
    '--res=1080p',
    '-f',
    'start.png',
    '-i',
    'char1.png',
    '--image=char2.png',
    '-vr',
    'cam_ref.mp4',
    '-a',
    '--no-wait',
    '--dry-run',
    '--set=store=false',
  ]);

  assert.equal(parsed.command, 'generate');
  assert.deepEqual(parsed.positionals, ['A neon Tokyo street in rain']);
  assert.equal(parsed.flags.aspect, '9:16');
  assert.equal(parsed.flags.duration, '12');
  assert.equal(parsed.flags.resolution, '1080p');
  assert.equal(parsed.flags['first-frame'], 'start.png');
  assert.deepEqual(parsed.flags.image, ['char1.png', 'char2.png']);
  assert.deepEqual(parsed.flags['video-reference'], ['cam_ref.mp4']);
  assert.equal(parsed.flags['strip-audio'], true);
  assert.equal(parsed.flags.wait, false);
  assert.equal(parsed.flags['dry-run'], true);
  assert.deepEqual(parsed.flags.set, ['store=false']);
});

test('resolveCredentials and sanitizeError redact keys and support .env fallback', () => {
  assert.equal(resolveCredentials({ GEMINI_API_KEY: ' key-123 ' }), 'key-123');
  assert.equal(resolveCredentials({ GOOGLE_API_KEY: 'gkey-456' }), 'gkey-456');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-env-'));
  try {
    const envPath = path.join(tmpDir, '.env');
    fs.writeFileSync(envPath, 'GEMINI_API_KEY="file-key"\nEXTRA=yes\n', 'utf8');
    const envObj = { GEMINI_API_KEY: 'existing-key' };
    loadEnvFile(envPath, envObj);
    assert.equal(envObj.GEMINI_API_KEY, 'existing-key');
    assert.equal(envObj.EXTRA, 'yes');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const fakeKey = 'AIzaSyTestFakeKey1234567890abcdefghijklmno';
  const cleaned = sanitizeError(
    `Request failed https://example.com?key=${fakeKey} token ${fakeKey}`,
    fakeKey,
  );
  assert.equal(cleaned.includes(fakeKey), false);
  assert.match(cleaned, /\[REDACTED/);
});

test('buildInteractionPayload enforces Omni 1.2 Flash constraints and role hints', async () => {
  await assert.rejects(
    () =>
      buildInteractionPayload(
        parseCliArgs(['--prompt=Morph', '--last-frame=files/b']).flags,
        [],
        { dryRun: true },
      ),
    /--last-frame must be paired with --first-frame/,
  );

  await assert.rejects(
    () =>
      buildInteractionPayload(
        parseCliArgs([
          '--prompt=Morph',
          '--first-frame=files/a',
          '--last-frame=files/b',
          '--duration=12',
        ]).flags,
        [],
        { dryRun: true },
      ),
    /3s-10s max/,
  );

  await assert.rejects(
    () =>
      buildInteractionPayload(
        parseCliArgs([
          '--prompt=Clip',
          '--video=files/src1',
          '--video-reference=files/ref1',
        ]).flags,
        [],
        { dryRun: true },
      ),
    /--video-reference is only supported when generating a new video/,
  );

  await assert.rejects(
    () =>
      buildInteractionPayload(
        parseCliArgs([
          '--prompt=Long',
          '--duration=15',
          '--video-reference=files/r1',
          '--video-reference=files/r2',
        ]).flags,
        [],
        { dryRun: true },
      ),
    /Up to 1 reference video/,
  );

  assert.equal(parseDurationOption('15s'), 15);
  assert.throws(() => parseDurationOption('20'), /between 3 and 15/);

  const built = await buildInteractionPayload(
    parseCliArgs([
      'Smooth orbit around the jacket',
      '--first-frame=files/img1',
      '--aspect=9:16',
      '--duration=10',
      '--resolution=1080p',
    ]).flags,
    ['Smooth orbit around the jacket'],
    { dryRun: true },
  );

  assert.equal(built.payload.model, 'gemini-omni-1.2-flash');
  assert.equal(built.payload.response_format.aspect_ratio, '9:16');
  assert.equal(built.payload.response_format.duration, '10s');
  assert.equal(built.payload.response_format.resolution, '1080p');
  assert.equal(built.payload.response_format.delivery, 'uri');
  assert.equal(built.payload.input.length, 2);
  assert.match(built.payload.input[1].text, /Use this image as the starting frame\./);
  assert.equal(built.payload.input[1].text.includes('<FIRST_FRAME>'), false);

  const extBuilt = await buildInteractionPayload(
    parseCliArgs(['--extend=files/v1', '--task=extend', '--duration=8', 'Camera pulls back']).flags,
    ['Camera pulls back'],
    { dryRun: true },
  );
  assert.equal(extBuilt.payload.response_format.aspect_ratio, undefined);
  assert.equal(extBuilt.payload.generation_config.video_config.task, 'extend');
  assert.match(extBuilt.payload.input[1].text, /^Extend this video\./);
});

test('extractVideoOutputs extracts unique video URIs and base64 items from steps', () => {
  const items = extractVideoOutputs({
    steps: [
      { type: 'user_input', content: [{ type: 'text', text: 'hello' }] },
      {
        type: 'model_output',
        content: [
          { type: 'text', text: 'Generated clip' },
          {
            type: 'video',
            uri: 'https://generativelanguage.googleapis.com/v1beta/files/v123:download?alt=media',
            mime_type: 'video/mp4',
          },
          {
            type: 'video',
            uri: 'https://generativelanguage.googleapis.com/v1beta/files/v123:download?alt=media',
            mime_type: 'video/mp4',
          },
          {
            type: 'video',
            data: 'AQID',
            mime_type: 'video/mp4',
          },
        ],
      },
    ],
  });

  assert.equal(items.length, 2);
  assert.equal(
    items[0].uri,
    'https://generativelanguage.googleapis.com/v1beta/files/v123:download?alt=media',
  );
  assert.equal(items[1].data, 'AQID');
});

test('applyDataUpdate wires public/omni video into CaptionedVideo and ShortVideo JSON', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-data-'));
  try {
    const clipPath = path.join(tmpDir, 'public', 'omni', 'reel.mp4');
    fs.mkdirSync(path.dirname(clipPath), { recursive: true });
    fs.writeFileSync(clipPath, 'fake-mp4', 'utf8');

    const res = applyDataUpdate({
      dataPath: 'data/omni-reel.json',
      savedFilePath: clipPath,
      durationSec: 10,
      template: 'kalakarglow',
      muteVideo: true,
      cwd: tmpDir,
    });
    const created = JSON.parse(fs.readFileSync(res.dataPath, 'utf8'));
    assert.equal(created.videoFile, 'omni/reel.mp4');
    assert.equal(created.durationSec, 10);
    assert.equal(created.template, 'kalakarglow');
    assert.equal(created.muteVideo, true);

    const shortPath = path.join(tmpDir, 'data', 'short.json');
    fs.writeFileSync(
      shortPath,
      JSON.stringify({ scenes: [{ id: 'hook', title: 'Hi', durationSec: 3 }], captions: [] }),
      'utf8',
    );
    applyDataUpdate({
      dataPath: 'data/short.json',
      savedFilePath: clipPath,
      sceneId: 'hook',
      cwd: tmpDir,
    });
    const shortData = JSON.parse(fs.readFileSync(shortPath, 'utf8'));
    assert.equal(shortData.scenes[0].media.file, 'omni/reel.mp4');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('end-to-end CLI flow with mock Gemini Interactions + Files API server', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-e2e-'));
  const refImg = path.join(tmpDir, 'frame.png');
  fs.writeFileSync(refImg, Buffer.from([137, 80, 78, 71]));

  let inFileChecks = 0;
  let interactionPollCount = 0;
  let createCalls = 0;
  let cancelCalled = false;

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);

    if (req.method === 'POST' && reqUrl.pathname === '/upload/v1beta/files') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      assert.equal(req.headers['x-goog-upload-protocol'], 'resumable');
      assert.equal(req.headers['x-goog-upload-command'], 'start');
      const addr = server.address();
      res.writeHead(200, {
        'x-goog-upload-url': `http://127.0.0.1:${addr.port}/upload/put/in1`,
      });
      res.end();
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/upload/put/in1') {
      assert.equal(req.headers['x-goog-api-key'], undefined);
      assert.equal(req.headers['x-goog-upload-command'], 'upload, finalize');
      assert.equal(body.length, 4);
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          file: {
            name: 'files/in1',
            uri: `http://127.0.0.1:${addr.port}/v1beta/files/in1`,
            mimeType: 'image/png',
            state: 'PROCESSING',
          },
        }),
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/v1beta/files/in1') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      inFileChecks += 1;
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          name: 'files/in1',
          uri: `http://127.0.0.1:${addr.port}/v1beta/files/in1`,
          mimeType: 'image/png',
          state: inFileChecks >= 2 ? 'ACTIVE' : 'PROCESSING',
        }),
      );
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/v1beta/interactions') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      createCalls += 1;
      if (createCalls === 1) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Temporary capacity unavailable' } }));
        return;
      }
      const parsed = JSON.parse(body.toString('utf8'));
      assert.equal(parsed.model, 'gemini-omni-1.2-flash');
      assert.equal(parsed.response_format.aspect_ratio, '9:16');
      assert.equal(parsed.response_format.duration, '5s');
      assert.equal(parsed.response_format.resolution, '720p');
      assert.equal(parsed.input[0].type, 'image');
      assert.match(parsed.input[0].uri, /\/v1beta\/files\/in1$/);
      assert.equal(parsed.input[1].type, 'text');
      assert.match(parsed.input[1].text, /starting frame/);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'v1_test_interaction',
          status: 'in_progress',
          model: 'gemini-omni-1.2-flash',
        }),
      );
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/v1beta/interactions/v1_test_interaction') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      interactionPollCount += 1;
      const addr = server.address();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (interactionPollCount === 1) {
        res.end(JSON.stringify({ id: 'v1_test_interaction', status: 'in_progress' }));
      } else {
        res.end(
          JSON.stringify({
            id: 'v1_test_interaction',
            status: 'completed',
            steps: [
              {
                type: 'model_output',
                content: [
                  { type: 'text', text: 'Done!' },
                  {
                    type: 'video',
                    mime_type: 'video/mp4',
                    uri: `http://127.0.0.1:${addr.port}/v1beta/files/out1:download?alt=media`,
                  },
                ],
              },
            ],
          }),
        );
      }
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/v1beta/files/out1') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ name: 'files/out1', state: 'ACTIVE', mimeType: 'video/mp4' }));
      return;
    }

    if (req.method === 'GET' && reqUrl.pathname === '/v1beta/files/out1:download') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      assert.equal(reqUrl.searchParams.get('alt'), 'media');
      res.writeHead(200, { 'Content-Type': 'video/mp4' });
      res.end(Buffer.from('mock-omni-mp4'));
      return;
    }

    if (req.method === 'POST' && reqUrl.pathname === '/v1beta/interactions/int-cancel/cancel') {
      assert.equal(req.headers['x-goog-api-key'], 'test-gemini-key');
      cancelCalled = true;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'int-cancel', status: 'cancelled' }));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const prevEnv = {
    GEMINI_API_BASE_URL: process.env.GEMINI_API_BASE_URL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  };
  const prevCwd = process.cwd();

  try {
    process.chdir(tmpDir);
    process.env.GEMINI_API_BASE_URL = `http://127.0.0.1:${addr.port}`;
    process.env.GEMINI_API_KEY = 'test-gemini-key';

    await runCli(
      [
        'generate',
        '--prompt=Gentle breeze moves her hair',
        `--first-frame=${refImg}`,
        '--aspect=9:16',
        '--duration=5',
        '--resolution=720p',
        '--out=public/omni/test-clip',
        '--data=data/test-omni.json',
      ],
      tmpDir,
    );

    assert.equal(inFileChecks >= 2, true);
    assert.equal(createCalls, 2);
    assert.equal(interactionPollCount, 2);

    const savedMp4 = path.join(tmpDir, 'public', 'omni', 'test-clip.mp4');
    assert.equal(fs.readFileSync(savedMp4, 'utf8'), 'mock-omni-mp4');

    const savedJson = JSON.parse(
      fs.readFileSync(path.join(tmpDir, 'data', 'test-omni.json'), 'utf8'),
    );
    assert.equal(savedJson.videoFile, 'omni/test-clip.mp4');
    assert.equal(savedJson.durationSec, 5);
    assert.equal(savedJson.template, 'kalakar');

    await runCli(['cancel', 'int-cancel'], tmpDir);
    assert.equal(cancelCalled, true);
  } finally {
    process.chdir(prevCwd);
    if (prevEnv.GEMINI_API_BASE_URL === undefined) delete process.env.GEMINI_API_BASE_URL;
    else process.env.GEMINI_API_BASE_URL = prevEnv.GEMINI_API_BASE_URL;
    if (prevEnv.GEMINI_API_KEY === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevEnv.GEMINI_API_KEY;
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
