# Simplified layout (example)

`simple/index.html` is a working example of the app with one entry, three narrated
paths and an appendix. It reuses the existing narration files and manifests and does
not change any other page. Serve the repo over HTTP (`start.cmd` or `npm run dev`); it
reads the manifests with `fetch`, so it does not run from `file://`.

## Structure

| Screen | What it holds | Controls |
|---|---|---|
| Entry (`#`) | Title, one sentence, the " sat" specimen, three paths, appendix link | The three paths |
| Quick (`#quick`) | Key tour: 24 stops, from `shared/journey-narration/key/manifest.json` | Mute |
| Story (`#story`) | Full Journey: 32 clips plus the release gate, from `shared/journey-narration/manifest.json` | Mute |
| Deep (`#deep`) | 12-stage Reader full track: 45 clips, from `one-token/narration-data.js` | Mute |
| Appendix (`#appendix`) | 7 labs, Observatory, flythrough, Everyday, sources | Links |

Durations and stop counts on the entry screen are computed from the manifests.

## Visuals by path

The figure on every path is a stage with three layers, all driven by the narration clock:
the 2D chapter drawing, a bridge picture over it, and the live 3D view. Depth adds layers.

| Path | What the stage shows |
|---|---|
| Quick | The Journey's six animated chapter drawings and the release-gate drawing. The 3D Diagram covers Training Line stations 1–5. |
| Story | The same drawings. For the model and serving stops (12–29), a live 3D Diagram band opens under the drawing, on the lesson step that `shared/concept-map.js` gives for the stop's components. |
| Deep | 3D only: the Diagram for each of the 43 steps, and the Spatial hall for the opening, the part openings and the close. Those are the Beamline beats these recordings were made for. |

- **Drawings follow the voice.** Each stop animates its slice of the chapter drawing as the
  clip plays. The slice is centred on the Journey's own progress value for that stop
  (`STOPS[i].p`). The 3D pose moves through the step the same way.
- **Transitions.**
  - Entering a chapter plays the Journey's bridge picture with its caption, for example
    "Pretraining is done; post-training teaches it to answer well." The bridge then
    gives way to the drawing.
  - The intro and outro play their bridges for the whole clip.
  - The stage colour shifts between paper, keynote and blueprint as chapters change.
  - The 3D band slides open and closed.
  - In Deep, switching between Diagram and Spatial dips the stage before the new view.
  - The chapter heading fades in, and the token glides along the track.
- **One source for the drawings.** `journey-drawings.js` and `journey-drawings.css` are
  generated from `index.html` by `node tools/build-simple-drawings.mjs`. Rerun it after
  changing the Journey's drawings. The 3D comes from the same engines the Journey and
  Reader use (`shared/spine-stage-pool.js` with `one-token/scene-*.js`).
- `?at=N` opens a path at stop N, for links and screenshots. It is not shown on screen.

## Path behaviour

- Choosing a path starts narration inside the click, so the browser allows audio.
- Narration always runs. Mute silences it, but the path keeps advancing and the
  spoken sentence stays underlined.
- The transcript is the caption: the current stop is in ink and the spoken sentence
  is underlined in the token colour. There is no CC toggle because captions cannot be
  turned off.
- Scrolling is the only way to navigate. Scroll to a stop and the narration jumps there
  and keeps playing.
- The track replaces the chapter rail, step counter, progress bar and step menu. It
  shows the token's position, the training and answering halves, and where the weights
  freeze.
- If a clip fails to load, the path advances on the clip's recorded timing.
- If the browser blocks audio on a direct link, one "Start narration" button appears.

## Moved to the appendix

- The 7 hands-on labs (they open in the Reader)
- 3D: Observatory and the Cinema flythrough
- Everyday ("How AI writes one word"), the plain-language version
- Sources and known limits

## Dropped from the screens

| Removed | Where |
|---|---|
| Views / One Token menu (6 editions + 7 labs) | All pages |
| Plain English / Technical toggle, Basic / Deep toggle | Journey, Reader |
| Play / pause, prev / next stop, −10 s / +10 s, seek bar, speed, CC | Journey transport, Reader narration panel |
| Track picker (full / quick), mini player, play-narration button | Reader |
| Present mode, camera picker (Director / Close / Overhead), Diagram / Spatial switch | Reader |
| Steps panel (43 steps), scrubber, explanation open / close | Reader |
| Go deeper / Back to tour dock, stage-lock Pause | Journey |
| Chapter rail with prev / next | Journey |
| Swiss, Beamline and the 30-stop Guided Tour as navigation entries | All pages; the URLs still work |
| Audio Studio | Authoring tool, not linked |

## Decided

- **Mute is the only control (owner, 2026-12-01).** There is no pause. Scrolling back
  replays a stop, but nothing holds the path still. This does not meet WCAG 2.2.2
  (Pause, Stop, Hide), and PRODUCT.md's "learners can pause" needs updating if this
  ships.

## Open decisions

1. **Deep follows a different token and voice.** The Reader track follows " Paris" in
   the Beamline recordings, not " sat" in Jade's voice. Its first clip still says
   "This is one beamline."
2. **Quick repeats itself.** The key tour plays Training Line stations 1–5 and then
   returns to chapters 1–3, so the token runs to the freeze gate and back. Story drops
   the stations for this reason.
3. **The Journey's "6:25" label is out of date.** The 32 clips total 8:36, or 8:43 with
   the release gate.
4. **The labs stay in the appendix.** The paths take no input, so the inline micro-labs do
   not appear on them.
5. **Shipping this needs a refactor.** The drawings would move out of `index.html` into a
   shared module both pages load, instead of the generated copy here.
