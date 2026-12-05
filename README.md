# One Token Explainers

Interactive web pages that follow one token through a large language model (LLM). You see how the model is built and trained, and what happens between the moment you send a prompt and the moment the reply appears.

**Open it online:** <https://tafreeman.github.io/one-token-explainers/>

A *token* is a small piece of text, such as a word or part of a word. A model reads and writes text one token at a time. These pages pick one token (for example " sat" or " Paris", with its leading space) and follow it all the way through.

## Who it is for

- **Curious non-technical readers.** Start with **How AI Writes One Word** (`everyday/`). It uses plain language and small demos.
- **Engineers, students and technical leads** who want the real mechanics. Start with the **Reader** (`one-token/`) or the **Journey** home page.
- **Teachers and presenters.** Most pages have recorded narration, captions, and a guided tour or presenter mode.

## What you will learn

- **Training data and tokens:** how text is collected, cleaned and cut into tokens with byte-pair encoding (BPE), a method that merges common byte pairs into larger pieces.
- **Training:** how pretraining (predicting the next token, over and over) and post-training (worked examples, reinforcement learning and safety tests) turn random weights into a model.
- **Inside the model:** embeddings, attention, the mixture of experts (MoE, where a router sends each token to a few specialist sub-networks), the residual stream and the output head.
- **Serving a request:** batching, prompt caching, prefill (reading the whole prompt at once), decode (writing one token at a time), sampling, streaming and tool calls.

The model internals follow **DeepSeek-V4-Pro**, an open model whose design is published. Its key numbers live in one file, [`shared/model-spec.js`](shared/model-spec.js): 61 layers, 384 routed experts with 6 active per token, and 1 shared expert. Where a commercial provider does not publish its internals, the pages say the drawing is a representative design.

## The explainers

All pages are plain HTML files. They use [Three.js](https://threejs.org/), a JavaScript 3D library, on top of WebGL, the browser's 3D graphics feature. There is no build step.

| Page | Folder | What it is | Narration |
|---|---|---|---|
| **One Token's Journey** (home page) | [`index.html`](index.html) | Six chapters follow the token " sat": data and tokens, pretraining, post-training, inside the model, serving a request, and agents and tool calls. Includes 3D rooms you can turn and inspect. Add `?tour=key` for a 24-stop key tour of about four minutes. | 32 clips, 8:35 |
| **One Token, End to End** (Reader) | [`one-token/`](one-token/) | One continuous lesson: 12 stages and 43 steps, from training data to the streamed reply. Each step has a matching figure with a **Diagram** view and a 3D **Spatial** view. It has a **Basic** or **Deep** detail toggle (or add `?depth=deep`), a **Present** mode, a **Steps** list, and **Try it** panels with small interactive labs. | Full walkthrough 12:16, or quick summary 5:15 |
| **Swiss edition** | [`end-to-end-swiss/`](end-to-end-swiss/) | The original twelve-stage illustrated lesson. The token " Paris" moves along one line. | 14 clips, 5:15 |
| **Beamline edition** | [`end-to-end-beamline/`](end-to-end-beamline/) | The same lifecycle drawn as eleven physical stations in a hall, with **Watch** and **Study** modes. | 45 clips, 11:32 |
| **How AI Writes One Word** | [`everyday/`](everyday/) | Five short sections for non-technical readers, each with a small demo and a 3D scene, plus a narrated **Play** tour. | 6 recorded clips, 2:28; falls back to the device's own voice |
| **Guided Tour** | [`journey-tour/`](journey-tour/) | Thirty stops through the same model, with a chapter rail and a 31-item component index. | Same 32 clips as the home page |
| **3D Observatory** | [`shared/obs-core.html`](shared/obs-core.html?rm=1) | The shared 3D model scene. Other pages embed it, and it also opens on its own. | None |

Some folders have their own README with controls, sources and known limits: [Swiss](end-to-end-swiss/README.md), [Beamline](end-to-end-beamline/README.md), [Journey](journey-story/README.md), [Guided Tour](journey-tour/README.md) and [shared files](shared/README.md). The Reader and Everyday folders do not have one yet.

### Interactive labs

These links open a page with one lab already open. `rm=1` turns on reduced motion.

- **Guided Tour:** [byte-pair merges](journey-tour/index.html?rm=1&lab=bpe#stop-3), [expert routing](journey-tour/index.html?rm=1&lab=moe#stop-17), [the GB200 roofline](journey-tour/index.html?rm=1&lab=roof#stop-24) (a chart of compute speed against memory speed on one NVIDIA GB200 GPU), and [UTF-8 streaming](journey-tour/index.html?rm=1&lab=stream#stop-26). Each lab opens under **More detail** at its stop.
- **Home page:** [the KL penalty](index.html?rm=1&lab=kl), [causal attention](index.html?rm=1&lab=attention), [rotary position encoding](index.html?rm=1&lab=rope), [KV cache sizes](index.html?rm=1&lab=kv), and [the four residual streams](index.html?rm=1&lab=mix).
- **Beamline Study mode:** labs sit beside the related steps, including expert routing, the roofline and UTF-8 streaming.

## Open it online

Go to <https://tafreeman.github.io/one-token-explainers/>. The site is hosted on GitHub Pages. Each folder has its own address, for example `.../one-token/` for the Reader.

You need a modern browser with WebGL. If WebGL is missing, or the graphics card drops it, the 3D scene pauses and shows a one-line text note instead.

## Run it on your computer

Get the files first:

```bash
git clone https://github.com/tafreeman/one-token-explainers.git
cd one-token-explainers
```

Then pick one of these three options.

**1. Open the files directly.** Double-click `index.html`, or any folder's `index.html`. Pages work from disk as long as the sibling folders stay in place.

**2. Use the Node.js server (recommended).** This needs [Node.js](https://nodejs.org/). The CI workflow uses Node.js 24.

On Windows:

- **File Explorer:** double-click `start.cmd`.
- **PowerShell:** `./start.ps1`. Options: `-Port 8080`, `-Pull` (runs `git pull --ff-only` first), `-NoBrowser`.
- **VS Code:** Run and Debug, then **Run app** (F5). **Run app (pull latest)** pulls first.

The Windows launchers stop anything already listening on the port (3000 by default) and any other copy of this repo's `server.js`. They run `npm ci` when dependencies are missing or out of date, start the server on `127.0.0.1`, and open your browser. Press Ctrl+C to stop.

On macOS or Linux:

```bash
npm ci
HOST=127.0.0.1 npm start
```

Then open <http://127.0.0.1:3000/>. Set `PORT` to use another port, for example `PORT=8080`. Without `HOST`, `server.js` listens on all network interfaces (`0.0.0.0`).

**3. Use any static file server.** For example, with Python:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. Every lesson page works this way. Only the narration studio (below) needs the Node.js server.

### Offline use

Each page loads a bundled copy of Three.js from `shared/vendor/`, so the 3D views work offline. If that file is missing, [`shared/three-loader.js`](shared/three-loader.js) tries three content delivery networks in order: cdnjs, unpkg, then jsDelivr. Each download is checked with a subresource integrity hash, a fingerprint of the bundled file, so a changed file is refused. Fonts come from Google Fonts, so offline pages fall back to system fonts.

### Keyboard

Arrow keys, Home, End and Escape move through the lessons. Keys 1 to 6 jump between chapters on the home page and the Guided Tour. These keys still work when focus is inside an embedded 3D view.

## Check your changes

These commands are for people editing the project. CI runs the same steps on every pull request and every push to `main` (see [`.github/workflows/journey-verification.yml`](.github/workflows/journey-verification.yml)).

```bash
npm ci
npm run lint
npm test
npm run build
npm exec -- playwright install chromium
npm run verify:browser
```

| Command | What it does |
|---|---|
| `npm run lint` | Checks the syntax of the JavaScript files and of the inline scripts in each page, then runs the fact check. |
| `node tools/check-facts.mjs` | The fact check alone. It needs no installed packages. It confirms that model numbers, labels and narration text across the pages match [`shared/model-spec.js`](shared/model-spec.js) and the recorded audio. |
| `npm test` | Runs the unit tests with Node's built-in test runner (`node --test`). |
| `npm run build` | Runs the syntax, fact and lab checks. It does not create a bundle. |
| `npm run verify:browser` | Starts a local server and drives the pages in headless Chromium with [Playwright](https://playwright.dev/), a browser automation tool. It checks desktop, tablet and phone layouts, keyboard and focus behavior, narration controls, and fallbacks without JavaScript or WebGL. It also runs [axe-core](https://github.com/dequelabs/axe-core) accessibility checks. Any console error fails the run. |
| `npm run verify:warp` | Windows only. Renders the Reader and the home page's router drawer with Microsoft WARP (software rendering, no graphics card) and checks draw calls and frame time. The default frame-time budget is 160 ms; CI sets `WARP_P95_BUDGET_MS=150`. |

Useful options:

- Run part of the browser check: `npm run verify:browser -- --only=reader,keyboard,focus`. Section names are listed near the top of [`tools/verify-browser.cjs`](tools/verify-browser.cjs).
- Keep the layout screenshots: set `JOURNEY_SCREENSHOTS` to a folder path.

The browser check is not a full accessibility audit. It runs in desktop Chromium with phone-sized windows, not on real phones.

### Narration lock

The fact check also ties each narration clip's spoken text to its MP3 file through [`tools/narration-lock.json`](tools/narration-lock.json). If you edit a script or caption without re-recording the clip, the check fails. After you re-record a clip in its original voice, run `node tools/narration-lock.mjs --write` and remove the clip from `pendingRerecord` in that file.

## Narration studio (for maintainers)

The recorded voices come from text-to-speech (TTS) services. The repo includes tools to make new recordings:

- **Studio page:** [`audio-studio/`](audio-studio/) lets you audition voices and record clips. It calls the `/api/tts` routes in `server.js`, so it only works with the Node.js server, not on GitHub Pages or a static server.
- **Batch tool:** `node tools/generate-narration.mjs --track=all --dry-run` previews the planned clips without calling any API. Remove `--dry-run` to record. Other options are listed at the top of [`tools/generate-narration.mjs`](tools/generate-narration.mjs).
- **API keys:** copy `.env.example` to `.env` and add `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, or both.
- **Audio tools:** recording uses `ffmpeg` and `ffprobe`, which must be on your `PATH`.
- **Access:** the TTS routes answer only requests from the same machine. To open them, for example in a hosted dev environment, set `TTS_ALLOW_REMOTE=1` in the server's environment. It is not read from `.env`.

These routes spend API credit and overwrite narration files.

## Old addresses

Earlier paths still work. They forward to the new page and keep the query string and `#hash`.

| Old path | Now |
|---|---|
| `one-token-end-to-end/` | `end-to-end-swiss/` |
| `one-tokens-journey/`, `one-tokens-journey/one-token-journey-3d.html` | the home page, through `journey-story/` |
| `journey-story/` | the home page (`index.html`) |
| `one-tokens-journey/tour-v4.html` | `journey-tour/` |
| `one-tokens-journey/obs-core.html` | `shared/obs-core.html` |

Keep `one-token-end-to-end/` and `one-tokens-journey/` as redirect stubs only. `journey-story/` also holds `component-math.js`, which the home page, the Tour and the Reader all use.

## Limitations

- **Teaching models, not live systems.** Labs such as the BPE vocabulary, router history and roofline use teaching examples. The pages say which parts are measured and which are illustrative.
- **Facts can go out of date.** Model details were checked against sources in November 2026 (see below). If a page disagrees with current official docs, trust the docs.
- **Some captions differ from the recorded voice.** Where a fact was corrected after recording, the caption shows the correction but the audio keeps its original wording.
- **Not tested on real devices yet.** Touch on real phones and real screen readers have not been checked. The plan is in [`docs/real-device-verification-2026-11-27.md`](docs/real-device-verification-2026-11-27.md).
- **The browser check needs Chromium.** `npm run verify:browser` cannot run without Playwright's Chromium download.

## Project status

Active. The package version is 1.0.0 (`package.json`). Changes land through pull requests, which must pass the CI workflow above.

## More documentation

- [`shared/README.md`](shared/README.md): shared files, the 3D Observatory, and test results for the journey pages.
- [`docs/content-and-math-review-2026-11-23.md`](docs/content-and-math-review-2026-11-23.md): content and math corrections to the lessons.
- [`docs/training-review-2026-11-29.md`](docs/training-review-2026-11-29.md): accuracy review of the training material.
- [`docs/reader-storyboard.md`](docs/reader-storyboard.md): what each of the Reader's 43 steps shows and says.
- [`docs/audit-remediation-plan-2026-11-22.md`](docs/audit-remediation-plan-2026-11-22.md): audit findings and the fix plan (historical record).
- [`DESIGN.md`](DESIGN.md) and [`PRODUCT.md`](PRODUCT.md): design and product notes.
- `_audit/`: working notes and measurement scripts from past sessions. They are historical and may not match the current pages.

## Credits

- **Narration:**
  - [ElevenLabs](https://elevenlabs.io/) `eleven_v4`, on a paid plan: voice Jade (home page and Guided Tour), Sylvie (Beamline), and voice `TYKLc7ViOIGE13dSZYlK` (Swiss). The Reader reuses the Beamline and Swiss recordings.
  - Google Gemini TTS (`gemini-3.8-flash-tts`): the Everyday clips and three extra Reader clips.
- **3D:** [Three.js](https://threejs.org/). The Swiss edition and the 3D Observatory use the bundled r128 build. All other pages use the bundled r160 build. The Three.js MIT license is in [`shared/vendor/THREE-LICENSE.txt`](shared/vendor/THREE-LICENSE.txt).
- **Fonts:** [Google Fonts](https://fonts.google.com/).

## Fact sources

The lessons cite primary sources, including:

- The DeepSeek-V4 paper, [arXiv 2606.19348](https://arxiv.org/abs/2606.19348), and the [DeepSeek-V4-Pro model card and config](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro) on Hugging Face.
- [Anthropic's Claude API docs](https://platform.claude.com/docs). Checked 21 November 2026 for the Swiss and journey pages, and 22 November 2026 for Beamline.

## License

Source code is under the [MIT license](LICENSE). Narration audio, text and diagrams are under [CC BY 4.0](LICENSE-CONTENT.md). Third-party libraries and fonts keep their own licenses.
