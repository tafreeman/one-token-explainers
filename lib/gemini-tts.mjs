import { GoogleGenAI } from '@google/genai';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// Voice design profiles modeled on the existing ElevenLabs recordings:
// - beamline (Sylvie): poised female French-accented English documentary narrator
// - swiss (TYKLc7ViOIGE13dSZYlK): crisp, articulate Southern British (RP) female narrator
// - journey (Jade): warm British female narrator with a subtle French inflection
// - everyday: friendly, conversational British male narrator (or female — configurable)
export const VOICE_PROFILES = {
  beamline: {
    id: 'beamline',
    label: 'Beamline / Detailed (Sylvie-like: French-English Female)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Zephyr',
    elevenVoiceId: 'dTmTLshIypwp08eftJH6',
    bitrate: '64k',
    style:
      'Poised, intelligent female documentary narrator with a refined subtle French-English accent, crisp articulation, pronouncing the English word Paris as "Pah-riss" with the final s clearly voiced, calm measured pacing, natural micro-pauses at punctuation, subtle breath between sentences, clear emphasis on technical contrast words, intimate studio recording.',
  },
  swiss: {
    id: 'swiss',
    label: 'Swiss / Simple (RP British Female)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Kore',
    elevenVoiceId: 'TYKLc7ViOIGE13dSZYlK',
    bitrate: '64k',
    style:
      'Crisp, authoritative Southern British (RP) female documentary narrator, bright and articulate diction, rhythmic unhurried cadence, clean natural pauses and expressive emphasis on key concepts, dry studio acoustics.',
  },
  journey: {
    id: 'journey',
    label: 'Journey / Story & Tour (Jade-like: Warm British-French Female)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Zephyr',
    elevenVoiceId: 'tfvhQIydLdGEZP6h00c5',
    bitrate: '128k',
    style:
      'Warm, calm, reflective British female narrator with a gentle French inflection, smooth natural pacing, soft audible breaths before new thoughts, warm emphasis on storytelling beats, clean studio voiceover.',
  },
  everyday: {
    id: 'everyday',
    label: 'Everyday (Warm British Male)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Charon',
    elevenVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
    bitrate: '96k',
    style:
      'Warm, approachable British male science explainer, conversational and clear without jargon, relaxed natural rhythm with organic pauses, gentle emphasis, and authentic human warmth.',
  },
  documentary: {
    id: 'documentary',
    label: 'Documentary (Classic British Narrator)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Sadaltager',
    bitrate: '96k',
    style:
      'Classic British natural-history documentary narrator: a mature, resonant voice with Received Pronunciation, unhurried and measured, quiet authority with a sense of wonder, gentle weight on the striking detail, natural pauses between thoughts, intimate close-mic studio recording.',
  },
  american: {
    id: 'american',
    label: 'American (Modern Engaging Explainer)',
    model: 'gemini-3.8-flash-tts',
    voiceName: 'Puck',
    bitrate: '96k',
    style:
      'Modern, engaging American science explainer: conversational and warm, clear General American accent, lively but never shouty, a smile in the voice, quick natural pacing that slows and lands on the key idea, crisp close-mic studio sound.',
  },
};

export function isConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

export function isElevenLabsConfigured() {
  return Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_API_KEY.trim());
}

export function getProviderStatus() {
  return {
    gemini: isConfigured(),
    elevenlabs: isElevenLabsConfigured(),
  };
}

function getClient() {
  if (!isConfigured()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets (AI Studio) or in .env (local).'
    );
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Synthesize speech via Gemini 3.8 Flash TTS (returns raw WAV Buffer: 24kHz, mono, 16-bit).
 */
export async function synthesizeWav(options) {
  return (await synthesizeWavWithModel(options)).wav;
}

const GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash-tts';
const GEMINI_FALLBACK_MODEL = 'gemini-3.8-flash-lite-tts';
export const ELEVEN_MODEL_ID = 'eleven_multilingual_v2';
export const ELEVEN_V4_MODEL_ID = 'eleven_v4';
const TITLE_LINE = /^(?:Part|Chapter)\b/;
// Initialisms eleven_v4 may read as words; spaced letters make it spell them. Captions keep the script's spelling.
const SPELLED_OUT = /\b(RLHF|KL|LM)\b/g;

// eleven_v4 reads bracketed delivery tags. Map the Gemini tags the delivery pass writes onto the ones the
// connector takes used: a warm opening, a short pause between caption lines, a longer one after a title line.
export function toElevenV4Prompt(spoken) {
  const parts = String(spoken || '')
    .replace(/\s*<(?:cough|breath)>\s*/gi, ' ')
    .split(/\s*(<(?:short|long) pause>)\s*/i);
  let out = parts[0].trim();
  for (let i = 1; i < parts.length; i += 2) {
    const next = (parts[i + 1] || '').trim();
    if (!next) continue;
    const long = /long/i.test(parts[i]) || TITLE_LINE.test(parts[i - 1].trim());
    out += ` ${long ? '[pause]' : '[short pause]'} ${next}`;
  }
  out = out.replace(SPELLED_OUT, (word) => word.split('').join(' ')).replace(/\s{2,}/g, ' ').trim();
  return out.startsWith('[') ? out : `[warmly] ${out}`;
}

// One string per voice: provider, the model that actually spoke, the voice, the profile, and any style override.
// Clips in one narrated track must all carry the same signature (check-facts enforces it via narration-lock).
export function voiceSignature({ provider = 'gemini', model, voice, profile, styleOverride }) {
  const style = styleOverride ? `+style:${createHash('sha256').update(String(styleOverride)).digest('hex').slice(0, 8)}` : '';
  return `${provider}/${model}/${voice}@${profile}${style}`;
}

// The signature a profile's own settings produce (no overrides, no model fallback).
// For ElevenLabs, `model` and `voice` override the profile's defaults (as generate-narration's --model/--voice do).
export function profileVoiceSignature(profile, provider = 'gemini', { model, voice } = {}) {
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const profileId = VOICE_PROFILES[profile] ? profile : 'beamline';
  return provider === 'elevenlabs'
    ? voiceSignature({ provider, model: model || ELEVEN_MODEL_ID, voice: voice || preset.elevenVoiceId, profile: profileId })
    : voiceSignature({ provider: 'gemini', model: preset.model || GEMINI_PRIMARY_MODEL, voice: preset.voiceName, profile: profileId });
}

/**
 * Like synthesizeWav, but also reports the model that produced the audio. With allowModelFallback
 * false, a quota error is thrown instead of switching to the lite model, whose voice differs.
 */
export async function synthesizeWavWithModel({
  text,
  profile = 'beamline',
  styleOverride,
  voiceNameOverride,
  modelOverride,
  allowModelFallback = true,
}) {
  const ai = getClient();
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const primaryModel = modelOverride || preset.model || GEMINI_PRIMARY_MODEL;
  const voiceName = voiceNameOverride || preset.voiceName;
  const style = styleOverride || preset.style;

  const callModel = async (model, spokenText) => {
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: spokenText,
              speechMetadata: {
                style,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });
    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error(`Gemini TTS (${model}) returned no audio data.`);
    }
    return Buffer.from(base64Audio, 'base64');
  };

  try {
    return { wav: await callModel(primaryModel, text), model: primaryModel, voice: voiceName };
  } catch (err) {
    const msg = String(err?.message || '');
    const isQuota = err?.status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
    if (allowModelFallback && isQuota && primaryModel === GEMINI_PRIMARY_MODEL && !modelOverride) {
      // Fallback to the lite model (separate per-model quota; clean out flash-tts-only tags)
      const liteText = String(text)
        .replace(/<(?:cough|breath|short pause|long pause)>/gi, '…') // tags only flash-tts reads
        .replace(/\s{2,}/g, ' ')
        .trim();
      return { wav: await callModel(GEMINI_FALLBACK_MODEL, liteText), model: GEMINI_FALLBACK_MODEL, voice: voiceName };
    }
    throw err;
  }
}

/**
 * Synthesize speech via ElevenLabs REST API (server-side only, returns audio Buffer).
 */
export async function synthesizeElevenLabsAudio({
  text,
  profile = 'beamline',
  voiceIdOverride,
  modelId = ELEVEN_MODEL_ID,
}) {
  if (!isElevenLabsConfigured()) {
    const err = new Error(
      'ELEVENLABS_API_KEY is not configured on the server. Add it in Settings > Secrets (AI Studio) or in .env (local).'
    );
    err.status = 503;
    throw err;
  }
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const voiceId = voiceIdOverride || preset.elevenVoiceId;
  if (!voiceId) {
    const err = new Error(`The "${profile}" profile has no ElevenLabs voice. Pass a voice id (--voice) or add elevenVoiceId to the profile.`);
    err.status = 400;
    throw err;
  }
  const v4 = modelId === ELEVEN_V4_MODEL_ID;
  // eleven_v4 gets bracketed delivery tags; older models get the Gemini tags as ellipsis pacing.
  const cleaned = v4
    ? toElevenV4Prompt(text)
    : String(text || '')
        .replace(/<(?:cough|breath|short pause|long pause)>/gi, '…') // tags only flash-tts reads
        .replace(/\s{2,}/g, ' ')
        .trim();
  // v4 takes use the voice's own defaults, as the connector takes did, so the whole track sounds alike.
  const voiceSettings = v4 ? undefined : { stability: 0.45, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true };

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({ text: cleaned, model_id: modelId, voice_settings: voiceSettings }),
    }
  );
  if (!res.ok) {
    const body = await res.text().catch(() => res.statusText);
    const err = new Error(`ElevenLabs TTS failed (${res.status}): ${body.slice(0, 220)}`);
    err.status = res.status >= 400 && res.status < 600 ? res.status : 502;
    throw err;
  }
  return Buffer.from(await res.arrayBuffer());
}

export function spawnCapture(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      resolve({ status: null, stdout, stderr, error });
    });
    child.on('close', (status) => {
      if (settled) return;
      settled = true;
      resolve({ status, stdout, stderr, error: null });
    });
  });
}

/**
 * Two-pass EBU R128 loudness normalization to -16 LUFS, 44.1 kHz mono MP3.
 * Matches existing project specs and guardrail (-16 LUFS).
 */
export async function wavToNormalizedMp3(audioBuffer, { bitrate = '64k', targetLufs = -16, inputExt = 'wav' } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'ot-tts-'));
  const wavPath = join(dir, `in.${inputExt}`);
  const mp3Path = join(dir, 'out.mp3');
  try {
    await writeFile(wavPath, audioBuffer);

    // Pass 1: measure integrated loudness
    const p1 = await spawnCapture('ffmpeg', [
      '-hide_banner',
      '-i',
      wavPath,
      '-af',
      `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:print_format=json`,
      '-f',
      'null',
      '-',
    ]);
    if (p1.status !== 0) {
      throw new Error(`ffmpeg loudnorm pass 1 failed: ${p1.stderr || p1.error?.message || ''}`);
    }

    const jsonMatch = p1.stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
    let filter = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`;
    if (jsonMatch) {
      try {
        const m = JSON.parse(jsonMatch[0]);
        if (m.input_i && m.input_i !== '-inf') {
          filter = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
        }
      } catch {
        // Fallback to single-pass loudnorm
      }
    }

    // Pass 2: normalize and encode 44.1 kHz mono MP3
    const p2 = await spawnCapture('ffmpeg', [
      '-hide_banner',
      '-y',
      '-i',
      wavPath,
      '-af',
      filter,
      '-ar',
      '44100',
      '-ac',
      '1',
      '-c:a',
      'libmp3lame',
      '-b:a',
      bitrate,
      mp3Path,
    ]);
    if (p2.status !== 0) {
      throw new Error(`ffmpeg encode pass 2 failed: ${p2.stderr || p2.error?.message || ''}`);
    }

    const dur = await probeDuration(mp3Path);
    const mp3Buffer = await readFile(mp3Path);
    return { mp3Buffer, duration: dur };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function probeDuration(filePath) {
  const res = await spawnCapture('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  if (res.status !== 0) {
    throw new Error(`ffprobe failed: ${res.stderr || res.error?.message || ''}`);
  }
  return Math.round(parseFloat(res.stdout.trim()) * 1000) / 1000;
}

export async function synthesizeNormalizedMp3({
  text,
  profile = 'beamline',
  provider = 'gemini',
  styleOverride,
  voiceNameOverride,
  elevenVoiceIdOverride,
  elevenModelId = ELEVEN_MODEL_ID,
  allowModelFallback = true,
}) {
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const profileId = VOICE_PROFILES[profile] ? profile : 'beamline';
  if (provider === 'elevenlabs') {
    const rawMp3 = await synthesizeElevenLabsAudio({
      text,
      profile,
      voiceIdOverride: elevenVoiceIdOverride,
      modelId: elevenModelId,
    });
    const out = await wavToNormalizedMp3(rawMp3, {
      bitrate: preset.bitrate,
      targetLufs: -16,
      inputExt: 'mp3',
    });
    const voice = voiceSignature({ provider, model: elevenModelId, voice: elevenVoiceIdOverride || preset.elevenVoiceId, profile: profileId });
    return { ...out, voice };
  }
  const { wav, model, voice: voiceName } = await synthesizeWavWithModel({
    text,
    profile,
    styleOverride,
    voiceNameOverride,
    allowModelFallback,
  });
  const out = await wavToNormalizedMp3(wav, {
    bitrate: preset.bitrate,
    targetLufs: -16,
    inputExt: 'wav',
  });
  return { ...out, voice: voiceSignature({ provider: 'gemini', model, voice: voiceName, profile: profileId, styleOverride }) };
}

export async function generateMp3ToFile({
  text,
  outPath,
  profile = 'beamline',
  provider = 'gemini',
  styleOverride,
  voiceNameOverride,
  elevenVoiceIdOverride,
  elevenModelId,
  allowModelFallback = true,
}) {
  const { mp3Buffer, duration, voice } = await synthesizeNormalizedMp3({
    text,
    profile,
    provider,
    styleOverride,
    voiceNameOverride,
    elevenVoiceIdOverride,
    elevenModelId,
    allowModelFallback,
  });
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, mp3Buffer);
  return { outPath, duration, bytes: mp3Buffer.length, voice, mp3Buffer };
}
