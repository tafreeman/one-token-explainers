# Journey key tour: narration script

The key tour (`index.html?tour=key`) is the short version of the narrated Journey walkthrough. It has 24 stops instead of 38 and runs about 4:05 with transitions, against about 10:30 for the full tour. The full tour and its recordings are unchanged.

- **Today:** every stop plays a trimmed copy of its Journey clip. `tools/build-key-tour.mjs` cuts each clip down to the sentences listed in `manifest.json` (`keep`) and writes the copy to this folder. The originals are only read.
- **Re-record:** the lines below are tighter rewrites for the stops whose cut-down clips still read long or lean on jargon. Record them in the Journey voice (Jade, `tfvhQIydLdGEZP6h00c5`, `eleven_v4`) in Audio Studio. A **Keep** stop needs no new take.
- **Rules:** keep one idea per stop and keep "sat" in view. Spell out numbers. Add no facts that the full script or the page does not already state. Aim for 10 to 25 words, about 5 to 12 seconds.

Times are the current trimmed clip, then an estimate for the rewrite at Jade's pace (about 2 words a second).

## Opening and Training Line

**intro · Intro** (14.1 s → ~9 s)
Follow one token, "sat", through a frontier model, DeepSeek V4 Pro. Our sentence: the cat sat on the mat.

**station-1 to station-5 · Training Line** (8.3, 9.1, 8.4, 8.5, 7.4 s): **Keep.** These five clips already sum up training in about 40 seconds.

## Chapter 1 · Data and tokens

**step-3 · Byte-pair encoding cuts the sentence** (9.0 s): **Keep.**
Common words become one token, and the leading space travels with the word. So our token is "sat", space included.

## Chapter 2 · Pretraining

**step-6 · Score the guess** (13.2 s → ~9 s)
After "the cat", the model spreads its bets across the whole vocabulary. The loss is how surprised it was by "sat".

## Chapter 3 · Post-training

**step-10 · Draw a group of attempts** (6.7 s → ~7 s)
Given a problem with a checkable answer, the same tower makes a group of attempts.

**step-11 · Grade against the group** (10.9 s → ~9 s)
Each attempt is scored and compared with the group's average. Better than average gets reinforced.

**release · Release gate** (7.7 s): **Keep.**

## Chapter 4 · Inside the model

**step-13 · An ID becomes a vector** (11.1 s): **Keep.**

**step-14 · Look back** (12.7 s → ~9 s)
Now "sat" looks back. It reads compressed blocks of the earlier text plus a recent window, never the future.

**step-17 · The router picks 6 of 384** (11.7 s → ~13 s, longer on purpose)
In most layers, a router picks six of three hundred and eighty-four experts for "sat", plus one that always runs. Only about forty-nine billion of the one point six trillion parameters do the work.
*The cut-down clip loses the forty-nine billion figure, which is the point of this stop. "In most layers" covers the three hash-routed layers.*

**step-18 · Sixty-one distinct layers** (6.5 s): **Keep.**

**step-19 · Score the whole vocabulary** (7.5 s → ~8 s)
At the top, the vector becomes one score for every token in the vocabulary, " on" among them.

**step-21 · The same tower, frozen** (6.3 s → ~6 s)
Training is over. Serving runs the same tower, with its weights frozen.

## Chapter 5 · Serving your request

**step-24 · Prefill** (7.3 s → ~8 s)
Prefill reads your whole prompt at once and stores attention state for every token, "sat" included.

**step-25 · Decode** (7.8 s → ~7 s)
Then decode writes the reply one token per step, each step reading that stored state.

**step-26 · Sample and stream** (10.0 s → ~8 s)
The sampler picks the next token from the scores, here " on", and streams it to your screen.

## Chapter 6 · The tool loop

**step-27 · The model stops with a tool call** (9.3 s → ~8 s)
Sometimes, instead of text, the model stops with a tool call: a name and its arguments, handed to your app.

**step-28 · Run the tool** (10.9 s → ~10 s)
Your app, or an M C P server, runs the tool. Treat what comes back as untrusted: it can carry prompt injection.
*This brings back the injection warning that the cut-down clip drops.*

**step-30 · Prefix cache** (10.8 s → ~10 s)
Your app sends the whole conversation back. The cached prefix, "sat" included, is reused, so only the new part is prefilled.
*This folds in stop 29, which the key tour skips.*

**outro · Summary** (7.9 s → ~8 s)
From a page of training text to the answer on your screen: one token, one tower, used two ways.

## Skipped stops

The key tour leaves out 14 stops. They stay on the page, and the full tour still plays them.

| Stop | Why it is left out |
|---|---|
| 1 Sources, 2 Dedupe | Station 1 covers them. |
| 4 IDs | Station 2 and stop 3 cover the token's ID. |
| 5 Streams | Station 3 covers it. |
| 7 Racks, 8 Context | Scale detail, not the token's path. |
| 9 Specialists, 12 Distill | Station 4 covers specialists; distillation is detail. |
| 15 Compressed attention, 16 Hyper-connections | Stop 14 covers attention; the residual lanes are detail. |
| 20 Frozen weights | Station 5, the release gate and stop 21 already say this. |
| 22 Gate, 23 Batching | Serving infrastructure, not the token's path. |
| 29 New request | Folded into stop 30's rewrite. |
