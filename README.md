# One Token Explainers

Guided 2D and 3D explainers that follow one token through a large language model: how the model is built during training, how its weights freeze (`θ*`), and what happens between your prompt and the streamed reply. Standalone HTML pages with Three.js and offline-safe UMD manifests — no build step required.

**Live site:** <https://tafreeman.github.io/one-token-explainers/>

## How it works

The root page ([`index.html`](index.html)) opens on a calm single entry with **three narrated paths** and an **Appendix** drawer:

| Path | Token (DeepSeek-V4 ID) | Length | Visuals & depth |
|---|---|---|---|
| **Quick** (`#quick`) | `" sat"` (`3825`) | ~3 min · 20 forward-only beats | Flat 2D animated diagrams (`shared/journey-drawings.js`), one clear arc from raw text to reply. Offers **Continue to Story** or **Jump to Deep** at the finish. |
| **Story** (`#story`) | `" sat"` (`3825`) | ~9 min · 33 stops · 6 chapters | Chapter-colored 2D diagrams paired with pooled 3D `Diagram` stages (`shared/spine-stage-pool.js`) on Chapters 4–6, with mobile `3D` / `2D` flip. Offers **Continue to Deep** at the finish. |
| **Deep** (`#deep`) | `" Paris"` (`11111`) | ~12 min · 48 beats · 12 stages | Synchronized 3D `Diagram` and `Spatial` assemblies (`shared/engine/`), plus collapsed-by-default **Math, specs & lab** disclosures (`shared/engine/deep-details.js`) containing equations with interactive symbol tooltips, sourced `<dl>` specs, and links to hands-on labs. |

Every path separates **Training** from **Inference** with an explicit **Training → Weights freeze (`θ*`) → Inference** divider, a dynamic phase badge, and a baked `θ*` weight marker on the track so the training token stays in the weights while a fresh inference prompt token runs against the frozen model.

Path controls stay focused: a quiet top bar with **Pause** (`Space`) and **Mute** (`m`), arrow keys (`←` / `→`) or track clicks to seek, and full reduced-motion support (`?rm=1` or OS preference).

### Appendix surfaces

Everything that deepens a mechanism lives in the Appendix rather than crowding the main lesson:

| Path | Title | What it is |
|---|---|---|
| [`labs/index.html`](labs/index.html) | **Interactive Labs** | All 23 hands-on probes (11 `MicroLabs`, 5 `LearningPanels`, handover lab, 2 `JourneyMath` calculators, and 4 Concept Checks) organized across 5 lifecycle phases, with `#<lab>` and `#concept=<slug>` deep-links plus Observatory and Deep cross-links. |
| [`everyday/index.html`](everyday/index.html) | **Plain-Language Guide** | Five jargon-free, equation-free beats following `" Paris"` with small demos, a 3D stage, and narrated Play tour (6 clips, ~2.5 min). |
| [`shared/obs-core.html`](shared/obs-core.html) | **3D Observatory** | Standalone 31-assembly architectural cutaway scene (also opens in automated camera tour mode via [`shared/obs-core.html?mode=flythrough`](shared/obs-core.html?mode=flythrough)). |
| [`sources/index.html`](sources/index.html) | **Sources & Glossary** | Provenance ledger separating documented Anthropic API / DeepSeek-V4-Pro facts from illustrative teaching models, all 18 primary citations, and a live-filtered 26-term glossary. |

### Design-system tokens (`shared/token-spec.js`)

Tracked tokens (`" sat"` and `" Paris"`) are parameterized via `window.OneTokenSpec`, allowing any arbitrary token string, ID, sentence, and styling palette to be swapped consistently across 2D diagrams, progress tracks, and 3D callouts without corrupting callout labels.

### Unified narration & Voice Studio

All 107 narration clips live under [`shared/narration/`](shared/narration/):

- `shared/narration/scripts/{quick,story,deep,everyday}.json` — canonical scripts and timing cues.
- `shared/narration/manifests/{quick,story,deep,everyday}.js` — compiled offline-safe UMD JS modules (`node tools/build-narration-manifests.mjs`) that work over HTTP, `file://`, and Node with zero `fetch()` calls.
- `shared/narration/audio/{quick,story,deep,everyday}/` — 107 pinned MP3 clips tracked in `tools/narration-lock.json`.
- `audio-studio/index.html` (served at `/audio-studio/` via `npm run dev`) — audition existing narration tracks and pre-rendered Gemini voice samples side by side, and re-record clips atomically once `GEMINI_API_KEY` or `ELEVENLABS_API_KEY` is configured in `.env`.

### Legacy URLs

Earlier paths remain as single-hop `file://`-safe redirect stubs forwarding query strings and hashes cleanly:

| Old path | Redirects to |
|---|---|
| `simple/` | `index.html` |
| `journey-story/`, `one-tokens-journey/`, `one-tokens-journey/one-token-journey-3d.html` | `index.html#story` |
| `one-token/`, `end-to-end-swiss/`, `end-to-end-beamline/`, `one-token-end-to-end/` | `index.html#deep` |
| `journey-tour/`, `one-tokens-journey/tour-v4.html` | `shared/obs-core.html?mode=flythrough` |
| `one-tokens-journey/obs-core.html` | `shared/obs-core.html` |

## Run locally

Local copies of these pages open directly from disk (`file://`) with their sibling folders in place. To serve all pages (including `/audio-studio/`) over HTTP:

- **VS Code:** Run and Debug → **Run app** (F5). **Run app (pull latest)** runs `git pull --ff-only` first.
- **Explorer:** double-click `start.cmd`.
- **Terminal:** `./start.ps1` (`-Pull`, `-Port 8080`, `-NoBrowser`) or `npm run dev`.

Without Node, `python -m http.server 8000` serves the static pages at <http://localhost:8000/>.

Every page loads its bundled Three.js build (`shared/vendor/three-r160.min.js` for the main engine; `shared/vendor/three-r128.min.js` for the Observatory) first, with SRI-pinned CDN mirrors (`shared/three-loader.js`) as fallback and system fonts offline.

## Verify

```powershell
npm ci
npm run lint
npm test
npm run build
npm exec -- playwright install chromium
npm run verify:browser
```

- `npm run lint` — syntax-checks every JS/MJS module and inline `<script>` block, and runs `tools/check-facts.mjs` (factual accuracy, real DeepSeek BPE IDs, jargon-free Everyday gate, narration lock drift across all 107 clips).
- `npm test` — runs the Node unit, server, narration, math/micro-lab, layout, and formal-methods engine verification tests (`tools/*.test.cjs`).
- `npm run build` — runs syntax, fact, micro-lab, and root-entry structural checks (does not emit a bundle).
- `npm run verify:browser` — starts a local server and tests the root Entry/Quick/Story/Deep flows, Appendix pages (`labs/`, `sources/`, `everyday/`, `shared/obs-core.html`), single-hop redirects, offline `file://` loading, keyboard/focus/WCAG 2.2.2 Pause controls, automated axe checks, WebGL context recovery, and zero console/PMREM errors across desktop, tablet, and phone viewports.
- `npm run verify:warp` (Windows) — validates Microsoft WARP software rendering budgets (`< 150` draw calls, `0` idle frames, `0` idle RAF, median p95 latency under `WARP_P95_BUDGET_MS`, default `160 ms`, CI `150 ms`).

## Credits & Fact Sources

- **Primary references:** DeepSeek-V4 paper ([arXiv 2606.19348](https://arxiv.org/abs/2606.19348)), [DeepSeek-V4-Pro model card](https://huggingface.co/deepseek-ai/DeepSeek-V4-Pro), and [Anthropic's Claude API docs](https://platform.claude.com/docs). Full bibliography and documented-vs-illustrative provenance notes live in [`sources/index.html`](sources/index.html).
- **3D:** [Three.js](https://threejs.org/) (MIT license in `shared/vendor/THREE-LICENSE.txt`).
- **Fonts:** Self-hosted WOFF2 fonts in `shared/fonts/` with system fallbacks.

## License

Source code is under the [MIT license](LICENSE). Narration audio, text, and diagrams are under [CC BY 4.0](LICENSE-CONTENT.md). Third-party libraries and fonts keep their own licenses.
