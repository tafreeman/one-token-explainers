'use strict';

const express = require('express');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const PUBLIC_DIRS = [
  'labs',
  'sources',
  'everyday',
  'scenes',
  'simple',
  'one-token',
  'end-to-end-swiss',
  'end-to-end-beamline',
  'journey-story',
  'journey-tour',
  'one-token-end-to-end',
  'one-tokens-journey',
  'shared',
  'audio-studio',
];

// The TTS write routes spend the API key and overwrite narration files, so by default only this
// machine may call the TTS API. A hosted dev environment (AI Studio Build) opts in with
// TTS_ALLOW_REMOTE=1, which opens only the read routes (status, plan); recording stays local.
const TTS_REMOTE_REFUSED =
  'The TTS API only answers requests from this machine. Set TTS_ALLOW_REMOTE=1 in the server environment to open its read routes.';
const TTS_REMOTE_WRITE_REFUSED =
  'Recording and committing clips only work from this machine. TTS_ALLOW_REMOTE=1 opens the read routes only.';
const TTS_READ_METHODS = new Set(['GET', 'HEAD']);

function isLoopbackAddress(address) {
  if (typeof address !== 'string') return false;
  const ip = address.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address;
  return ip === '::1' || /^127(?:\.\d{1,3}){3}$/.test(ip);
}

function isLoopbackHostname(hostname) {
  if (typeof hostname !== 'string') return false;
  const bare = hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1');
  return bare === 'localhost' || isLoopbackAddress(bare);
}

// "localhost:8781" -> "localhost", "[::1]:8781" -> "[::1]"; anything else -> ''.
function hostnameOf(hostHeader) {
  const match = typeof hostHeader === 'string' ? hostHeader.match(/^(\[[^\]]+\]|[^:]+)(?::\d+)?$/) : null;
  return match ? match[1] : '';
}

function isLoopbackOrigin(origin) {
  try {
    const { protocol, hostname } = new URL(origin);
    return (protocol === 'http:' || protocol === 'https:') && isLoopbackHostname(hostname);
  } catch {
    return false;
  }
}

// Peer, Host and Origin must all be loopback: the Host check stops DNS rebinding and the
// Origin check stops other sites open in the same browser from posting here.
function ttsAccessGuard(allowRemote) {
  return (req, res, next) => {
    const origin = req.get('origin');
    const local =
      isLoopbackAddress(req.socket.remoteAddress) &&
      isLoopbackHostname(hostnameOf(req.get('host'))) &&
      (origin === undefined || isLoopbackOrigin(origin));
    if (local) return next();
    if (!allowRemote) return res.status(403).json({ error: TTS_REMOTE_REFUSED });
    if (TTS_READ_METHODS.has(req.method)) return next();
    return res.status(403).json({ error: TTS_REMOTE_WRITE_REFUSED });
  };
}

const ensureEnvLoaded = async () => {
  const envMod = await import('./lib/env.mjs');
  envMod.loadLocalEnv(ROOT);
};

const PROVIDER_REFUSED = 'provider must be "gemini" or "elevenlabs"';

function isKnownProvider(provider) {
  return provider === 'gemini' || provider === 'elevenlabs';
}

// A provider error carries its HTTP status; a missing key is a 503 so the Studio can say so.
function errorStatus(err) {
  return err?.status || (String(err?.message || '').includes('API_KEY') ? 503 : 500);
}

// Redirect bare directory URLs so relative assets (../shared/*, assets/*) resolve cleanly.
function redirectBareDir(mountPath) {
  return (req, res, next) => {
    if (req.path !== mountPath) return next();
    const queryIdx = req.originalUrl.indexOf('?');
    const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    return res.redirect(301, `${mountPath}/${query}`);
  };
}

function mountPublicDirs(app) {
  for (const dir of PUBLIC_DIRS) {
    const mountPath = `/${dir}`;
    app.use(redirectBareDir(mountPath));
    app.use(
      mountPath,
      express.static(path.join(ROOT, dir), {
        dotfiles: 'deny',
        index: 'index.html',
        redirect: true,
      })
    );
  }
}

async function ttsStatus(_req, res) {
  try {
    await ensureEnvLoaded();
    const tts = await import('./lib/gemini-tts.mjs');
    const providers = tts.getProviderStatus();
    res.json({
      configured: providers.gemini || providers.elevenlabs,
      providers,
      profiles: Object.values(tts.VOICE_PROFILES).map(({ id, label, voiceName, elevenVoiceId, bitrate, style }) => ({
        id,
        label,
        voiceName,
        elevenVoiceId,
        bitrate,
        style,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

async function ttsPlan(_req, res) {
  try {
    await ensureEnvLoaded();
    const sync = await import('./lib/narration-sync.mjs');
    const tts = await import('./lib/gemini-tts.mjs');
    const providers = tts.getProviderStatus();
    const data = sync.getPlanWithStatus(ROOT);
    res.json({
      configured: providers.gemini || providers.elevenlabs,
      providers,
      ...data,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

function synthesizeRequestError({ text, provider }) {
  if (typeof text !== 'string' || !text.trim()) return 'text is required';
  if (text.length > 4000) return 'text must be <= 4000 characters';
  if (!isKnownProvider(provider)) return PROVIDER_REFUSED;
  return null;
}

async function ttsSynthesize(req, res) {
  try {
    await ensureEnvLoaded();
    const {
      text,
      profile = 'beamline',
      provider = 'gemini',
      styleOverride,
      voiceNameOverride,
      elevenVoiceIdOverride,
      naturalOptions,
      format = 'mp3',
    } = req.body || {};
    const refused = synthesizeRequestError({ text, provider });
    if (refused) return res.status(400).json({ error: refused });
    const tts = await import('./lib/gemini-tts.mjs');
    const sync = await import('./lib/narration-sync.mjs');
    const shaped = naturalOptions ? sync.applyNaturalDelivery(text.trim(), naturalOptions) : text.trim();
    if (format === 'wav' && provider === 'gemini') {
      const wav = await tts.synthesizeWav({ text: shaped, profile, styleOverride, voiceNameOverride });
      res.setHeader('Content-Type', 'audio/wav');
      return res.send(wav);
    }
    const { mp3Buffer, duration } = await tts.synthesizeNormalizedMp3({
      text: shaped,
      profile,
      provider,
      styleOverride,
      voiceNameOverride,
      elevenVoiceIdOverride,
    });
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-Audio-Duration', String(duration));
    return res.send(mp3Buffer);
  } catch (err) {
    res.status(errorStatus(err)).json({ error: err?.message || 'TTS synthesis failed' });
  }
}

// An edited line replaces the script's text; otherwise the clip's own cues are spoken.
function spokenText(sync, clipSpec, spokenOverride, naturalOptions) {
  const edited = typeof spokenOverride === 'string' && spokenOverride.trim();
  return sync.applyNaturalDelivery(edited ? spokenOverride.trim() : clipSpec, naturalOptions || {});
}

async function ttsCommit(req, res) {
  try {
    await ensureEnvLoaded();
    const {
      track,
      id,
      provider = 'gemini',
      spokenOverride,
      styleOverride,
      voiceNameOverride,
      elevenVoiceIdOverride,
      naturalOptions,
    } = req.body || {};
    if (!track || !id) {
      return res.status(400).json({ error: 'track and id are required' });
    }
    if (!isKnownProvider(provider)) {
      return res.status(400).json({ error: PROVIDER_REFUSED });
    }
    const sync = await import('./lib/narration-sync.mjs');
    const tts = await import('./lib/gemini-tts.mjs');
    const plan = sync.getPlanWithStatus(ROOT);
    const clipSpec = plan.clips.find((c) => c.track === track && c.id === id);
    if (!clipSpec) {
      return res.status(404).json({ error: `Clip ${track}/${id} not found in plan` });
    }
    const outPath = path.join(ROOT, clipSpec.outFile);

    // getPlanWithStatus sets each clip's profile from its track.
    const gen = await tts.generateMp3ToFile({
      text: spokenText(sync, clipSpec, spokenOverride, naturalOptions),
      outPath,
      profile: clipSpec.profile,
      provider,
      styleOverride,
      voiceNameOverride,
      elevenVoiceIdOverride,
    });
    const synced = sync.syncClipToManifests({
      rootDir: ROOT,
      clipSpec: sync.withEditedSpeech(clipSpec, spokenOverride),
      duration: gen.duration,
      mp3Path: outPath,
      voice: gen.voice,
    });
    res.json({
      ok: true,
      track,
      id,
      provider,
      outFile: clipSpec.outFile,
      duration: gen.duration,
      bytes: gen.bytes,
      updatedFiles: synced.updatedFiles,
      pendingRemaining: synced.lockUpdate ? synced.lockUpdate.pendingRemaining : null,
    });
  } catch (err) {
    res.status(errorStatus(err)).json({ error: err?.message || 'Clip commit failed' });
  }
}

function createApp({ allowRemoteTts = process.env.TTS_ALLOW_REMOTE === '1' } = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get(['/', '/index.html'], (_req, res) => {
    res.sendFile(path.join(ROOT, 'index.html'));
  });

  mountPublicDirs(app);

  app.use('/api/tts', ttsAccessGuard(allowRemoteTts));
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/tts/status', ttsStatus);
  app.get('/api/tts/plan', ttsPlan);
  app.post('/api/tts/synthesize', ttsSynthesize);
  app.post('/api/tts/commit', ttsCommit);

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not Found');
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`One Token Explainers listening on http://${HOST}:${PORT}`);
  });
}

module.exports = { createApp, PUBLIC_DIRS, isLoopbackAddress, isLoopbackHostname };
