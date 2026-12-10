# Design System — One Token Explainers

## Architectural Thesis: One Calm Entry, Three Narrated Paths & Companion Appendix

The root entry (`index.html`) presents a quiet, content-first landing view on warm archival paper (`#F6F4EF`) with three guided paths (**Quick**, **Story**, **Deep**) and a calm **Appendix** (`labs/`, `everyday/`, `shared/obs-core.html`, `sources/`). There is no multi-edition switcher chrome crowding the reading surface: active paths show only the path title, a dynamic **Training / Weights freeze / Inference** phase pill, **Pause**, and **Mute** in a minimal top bar. Companion Appendix pages share the lightweight `shared/suite-nav.js` header (`One Token | <Page>` + `← Appendix`).

| Surface | World & Polarity | Ground | Signature Accent | Display / UI / Mono |
|---|---|---|---|---|
| **Root Entry & Quick / Story / Deep (`index.html`)** | Warm archival paper + chapter-toned 2D plates + limestone/pewter 3D assemblies | `#F6F4EF` / `#FFFFFF` plates | Vermilion `#FF4A1C` (`#B8320D` ink) training token; Cobalt `#1E4EC8` inference token & attention; Brass `#855D14` cache/serving; Pine `#1C6B4C` tools; Terracotta `#9E3E22` training/mask | Self-hosted Roboto Flex & Martian Mono (`shared/fonts/`) |
| **Interactive Labs (`labs/index.html`) & Sources (`sources/index.html`)** | Warm mineral paper (light) | `#F6F4EF` / `#FFFFFF` cards | Vermilion `#B8320D` / Cobalt `#1E4EC8` / Brass `#855D14` / Pine `#1C6B4C` | Roboto Flex / Martian Mono |
| **Plain-Language Guide (`everyday/index.html`)** | Warm parchment (light) | `#F6F4EF` | Vermilion `#B8320D` + Cobalt `#1E4EC8` | Roboto Flex / Martian Mono |
| **3D Observatory (`shared/obs-core.html`)** | Phase-coded architectural scale model (Warm Stone standalone; Titanium-Graphite / Blueprint skins) | `#eceae3` / `#151921` / `#0F3358` | Satin Brass `#c9a15a`, Teal `#459eb2`, Emerald `#3ba874`, Copper `#c86442` | Google Sans Flex / Google Sans Code (system fallback offline) |

## Shared Contracts

- **Design-system token specification (`shared/token-spec.js`):** Centralizes tracked token definitions (`PRESETS.sat` → `" sat"`, ID `3825`; `PRESETS.paris` → `" Paris"`, ID `11111`; plus `create()`/`resolve()`/`rewriteLabel()`) so any token can be swapped cleanly across 2D diagrams, track pills, and 3D stage callouts without hardcoded string drift.
- **Training → Weights freeze (`θ*`) → Inference visual boundary:** Training stages display the vermilion training token pill; at the model-release boundary a full-width `.phase-shift` equation card shows `training token → Δθ → θ*` freezing into weights while a fresh cobalt-ringed prompt token (`fresh prompt + θ* → next-token logits`) launches inference. On the bottom progress track, the training token remains baked as a `θ*` marker while the active inference token moves forward.
- **Single theme source (`shared/theme-tokens.js`):** Defines shared ground, plate, architectural limestone/pewter/slate hardware ramps, and semantic accent colors once for CSS and WebGL materials in `shared/engine/scene-diagram.js` and `shared/engine/scene-spatial.js`. Pages with `<html data-theme-host="custom">` opt out of automatic root inline-style mutation while still reading `window.OneTokenTheme`.
- **Self-contained 2D drawings (`shared/journey-drawings.{js,css}`):** Pure SVG/DOM diagram renderer for Quick and Story (with an inlined pure MoE routing helper so root `index.html` never loads `micro-labs.js` or `real-traces.js`), scoped `.sv` font tokens, `ensureDefs()`, and `setReducedMotion()`.
- **Pooled single-WebGL stage host (`shared/spine-stage-pool.{js,css}` + `shared/engine/`):** Shares one `WebGLRenderer` (`Three r160`) across Story Chapters 4–6 (`Diagram`) and Deep (`Diagram` + `Spatial`) with SVG fallbacks, zero idle RAF frames when settled/paused/hidden, mobile single-layer staging (`3D` / `2D` toggle on Story), and token-aware callouts.
- **Progressive Deep disclosure (`shared/engine/deep-details.js`):** Deep renders clean stage/step prose by default and keeps `<pre class="eq">` augmented-math formulas (with interactive symbol tooltips), sourced `<dl class="spec">` tables, and lab links inside native collapsed `<details class="deep-more">` drawers.
- **Offline-safe narration (`shared/narration/manifests/*.js`):** Compiled UMD manifests attach directly to `window.OneTokenNarration` so audio cues and transcripts load identically over HTTP and `file://` without `fetch()`.
- **Everyday headline exception:** `everyday/everyday.css:9` sets `h1`, `h2`, `blockquote` and `.question` in Georgia (weight 500), not Roboto Flex, and the `h1`'s italic words ("One Word") are an `<em>` in `everyday/index.html`. This is deliberate and stays: the owner chose to keep it on 2026-12-08, so do not fix it as drift toward the Surface table above.
- **Epistemic hygiene:** Documented Anthropic API / DeepSeek-V4-Pro facts and illustrative teaching models are clearly separated across Deep footnotes (`*`), `labs/index.html`, `sources/index.html`, and `shared/obs-core.html`.

## Spatial Production Contract

- **Authored assemblies (`shared/engine/spatial-models.js`, `spatial-materials.js`):** Procedural factories provide the cutting gate, embedding library, 61 chamfered plates with four residual conduits, 384-expert switchyard (top-6 routed), brass KV drawers, probability dial, emissive screen, Pine tool bench, detokenizer, and clear-coated tracked token.
- **Light, quality, and reconstruction (`shared/engine/scene-diagram.js`, `scene-spatial.js`):** Cached procedural PMREM studio, ACES tone mapping for Spatial, `NoToneMapping` for crisp white Diagram plates, high/medium/low quality tiers, exact canonical pose reconstruction after forward/reverse seeks, direct snaps under reduced motion, and zero idle RAF frames.
- **Software rendering budget:** `< 150` draw calls per view, `≤ 320k` triangles, `0` idle rendered frames, and median p95 frame latency within the WARP budget (`160 ms` local / `150 ms` CI).
