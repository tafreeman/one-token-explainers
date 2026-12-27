# Security policy

## Supported code

Security fixes go to the default branch (`main`), and older commits have no
guaranteed support window.

## Scope

One Token Explainers is a set of static pages published on GitHub Pages. The
local `server.js` serves those pages for development and adds optional
text-to-speech routes for the audio studio, which call a provider only when
an API key is set in a local `.env`.

In scope: script injection through page content, the local server and its
`/api/tts` routes, secrets handling in `.env`, the Pages build, and the
dependency tree in `package-lock.json`.

## Report a vulnerability

Do not open a public issue for a suspected vulnerability, because anyone can
read it before a fix is ready. Use a private
[GitHub Security Advisory](https://github.com/tafreeman/one-token-explainers/security/advisories/new)
instead. If that path is unavailable, contact the maintainer privately and ask for a
secure reporting channel. Do not send exploit details, credentials, or private
data through a public issue.

Include:

- the affected page, file, or commit;
- minimal reproduction steps or a proof of concept;
- the expected and observed behavior; and
- the impact, and a suggested mitigation if you have one.

The maintainer will confirm receipt, assess severity, coordinate a fix, and
agree on disclosure timing with the reporter. This is a single-maintainer
project with no published response time.
