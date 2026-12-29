# Contributing

One Token Explainers is a set of static lesson pages. There is no bundler: HTML, CSS and JavaScript in the repository are what the browser loads. Changes land through pull requests against `main`.

Read the [README](README.md) first. It covers the three paths, how to run the site, the check commands, and the narration studio. Shared files are listed in [`shared/README.md`](shared/README.md). Design and product notes are in [`DESIGN.md`](DESIGN.md) and [`PRODUCT.md`](PRODUCT.md).

## Set up

1. Clone the repository and install dependencies. Use Node.js 24, the version CI runs. The oldest version every pinned package accepts is 22.13.

```bash
git clone https://github.com/tafreeman/one-token-explainers.git
cd one-token-explainers
npm ci
```

2. Serve the pages. The Node.js server is the option that also runs the narration studio:

```bash
HOST=127.0.0.1 npm start
```

Then open <http://127.0.0.1:3000/>. `PORT` selects another port. Keep `HOST` unless you want other machines to reach the server; without it, `server.js` listens on `0.0.0.0`.

Windows launchers, VS Code tasks, opening files from disk, and a plain static server are described under [Run it on your computer](README.md#run-it-on-your-computer).

API keys for recording narration belong in a local `.env` copied from [`.env.example`](.env.example). Do not commit `.env`. Recording also needs `ffmpeg` and `ffprobe` on your `PATH`. The studio routes spend API credit and overwrite narration files; see [Narration studio](README.md#narration-studio-for-maintainers).

## Check your changes

CI runs the same Node steps on every pull request and every push to `main` ([`.github/workflows/journey-verification.yml`](.github/workflows/journey-verification.yml)). Run them locally before you push:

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
| `npm run lint` | ESLint over every JavaScript file, then a syntax check of inline page scripts, then the fact check. |
| `npm test` | Unit, server, narration, lab and engine tests (`tools/*.test.cjs`) with Node's test runner. |
| `npm run build` | Server syntax, fact, lab, entry-page and theme checks. It does not create a bundle. |
| `npm run verify:browser` | Headless Chromium checks of the pages, including axe-core and console errors. |
| `npm run verify:themes` | Studio and Schematic theme checks. CI passes `-- --settled`. |
| `npm run verify:graphics` | Deep-path graphics checks in Studio and Schematic. |

The README section [Check your changes](README.md#check-your-changes) lists options such as `--only=` for the browser check, `JOURNEY_SCREENSHOTS`, and `node tools/check-facts.mjs` on its own.

CI also runs:

- `npm run verify:warp` on Windows, with `WARP_P95_BUDGET_MS=150`.
- `python tools/test_extract_real_traces.py` on Python 3.12, after installing the torch and transformers versions pinned in the workflow. Those tests do not download models.
- CodeQL analysis ([`.github/workflows/codeql.yml`](.github/workflows/codeql.yml)).
- Workflow lint with actionlint and zizmor when a file under `.github/workflows` or `.github/actions` changes ([`.github/workflows/workflow-lint.yml`](.github/workflows/workflow-lint.yml)). Findings warn until 2027-01-11 UTC and fail the job from that date.

The `browser` and `warp` jobs and the CodeQL analysis must pass before a merge.

## Conventions that the checks enforce

- Model numbers live in [`shared/model-spec.js`](shared/model-spec.js). The two tracked tokens live in [`shared/token-spec.js`](shared/token-spec.js). The fact check fails if pages, labels or narration drift from those files or from the recorded audio.
- Narration clips are pinned in [`tools/narration-lock.json`](tools/narration-lock.json). Editing a script or caption without re-recording fails the fact check. After a re-record, run `node tools/narration-lock.mjs --write`. A path must stay in one voice.
- Rebuild offline narration manifests with `node tools/build-narration-manifests.mjs` after script changes. Rebuild the Deep Technical reading with `node tools/build-deep-tech.mjs` when that generated file needs to change.
- [`shared/real-traces.js`](shared/real-traces.js) and [`shared/bpe-merges.js`](shared/bpe-merges.js) are generated. Do not edit them by hand. The extract commands are in [`shared/README.md`](shared/README.md).
- Folders listed under [Old addresses](README.md#old-addresses) stay as redirect stubs.
- `_audit/` holds historical notes and measurement scripts. It is not the current test suite.

## Propose a change

1. Branch from `main`.
2. Keep the change focused. Match the surrounding code and the existing commit style, which uses prefixes such as `docs:`, `fix:`, `feat:`, `test:`, `ci:` and `refactor:`.
3. Run the checks that apply to what you changed.
4. Open a pull request against `main`. Say what changed, why, and which checks you ran.

## Security

Do not open a public issue for a suspected vulnerability. Follow [`SECURITY.md`](SECURITY.md).

## License

By contributing, you agree that source code is under the [MIT license](LICENSE) and that narration audio, written text and diagrams are under [CC BY 4.0](LICENSE-CONTENT.md).
