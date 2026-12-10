# Deep technical track

Status: built and merged in PR #38 (2026-12-09), captions only. The 16 equation steps have a Technical reading, cut from the drawer prose by `tools/build-deep-tech.mjs`, switched on from the top bar and off by default. There is no audio for it yet. The rest of this page is the original proposal, kept as the design record.

## What was lost
Deep's old narration carried the engineering detail (optimizers, precisions, shapes). The current 48 clips are the plain-language pass; the engineering lives only in `shared/engine/deep-details.js` and shows in the `details.deep-more` drawer (equation, spec rows, lab link). Its `prose` field is not rendered anywhere and is not voiced.

## Source material already exists
`deep-details.js` has 43 steps, each with a `prose` paragraph: 1,678 words in total, about 39 words (~15 s) per step. All 48 Deep clips carry `stepIds`, and every clip maps to at least one step with prose. So the technical track needs no new facts: it is those paragraphs, split into sentences, with spoken forms spelled for TTS.

## Format: same cue shape the clips already use
Each Deep clip may carry an optional `tech` block in `shared/narration/scripts/deep.json`:

```json
"tech": {
  "src": "shared/narration/audio/deep-tech/2b.mp3",
  "dur": 20.8,
  "cues": [ { "t": 0, "s": "...", "d": "..." } ]
}
```

`t` seconds, `s` spoken text (letters spelled, numbers in words), `d` display text. Identical to `cues` in the main clip, so `narration-lock`, `check-facts` and the studio can treat `tech` as a second clip with id `2b+tech` (lock key `deep/2b+tech`).

Sample, clip `2b` (step 3.3), timed at 150 wpm until it is recorded:

```json
"tech": {
  "src": "shared/narration/audio/deep-tech/2b.mp3",
  "dur": 20.8,
  "cues": [
    { "t": 0,
      "s": "Gradients flow back through the active computation, and the optimizer updates the model's trainable weights.",
      "d": "Gradients flow back through the active computation, and the optimizer updates the model’s trainable weights." },
    { "t": 5.8,
      "s": "DeepSeek V four uses Muon for most matrices, and Adam W for embeddings, the output head and norms.",
      "d": "DeepSeek‑V4 uses Muon for most matrices and AdamW for embeddings, the output head and norms." },
    { "t": 11.6,
      "s": "Pretraining uses F P eight mixed precision. Later, during post-training, Q A T prepares the F P four expert weights of the released model.",
      "d": "Pretraining uses FP8 mixed precision; later, during post-training, quantization-aware training (QAT) prepares the FP4 expert weights of the released model." }
  ]
}
```

## Playback
- A **Technical** switch in the play bar (Deep only, off by default, remembered per browser). Off: nothing changes.
- On: after a clip's plain narration ends, its `tech` clip plays in the same stop, then the path advances. The stop text shows a second paragraph under the plain one, cue-highlighted the same way (`.cue.is-now`), and the `deep-more` drawer is already open for the narrated stop.
- No audio yet (no TTS key on this machine): the silent reader runs `tech.dur` with the same cue timing, so the captions work today.
- Path length grows by roughly 11 minutes (1,678 words at 150 wpm) when the switch is on; the entry page shows the base length and "+ technical".

## Cost and checks
- Copy: 43 paragraphs already written; work is sentence splitting and spoken forms (~half a day), plus a check that every `d` equals the `prose` it came from so the two cannot drift.
- Audio: 48 clips on ElevenLabs Alice (same voice as the path; `narration-lock` already fails a track that mixes voices), about 11 minutes.
- Lock: extend `tools/narration-lock.mjs` `snapshot()` to read `tech`; `check-facts` derives the totals from the manifests.

## Decisions for the owner
1. Build it as above (switch, off by default), or always on in Deep?
2. Voice it with the same Alice voice (needs an ElevenLabs key here, or imported takes as for the earlier re-records)?
3. All 43 steps, or only the 16 with an equation?
