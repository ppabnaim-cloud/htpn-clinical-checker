# Live release check — v11.41, 12 December 2026

**113 of 113 passed, exit code 0**, against `https://htpn-clinical-checker.vercel.app/dfu/`
serving `build 2026-12-12 · v11.41`. Full output in `release-check-live-v11-41.log`.

This is the first live evidence since v11.22. Eighteen builds shipped on local verification
only, because the deployed host is not reachable from the Default cloud environment. The fix
was to move the running session onto the `htpn-clinical-checker` environment, which allows that
host — `switch_environment` with `mode: "network_only"`, which changes the session's network
without replacing the machine. That took seconds, and is the route to use next time rather than
starting a new session.

## What the run found

**One fault in the app, and it was the kind only a live run can produce.**

Since v11.31 the build stamp has lived in the header pill. On this deployment the models take
long enough to load that the pill still read `Preparing…` when the stamp was checked, so the
version was withheld for exactly as long as the app was slow — which is when a tester most
needs to report it. Locally the models load from disk in under a second and the window never
opens. The pill now carries the version from its first paint, and a check asserts the build is
readable *before* the models are given time to load.

**Two faults in the checker, both of which made it misreport what it had tested.**

The target was resolved with Node's built-in `fetch`, which does not read `HTTPS_PROXY`.
Against the live site it threw, the `catch` quietly retargeted the run at this repository's
*other* app at the site root, and the suite then waited twenty seconds for a gate that app does
not have and reported "could not run". It had run — against the wrong application. The target
is now resolved by the browser, by testing what the page *is*; the fallback is announced; and
the assertion is about where the run ended up.

The probe's own 404 was then counted as an application error. The collected errors are reset
once the target is settled, so a run reports what the app did rather than what finding it cost.

## Confirmed on the real page

- `build stamp served: Preparing… · v11.41`, readable before the models finish.
- TensorFlow.js came up on the **webgl** backend. No page errors, no console errors, no failed
  requests, no response ≥ 400.
- All **7 demo samples** completed inference. **Two abstained** — the 0.70 threshold doing what
  the model card says it does. An abstention is not a negative.
- 18 UI states visited with no technical-detail leak into the tester's view.
- The readiness table: one cell per column on every row, every grader on the roster given a
  column, the whole study team fitting inside the card, and a deliberately long name not
  widening it out of the card.
- The healing tab: no scale means no measurement, the four-week benchmark only inside its
  window, nothing saved, nothing exported, no context form.
- The usage card states the figures are this device only; no tile claims to count users.

## The showcase page, also live

**65 of 65 passed**, exit code 0, against `https://htpn-clinical-checker.vercel.app/dfu/showcase.html`.
Log in `release-check-live-v11-41-showcase.log`.

`docs/showcase-check.mjs` now takes a URL. Given one it reads **everything** over HTTP — the
page, the card data parsed out of it, and the bytes of all ten images — because reading the
page from disk while driving a deployed copy checks one artefact and reports on another, which
is the fault the suite exists to catch in the thing it tests.

Getting there needed two fixes, the second of which is the release check's fault repeating
itself:

- Playwright's `request` context does not read `HTTPS_PROXY` either, so every call failed at
  DNS. It takes an explicit `proxy` option.
- The prefix probe — is the page at `/showcase.html` or `/dfu/showcase.html`? — caught *every*
  error and fell back to the root. A transport failure therefore looked like "wrong prefix".
  It now aborts loudly on anything that is not a clean 200 or a 404.

Run it with `NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`, which is what lets that request
context trust the proxy's CA.

One branch is still unproven: the loud abort on an unreachable host has not been exercised,
because doing so means pointing the suite at a host this environment refuses.
