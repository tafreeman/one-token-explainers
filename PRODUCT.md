# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Learners range from newcomers discovering how LLMs work to technical readers who
want to inspect individual equations, hardware specs, and interactive mechanisms.
Support multiple depths of understanding without forcing newcomers through dense
engineering controls or hiding primary sources from technical readers.

Guided teaching and self-paced presentation are the main intended outcomes. A
learner or presenter can start with a short narrated overview, step into a fuller
chaptered story, or inspect the 12-stage technical breakdown and standalone labs
from the same calm interface.

## Product Purpose

One Token Explainers helps people understand how a large language model is built
and what happens between a prompt and a reply. It follows one tracked token
through data curation, tokenization, pretraining, post-training, weight release
(`θ*`), inference, serving, streaming, and the tool loop.

Success means a learner can explain the major stages, distinguish training
(which updates weights and freezes into `θ*`) from inference (which runs a fresh
prompt against those frozen weights), and separate a public API contract from a
documented model mechanism or an illustrative teaching example.

The root entry (`index.html`) presents one uncluttered landing screen with
**three narrated paths** and an **Appendix**:

- **Quick (`#quick`):** ~3-minute, 20-beat strictly forward-only narrated
  overview following `" sat"` (`ID 3825`) with flat 2D diagrams, leading naturally
  into Story or Deep at the end.
- **Story (`#story`):** ~8-minute, 33-stop chaptered walkthrough following
  `" sat"` (`ID 3825`) with 2D chapter diagrams and pooled 3D `Diagram` stages on
  Chapters 4–6 (with a `3D` / `2D` flip on phone viewports), leading into Deep
  at the end.
- **Deep (`#deep`):** ~11-minute, 48-beat, 12-stage technical walkthrough
  following `" Paris"` (`ID 11111`) with 3D `Diagram`, `Spatial` and `Studio`
  scenes and **Math, specs & lab** disclosures that stay closed until the
  narration reaches them (equations with interactive symbol tooltips, sourced
  specs, and lab links).
- **Appendix:** calm companion surfaces — **Interactive Labs** (`labs/index.html`),
  **Plain-Language Guide** (`everyday/index.html`), **3D Observatory**
  (`shared/obs-core.html`, plus `?mode=flythrough` camera tour), **Scenes the
  paths skip** (`scenes/index.html`), and **Sources & Glossary**
  (`sources/index.html`). It also says how to start the local server that the
  narration studio needs.

Every path enforces a clear **Training → Weights freeze (`θ*`) → Inference**
phase boundary so learners never mistake training updates for runtime prompt
processing.

These are learning goals, not measured learning gains.

## Positioning

The organizing device is one token followed through the full model lifecycle,
parameterized via `shared/token-spec.js` so tracked tokens behave like design-
system tokens across 2D drawings, tracks, and 3D callouts. Bring broad overview
and deep inspection into one coherent home without crowding the reading surface
with edition pickers or nested chrome.

Do not describe the product as the only, best, or most rigorous explainer without
current, comparable evidence.

## Operating Context

The product is a public static website with standalone HTML pages and offline-safe
UMD narration manifests (`shared/narration/manifests/*.js`). Learners can use the
hosted site or open local pages directly over `file://` with sibling assets in
place. No build step is required. An optional Express server (`npm run dev`) adds
the local `/audio-studio/` voice audition and re-recording workbench.

Legacy URLs (`simple/`, `one-token/`, `journey-story/`, `journey-tour/`,
`end-to-end-swiss/`, `end-to-end-beamline/`, `one-token-end-to-end/`,
`one-tokens-journey/`) forward via single-hop `file://`-safe redirect stubs that
preserve query parameters and hashes.

## Capabilities and Constraints

- Preserve static hosting and local/offline `file://` use. Bundled Three.js
  builds support offline 3D scenes; SRI-pinned CDN mirrors act as fallback when
  a bundled file is missing.
- No paid API account or model download is required to view or interact with the
  explainers or labs. Labs are local deterministic teaching simulations, not live
  frontier-model execution.
- Keep model-specific internals separate from public API behavior. The lifecycle
  explanation pairs Claude API contracts with representative DeepSeek-V4-Pro
  internals; never imply that Claude's internal architecture is disclosed.
- Mark simplifications, hypothetical parameters, benchmark scopes, and source
  dates explicitly (`sources/index.html` and `*` footnotes in Deep specs).
- Preserve usable written content, keyboard navigation (`Space`, `←`/`→`, `m`),
  WCAG 2.2.2 Pause controls, reduced-motion behavior, and 2D/text fallbacks when
  3D or audio is unavailable.

## Evidence on Hand

- `sources/index.html` and `shared/engine/deep-details.js` document provenance
  and known limits for every primary source and glossary term.
- `shared/narration/scripts/` and `tools/narration-lock.json` pin all 107 audio
  clips to their spoken text and cue timings.
- `tools/check-facts.mjs`, `tools/*.test.cjs` (including formal engine invariant
  verification), `tools/verify-browser.cjs`, and `--warp` validate factual,
  structural, accessibility, and software-rendering contracts.

Automated checks do not measure learner comprehension. User research and
comprehension testing remain open validation work.

## Product Principles

1. Start from one calm entry screen with clear depth choices rather than a matrix
   of competing editions.
2. Separate Training, Weights freeze (`θ*`), and Inference unmistakably in copy,
   visuals, and track state.
3. Keep primary reading unobstructed: put equations, specs, and interactive labs
   in opt-in disclosures (`Math, specs & lab`) and dedicated Appendix surfaces.
4. Preserve the boundary between documented facts and illustrative teaching models.
5. Keep essential understanding accessible through text, keyboard controls,
   captions, and static/2D fallbacks alongside narration and 3D.

## Accessibility & Inclusion

Maintain keyboard navigation, skip links, visible focus rings, WCAG 2.2.2 Pause
and Mute controls, captions, readable text alternatives, reduced-motion support,
and responsive desktop/tablet/mobile layouts.

Automated browser and axe checks cover selected scenarios. Physical device and
screen-reader testing remain manual verification work; do not claim full WCAG
conformance from automated checks alone.
