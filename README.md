# One Token Explainers

One Token Explainers is a set of interactive web pages that follow one token through a large language model (LLM), so you can see how the model is built and trained, and what happens between the moment you send a prompt and the moment the reply appears.

**Open it online:** <https://tafreeman.github.io/one-token-explainers/>

A *token* is a small piece of text, such as a word or part of a word, and a model reads and writes text one token at a time. These pages pick one token (" sat" or " Paris", with its leading space) and follow it all the way through.

## Who it is for

- **Curious non-technical readers** should open the **Plain-Language Guide** (`everyday/`), which has small demos and leaves out the jargon and the equations.
- **Engineers, students and technical leads** who want the real mechanics should start with **Story**, then go on to **Deep**.
- **Teachers and presenters** get recorded narration and captions on every path, and can pause a path and step through it with the keyboard.

## What you will learn

The pages cover the whole life of a model, from the raw text it learns from to the reply it sends back, in four parts:

- **Training data and tokens:** how text is collected, cleaned and cut into tokens with byte-pair encoding (BPE), a method that merges common byte pairs into larger pieces.
- **Training:** how pretraining (predicting the next token, over and over) and post-training (worked examples, reinforcement learning and safety tests) turn random weights into a model.
- **Inside the model:** embeddings, attention, the mixture of experts (MoE, where a router sends each token to a few specialist sub-networks), the residual stream and the output head.
- **Serving a request:** batching, prompt caching, prefill (reading the whole prompt at once), decode (writing one token at a time), sampling, streaming and tool calls.

The model internals follow **DeepSeek-V4-Pro**, an open model whose design is published. Its key numbers live in one file, [`shared/model-spec.js`](shared/model-spec.js), and include 61 layers, 384 routed experts with 6 active per token, and 1 shared expert. Where a commercial provider does not publish its internals, the pages tell you that the drawing is illustrative.

## How it works

The home page ([`index.html`](index.html)) opens on one calm entry with **three narrated paths** and an **Appendix** drawer. Pick a path and press play, and it walks you through the stops. All three are pages of the same file, so you can link straight to one with `#quick`, `#story` or `#deep`.

| Path | Token (DeepSeek-V4 ID) | Length | What you see |
|---|---|---|---|
| **Quick** (`#quick`) | " sat" (`3825`) | ~3 min, 20 stops | Flat animated diagrams from raw text to the reply, forward only. At the end it offers **Continue to Story** or **Jump to Deep**. |
| **Story** (`#story`) | " sat" (`3825`) | ~8 min, 33 stops in 6 chapters | Chapter-colored diagrams, plus live 3D scenes in chapters 4 to 6. On a phone, a **3D** / **2D** button flips between them. At the end it offers **Continue to Deep**. |
| **Deep** (`#deep`) | " Paris" (`11111`) | ~11 min, 48 stops in 12 stages | A 3D scene for every step, with wide views of the whole 3D hall at part openings and the finale. Below the text, a **Math, specs & lab** drawer holds equations (hover a symbol for its meaning), sourced specifications, and links to hands-on labs. It opens when the narration reaches that stop, or when you click it. |

Every path marks where **Training** ends and **Inference** begins: a **Training → Weights freeze (`θ*`) → Inference** divider, a phase badge, and a `θ*` marker on the progress track. The training token stays in the weights, while a fresh prompt token runs through the frozen model.

**Controls.** A quiet top bar has **Pause** (`Space`) and **Mute** (`m`), and you move between stops with the arrow keys (`←` and `→`), a click on the progress track, or scrolling. Add `?rm=1` to the address, or turn on reduced motion in your operating system, to remove animation.

**Themes.** The **Theme** button in the top bar changes the look of the three paths: **Original** (the default, with paper and chapter colors), **Studio** (dark background, luminous 3D) or **Schematic** (fine ink lines on ivory paper). **Make default** saves your choice in this browser, and to link someone to one look you add `?theme=studio` or `?theme=schematic` to the address. The labs, guide, Observatory and other separate pages keep their own look.

**Technical reading (Deep only).** Deep's spoken pass is plain language, so a **Technical** switch in the top bar, off by default, adds a second pass over the 16 steps that have an equation. The text is taken word for word from the Math, specs & lab drawers, with letters and numbers spelled out. This pass has no recording yet, so it is shown as captions timed at 150 words a minute, and it adds about five and a half minutes. The browser remembers your choice, and the design is in [`docs/deep-technical-track.md`](docs/deep-technical-track.md).

### Appendix

Everything that goes deeper than the three paths lives in the Appendix drawer:

| Page | What it is |
|---|---|
| [`labs/index.html`](labs/index.html) | **Interactive Labs.** All 23 labs and concept checks, grouped by the five stages of a model's life. Links such as `labs/index.html#<lab>` open one lab directly. |
| [`everyday/index.html`](everyday/index.html) | **Plain-Language Guide.** Five short, jargon-free sections that follow " Paris", each with a small demo and a 3D scene, plus a narrated **Play** tour (6 clips, ~2.5 min). |
| [`shared/obs-core.html`](shared/obs-core.html) | **3D Observatory.** A cutaway of 31 parts of the model that you can orbit and inspect. [`?mode=flythrough`](shared/obs-core.html?mode=flythrough) starts a guided camera tour. |
| [`scenes/index.html`](scenes/index.html) | **Scenes the paths skip.** Plays the 3D scenes that are built into the engines but that no path or page shows. The list is [`shared/scene-catalog.js`](shared/scene-catalog.js), and `tools/scene-catalog.test.cjs` fails if a scene is neither played nor listed. |
| [`sources/index.html`](sources/index.html) | **Sources & Glossary.** Which facts are documented (Anthropic API, DeepSeek-V4-Pro) and which are illustrative teaching models, with every primary citation and a filterable glossary. |

### Tokens and narration

- **Swapping the token.** The two tracked tokens, " sat" and " Paris", are set through `window.OneTokenSpec` in [`shared/token-spec.js`](shared/token-spec.js). You swap in any other token string, ID, sentence or palette once, and the diagrams, progress track and 3D labels all update together.
- **Narration.** All 107 clips live in [`shared/narration/`](shared/narration/): scripts and caption timing in `scripts/`, compiled offline-safe manifests in `manifests/` (rebuild with `node tools/build-narration-manifests.mjs`), and the 107 pinned MP3 clips in `audio/`. Each path is recorded in one voice.

You need a modern browser with WebGL for the 3D scenes.

## Open it online

Go to <https://tafreeman.github.io/one-token-explainers/>. The site is hosted on GitHub Pages, and every page has its own address, for example `.../labs/` for the labs.

## Run it on your computer

Run a local copy if you want to read offline or change the pages. Get the files first:

```bash
git clone https://github.com/tafreeman/one-token-explainers.git
cd one-token-explainers
```

Then pick one of these three options. The first needs no server, and only the second runs the narration studio.

**1. Open the files directly.** Double-click `index.html`, or the `index.html` in any folder. Pages work from disk as long as the sibling folders stay in place, because they load shared files from them.

**2. Use the Node.js server (recommended).** This option needs [Node.js](https://nodejs.org/), and version 24 is the one to use because the CI workflow runs it. The oldest version that every pinned package accepts is 22.13.

On Windows:

- **File Explorer:** double-click `start.cmd`.
- **PowerShell:** run `./start.ps1`. Its options are `-Port 8080`, `-Pull` (runs `git pull --ff-only` first) and `-NoBrowser`.
- **VS Code:** open Run and Debug, then choose **Run app** (F5), or **Run app (pull latest)** to pull first.

The Windows launchers stop anything already listening on the port (3000 by default) and any other copy of this repo's `server.js`, so check what else is using that port first. They then run `npm ci` when dependencies are missing or out of date, start the server on `127.0.0.1`, and open your browser. Press Ctrl+C to stop.

On macOS or Linux:

```bash
npm ci
HOST=127.0.0.1 npm start
```

Then open <http://127.0.0.1:3000/>, or set `PORT` to use another port, for example `PORT=8080`. Keep the `HOST` setting unless you want other machines to reach the server, because without it `server.js` listens on all network interfaces (`0.0.0.0`).

**3. Use any static file server.** For example, with Python:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. Every lesson page works this way, and only the narration studio (below) needs the Node.js server.

### Offline use

Each page loads a bundled copy of Three.js from `shared/vendor/` (r160 for the main pages, r128 for the Observatory), so the 3D views work offline. If that file is missing, [`shared/three-loader.js`](shared/three-loader.js) tries three content delivery networks in order: cdnjs, unpkg, then jsDelivr. Each download is checked with a subresource integrity hash, a fingerprint of the expected file.

Fonts are bundled in `shared/fonts/`, with system fonts as the fallback. The Plain-Language Guide uses system fonts for its text, and the Observatory loads its two typefaces from Google Fonts, or uses system fonts when you are offline.

## Check your changes

If you are editing the project, start with [`CONTRIBUTING.md`](CONTRIBUTING.md). These commands let you catch a failure before you push, because CI runs the same steps on every pull request and every push to `main` (see [`.github/workflows/journey-verification.yml`](.github/workflows/journey-verification.yml)). CI also runs `npm run verify:warp` on Windows and the Python tests for the trace extractor, `tools/test_extract_real_traces.py`.
If you are editing the project, these commands let you catch a failure before you push, because CI runs the same steps on every pull request and every push to `main` (see [`.github/workflows/journey-verification.yml`](.github/workflows/journey-verification.yml)). CI also runs `npm run verify:warp` on Windows and the Python tests for the trace extractor, `tools/test_extract_real_traces.py`. Setup, conventions and how to open a pull request are in [`CONTRIBUTING.md`](CONTRIBUTING.md).

```bash
npm ci
npm run lint
npm test
npm run build
npm exec -- playwright install chromium
npm run verify:browser
npm run verify:themes
npm run verify:graphics
```

| Command | What it does |
|---|---|
| `npm run lint` | Runs [ESLint](https://eslint.org/) over every JavaScript file ([`eslint.config.mjs`](eslint.config.mjs)): syntax, undefined names, unused names and shadowed names. Then it checks the syntax of the inline scripts in each page and runs the fact check. |
| `node tools/check-facts.mjs` | The fact check alone. It needs no installed packages. It confirms that model numbers, labels and narration text across the pages match [`shared/model-spec.js`](shared/model-spec.js) and the recorded audio, that the real DeepSeek token IDs are used, that the Everyday guide stays free of jargon, that narration has not drifted from its recording across all 107 clips, and that each path is recorded in one voice. |
| `npm test` | Runs the unit, server, narration, lab and engine tests (`tools/*.test.cjs`) with Node's built-in test runner (`node --test`). |
| `npm run build` | Runs the server syntax, fact, lab, entry-page and theme checks. It does not create a bundle. |
| `npm run verify:browser` | Starts a local server and drives the pages in headless Chromium with [Playwright](https://playwright.dev/), a browser automation tool. It checks the entry page, the three paths, the Appendix pages, redirects, loading from disk with no network, keyboard and focus behavior, and the pause control, on desktop, tablet and phone sizes. It also runs [axe-core](https://github.com/dequelabs/axe-core) accessibility checks and confirms the pages log no console errors. |
| `npm run verify:themes` | Drives the Studio and Schematic themes at phone and desktop sizes: the theme picker, the 3D controls, playback and pause, accessibility, and the fallbacks for missing WebGL, storage or files. Add `-- --settled`, as CI does, to leave out the checks that must catch a frame in motion. |
| `npm run verify:graphics` | Visits all 48 Deep beats in Studio and Schematic at desktop and phone sizes. Checks shared scene and floor colors, complete tower outlines, overflow, console errors, the single pooled viewport, idle rendering and restoration of Original. Use `-- --chrome` for installed Chrome; `JOURNEY_SCREENSHOTS` retains the stage captures. |
| `npm run verify:warp` | Windows only. Renders the 3D scenes with Microsoft WARP (software rendering, no graphics card) and checks draw calls, idle frames and frame time. The default frame-time budget is 160 ms; CI sets `WARP_P95_BUDGET_MS=150`. |

The browser check has two useful options:

- To run part of it, use `npm run verify:browser -- --only=paths,layout`. The section names are `paths`, `steps`, `layout`, `legacy`, `observatory`, `scenes`, `offline`, `everyday` and `labs`; `simple` runs them all. They are listed in `BROWSER_CHECKS` in [`tools/verify-browser.cjs`](tools/verify-browser.cjs).
- To keep the layout screenshots, set `JOURNEY_SCREENSHOTS` to a folder path.

The browser check is not a full accessibility audit, and it runs in desktop Chromium with phone-sized windows, not on real phones.

### Narration lock

The fact check ties each narration clip's spoken text and voice to its MP3 file through [`tools/narration-lock.json`](tools/narration-lock.json). If you edit a script or caption without re-recording the clip, the check fails. After you re-record a clip, run `node tools/narration-lock.mjs --write` to pin the new file. A path may not mix voices, so re-record a whole path in one voice, or a single clip in that path's voice.

## Narration studio (for maintainers)

The recorded voices come from text-to-speech (TTS) services, and the repo includes tools to make new recordings. Run `npm ci` before you use any of them:

- **Studio page:** [`audio-studio/`](audio-studio/) lets you audition voices and record clips. It calls the `/api/tts` routes in `server.js`, so it only works with the Node.js server, not on GitHub Pages or a static server, and its record and audition buttons stay disabled without an API key.
- **Batch tool:** `node tools/generate-narration.mjs --track=all --dry-run` previews the planned clips without calling any API, and removing `--dry-run` records them. `--provider=elevenlabs --model=<id> --voice=<voice id>` picks the ElevenLabs model and voice, and `--clip=<id>` records a single clip. Without `--model` and `--voice`, ElevenLabs runs use an older model and the voices in `VOICE_PROFILES` ([`lib/gemini-tts.mjs`](lib/gemini-tts.mjs)), which are not the recorded ones, so pass both when you re-record a single clip (see [Credits](#credits) for the voice IDs). Other options are listed at the top of [`tools/generate-narration.mjs`](tools/generate-narration.mjs).
- **Importer:** `node tools/import-narration.mjs --dir=<folder> --track=<track> --provider=elevenlabs --voice=<voice id>` takes recordings made elsewhere (named `<track>-<clip id>.mp3`), then levels them to the same loudness, re-times the captions and updates the lock.
- **API keys:** copy `.env.example` to `.env` and add `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, or both.
- **Audio tools:** recording uses `ffmpeg` and `ffprobe`, which must be on your `PATH`.
- **Access:** the TTS routes answer only requests from the same machine. To let other hosts read the status and plan, for example in a hosted dev environment, set `TTS_ALLOW_REMOTE=1` in the server's environment. Recording and committing clips still work only from the same machine, and the setting is not read from `.env`.

These routes spend API credit and overwrite narration files.

## Old addresses

Earlier paths still work, because each one forwards to the page listed below. Old links to a stop, stage or step open at that place where it still exists, and old lesson links with `?lab=` or `#concept=` open the matching lab.

| Old path | Now |
|---|---|
| `simple/`, `one-tokens-journey/` | `index.html` |
| `journey-story/`, `journey-tour/`, `one-tokens-journey/one-token-journey-3d.html` | `index.html#story` |
| `one-token/`, `end-to-end-swiss/`, `end-to-end-beamline/`, `one-token-end-to-end/` | `index.html#deep` |
| `one-tokens-journey/tour-v4.html`, `journey-tour/?mode=flythrough` | `shared/obs-core.html?mode=flythrough` |
| `one-tokens-journey/obs-core.html` | `shared/obs-core.html` |

Keep these folders as redirect stubs only.

## Limitations

- These pages show teaching models, not live systems. Labs such as the BPE vocabulary, router history and roofline use teaching examples, and the pages say which parts are measured and which are illustrative.
- Facts can go out of date. Model details were checked against sources in November and December 2026, so if a page disagrees with current official docs, trust the docs.
- Some captions differ from the recorded voice. Where a fact was corrected after recording, the caption shows the correction but the audio may keep its original wording.
- The Technical reading has no audio yet, so it is captions only.
- The pages have not been tested on real devices yet, so touch on real phones and real screen readers are unchecked. The plan is in [`docs/real-device-verification-2026-11-27.md`](docs/real-device-verification-2026-11-27.md).
- The browser check needs Chromium, so `npm run verify:browser` cannot run without Playwright's Chromium download.

## Project status

The project is active, and the package version is 2.0.0 (`package.json`). Changes land through pull requests, as [`CONTRIBUTING.md`](CONTRIBUTING.md) describes, and the `browser` and `warp` jobs of the CI workflow above and the CodeQL analysis must pass before a merge.

## More documentation

- [`CONTRIBUTING.md`](CONTRIBUTING.md): how to set up a local copy, run the checks, and propose a change.
- [`shared/README.md`](shared/README.md): what each shared file does, the 3D Observatory's link options, and test results from the earlier journey pages.
- [`docs/deep-technical-track.md`](docs/deep-technical-track.md): the Technical reading for Deep.
- [`docs/content-and-math-review-2026-11-23.md`](docs/content-and-math-review-2026-11-23.md): content and math corrections to the lessons.
- [`docs/training-review-2026-11-29.md`](docs/training-review-2026-11-29.md): accuracy review of the training material.
- [`docs/reader-storyboard.md`](docs/reader-storyboard.md): what each of the 43 explanation steps showed and said in an earlier build (archived).
- [`docs/real-device-verification-2026-11-27.md`](docs/real-device-verification-2026-11-27.md): the test plan for real phones and screen readers, which has not been run yet and whose page list predates the current addresses.
- [`docs/audit-remediation-plan-2026-11-22.md`](docs/audit-remediation-plan-2026-11-22.md): audit findings and the fix plan (historical record).
- [`DESIGN.md`](DESIGN.md) and [`PRODUCT.md`](PRODUCT.md): design and product notes.
- `_audit/`: working notes and measurement scripts from past sessions, which are historical and may not match the current pages.

## Credits

- **Narration:** [ElevenLabs](https://elevenlabs.io/) `eleven_v4`. Quick, Story and Deep use the voice Alice (`Xb7hH8MSUJpSbSDYk0k2`), and the Plain-Language Guide uses voice `HUhzc6T3O7ac6SwrrqL2`. Google Gemini TTS (`gemini-3.8-flash-tts`) is supported for new recordings.
- **3D:** [Three.js](https://threejs.org/), bundled as r160 (main pages) and r128 (Observatory). The Three.js MIT license is in [`shared/vendor/THREE-LICENSE.txt`](shared/vendor/THREE-LICENSE.txt).
- **Fonts:** Martian Mono and Roboto Flex, bundled as WOFF2 in `shared/fonts/` under the SIL Open Font License (the license text is in the same folder). The Observatory loads Google Sans Flex and Google Sans Code from Google Fonts.

## Fact sources

The lessons cite primary sources, including:

- The DeepSeek-V4 paper, [arXiv 2606.19348](https://arxiv.org/abs/2606.19348), and the [DeepSeek-V4-Pro model card and config](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro) on Hugging Face.
- [Anthropic's Claude API docs](https://platform.claude.com/docs).

The full list, with what each source supports, is in [`sources/index.html`](sources/index.html).

## License

Source code is under the [MIT license](LICENSE), and narration audio, text and diagrams are under [CC BY 4.0](LICENSE-CONTENT.md). Third-party libraries and fonts keep their own licenses.
