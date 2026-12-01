/* Offline copies of Beamline's inline narration-data and Swiss's narration manifest.
   Cue times preserve the recordings; factual caption corrections are listed in reader-manifest tests.
   Spoken MP3s retain their original wording. */
(function (root) {
  'use strict';

  const tracks = {
    full: [
      {"id":"hero","src":"../end-to-end-beamline/assets/narration/hero.mp3","dur":24.163,"cues":[{"t":0,"s":"One token, end to end."},{"t":2.498,"s":"This is one beamline."},{"t":4.417,"s":"A single token, Paris, enters on the left as raw text and leaves on the right as a streamed reply from a modern frontier language model."},{"t":15.489,"s":"Where frontier providers don't publish the internals, the drawing uses DeepSeek V4 Pro as a representative design, and says so."}],"stepId":"1.1"},
      {"id":"p1","src":"../end-to-end-beamline/assets/narration/p1.mp3","dur":14.289,"cues":[{"t":0,"s":"Part one: make the data."},{"t":2.69,"s":"Months before your request, text and code are gathered, cleaned, and encoded using a fixed vocabulary."},{"t":10.502,"s":"Image inputs follow their own visual preprocessing path."}],"stepId":"1.1"},
      {"id": "1a", "src": "../end-to-end-beamline/assets/narration/1a.mp3", "dur": 17.351, "cues": [{"t": 0, "s": "Many sources become one stream: public web pages, licensed data, labeled examples, data from users who opted in, and data Anthropic generates itself."}, {"t": 11.76, "s": "Our token starts here, inside a web page that says the Eiffel Tower is in Paris."}], "stepId": "1.1"},
      {"id":"1b","src":"../end-to-end-beamline/assets/narration/1b.mp3","dur":20.976,"cues":[{"t":0,"s":"At the gate, near-duplicate documents are removed to reduce repeated exposure, and filters aim to cut low-quality, unsafe and private text before the source mix is adjusted."},{"t":13.633,"s":"These methods are imperfect, and in this drawing, rejected documents fall into the tray."}],"stepId":"1.2"},
      {"id":"1c","src":"../end-to-end-beamline/assets/narration/1c.mp3","dur":20.558,"cues":[{"t":0,"s":"Then a byte-level B P E tokenizer applies its learned merge rules to cut the text into pieces."},{"t":8.532,"s":"Common words can form a single piece, sometimes with their leading space included."},{"t":14.999,"s":"In this illustration, space-Paris is one piece and one integer ID."}],"stepId":"2.1"},
      {"id":"1d","src":"../end-to-end-beamline/assets/narration/1d.mp3","dur":13.662,"cues":[{"t":0,"s":"Images take a different road."},{"t":2.686,"s":"Frontier models process image inputs as visual patches, drawn here as vectors alongside text, though the exact vision encoder layout is illustrative."}],"stepId":"2.3"},
      {"id": "p2", "src": "../end-to-end-beamline/assets/narration/p2.mp3", "dur": 11.186, "cues": [{"t": 0, "s": "Part two: pretrain the tower."}, {"t": 2.96, "s": "A stack of sixty-one layers starts with random weights."}, {"t": 6.64, "s": "Predicting the next token, over and over, turns it into a model."}], "stepId": "3.1"},
      {"id": "2a", "src": "../end-to-end-beamline/assets/narration/2a.mp3", "dur": 13.197, "cues": [{"t": 0, "s": "At every position, the tower is asked what comes next."}, {"t": 4.32, "s": "After 'the Eiffel Tower is in', the right answer is Paris."}, {"t": 9.04, "s": "The bars on top are its scores for every entry in the vocabulary."}], "stepId": "3.1"},
      {"id":"2b","src":"../end-to-end-beamline/assets/narration/2b.mp3","dur":19.043,"cues":[{"t":0,"s":"The loss flows back through the active computation as gradients, the copper rings, and the optimizer updates trainable weights."},{"t":9.545,"s":"This is where the training copy of Paris ends."},{"t":14.063,"s":"It survives only as tiny changes spread across the weights."}],"stepId":"3.3"},
      {"id": "2c", "src": "../end-to-end-beamline/assets/narration/2c.mp3", "dur": 12.309, "cues": [{"t": 0, "s": "No single chip can hold the model."}, {"t": 2.72, "s": "Layers, experts and data are split across a cluster of accelerators working in lockstep, with the math done in low precision to save memory."}], "stepId": "3.3"},
      {"id":"2d","src":"../end-to-end-beamline/assets/narration/2d.mp3","dur":21.629,"cues":[{"t":0,"s":"Context extension can be applied to a pretrained model through progressively longer training stages."},{"t":7.55,"s":"In the representative config, position rescaling extends addressable positions from sixty-five thousand, five hundred and thirty-six to one million, forty-eight thousand, five hundred and seventy-six."}],"stepId":"3.4"},
      {"id": "p3", "src": "../end-to-end-beamline/assets/narration/p3.mp3", "dur": 13.511, "cues": [{"t": 0, "s": "Part three: tune it, test it, ship it."}, {"t": 4.08, "s": "Post-training teaches the model to follow instructions, reason, and decline harm."}, {"t": 9.6, "s": "Then evaluations decide whether it leaves the training floor."}], "stepId": "4.1"},
      {"id": "3a", "src": "../end-to-end-beamline/assets/narration/3a.mp3", "dur": 9.435, "cues": [{"t": 0, "s": "First, imitation."}, {"t": 2.28, "s": "Supervised fine-tuning shows the model worked examples of good replies, as the tower rolls forward along the line."}], "stepId": "4.1"},
      {"id": "3b", "src": "../end-to-end-beamline/assets/narration/3b.mp3", "dur": 15.182, "cues": [{"t": 0, "s": "Then, many tries."}, {"t": 2.32, "s": "For a problem with a checkable answer, the model makes a group of attempts and a verifier grades them."}, {"t": 8.56, "s": "Better-than-average attempts, the solid arcs, are reinforced."}, {"t": 12.72, "s": "The dashed ones are discouraged."}], "stepId": "4.2"},
      {"id":"3c","src":"../end-to-end-beamline/assets/narration/3c.mp3","dur":14.629,"cues":[{"t":0,"s":"For behavior no test can check, model judgments guided by written principles can train a preference model."},{"t":7.426,"s":"A K L penalty to the frozen reference model, the outline on the left, discourages drift."}],"stepId":"4.3"},
      {"id":"3d","src":"../end-to-end-beamline/assets/narration/3d.mp3","dur":14.158,"cues":[{"t":0,"s":"Reinforcement can train reasoning when answers can be verified."},{"t":5.129,"s":"Verified reasoning can earn reward during post-training, though any frontier provider's exact training recipe stays private."}],"stepId":"4.2"},
      {"id": "3e", "src": "../end-to-end-beamline/assets/narration/3e.mp3", "dur": 14.059, "cues": [{"t": 0, "s": "Before release, the model is tested for dangerous capabilities and for alignment."}, {"t": 5.6, "s": "Each lamp on the gate is one family of evaluations."}, {"t": 9.36, "s": "Anthropic's Responsible Scaling Policy ties deployment to the results."}], "stepId": "5.1"},
      {"id": "3f", "src": "../end-to-end-beamline/assets/narration/3f.mp3", "dur": 11.186, "cues": [{"t": 0, "s": "The tower that passes is the tower that serves."}, {"t": 3.68, "s": "Its weights are copied to the serving floor and frozen."}, {"t": 7.12, "s": "Nothing in it changes, however many requests it answers."}], "stepId": "5.3"},
      {"id": "p4", "src": "../end-to-end-beamline/assets/narration/p4.mp3", "dur": 12.152, "cues": [{"t": 0, "s": "Part four: your request arrives."}, {"t": 3.12, "s": "Now it's milliseconds, not months."}, {"t": 5.92, "s": "A new copy of Paris enters inside your prompt, and rides the return track from your app to the intake."}], "stepId": "6.1"},
      {"id":"4a","src":"../end-to-end-beamline/assets/narration/4a.mp3","dur":18.887,"cues":[{"t":0,"s":"You ask: what's the weather in Paris right now?"},{"t":4.102,"s":"Your app sends the conversation, the tools it offers, and a system prompt to a stateless Messages API."},{"t":11.984,"s":"Because the app supplies the context on each call, every request carries what the model needs."}],"stepId":"6.1"},
      {"id": "4b", "src": "../end-to-end-beamline/assets/narration/4b.mp3", "dur": 14.399, "cues": [{"t": 0, "s": "At the intake, everything is rendered into one sequence with the chat template, screened by input safety classifiers, and tokenized with the same vocabulary as training."}, {"t": 11.16, "s": "Paris gets the same ID it had in the corpus."}], "stepId": "6.2"},
      {"id":"4c","src":"../end-to-end-beamline/assets/narration/4c.mp3","dur":16.614,"cues":[{"t":0,"s":"With prompt caching enabled, an eligible unchanged live prefix may be reused at a cache boundary."},{"t":7.292,"s":"The doubled track shows the prefix eligible for reuse."},{"t":11.435,"s":"On a cache hit, only the rest has to be computed."}],"stepId":"6.4"},
      {"id":"4d","src":"../end-to-end-beamline/assets/narration/4d.mp3","dur":15.804,"cues":[{"t":0,"s":"You're not alone on the serving floor."},{"t":3.472,"s":"In this common serving design, a scheduler re-forms batches at each iteration and admits new requests as memory and compute allow, even while others are mid-reply."}],"stepId":"8.3"},
      {"id": "p5", "src": "../end-to-end-beamline/assets/narration/p5.mp3", "dur": 9.906, "cues": [{"t": 0, "s": "Part five: inside one forward pass."}, {"t": 3.84, "s": "The same tower, weights frozen."}, {"t": 6.72, "s": "Here's what happens to one token on its way up."}], "stepId": "7.1"},
      {"id": "5a", "src": "../end-to-end-beamline/assets/narration/5a.mp3", "dur": 14.059, "cues": [{"t": 0, "s": "At the base, the token ID picks one row of the embedding table."}, {"t": 4.693, "s": "It's a lookup, not a calculation."}, {"t": 7.36, "s": "Out comes a vector of seven thousand, one hundred and sixty-eight numbers, and that vector rides up the tower."}], "stepId": "7.1"},
      {"id": "5b", "src": "../end-to-end-beamline/assets/narration/5b.mp3", "dur": 9.671, "cues": [{"t": 0, "s": "The vector travels the residual stream, the steel rod."}, {"t": 4, "s": "Each layer reads a copy, computes something, and adds its result back to the stream."}], "stepId": "7.4"},
      {"id":"5c","src":"../end-to-end-beamline/assets/narration/5c.mp3","dur":13.871,"cues":[{"t":0,"s":"In every layer, attention looks back."},{"t":2.932,"s":"Paris forms a query and scores it against the earlier tokens."},{"t":7.704,"s":"Thicker arcs mean more weight, and the causal mask hides everything that comes after."}],"stepId":"7.2"},
      {"id":"5d","src":"../end-to-end-beamline/assets/narration/5d.mp3","dur":20.637,"cues":[{"t":0,"s":"At a million tokens, scoring every key is too slow."},{"t":5.283,"s":"So compressed sparse attention uses a small indexer to select compressed blocks, heavily compressed layers read tighter summaries, and both keep a recent window of one hundred and twenty-eight tokens exact."}],"stepId":"7.2"},
      {"id": "5e", "src": "../end-to-end-beamline/assets/narration/5e.mp3", "dur": 17.507, "cues": [{"t": 0, "s": "The other half of each layer is a mixture of experts."}, {"t": 3.84, "s": "A router sends Paris to six of three hundred and eighty-four experts, while one shared expert always runs."}, {"t": 10.96, "s": "That's why only forty-nine billion of one point six trillion parameters work on any one token."}], "stepId": "7.3"},
      {"id": "5f", "src": "../end-to-end-beamline/assets/narration/5f.mp3", "dur": 11.264, "cues": [{"t": 0, "s": "The block repeats sixty-one times, each layer with its own weights."}, {"t": 4.76, "s": "A stack, not a loop."}, {"t": 6.8, "s": "By the top, the vector carries what the model needs to predict what follows."}], "stepId": "7.4"},
      {"id": "5g", "src": "../end-to-end-beamline/assets/narration/5g.mp3", "dur": 13.119, "cues": [{"t": 0, "s": "At the top, the LM head turns the vector into one score for every entry in the vocabulary."}, {"t": 6.56, "s": "A small extra head behind it drafts the token after next, which serving can use to go faster."}], "stepId": "7.5"},
      {"id": "p6", "src": "../end-to-end-beamline/assets/narration/p6.mp3", "dur": 12.857, "cues": [{"t": 0, "s": "Part six: prefill, think, decode, stream."}, {"t": 5.04, "s": "The prompt goes up in one pass."}, {"t": 7.64, "s": "Then the model thinks, writes one token at a time, and streams the result."}], "stepId": "8.1"},
      {"id":"6a","src":"../end-to-end-beamline/assets/narration/6a.mp3","dur":17.711,"cues":[{"t":0,"s":"Prefill processes prompt positions in parallel, often in chunks, while layers remain sequential, building attention state in the K V cache, the yellow rack."},{"t":10.635,"s":"Prompt length, caching, and serving load all affect how long you wait for the first token."}],"stepId":"8.1"},
      {"id":"6b","src":"../end-to-end-beamline/assets/narration/6b.mp3","dur":21.969,"cues":[{"t":0,"s":"A modern frontier model can keep adaptive thinking enabled, deciding whether and how much to reason on each turn."},{"t":8.434,"s":"Reasoning tokens use the same decode loop, one at a time."},{"t":13.535,"s":"Raw reasoning is not returned as readable text, which is why the hollow tiles stop short of your app."}],"stepId":"9.1"},
      {"id":"6c","src":"../end-to-end-beamline/assets/narration/6c.mp3","dur":18.756,"cues":[{"t":0,"s":"Then decoding: one token per step."},{"t":3.257,"s":"Each new token needs its own forward pass, reading active weights and the cached history selected by attention."},{"t":11.905,"s":"The cache gains compressed state as generation continues, so earlier computation is not repeated."}],"stepId":"10.1"},
      {"id":"6d","src":"../end-to-end-beamline/assets/narration/6d.mp3","dur":17.398,"cues":[{"t":0,"s":"The sampler turns probabilities into one choice."},{"t":3.12,"s":"Here the model writes a tool call, drawing the city name from Paris in your prompt — even though Paris inside the JSON quote has no leading space and gets its own token ID."}],"stepId":"10.4"},
      {"id":"6e","src":"../end-to-end-beamline/assets/narration/6e.mp3","dur":16.457,"cues":[{"t":0,"s":"Tokens can be decoded and streamed as server-sent events; output classifiers are a separate safeguard whose ordering is not set by the stream contract."},{"t":10.013,"s":"This reply stops because the model wants a tool, and the stop reason says so."}],"stepId":"11.2"},
      {"id":"p7","src":"../end-to-end-beamline/assets/narration/p7.mp3","dur":13.087,"cues":[{"t":0,"s":"Part seven: loop with tools."},{"t":2.385,"s":"The reply was a tool call."},{"t":4.979,"s":"Your app runs it and sends the updated conversation back, where an eligible cache hit can reduce repeated prefill work."}],"stepId":"12.1"},
      {"id": "7a", "src": "../end-to-end-beamline/assets/narration/7a.mp3", "dur": 9.984, "cues": [{"t": 0, "s": "The model can't call your weather service."}, {"t": 2.72, "s": "Your code does, at the tool bench, and keeps the result."}, {"t": 6.64, "s": "Treat every tool result as untrusted input."}], "stepId": "12.1"},
      {"id":"7b","src":"../end-to-end-beamline/assets/narration/7b.mp3","dur":15.36,"cues":[{"t":0,"s":"Because this Messages API keeps no state, your app sends the conversation again: your prompt, the complete assistant response unchanged including thinking signatures, and the tool result, the green tile."}],"stepId":"12.2"},
      {"id":"7c","src":"../end-to-end-beamline/assets/narration/7c.mp3","dur":15.203,"cues":[{"t":0,"s":"With caching enabled and an eligible live prefix, the unchanged request prefix may be reused."},{"t":6.45,"s":"On a cache hit, the old Paris doesn't go up the tower again."},{"t":12.107,"s":"Then only the new part is computed."}],"stepId":"12.2"},
      {"id": "7d", "src": "../end-to-end-beamline/assets/narration/7d.mp3", "dur": 11.421, "cues": [{"t": 0, "s": "With the weather in context, the model writes the answer: it's eighteen degrees and clear in Paris."}, {"t": 6.453, "s": "The loop ends when a reply stops with end turn, instead of tool use."}], "stepId": "12.3"},
      {"id":"7e","src":"../end-to-end-beamline/assets/narration/7e.mp3","dur":11.781,"cues":[{"t":0,"s":"Agents can loop for hours."},{"t":2.728,"s":"With compaction enabled, nearing a configurable threshold summarizes earlier turns into one block so the run can continue."}],"stepId":"12.4"},
      {"id": "f1", "src": "../end-to-end-beamline/assets/narration/f1.mp3", "dur": 15.835, "cues": [{"t": 0, "s": "Now, once more, end to end."}, {"t": 3.04, "s": "One token, from a web page in the corpus, up the tower in training, through the release gate, then back inside your request, through the forward pass, decode, the tool loop, and onto your screen."}], "stepId": "12.4"},
      {"id":"ledger","src":"../end-to-end-beamline/assets/narration/ledger.mp3","dur":26.619,"cues":[{"t":0,"s":"What's published, and what's drawn."},{"t":2.608,"s":"Frontier providers publish how their APIs behave, not every detail of how their models are built."},{"t":9.805,"s":"Where the drawing needs internals, it uses DeepSeek V4 Pro, and says so beside every number."},{"t":17.19,"s":"One token in a web page became a few weight updates."},{"t":22.113,"s":"A new copy of it came back as an answer."}],"stepId":"12.4"},
    ],
    quick: [
      {"id":"00-intro","src":"../end-to-end-swiss/assets/narration/00-intro.mp3","dur":25.417,"cues":[{"t":0,"s":"Follow one token through a frontier model."},{"t":3.008,"s":"The token is Paris, with its leading space."},{"t":6.576,"s":"It starts in the training data and ends on your screen, crossing twelve stages: how a modern frontier language model is made, and how it answers you."},{"t":17.819,"s":"Where frontier providers don't publish the internals, the drawing uses DeepSeek V4 Pro's design, marked with an asterisk."}],"stepId":"1.1"},
      {"id":"01-corpus","src":"../end-to-end-swiss/assets/narration/01-corpus.mp3","dur":22.047,"cues":[{"t":0,"s":"Stage one: the corpus."},{"t":2.211,"s":"Web pages, code, books, papers and many languages are pooled into one stream."},{"t":8.591,"s":"Deduplication reduces repeated documents, imperfect filters cut spam and personal data, and pipelines adjust the source mix."},{"t":16.467,"s":"Somewhere in it, a page says the Eiffel Tower is in Paris."}],"stepId":"1.1"},
      {"id":"02-tokens","src":"../end-to-end-swiss/assets/narration/02-tokens.mp3","dur":28.97,"cues":[{"t":0,"s":"Stage two: tokens."},{"t":1.961,"s":"The text model receives integer token IDs, not raw letters."},{"t":7.15,"s":"A byte-level B P E tokenizer learns merge rules on training text, then applies them so common words like space-Paris can become one piece from a fixed vocabulary."},{"t":20.643,"s":"So Paris becomes one integer ID."},{"t":23.78,"s":"Images take another road, represented here as visual patch vectors."}],"stepId":"2.1"},
      {"id":"03-pretrain","src":"../end-to-end-swiss/assets/narration/03-pretrain.mp3","dur":27.35,"cues":[{"t":0,"s":"Stage three: pretraining."},{"t":1.909,"s":"One objective, repeated trillions of times: predict the next token."},{"t":7.163,"s":"Batches flow up the tower in F P eight mixed precision, the loss scores the probability given to Paris, and gradients update the weights."},{"t":18.705,"s":"Later stages extend the context toward a million positions, and quantization-aware training prepares F P four release weights."}],"stepId":"3.1"},
      {"id": "04-post-train", "src": "../end-to-end-swiss/assets/narration/04-post-train.mp3", "dur": 21.112, "cues": [{"t": 0, "s": "Stage four: post-training."}, {"t": 2.88, "s": "Fine-tuning on curated demonstrations teaches the model to follow instructions."}, {"t": 8.08, "s": "Then it samples a group of attempts, verifiers grade them, and the better-than-average attempts are reinforced."}, {"t": 15.173, "s": "Written principles add AI feedback, and a penalty keeps the policy close to where it started."}], "stepId": "4.1"},
      {"id": "05-release", "src": "../end-to-end-swiss/assets/narration/05-release.mp3", "dur": 20.956, "cues": [{"t": 0, "s": "Stage five: release."}, {"t": 2.72, "s": "The final checkpoint is evaluated for what it can do, and for what it could be misused to do."}, {"t": 9.2, "s": "Red teams hunt for jailbreaks, safeguards scale with capability, and the results go in a system card."}, {"t": 16.4, "s": "Safety classifiers ship alongside."}, {"t": 18.907, "s": "The weights are now frozen."}], "stepId": "5.1"},
      {"id":"06-request","src":"../end-to-end-swiss/assets/narration/06-request.mp3","dur":25.835,"cues":[{"t":0,"s":"Stage six: your request."},{"t":2.195,"s":"Months later, you ask for the weather in Paris, with a weather tool attached."},{"t":8.758,"s":"The API is stateless, so every call carries the whole conversation."},{"t":13.879,"s":"Tools, system, and messages are rendered in a fixed order, cut by the same tokenizer, and checked for an eligible cached prefix when caching is enabled."}],"stepId":"6.1"},
      {"id": "07-forward-pass", "src": "../end-to-end-swiss/assets/narration/07-forward-pass.mp3", "dur": 25.344, "cues": [{"t": 0, "s": "Stage seven: the forward pass."}, {"t": 3.2, "s": "This is the engine, drawn from DeepSeek V4 Pro's published design."}, {"t": 8.347, "s": "The ID picks one row of the embedding table."}, {"t": 11.867, "s": "Attention reads earlier positions sparsely."}, {"t": 14.72, "s": "A router sends the token to six of three hundred and eighty-four experts, plus a shared one."}, {"t": 20.64, "s": "That repeats sixty-one times, and the head scores the whole vocabulary."}], "stepId": "7.1"},
      {"id":"08-prefill","src":"../end-to-end-swiss/assets/narration/08-prefill.mp3","dur":22.936,"cues":[{"t":0,"s":"Stage eight: prefill."},{"t":1.858,"s":"Serving runs the frozen tower in two phases."},{"t":5.707,"s":"Prefill processes prompt positions in parallel, often in chunks, within sequential layers, while each layer writes attention state to its cache."},{"t":15.83,"s":"In common serving engines, your request shares the hardware with other users through continuous batching."}],"stepId":"8.1"},
      {"id":"09-think","src":"../end-to-end-swiss/assets/narration/09-think.mp3","dur":23.693,"cues":[{"t":0,"s":"Stage nine: thinking."},{"t":1.581,"s":"On a modern frontier model, adaptive thinking can stay enabled by default."},{"t":6.509,"s":"You set an effort level, from low to max, and the model decides whether and how much to think."},{"t":14.208,"s":"Raw reasoning is not returned as readable text."},{"t":17.481,"s":"Here, it works out that it can't know today's weather, and should call the tool."}],"stepId":"9.1"},
      {"id":"10-decode","src":"../end-to-end-swiss/assets/narration/10-decode.mp3","dur":22.047,"cues":[{"t":0,"s":"Stage ten: decode."},{"t":1.49,"s":"Now it's a loop: one forward pass for each new token, reading active weights and the cached history selected by attention, before a sampler picks the next token."},{"t":12.058,"s":"A cheap draft can propose tokens ahead for the big model to verify."},{"t":16.895,"s":"The model writes a tool call: get weather, for the city of Paris."}],"stepId":"10.1"},
      {"id": "11-stream", "src": "../end-to-end-swiss/assets/narration/11-stream.mp3", "dur": 15.6, "cues": [{"t": 0, "s": "Stage eleven: streaming."}, {"t": 2.76, "s": "Token IDs are decoded back into text and streamed to your app as server-sent events, while generation is still running."}, {"t": 10.533, "s": "The response ends with a stop reason."}, {"t": 13.333, "s": "Here, the reason is tool use."}], "stepId": "11.1"},
      {"id":"12-tool-loop","src":"../end-to-end-swiss/assets/narration/12-tool-loop.mp3","dur":28.16,"cues":[{"t":0,"s":"Stage twelve: the tool loop."},{"t":2.374,"s":"The model can't check the weather itself, so your code runs the tool and appends the result."},{"t":9.304,"s":"The whole conversation goes back in; with caching enabled and an eligible live prefix, its unchanged prefix may be reused."},{"t":17.545,"s":"Decoding resumes, the reply ends, and Paris reaches your screen."},{"t":21.989,"s":"For long sessions, opt-in compaction can summarize earlier turns so the loop can keep going."}],"stepId":"12.1"},
      {"id": "13-outro", "src": "../end-to-end-swiss/assets/narration/13-outro.mp3", "dur": 5.752, "cues": [{"t": 0, "s": "Twelve stages, one token."}, {"t": 3.04, "s": "Scroll to any stage to read it in detail."}], "stepId": "12.4"},
    ],
    // Reader-only clips in the Beamline voice for steps the Beamline recordings never cover.
    // Mirrors one-token/assets/narration/manifest.json; the full route plays them.
    supplements: [
      {"id":"3f-classifiers","src":"assets/narration/3f-classifiers.mp3","dur":15.125,"cues":[{"t":0,"s":"Deployed models also run with safety classifiers beside those frozen weights."},{"t":5.4,"s":"On a modern frontier API, a classifier can end a reply with a refusal stop reason and a safety category."}],"stepId":"5.3"},
      {"id":"6b-tool","src":"assets/narration/6b-tool.mp3","dur":12.434,"cues":[{"t":0,"s":"Here, reasoning works out that the model can't know today's live weather and should call get weather."},{"t":7.44,"s":"Every reasoning step attends over the K V cache, Paris included."}],"stepId":"9.3"},
      {"id":"6c-draft","src":"assets/narration/6c-draft.mp3","dur":15.83,"cues":[{"t":0,"s":"To speed up decoding, a cheap draft can propose the next token or two, and the next pass of the big model verifies them in parallel."},{"t":10.708,"s":"In the representative design, that draft comes from the multi-token prediction head."}],"stepId":"10.3"},
    ],
  };

  // Narrated routes follow the written lesson, independently of source clip order.
  // [clip, stepId, start, end, spatialBeat, selectable]. Part cards and recaps are
  // playable but not direct-stop destinations. Every source range is covered once.
  // A cut inside a combined cue is a documented best-fit visual boundary, not a
  // word-level transcription; the active caption remains continuous across it.
  const makeSegment = ([clip, stepId, start, end, spatialBeat = clip, selectable = true]) =>
    ({clip, stepId, start, end, spatialBeat, selectable});
  tracks.routes = {
    full: [
      ['hero', '1.1', 0, 24.163, 'hero', false],
      ['p1', '1.1', 0, 14.289, 'p1', false],
      ['1a', '1.1', 0, 17.351],
      ['1b', '1.2', 0, 5.948], // Best fit: duplicate removal, then filtering in one cue.
      ['1b', '1.3', 5.948, 20.976],
      ['1c', '2.1', 0, 13.846],
      ['1c', '2.2', 13.846, 20.558],
      ['1d', '2.3', 0, 13.662],
      ['p2', '3.1', 0, 11.186, 'p2', false],
      ['2a', '3.1', 0, 4.32],
      ['2a', '3.2', 4.32, 13.197],
      ['2b', '3.3', 0, 19.043],
      ['2c', '3.3', 0, 12.309],
      ['2d', '3.4', 0, 21.629],
      ['p3', '4.1', 0, 13.511, 'p3', false],
      ['3a', '4.1', 0, 9.435],
      ['3b', '4.2', 0, 15.182],
      ['3d', '4.2', 0, 14.158],
      ['3c', '4.3', 0, 8.073],
      ['3c', '4.4', 8.073, 14.629],
      ['3e', '5.1', 0, 9.36],
      ['3e', '5.2', 9.36, 14.059],
      ['3f', '5.3', 0, 11.186],
      ['3f-classifiers', '5.3', 0, 15.125, '3f'],
      ['p4', '6.1', 0, 12.152, 'p4', false],
      ['4a', '6.1', 0, 18.887],
      ['4b', '6.2', 0, 6.4], // Best fit: rendering, then tokenization in one cue.
      ['4b', '6.3', 6.4, 14.399],
      ['4c', '6.4', 0, 16.614],
      ['p5', '7.1', 0, 9.906, 'p5', false],
      ['5a', '7.1', 0, 14.059],
      ['5c', '7.2', 0, 13.871],
      ['5d', '7.2', 0, 20.637],
      ['5e', '7.3', 0, 17.507],
      ['5b', '7.4', 0, 9.671],
      ['5f', '7.4', 0, 11.264],
      ['5g', '7.5', 0, 13.119],
      ['p6', '8.1', 0, 12.857, 'p6', false],
      ['6a', '8.1', 0, 7.356], // Best fit: parallel prefill, then its KV-cache write.
      ['6a', '8.2', 7.356, 17.711],
      ['4d', '8.3', 0, 15.804],
      ['6b', '9.1', 0, 13.676],
      ['6b', '9.2', 13.676, 21.969], // The whole readable-reasoning sentence.
      ['6b-tool', '9.3', 0, 12.434, '6b'],
      ['6c', '10.1', 0, 18.756],
      ['6d', '10.2', 0, 3.908],
      ['6c-draft', '10.3', 0, 15.83, '6c'],
      ['6d', '10.4', 3.908, 17.398],
      ['6e', '11.1', 0, 1.968], // Best fit: detokenization, then streaming in one cue.
      ['6e', '11.2', 1.968, 10.571],
      ['6e', '11.3', 10.571, 16.457],
      ['p7', '12.1', 0, 13.087, 'p7', false],
      ['7a', '12.1', 0, 9.984],
      ['7b', '12.2', 0, 15.36],
      ['7c', '12.2', 0, 15.203],
      ['7d', '12.3', 0, 11.421],
      ['7e', '12.4', 0, 11.781],
      ['f1', '12.4', 0, 15.835, 'f1', false],
      ['ledger', '12.4', 0, 26.619, 'ledger', false],
    ].map(makeSegment),
    quick: [
      ['00-intro', '1.1', 0, 25.417, 'hero', false],
      ['01-corpus', '1.1', 0, 8.307, '1a'],
      ['01-corpus', '1.2', 8.307, 11.473, '1b'], // Best fit within filtering/mixing cue.
      ['01-corpus', '1.3', 11.473, 22.047, '1b'],
      ['02-tokens', '2.1', 0, 19.704, '1c'],
      ['02-tokens', '2.2', 19.704, 23.305, '1c'],
      ['02-tokens', '2.3', 23.305, 28.97, '1d'],
      ['03-pretrain', '3.1', 0, 7.747, '2a'],
      ['03-pretrain', '3.2', 7.747, 15.982, '2a'], // Best fit: loss, then gradients.
      ['03-pretrain', '3.3', 15.982, 17.966, '2b'],
      ['03-pretrain', '3.4', 17.966, 27.35, '2d'],
      ['04-post-train', '4.1', 0, 8.08, '3a'],
      ['04-post-train', '4.2', 8.08, 15.173, '3b'],
      ['04-post-train', '4.3', 15.173, 18, '3c'], // Best fit: principles, then anchor.
      ['04-post-train', '4.4', 18, 21.112, '3c'],
      ['05-release', '5.1', 0, 9.2, '3e'],
      ['05-release', '5.2', 9.2, 16.4, '3e'],
      ['05-release', '5.3', 16.4, 20.956, '3f'],
      ['06-request', '6.1', 0, 15.03, '4a'],
      ['06-request', '6.2', 15.03, 19.45, '4b'], // Three written steps share one cue.
      ['06-request', '6.3', 19.45, 21.479, '4b'],
      ['06-request', '6.4', 21.479, 25.835, '4c'],
      ['07-forward-pass', '7.1', 0, 11.867, '5a'],
      ['07-forward-pass', '7.2', 11.867, 14.72, '5d'],
      ['07-forward-pass', '7.3', 14.72, 20.64, '5e'],
      ['07-forward-pass', '7.4', 20.64, 22.7, '5f'], // Best fit: repeats, then LM head.
      ['07-forward-pass', '7.5', 22.7, 25.344, '5g'],
      ['08-prefill', '8.1', 0, 5.776, '6a'],
      ['08-prefill', '8.2', 5.776, 15.95, '6a'],
      ['08-prefill', '8.3', 15.95, 22.936, '4d'],
      ['09-think', '9.1', 0, 15.074, '6b'],
      ['09-think', '9.2', 15.074, 18.601, '6b'],
      ['09-think', '9.3', 18.601, 23.693, '6b'],
      ['10-decode', '10.1', 0, 10.246, '6c'],
      ['10-decode', '10.2', 10.246, 12.753, '6d'], // No sampler sentence exists in this clip.
      ['10-decode', '10.3', 12.753, 17.024, '6c'],
      ['10-decode', '10.4', 17.024, 22.047, '6d'],
      ['11-stream', '11.1', 0, 5.8, '6e'], // Best fit: detokenization, then SSE.
      ['11-stream', '11.2', 5.8, 10.533, '6e'],
      ['11-stream', '11.3', 10.533, 15.6, '6e'],
      ['12-tool-loop', '12.1', 0, 8.227, '7a'],
      ['12-tool-loop', '12.2', 8.227, 17.175, '7c'],
      ['12-tool-loop', '12.3', 17.175, 22.032, '7d'],
      ['12-tool-loop', '12.4', 22.032, 28.16, '7e'], // No long-session sentence exists.
      ['13-outro', '12.4', 0, 5.752, '7e', false],
    ].map(makeSegment),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = tracks;
  if (root) root.ReaderNarration = tracks;
})(typeof window === 'undefined' ? null : window);
