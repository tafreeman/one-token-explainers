'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { createApp, isLoopbackAddress, isLoopbackHostname } = require('../server.js');

function request(port, urlPath, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: urlPath, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      }
    );
    req.on('error', reject);
    req.end(body);
  });
}

async function listen(app) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  return { server, port: server.address().port };
}

function postJson(port, urlPath, payload, headers = {}) {
  return request(port, urlPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

test('TTS API answers this machine and refuses rebinding and cross-site requests', async () => {
  const { server, port } = await listen(createApp({ allowRemoteTts: false }));
  try {
    const status = await request(port, '/api/tts/status');
    assert.equal(status.status, 200);

    // DNS rebinding: a foreign name that resolves to 127.0.0.1 still sends its own Host.
    const rebound = await request(port, '/api/tts/plan', { headers: { Host: `evil.example:${port}` } });
    assert.equal(rebound.status, 403);
    assert.match(JSON.parse(rebound.body).error, /TTS_ALLOW_REMOTE=1/);

    for (const origin of ['https://evil.example', 'null', `http://localhost.evil.example:${port}`]) {
      const crossSite = await postJson(port, '/api/tts/commit', {}, { Origin: origin });
      assert.equal(crossSite.status, 403, `expected 403 for Origin ${origin}`);
    }

    // Same-origin studio requests pass the guard and reach validation (400, no TTS call).
    for (const origin of [`http://127.0.0.1:${port}`, `http://localhost:${port}`]) {
      const own = await postJson(port, '/api/tts/commit', {}, { Origin: origin });
      assert.equal(own.status, 400, `expected the guard to pass Origin ${origin}`);
    }
    const ownSynth = await postJson(port, '/api/tts/synthesize', { text: '' }, { Host: `localhost:${port}` });
    assert.equal(ownSynth.status, 400);

    const page = await request(port, '/audio-studio/', { headers: { Host: `evil.example:${port}` } });
    assert.equal(page.status, 200, 'static pages stay reachable from other hosts');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('TTS_ALLOW_REMOTE opens only the read routes to other hosts', async () => {
  const { server, port } = await listen(createApp({ allowRemoteTts: true }));
  try {
    const host = 'studio.example.run.app';
    const res = await request(port, '/api/tts/status', { headers: { Host: host } });
    assert.equal(res.status, 200);

    // Recording spends API credit and committing overwrites narration, so both stay local.
    for (const route of ['/api/tts/synthesize', '/api/tts/commit']) {
      const write = await postJson(port, route, {}, { Host: host });
      assert.equal(write.status, 403, `expected 403 for remote ${route}`);
    }
    const ownCommit = await postJson(port, '/api/tts/commit', {}, { Host: `localhost:${port}` });
    assert.equal(ownCommit.status, 400, 'this machine still reaches validation');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('loopback checks accept only this machine', () => {
  for (const address of ['127.0.0.1', '127.8.9.10', '::1', '::ffff:127.0.0.1']) {
    assert.equal(isLoopbackAddress(address), true, address);
  }
  for (const address of ['192.168.1.5', '10.0.0.1', '::ffff:10.0.0.1', '0.0.0.0', '1270.0.0.1', '', undefined]) {
    assert.equal(isLoopbackAddress(address), false, String(address));
  }
  for (const hostname of ['localhost', 'LOCALHOST', '127.0.0.1', '[::1]']) {
    assert.equal(isLoopbackHostname(hostname), true, hostname);
  }
  for (const hostname of ['localhost.evil.example', 'evil.example', '[::2]', '']) {
    assert.equal(isLoopbackHostname(hostname), false, hostname);
  }
});

test('static server serves all explainers, redirects bare dirs, and blocks private files', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();

  try {
    const rootRes = await request(port, '/');
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers['content-type'], /text\/html/);
    assert.match(rootRes.body.toString('utf8'), /One Token Explainers/);

    for (const dir of [
      '/labs',
      '/sources',
      '/everyday',
      '/scenes',
      '/simple',
      '/one-token',
      '/end-to-end-swiss',
      '/end-to-end-beamline',
      '/journey-story',
      '/journey-tour',
    ]) {
      const redir = await request(port, `${dir}?rm=1`);
      assert.equal(redir.status, 301);
      assert.equal(redir.headers.location, `${dir}/?rm=1`);

      const page = await request(port, `${dir}/`);
      assert.equal(page.status, 200);
      assert.match(page.headers['content-type'], /text\/html/);
    }

    const obs = await request(port, '/shared/obs-core.html');
    assert.equal(obs.status, 200);
    assert.match(obs.headers['content-type'], /text\/html/);

    const labs = await request(port, '/shared/micro-labs.js');
    assert.equal(labs.status, 200);

    const drawingsCss = await request(port, '/shared/journey-drawings.css');
    assert.equal(drawingsCss.status, 200);

    const sharedFont = await request(port, '/shared/fonts/roboto-flex.woff2');
    assert.equal(sharedFont.status, 200);
    assert.ok(sharedFont.body.length > 10000);

    const audio = await request(port, '/shared/narration/audio/quick/00-intro.mp3');
    assert.equal(audio.status, 200);
    assert.equal(audio.headers['accept-ranges'], 'bytes');
    assert.ok(audio.body.length > 1000);

    for (const forbidden of ['/server.js', '/package.json', '/.gitignore', '/tools/check-facts.mjs']) {
      const res = await request(port, forbidden);
      assert.equal(res.status, 404, `expected 404 for ${forbidden}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('POST /api/tts/synthesize runs audio normalization asynchronously without blocking concurrent GET / and GET /api/tts/status', async () => {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-async-tts-bin-'));
  const savedPath = process.env.PATH;
  const savedFetch = global.fetch;
  const savedKey = process.env.ELEVENLABS_API_KEY;
  const { server, port } = await listen(createApp({ allowRemoteTts: false }));

  try {
    const ffmpegBin = path.join(binDir, 'ffmpeg');
    const ffprobeBin = path.join(binDir, 'ffprobe');
    fs.writeFileSync(
      ffmpegBin,
      [
        '#!/usr/bin/env node',
        'const fs = require("node:fs");',
        'const args = process.argv.slice(2);',
        'setTimeout(() => {',
        '  if (args.includes("null")) {',
        '    process.stderr.write(JSON.stringify({ input_i: "-18.0", input_tp: "-2.0", input_lra: "6.0", input_thresh: "-28.0", target_offset: "0.5" }) + "\\n");',
        '  } else {',
        '    fs.writeFileSync(args[args.length - 1], Buffer.from("ID3-stub-mp3"));',
        '  }',
        '  process.exit(0);',
        '}, 150);',
        '',
      ].join('\n'),
      { mode: 0o755 }
    );
    fs.writeFileSync(
      ffprobeBin,
      '#!/usr/bin/env node\nsetTimeout(() => { process.stdout.write("2.500\\n"); process.exit(0); }, 20);\n',
      { mode: 0o755 }
    );
    fs.writeFileSync(path.join(binDir, 'ffmpeg.cmd'), '@node "%~dp0ffmpeg" %*\r\n');
    fs.writeFileSync(path.join(binDir, 'ffprobe.cmd'), '@node "%~dp0ffprobe" %*\r\n');

    process.env.PATH = `${binDir}${path.delimiter}${savedPath}`;
    process.env.ELEVENLABS_API_KEY = 'test-only-not-a-key';
    global.fetch = async () => ({
      ok: true,
      arrayBuffer: async () => Buffer.from('ID3-raw-audio').buffer,
    });

    // Warm up imports so timing reflects only request handling during audio processing.
    assert.equal((await request(port, '/api/tts/status')).status, 200);
    assert.equal((await request(port, '/')).status, 200);

    const synthPromise = postJson(port, '/api/tts/synthesize', {
      text: 'Hello world.',
      provider: 'elevenlabs',
      profile: 'journey',
    }).then((res) => ({ res, doneAt: performance.now() }));

    // Give the server a tick to enter ffmpeg pass 1, then probe concurrent routes.
    await new Promise((resolve) => setTimeout(resolve, 40));

    const [rootProbe, statusProbe] = await Promise.all([
      request(port, '/').then((res) => ({ res, doneAt: performance.now() })),
      request(port, '/api/tts/status').then((res) => ({ res, doneAt: performance.now() })),
    ]);

    const synth = await synthPromise;
    assert.equal(synth.res.status, 200);
    assert.equal(synth.res.headers['content-type'], 'audio/mpeg');
    assert.equal(synth.res.headers['x-audio-duration'], '2.5');

    assert.equal(rootProbe.res.status, 200);
    assert.equal(statusProbe.res.status, 200);
    assert.ok(
      rootProbe.doneAt < synth.doneAt,
      `expected GET / (${rootProbe.doneAt.toFixed(1)}ms) to finish before synthesis (${synth.doneAt.toFixed(1)}ms)`
    );
    assert.ok(
      statusProbe.doneAt < synth.doneAt,
      `expected GET /api/tts/status (${statusProbe.doneAt.toFixed(1)}ms) to finish before synthesis (${synth.doneAt.toFixed(1)}ms)`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    process.env.PATH = savedPath;
    global.fetch = savedFetch;
    if (savedKey === undefined) delete process.env.ELEVENLABS_API_KEY;
    else process.env.ELEVENLABS_API_KEY = savedKey;
    fs.rmSync(binDir, { recursive: true, force: true });
  }
});
