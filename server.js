'use strict';

const express = require('express');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const PUBLIC_DIRS = [
  'everyday',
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

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get(['/', '/index.html'], (_req, res) => {
    res.sendFile(path.join(ROOT, 'index.html'));
  });

  for (const dir of PUBLIC_DIRS) {
    const mountPath = `/${dir}`;
    // Redirect bare directory URLs so relative assets (../shared/*, assets/*) resolve cleanly.
    app.use((req, res, next) => {
      if (req.path === mountPath) {
        const queryIdx = req.originalUrl.indexOf('?');
        const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
        return res.redirect(301, `${mountPath}/${query}`);
      }
      next();
    });

    app.use(
      mountPath,
      express.static(path.join(ROOT, dir), {
        dotfiles: 'deny',
        index: 'index.html',
        redirect: true,
      })
    );
  }

  app.use(express.json({ limit: '1mb' }));

  const ensureEnvLoaded = async () => {
    const envMod = await import('./lib/env.mjs');
    envMod.loadLocalEnv(ROOT);
  };

  app.get('/api/tts/status', async (_req, res) => {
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
  });

  app.get('/api/tts/plan', async (_req, res) => {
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
  });

  app.post('/api/tts/synthesize', async (req, res) => {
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
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'text is required' });
      }
      if (text.length > 4000) {
        return res.status(400).json({ error: 'text must be <= 4000 characters' });
      }
      if (provider !== 'gemini' && provider !== 'elevenlabs') {
        return res.status(400).json({ error: 'provider must be "gemini" or "elevenlabs"' });
      }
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
      const status = err?.status || (String(err?.message || '').includes('API_KEY') ? 503 : 500);
      res.status(status).json({ error: err?.message || 'TTS synthesis failed' });
    }
  });

  app.post('/api/tts/commit', async (req, res) => {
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
      if (provider !== 'gemini' && provider !== 'elevenlabs') {
        return res.status(400).json({ error: 'provider must be "gemini" or "elevenlabs"' });
      }
      const sync = await import('./lib/narration-sync.mjs');
      const tts = await import('./lib/gemini-tts.mjs');
      const plan = sync.getPlanWithStatus(ROOT);
      const clipSpec = plan.clips.find((c) => c.track === track && c.id === id);
      if (!clipSpec) {
        return res.status(404).json({ error: `Clip ${track}/${id} not found in plan` });
      }
      const spoken = spokenOverride && typeof spokenOverride === 'string' && spokenOverride.trim()
        ? sync.applyNaturalDelivery(spokenOverride.trim(), naturalOptions || {})
        : sync.applyNaturalDelivery(clipSpec, naturalOptions || {});
      const profile = clipSpec.track === 'reader' ? 'beamline' : clipSpec.track;
      const outPath = path.join(ROOT, clipSpec.outFile);

      const gen = await tts.generateMp3ToFile({
        text: spoken,
        outPath,
        profile,
        provider,
        styleOverride,
        voiceNameOverride,
        elevenVoiceIdOverride,
      });
      const synced = sync.syncClipToManifests({
        rootDir: ROOT,
        clipSpec,
        duration: gen.duration,
        mp3Path: outPath,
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
      const status = err?.status || (String(err?.message || '').includes('API_KEY') ? 503 : 500);
      res.status(status).json({ error: err?.message || 'Clip commit failed' });
    }
  });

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

module.exports = { createApp, PUBLIC_DIRS };
