# Contributing

One Token Explainers is a set of static lesson pages. There is no bundler: HTML, CSS and JavaScript in the repository are what the browser loads. Changes land through pull requests against `main`.

Read the [README](README.md) first. It covers the three paths, how to run the site, the check commands, and the narration studio. Shared files are listed in [`shared/README.md`](shared/README.md). Design and product notes are in [`DESIGN.md`](DESIGN.md) and [`PRODUCT.md`](PRODUCT.md).

## Set up

1. Clone the repository and install dependencies. Use Node.js 24, the version CI runs. The oldest version every pinned package accepts is 22.13.
Thank you for helping with One Token Explainers. This file covers how to set up a local copy, run the checks, and propose a change. The [README](README.md) describes the pages themselves. Report a suspected vulnerability privately, as [SECURITY.md](SECURITY.md) describes, and do not open a public issue for it.

## Before you change anything

The site is a set of static pages. There is no compile or bundle step: the HTML, CSS and JavaScript files are served as they are, including on GitHub Pages. Keep sibling folders in place so each page can load shared files from `shared/`.

Read these when they apply to your change:

- [README.md](README.md) for how to run the site and the full list of checks.
- [shared/README.md](shared/README.md) for the files that more than one page uses.
- [DESIGN.md](DESIGN.md) and [PRODUCT.md](PRODUCT.md) for the design and product constraints.
- [sources/index.html](sources/index.html) for which facts are documented and which drawings are illustrative.

Model numbers live in [`shared/model-spec.js`](shared/model-spec.js). The two tracked tokens live in [`shared/token-spec.js`](shared/token-spec.js). If you change a model number, update the spec and keep the pages in agreement; the fact check compares them.

Some files are generated. Rebuild them with the listed tool rather than editing them by hand:

- `shared/narration/manifests/` from `node tools/build-narration-manifests.mjs`
- `shared/narration/tech-deep.js` from `node tools/build-deep-tech.mjs`
- `shared/real-traces.js` from `python tools/extract-real-traces.py` (the full command is in [`shared/README.md`](shared/README.md))
- `shared/bpe-merges.js` from `python -P tools/extract-deepseek-merges.py` (again, see [`shared/README.md`](shared/README.md))

Keep the old-address folders (`simple/`, `one-token/`, and the others listed under [Old addresses](README.md#old-addresses)) as redirect stubs.

The Plain-Language Guide (`everyday/`) stays free of jargon and equations. The fact check fails if a listed term or a formula appears there.

## Set up

You need [Node.js](https://nodejs.org/). CI uses version 24. The oldest version that every pinned package accepts is 22.13.

```bash
git clone https://github.com/tafreeman/one-token-explainers.git
cd one-token-explainers
npm ci
```

2. Serve the pages. The Node.js server is the option that also runs the narration studio:
To serve the pages locally:

```bash
HOST=127.0.0.1 npm start
```

Then open <http://127.0.0.1:3000/>. Windows launchers, opening files from disk, and a static server are described in the README under [Run it on your computer](README.md#run-it-on-your-computer).

The narration studio is optional. It needs the Node.js server, API keys copied from [`.env.example`](.env.example) into a local `.env`, and `ffmpeg` and `ffprobe` on your `PATH`. Do not commit `.env`.

## Check your change

CI runs these steps on every pull request. Run them locally before you push:

```bash
npm ci
npm run lint
npm test
npm run build
```

`npm run lint` runs [ESLint](https://eslint.org/) over every JavaScript file, checks the syntax of inline scripts in the HTML pages, and runs the fact check (`node tools/check-facts.mjs`, which needs no installed packages). `npm test` runs the Node tests in `tools/*.test.cjs`. `npm run build` does not create a bundle; it runs the server syntax, fact, lab, entry-page and theme checks.

For page, layout, theme or 3D changes, also run the browser checks. They need Playwright's Chromium:

```bash
npm exec -- playwright install chromium
npm run verify:browser
npm run verify:themes
npm run verify:graphics
```

On Windows, CI also runs `npm run verify:warp`. The README section [Check your changes](README.md#check-your-changes) lists what each command covers and the useful options, including `--only=` for part of the browser check and `--settled` for the theme check.

If you change narration text, the fact check fails until the matching clip is re-recorded and pinned with `node tools/narration-lock.mjs --write`. A path may not mix voices, so re-record a whole path in one voice, or a single clip in that path's voice.

If you change `tools/extract-real-traces.py`, CI runs `python tools/test_extract_real_traces.py`. That job uses Python 3.12 and installs the CPU build of torch 2.9.1 and transformers 4.57.6.

If you change a workflow under `.github/workflows/`, CI runs actionlint and zizmor. Until 2027-01-11 those findings warn; from that date they fail the job.

## Propose a change

1. Branch from `main`.
2. Make the change.
3. Run the checks above.
4. Open a pull request against `main`.

Recent commit subjects use a short prefix such as `docs:`, `fix:`, `test:` or `ci:`, then a plain description of the change. Match that style.

In the pull request, say what changed, why, and which checks you ran. If you could not run a browser check locally, say so; CI will run it.

The `browser` and `warp` jobs of [`.github/workflows/journey-verification.yml`](.github/workflows/journey-verification.yml), and the CodeQL analysis, must pass before a merge. CI also runs the `visuals` and `traces` jobs on every pull request. Resolve review threads before merge.

## License

By contributing, you agree that source code is under the [MIT license](LICENSE), and that narration audio, written text and diagrams are under [CC BY 4.0](LICENSE-CONTENT.md).
