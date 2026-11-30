import { GoogleGenAI } from '@google/genai';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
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
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.'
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
export async function synthesizeWav({
  text,
  profile = 'beamline',
  styleOverride,
  voiceNameOverride,
  modelOverride,
}) {
  const ai = getClient();
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const primaryModel = modelOverride || preset.model || 'gemini-3.8-flash-tts';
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
    return await callModel(primaryModel, text);
  } catch (err) {
    const msg = String(err?.message || '');
    const isQuota = err?.status === 429 || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429');
    if (isQuota && primaryModel === 'gemini-3.8-flash-tts' && !modelOverride) {
      // Fallback to gemini-3.8-flash-lite-tts (separate per-model quota; clean out flash-tts-only tags)
      const liteText = String(text)
        .replace(/<cough>/gi, '…')
        .replace(/<breath>/gi, '…')
        .replace(/\s{2,}/g, ' ')
        .trim();
      return await callModel('gemini-3.8-flash-lite-tts', liteText);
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
  modelId = 'eleven_multilingual_v2',
}) {
  if (!isElevenLabsConfigured()) {
    const err = new Error(
      'ELEVENLABS_API_KEY is not configured on the server. Add it in Settings > Secrets.'
    );
    err.status = 503;
    throw err;
  }
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  const voiceId = voiceIdOverride || preset.elevenVoiceId;
  // Convert Gemini tags into natural ElevenLabs pacing cues.
  const cleaned = String(text || '')
    .replace(/<cough>/gi, '…')
    .replace(/<breath>/gi, '…')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: cleaned,
        model_id: modelId,
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.78,
          style: 0.25,
          use_speaker_boost: true,
        },
      }),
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

/**
 * Two-pass EBU R128 loudness normalization to -16 LUFS, 44.1 kHz mono MP3.
 * Matches existing project specs and guardrail (-16 LUFS).
 */
export function wavToNormalizedMp3(audioBuffer, { bitrate = '64k', targetLufs = -16, inputExt = 'wav' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ot-tts-'));
  const wavPath = join(dir, `in.${inputExt}`);
  const mp3Path = join(dir, 'out.mp3');
  try {
    writeFileSync(wavPath, audioBuffer);

    // Pass 1: measure integrated loudness
    const p1 = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        wavPath,
        '-af',
        `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:print_format=json`,
        '-f',
        'null',
        '-',
      ],
      { encoding: 'utf8' }
    );
    if (p1.status !== 0) {
      throw new Error(`ffmpeg loudnorm pass 1 failed: ${p1.stderr}`);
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
    const p2 = spawnSync(
      'ffmpeg',
      [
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
      ],
      { encoding: 'utf8' }
    );
    if (p2.status !== 0) {
      throw new Error(`ffmpeg encode pass 2 failed: ${p2.stderr}`);
    }

    const dur = probeDuration(mp3Path);
    const mp3Buffer = readFileSync(mp3Path);
    return { mp3Buffer, duration: dur };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function probeDuration(filePath) {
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
    { encoding: 'utf8' }
  );
  if (res.status !== 0) {
    throw new Error(`ffprobe failed: ${res.stderr}`);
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
}) {
  const preset = VOICE_PROFILES[profile] || VOICE_PROFILES.beamline;
  if (provider === 'elevenlabs') {
    const rawMp3 = await synthesizeElevenLabsAudio({
      text,
      profile,
      voiceIdOverride: elevenVoiceIdOverride,
    });
    return wavToNormalizedMp3(rawMp3, {
      bitrate: preset.bitrate,
      targetLufs: -16,
      inputExt: 'mp3',
    });
  }
  const wav = await synthesizeWav({
    text,
    profile,
    styleOverride,
    voiceNameOverride,
  });
  return wavToNormalizedMp3(wav, {
    bitrate: preset.bitrate,
    targetLufs: -16,
    inputExt: 'wav',
  });
}

export async function generateMp3ToFile({
  text,
  outPath,
  profile = 'beamline',
  provider = 'gemini',
  styleOverride,
  voiceNameOverride,
  elevenVoiceIdOverride,
}) {
  const { mp3Buffer, duration } = await synthesizeNormalizedMp3({
    text,
    profile,
    provider,
    styleOverride,
    voiceNameOverride,
    elevenVoiceIdOverride,
  });
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, mp3Buffer);
  return { outPath, duration, bytes: mp3Buffer.length };
}
