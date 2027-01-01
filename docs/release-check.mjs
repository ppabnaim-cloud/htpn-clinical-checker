/* Release check for Wound Vision.
 *
 *   node docs/release-check.mjs                                        # local, port 8777
 *   node docs/release-check.mjs https://htpn-clinical-checker.vercel.app
 *   node docs/release-check.mjs <base> --expect v11.3
 *
 *   node docs/release-check.mjs --list                 # the sections and what each covers
 *   node docs/release-check.mjs --only resample        # just one, in seconds not minutes
 *   node docs/release-check.mjs --only healing,remedy  # or several
 *
 * Each section is one browser context and one model load, which is where the minutes go, so
 * --only is for iterating on a behaviour. A deploy gate runs the whole suite: a partial run
 * says so in its summary and should never be read as a pass.
 *
 * Serve locally first if you are checking a working copy:
 *   python3 -m http.server 8777 --directory dfu
 *
 * Exits 0 if everything passes, 1 otherwise, so it can gate a deploy.
 *
 *
 * WHY THIS IS NOT A GREP
 * ──────────────────────
 * The 13 November deployment check asserted that certain retired phrases no longer appear in
 * the app, and did it by searching the served HTML. It reported two of them as still present.
 * They were: in source comments, written deliberately to record what the wording used to be
 * and why it changed. Nothing reached a user. The check was wrong, not the app.
 *
 * That failure mode is structural. A text search over a single-file app cannot tell a string
 * in a comment from a string in a template literal, so it will keep producing false alarms
 * for as long as the file documents its own history — which is a property worth keeping. And
 * a false alarm on a safety check is not harmless: a check that cries wolf gets ignored, and
 * then it is no longer a check.
 *
 * So the authoritative assertion here is made against RENDERED TEXT: the script drives the
 * real app in a real browser, visits the states a clinician can reach, and reads
 * document.body.innerText at each one. A phrase is "present" if a user can see it and
 * "absent" if no visited state shows it.
 *
 *
 * WHAT THE DOM CHECK CANNOT DO, STATED PLAINLY
 * ────────────────────────────────────────────
 * It only proves absence in the states it visits. A phrase reachable only through some
 * combination this script never produces would pass unnoticed. That is a real limit and it
 * cannot be engineered away, only narrowed by visiting more states.
 *
 * So a second, weaker scan runs alongside it over the source with comments stripped. It
 * covers the states the browser pass never reaches. It is heuristic — the comment stripping
 * is regex-based, and a `//` inside a string literal can still confuse it — so it is reported
 * as a WARNING and never fails the run on its own. When the two disagree, the DOM result is
 * the one to believe, and the disagreement is worth reading rather than suppressing.
 */
import { createRequire } from 'node:module'
// Playwright is installed globally in this environment, not in the repository, and ESM
// resolution does not look there. createRequire uses CommonJS resolution, which does.
const { chromium } = createRequire(import.meta.url)('playwright')
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const BASE = (args.find(a => a.startsWith('http')) || 'http://127.0.0.1:8777').replace(/\/$/, '')
/* The suite is one browser per section and a model load per browser, so a full run is minutes,
   not seconds. That is the right default before a deploy and the wrong one while iterating on a
   single behaviour, where the same six minutes get paid for every edit. The sections below can
   therefore be run on their own. The unit is the browser context rather than the comment
   heading, because the context is what costs the time, and because the headings in this file
   collided long ago -- there are two D2s, two D3s and two D4s. */
const GROUPS = [
  ['core',       'build stamp, every reachable state, the text assertions, runtime health'],
  ['caselog',    'the case log with rows in it'],
  ['phone',      'the layout at phone width'],
  ['laterality', 'left and right, and refusing to guess'],
  ['healing',    'healing progress, the demo pair, the date rule, the slot photographs'],
  ['piarm',      'the demo pair on the pressure-injury arm, which must measure nothing'],
  ['oneslot',    'filling one healing slot at a time'],
  ['byhand',     'measuring the wound by hand'],
  ['slotscale',  'setting a scale and measuring on the healing slot itself'],
  ['refer',      'the referral note, and whose findings the Grading screen is showing'],
  ['unfinished', 'work kept after a reload, the wrong patient, no photograph, no internet'],
  ['toodark',    'a photograph too dark to read: the AI stays off and nothing is reported from it'],
  ['patientqr',  'the QR code that starts a patient on their own record'],
  ['resample',   'the pinned resampling: measured area, classification, tissue'],
  ['source',     'the comment-stripped source scan (advisory, never fails the run)'],
]
if (args.includes('--list')) {
  console.log('\n  Sections. Run one or several with --only a,b\n')
  for (const [id, what] of GROUPS) console.log(`    ${id.padEnd(11)} ${what}`)
  console.log('\n  Omitting --only runs all of them, which is what a deploy gate should do.\n')
  process.exit(0)
}
const onlyIx = args.indexOf('--only')
const ONLY = onlyIx >= 0
  ? new Set((args[onlyIx + 1] || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean))
  : null
if (ONLY) {
  /* An unknown name must stop the run. Silently matching nothing would print "0 of 0 checks
     passed" and exit 0, which is a green light for a suite that never ran. */
  const known = new Set(GROUPS.map(([id]) => id))
  const bad = [...ONLY].filter(x => !known.has(x))
  if (bad.length || !ONLY.size) {
    console.error(`\n  unknown section${bad.length === 1 ? '' : 's'}: ${bad.join(', ') || '(none given)'}`)
    console.error(`  known: ${GROUPS.map(([i]) => i).join(', ')}\n`)
    process.exit(2)
  }
}
/* The per-section counts do not add up to the full run's, and that is arithmetic rather than a
   missing check: every run, partial or not, includes the unconditional "is this the app" check,
   so ten sections run separately count it ten times. 243 full = 251 separate - 9 repeats - 1
   check that is deliberately skipped when `healing` has not run to compare against. */
const RAN = []
const want = id => { const yes = !ONLY || ONLY.has(id); if (yes) RAN.push(id); return yes }

const expectIx = args.indexOf('--expect')
const REPO = new URL('..', import.meta.url).pathname

/* The expected build stamp defaults to whatever the working tree says, so a live check
   compares the deployment against the code in hand without anyone typing a version number
   and getting it wrong. */
const localHtml = (() => { try { return readFileSync(`${REPO}/dfu/index.html`, 'utf8') } catch { return '' } })()
/* Read the version from the BUILD constant, and fall back to the footer markup for builds
   before v11.10.

   This regressed once and silently, which is the only way it could have mattered. Until v11.10
   the version was literal text inside the footer span, so a regex over the markup found it.
   v11.10 emptied that span and had JavaScript write BUILD into it at start-up -- a good change
   for the app, because the footer and the case log can no longer disagree, and an invisible
   break for this file, because the markup regex stopped matching. EXPECT became undefined, the
   run printed "(not specified)", and the build-stamp assertion quietly stopped existing. A
   check that cannot fail is worse than no check, and this one had stopped being able to fail
   without anything saying so. Caught by a live run that was given --expect explicitly and
   happened to look at where the default came from. */
const stampOf = html => {
  const b = html.match(/const BUILD = '([^']+)'/)
  if (b) return b[1]
  return ''
}
const EXPECT = expectIx >= 0 ? args[expectIx + 1] : (stampOf(localHtml).match(/v[\d.]+/) || [])[0]
if (expectIx < 0 && !EXPECT) {
  console.error('\n  refusing to run: no --expect given and no version could be read from'
    + ' dfu/index.html.\n  That is how the build-stamp check silently stopped checking once'
    + ' before. Pass --expect vX.Y.\n')
  process.exit(2)
}

/* Phrases a user MUST be able to see somewhere in the app. */
const REQUIRED = [
  'Image-pattern estimate',
  'no IWGDF criterion assessed yet',
  /* The banner used to carry this clause and no longer does: the sentence above the criteria
     table says it, and the table then lists all three. Guarding the claim where it now lives
     rather than where it used to. */
  'The other three are physical findings and are in no',
  'not independent evidence of infection',
  /* The "What is this estimate" table was removed on request. Its label rule survives, in
     full, on the model card under Study team, so that phrase is still guarded — from its new
     home rather than its old one. */
  'slough fraction > 0.10 OR necrosis fraction > 0.15',
  'LIKELY INFECTION',
  'AWAITING YOUR EXAMINATION',
  /* The explainability table (v11.4). Its whole job is to make the app's boundary visible:
     which of the five criteria a photograph can reach, and which are physical findings it
     cannot. A later edit that quietly drops it would leave "2 of 5" meaning nothing again. */
  'This screen can reach two of',
  'Peri-wound erythema beyond 0.5 cm',
  'no detector is trained yet',
  'clinical examination',
  'either is severe',
  /* RETIRED with that table: the ImageNet provenance — that the backbone learned on 1.28
     million general photographs containing no wounds — is no longer anywhere on screen. It
     is still in the model card JSON in this repository. Guarding a phrase the app no longer
     shows would be a red check, not a protection, so it goes; this comment is the record
     that it went deliberately and what was lost with it. */
  /* The caveat itself, which is the part that had to survive the table's removal. It is now
     on the estimate's own always-visible line instead of inside a collapsed disclosure, so
     it is in front of every reader rather than only the curious ones. */
  'not independent evidence of infection'
]

/* Phrases a user must NEVER see. Each one is here because it was shipped and was wrong.
   `likelihood of infection` claimed the score measured infection when its training label was
   a slough/necrosis colour proxy. `0 of 5 criteria seen here` implied five criteria had been
   checked when the screen can reach two. `flagged by the model` headlined a diagnosis on an
   uncalibrated proxy. `no signs of infection` is a clearance this app may never give. */
const FORBIDDEN = [
  'likelihood of infection',
  '0 of 5 criteria seen here',
  'flagged by the model',
  'no signs of infection',
  'The model declined to classify this image',
  /* Shown in the pressure-injury arm when a foot-ulcer head was loaded. True of the
     classifier and read as a clearance for the outline, which is a different model with a
     worse problem here: it was trained on foot ulcers and does not find pressure injuries. */
  'the tissue percentages above are unaffected'
  /* The ruler wording is NOT listed here. The DOM scan only sees the states section A visits,
     and the scale control and the healing screen are not among them, so every such entry
     passed as "not in any visited state" while the phrase sat on screen two tabs away. A
     check that cannot fail is worse than no check. Those phrases are asserted directly, in
     section D, against the elements that carry them. */
]

const log = (...a) => console.log(...a)
const results = []
const check = (name, ok, detail) => { results.push({ name, ok, detail }); return ok }

/* A real image for the stages that need one in the pool. Resolved from this file so the
   check works from any working directory, local or against the deployment. */
const SAMPLE = new URL('../dfu/samples/portrait_phone.jpg', import.meta.url).pathname

const main = async () => {
  const browser = await chromium.launch()
  /* A folder served from this machine has no server functions, so the visitor counter answers as it
     does before a database is connected. On a real site it is left alone. docs/counter-check.mjs
     tests the counter itself. */
  if (/\/\/(127\.0\.0\.1|localhost)/.test(BASE)) {
    const make = browser.newContext.bind(browser)
    browser.newContext = async o => { const c = await make(o)
      await c.route('**/api/count', r => r.fulfill({ json: { ok: false, why: 'setup' } })); return c }
  }
  const page = await browser.newPage({ viewport: { width: 560, height: 1400 } })
  /* APP is resolved below; the seeded-log stage further down opens its own context so the
     main run is never contaminated by a populated log. */

  const pageErrors = [], consoleErrors = [], badResponses = [], failedRequests = []
  /* The stack, not just the message. The first live run failed on "Cannot read properties
     of undefined (reading 'backend')" and the message alone said nothing about where it
     came from or whether it mattered. A check that reports a fault it cannot locate sends
     someone hunting. */
  page.on('pageerror', e => pageErrors.push(
    e.message + (e.stack ? '\n        ' + e.stack.split('\n').slice(0, 6).join('\n        ') : '')))
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
  page.on('requestfailed', r => failedRequests.push(`${r.url()} — ${(r.failure() || {}).errorText}`))
  page.on('response', r => { if (r.status() >= 400) badResponses.push(`${r.status()} ${r.url()}`) })

  /* Every state the browser visits contributes its rendered text here. The union is what the
     REQUIRED and FORBIDDEN lists are tested against. */
  const seenText = []
  /* innerText of a COLLAPSED <details> is the empty string, so a phrase inside one is
     invisible to this scan even though a reader can open it in a click. That is the wrong
     test for REQUIRED, which asks whether a user can see something SOMEWHERE, and it is the
     wrong test for FORBIDDEN too, which must hold wherever the words are. Every details is
     opened before the text is read, and closed again so the run leaves the page as it found
     it. This trap has now cost four separate false readings in this project. */
  const capture = async label => {
    const t = await page.evaluate(`(() => {
      const shut = [...document.querySelectorAll('details:not([open])')]
      shut.forEach(d => d.open = true)
      const text = document.body.innerText
      shut.forEach(d => d.open = false)
      return text
    })()`)
    seenText.push({ label, text: t })
    return t
  }

  /* The app lives at /dfu/ when the repository root is served (and on the deployment), but
     at / when someone serves the dfu directory itself, which is the quicker thing to do
     while developing. Guessing wrong gives a 404 and a dead entry gate twenty seconds later,
     which reads as a broken app rather than a wrong URL. So resolve it once, here. */
  /* Resolved by the BROWSER, not by Node's fetch, and never silently.
     Node's built-in fetch does not read HTTPS_PROXY, so against a live deployment it threw,
     the catch quietly retargeted the run at this repository's OTHER app at the site root, and
     the suite then waited twenty seconds for a gate that app does not have and reported
     "could not run". It had in fact run — against the wrong application. A fallback that
     changes what is being tested has to be loud, and has to be based on what the page IS. */
  const looksRight = async () => page.evaluate(
    `!!document.getElementById('gate') && /Wound Vision/.test(document.title + document.body.innerText)`
  ).catch(() => false)
  let APP = `${BASE}/dfu/`, found = false
  await page.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' }).catch(() => {})
  found = await looksRight()
  if (!found) {
    /* The deployment serves the app under /dfu/; a local `python -m http.server` started
       inside dfu/ serves it at the root. Both are legitimate, so the fallback stays — but it
       is announced, and the assertion below is about where we ENDED UP. */
    APP = `${BASE}/`
    log(`  note: ${BASE}/dfu/ is not Wound Vision here, trying ${APP}`)
    await page.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' }).catch(() => {})
    found = await looksRight()
  }
  /* The probe's own 404 is not the app misbehaving. Collected errors are reset once the
     target is settled, so the run reports what the APP did, not what finding it cost. */
  pageErrors.length = consoleErrors.length = badResponses.length = failedRequests.length = 0

  log(`\nWound Vision release check\n  target : ${APP}\n  expect : ${EXPECT || '(not specified)'}\n`)
  check('the target is the Wound Vision app', found, APP)

  /* Declared out here because `healing` sets it and `oneslot` reads it: the slot-by-slot route
     is only meaningful against the pair button's result. Sections can be run on their own, so
     the reader must cope with it being null. */
  let demo = null

  if (want('core')) {
  // ── load and pass the entry gate ────────────────────────────────────────────────────────
  await page.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  for (const id of ['#ack1', '#ack2']) { const el = await page.$(id); if (el) await page.check(id) }
  await page.waitForSelector('#enter:not([disabled])', { timeout: 20000 })
  await page.click('#enter')
  await capture('gate passed')

  /* v11.42 lands on the Home band, not on Findings. Everything below works the capture and
     analysis flow, which lives in the Findings pane, so go there first — otherwise the suite
     spends thirty seconds trying to click a demo sample inside a hidden pane. */
  /* Step 2c is optional: most photographs are a single visit, and a step nobody can complete
     on one image must not be the thing the strip tells them to do next. Untouched it is dim
     and does not hold the "now" pointer; once a first capture exists it behaves like any
     other step, because a half-made comparison IS something to finish. */
  const j2c = await page.evaluate(`(() => {
    const li = [...document.querySelectorAll('#jstrip li')]
    const h = li.find(x => /Healing progress/.test(x.innerText))
    const now = document.querySelector('#jstrip li.now')
    return h ? { cls: h.className, holdsNow: h.classList.contains('now'),
                 nowIs: now ? now.innerText.replace(/\\n/g, ' ') : '(none)' } : null
  })()`)
  check('the journey has a healing step', !!j2c, JSON.stringify(j2c))
  /* Asserting "it does not hold the now pointer" here is worthless: at this moment no
     photograph is loaded, so step 1 holds it whatever the optional logic does, and the
     assertion passes with the logic deliberately removed. Tested red, found green, replaced.
     What CAN fail is the flag that drives both the dimming and the exclusion: the step
     carries `opt` while untouched and loses it the moment a capture exists. */
  const j2cAfter = await page.evaluate(`(() => {
    saveHealSlots({ a: { image: 'rc.jpg', photo_date: '2026-11-02', area_state: 'measured',
      area_cm2: 6.2, px_per_cm: 41, tissue: { gran: .3, slough: .5, necro: .2 }, found: true } })
    renderAssessJourney()
    const h = [...document.querySelectorAll('#jstrip li')].find(x => /Healing progress/.test(x.innerText))
    const cls = h ? h.className : '(missing)'
    saveHealSlots({}); renderAssessJourney()
    return cls
  })()`)
  check('the healing step is optional until a capture exists',
        !!j2c && /opt/.test(j2c.cls) && !/opt/.test(j2cAfter),
        `untouched "${j2c && j2c.cls}" → after one capture "${j2cAfter}"`)

  check('a first visit lands on the Home band', await page.evaluate(
    `!document.getElementById('tab-home').classList.contains('hidden')`))

  /* Home earns its place on a first visit, when nobody knows what the five screens are. It
     does not earn one more tap before every photograph thereafter, so the browser remembers
     where it was last working. Driven with a real reload each time: going from ?arm=dfu to
     ?arm=dfu#x is a same-document fragment change, the page never reloads, no start-up code
     runs, and a test that does it measures nothing. That cost a wrong diagnosis once. */
  const landings = await (async () => {
    const out = {}
    const seen = async () => page.evaluate(
      `[...document.querySelectorAll('[id^=tab-]')].filter(e=>!e.classList.contains('hidden')).map(e=>e.id).join(',')`)
    const reopen = async (suffix, hash) => {
      await page.goto(`${APP}?arm=dfu&rc=${suffix}${hash || ''}`, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(1500)
      for (const id of ['#ack1', '#ack2']) { const el = await page.$(id); if (el) await page.check(id) }
      const go = await page.$('#enter:not([disabled])'); if (go) await go.click()
      await page.waitForTimeout(1200)
    }
    await page.click('#tabGrading').catch(() => {})
    await page.waitForTimeout(300)
    await reopen('a');            out.remembered = await seen()
    await reopen('b', '#healing'); out.hashWins  = await seen()
    await page.evaluate(`localStorage.setItem('wv_last_tab_v1:dfu','data');localStorage.setItem('wound_vision_study_mode','0')`)
    await reopen('c');            out.gatedLocked = await seen()
    await page.evaluate(`localStorage.removeItem('wv_last_tab_v1:dfu')`)
    await reopen('d');            out.cleared = await seen()
    return out
  })()
  check('the browser returns to the tab it was last working in',
        landings.remembered === 'tab-grading', landings.remembered)
  check('a deep link beats the remembered tab', landings.hashWins === 'tab-healing', landings.hashWins)
  /* A remembered study-team screen must not throw the passcode dialog up the moment the app
     opens; it falls back to Home and lets the reader choose. */
  check('a remembered study screen does not open the passcode on load',
        landings.gatedLocked === 'tab-home', landings.gatedLocked)
  check('with nothing remembered it is Home again', landings.cleared === 'tab-home', landings.cleared)
  /* A restored tab has to be RENDERED, not merely selected. Opening the Dashboard from memory
     ran its renderer before loadUse() existed, the catch swallowed the TDZ error, and the
     pane appeared empty: selected, visible, and blank. Asserting the pane is showing would
     have passed. Assert something the renderer had to produce. */
  await page.evaluate(`localStorage.setItem('wv_last_tab_v1:dfu','data');localStorage.setItem('wound_vision_study_mode','1')`)
  await page.goto(`${APP}?arm=dfu&rc=e`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  for (const id of ['#ack1', '#ack2']) { const el = await page.$(id); if (el) await page.check(id) }
  const g3 = await page.$('#enter:not([disabled])'); if (g3) await g3.click()
  await page.waitForTimeout(1200)
  const restored = await page.evaluate(`({
    pane: [...document.querySelectorAll('[id^=tab-]')].filter(e=>!e.classList.contains('hidden')).map(e=>e.id).join(','),
    rendered: !!document.querySelector('.rmx')
  })`)
  check('a restored Dashboard is actually rendered, not just selected',
        restored.pane === 'tab-data' && restored.rendered, JSON.stringify(restored))
  /* Put study mode back as it was found. Leaving it on turned the two tester-view checks
     further down red, and they were right to go red: the page really was in study mode. */
  await page.evaluate(`localStorage.removeItem('wv_last_tab_v1:dfu');localStorage.setItem('wound_vision_study_mode','0')`)

  /* Back to a known state for everything below. */
  await page.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1500)
  for (const id of ['#ack1', '#ack2']) { const el = await page.$(id); if (el) await page.check(id) }
  const g2 = await page.$('#enter:not([disabled])'); if (g2) await g2.click()
  await page.waitForTimeout(1000)
  await page.click('#tabFindings').catch(() => {})
  await page.waitForTimeout(500)

  // ── A. build stamp ──────────────────────────────────────────────────────────────────────
  /* The footer went in v11.31 and the version moved into the header pill. The requirement did
     not change: a tester has to be able to read which build they are on, or a fault report
     names an unknown app. Only where it is read changed. */
  const liveStamp = await page.evaluate(
    `(document.getElementById('modelPill')||{}).textContent || ''`).then(s => s.trim())
  log(`  build stamp served: ${liveStamp || '(none)'}`)
  if (EXPECT) check(`build stamp is ${EXPECT}`, liveStamp.includes(EXPECT), liveStamp)
  else log('  (no --expect and no local build stamp to compare against — reporting only)')

  /* VISIBLE, not merely written. The check above reads textContent, which a hidden element
     still has. For most of this app's life the stamp carried `study-hide`, so a tester could
     not read the version off the screen while this assertion passed anyway -- and the same
     blind spot is what let the default --expect silently stop working. Assert what a person
     can actually see. */
  const stampSeen = await page.evaluate(`(() => {
    const el = document.getElementById('modelPill')
    if (!el) return 'no element'
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return 'hidden by css'
    if (el.offsetParent === null) return 'not laid out'
    const t = (el.textContent || '').trim()
    if (!t) return 'empty'
    return document.body.innerText.includes(t) ? 'ok' : 'not in rendered text'
  })()`)
  check('build stamp is visible to a tester', stampSeen === 'ok', stampSeen)
  /* Read BEFORE the models are given time to load. The stamp used to appear only once they
     finished, so the one state in which a tester most needs to report a version — a slow or
     broken load — was the one state that withheld it. Local runs never saw this because the
     models load from disk in under a second. */
  check('the build is readable while the models are still loading',
        EXPECT ? liveStamp.includes(EXPECT) : /v\d+\.\d+/.test(liveStamp), liveStamp)
  /* The other half of the same decision: visible, but without the machine jargon. A clinician
     reading "webgl" learns nothing they can act on. */
  check('a tester cannot reach the technical detail',
        await page.evaluate(`(() => { const b = document.getElementById('detailBtn')
          return !b || b.classList.contains('hidden') || getComputedStyle(b).display === 'none' })()`))
  check('a tester is not shown the backend or the load time',
        !/webgl|cpu/.test(liveStamp) && !/\ds\b/.test(liveStamp), liveStamp)

  // ── models must load, or nothing below means anything ───────────────────────────────────
  const loaded = await page.waitForFunction(
    () => typeof segModel !== 'undefined' && segModel, null, { timeout: 180000 }
  ).then(() => true).catch(() => false)
  if (!check('segmentation model loads', loaded)) { await finish(browser); return }

  // ── B. visit the reachable states, collecting rendered text ─────────────────────────────
  /* Which backend actually ran. WebGL and the CPU fallback do not give identical numbers, so
     a figure compared between two runs is only comparable if this matches. */
  const backend = await page.evaluate(
    `(() => { try { return tf.getBackend() } catch (e) { return 'unavailable: ' + e.message } })()`)
  log(`  tf backend: ${backend}`)

  const samples = await page.$$('button.sample[data-dis="dfu"]')
  log(`  samples found: ${samples.length}`)
  check('at least one sample present', samples.length > 0, `${samples.length}`)

  /* Wait for the INFERENCE, not for a stopwatch. The first version slept a flat 13 s after
     each click. Locally that was enough and every sample reported its estimate; over the
     network the first live run showed sample 2 abstaining where the same build scored it 84 %
     on localhost, because the panel was read while the previous state was still on screen.
     A fixed sleep turns a slow network into a false finding, which is the one thing a release
     check must never do. So the token below is captured before the click and the run waits for
     the app's own `lastPred` to be replaced. */
  for (let i = 0; i < samples.length; i++) {
    await page.evaluate('window.__rcPrev = (typeof lastPred === "undefined" ? null : lastPred)')
    await (await page.$$('button.sample[data-dis="dfu"]'))[i].click()
    const settled = await page.waitForFunction(
      `typeof lastPred !== 'undefined' && lastPred && lastPred !== window.__rcPrev
       && typeof lastTissue !== 'undefined' && lastTissue !== null`,
      null, { timeout: 120000 }).then(() => true).catch(() => false)
    if (!check(`sample ${i + 1} finishes inference`, settled, 'timed out after 120 s')) continue
    await page.waitForTimeout(900)            // let the renderers run after the state lands
    const t = await capture(`sample ${i + 1} · default`)
    const est = (t.match(/Image-pattern estimate: \d+ %/) || [])[0]
    log(`    sample ${i + 1}: ${est || 'abstained (confidence below the threshold)'}`)

    // the provenance table only exists when the head did not abstain
    const det = await page.$('#pubResult details.prov')
    if (det) {
      await page.evaluate(`document.querySelector('#pubResult details.prov').open = true`)
      await page.waitForTimeout(250)
      await capture(`sample ${i + 1} · provenance open`)
    }
  }

  /* ── the HTPN healing pair ──────────────────────────────────────────────────────────
     Two real photographs of one wound three weeks apart, shipped as samples H and I.
     They are here as a worked example of a REFUSAL: the outline model cannot measure the
     later one, so the comparison declines it and says why.

     The check that matters is the last of the three. If a future change to the segmenter
     or to the sparse threshold lets that image through, the demo stops refusing and starts
     reporting a ~98 % area reduction on a wound that did not shrink — a false "healed" on
     the one screen whose whole job is to say whether a wound is healing. Nothing else in
     this suite would notice, because every other healing check runs on synthetic slots. */
  /* H and I came off the Findings sample row at Dr Naim's request: they are the healing pair,
     and the Healing tab offers them itself. The files still ship, and the demo still runs on
     them - so this now checks that they are gone from the row AND that losing the row did not
     lose the pair, which is the way a removal like this goes wrong. */
  const healPair = await page.evaluate(`(() => {
    const q = src => !!document.querySelector('button.sample[data-src="samples/' + src + '"]')
    const d = (typeof HEAL_DEMO === 'object' && HEAL_DEMO && HEAL_DEMO.dfu) || []
    return { eitherListed: q('heal_dfu_day0.jpg') || q('heal_dfu_day21.jpg'),
             pair: d.map(x => x.src), scales: d.map(x => x.scale) }
  })()`)
  check('the healing pair is no longer on the findings sample row', !healPair.eitherListed)
  check('the healing demo still knows its pair, earlier first',
        /heal_dfu_day0/.test(healPair.pair[0] || '') && /heal_dfu_day21/.test(healPair.pair[1] || ''),
        JSON.stringify(healPair.pair))
  const bothLoaded = await page.evaluate(`(async () => {
    const ok = async src => { try { const i = new Image(); i.src = src; await i.decode()
                                    return i.naturalWidth > 0 } catch(e){ return false } }
    return (await ok('samples/heal_dfu_day0.jpg')) && (await ok('samples/heal_dfu_day21.jpg')) })()`)
  check('both healing sample files actually load', bothLoaded)

  /* Loaded by URL now rather than by clicking a tile, because the tile is gone. useImage() is
     the same entry point the tile's own handler used, so the inference path is unchanged. */
  await page.evaluate('window.__rcPrev = (typeof lastPred === "undefined" ? null : lastPred)')
  await page.evaluate(`(async () => { const i = new Image(); i.src = 'samples/heal_dfu_day21.jpg'
    await i.decode(); await useImage(i, 'Sample I (healing, 3 weeks on)') })()`)
  {
    const settled = await page.waitForFunction(
      `typeof lastPred !== 'undefined' && lastPred && lastPred !== window.__rcPrev
       && typeof lastTissue !== 'undefined' && lastTissue !== null`,
      null, { timeout: 120000 }).then(() => true).catch(() => false)
    await page.waitForTimeout(900)
    const st = await page.evaluate(`(() => {
      const refused = !lastSeg.found || !!(lastTissue && lastTissue.sparse)
      return { settled: true, found: lastSeg.found, areaFrac: lastSeg.areaFrac,
               sparse: !!(lastTissue && lastTissue.sparse), refused }
    })()`)
    check('the later healing image finishes inference', settled)
    check('the later healing image yields no measurable area, so the comparison refuses it',
          st.refused, `found=${st.found} areaFrac=${(st.areaFrac*100).toFixed(2)}% sparse=${st.sparse}`)
  }

  /* ── necrosis: a chroma ceiling and a per-patient lightness datum ───────────────────────
     The rule was "darker than L* 30", tested before any colour test, so anything dark was
     necrosis before the granulation test could see it. large_ankle_ulcer.jpg, a dark red bed
     on pale skin, read 87.9 % necrosis; its own re-framed copy read 97.6 %, a ten-point gap
     between two croppings of one photograph. On the wound unit's own image the same line was
     scoring the patient's skin: 26.3 %, of which 72 % of the cells sat within two cells of
     the outline's edge.

     Two things changed, and both are guarded here, because nothing else in this suite would
     notice either of them silently reverting. */
  const rule = await page.evaluate(`(() => {
    const C = (a, bb) => Math.hypot(a, bb)
    return {
      darkDesaturated: tissueOf(8, 3, 2),          // black eschar: dark, no colour
      darkSaturated:   tissueOf(22, 26, 14),       // dark red granulation: dark, strongly coloured
      skinVeryDark:    skinLike(15, 14, 16),       // deeply pigmented skin must count as skin
      skinMidTone:     skinLike(45, 18, 22),
      notSkinShadow:   skinLike(15, 1, 1),         // dark and colourless is not skin
      necroC: typeof NECRO_C === 'number' ? NECRO_C : null,
      necroLDefault: typeof NECRO_L === 'number' ? NECRO_L : null
    }
  })()`)
  check('black eschar is still necrosis', rule.darkDesaturated === 'necro', rule.darkDesaturated)
  check('dark red granulation is not necrosis', rule.darkSaturated !== 'necro', rule.darkSaturated)
  check('deeply pigmented skin passes the test for being skin', rule.skinVeryDark === true)
  check('a dark colourless pixel is still not skin', rule.notSkinShadow === false)

  /* The datum, read off two real photographs rather than asserted in the abstract. It must
     move with the patient and it must never loosen: a lighter-skinned patient has to be
     scored exactly as before, or this change would be rewriting FUSeg readings as well. */
  const datum = {}
  for (const f of ['heal_dfu_day0.jpg', 'plantar_granulating_ulcers.jpg',
                   'large_ankle_ulcer.jpg', 'landscape_offcentre.jpg',
                   'necrotic_forefoot_ulcer.jpg']) {
    /* By URL, because heal_dfu_day0.jpg no longer has a tile to click. */
    await page.evaluate('lastSeg = null')
    await page.evaluate(`(async () => { const i = new Image(); i.src = 'samples/${f}'
      await i.decode(); await useImage(i, '${f}') })()`)
    await page.waitForFunction(`typeof lastTissue !== 'undefined' && lastTissue !== null && lastSeg !== null`,
                               null, { timeout: 120000 }).catch(() => {})
    /* The decision card is where this row is printed, and it is revealed by the pass that
       fills it, so wait for the card itself rather than for a guessed number of milliseconds.
       innerText is empty while the card is hidden, so the row is read with textContent. */
    await page.waitForFunction(
      `!document.getElementById('decide').classList.contains('hidden')
       && (document.getElementById('pubResult').textContent || '').length > 0`,
      null, { timeout: 120000 }).catch(() => {})
    datum[f] = await page.evaluate(`({ skinL: lastTissue.skinL, necroL: lastTissue.necroL,
        tight: !!lastTissue.necroTight, necro: lastTissue.frac ? lastTissue.frac.necro : null,
        shown: (document.getElementById('pubResult')||{}).textContent || '' })`)
  }
  const dark = datum['heal_dfu_day0.jpg'], light = datum['plantar_granulating_ulcers.jpg']
  if (dark && light) {
    check('the necrosis datum never loosens past the old constant',
          dark.necroL <= rule.necroLDefault && light.necroL <= rule.necroLDefault,
          `dark=${dark.necroL} light=${light.necroL} default=${rule.necroLDefault}`)
    check('a lighter-skinned patient is scored against the old constant, unchanged',
          light.necroL === rule.necroLDefault, `skinL=${light.skinL} necroL=${light.necroL}`)
    check('a deeply pigmented patient is scored against their own skin',
          dark.necroL < rule.necroLDefault && dark.skinL < light.skinL,
          `dark skinL=${dark.skinL} necroL=${dark.necroL}; light skinL=${light.skinL}`)
    check('the row warns when skin and eschar cannot be told apart by lightness',
          dark.tight && /as dark as eschar/i.test(dark.shown)
            && /cannot separate them/i.test(dark.shown),
          `tight=${dark.tight} rowLen=${dark.shown.length}`)
    check('that warning is absent when the two separate cleanly',
          !light.tight && !/as dark as eschar/i.test(light.shown))
  } else {
    check('the necrosis datum is measurable on both reference photographs', false,
          'one of the two samples is missing')
  }

  /* The rule checks above would all pass with the old reading restored on real photographs,
     so the outcome is guarded too. large_ankle_ulcer.jpg is a dark red granulating bed on
     pale skin: it read 87.9 % necrosis, and landscape_offcentre.jpg, which is the same
     photograph re-framed, read 97.6 %. Two croppings of one wound disagreeing by ten points
     is the clearest evidence that the reading was tracking the framing and not the tissue. */
  const wide = datum['large_ankle_ulcer.jpg'], reframed = datum['landscape_offcentre.jpg']
  const eschar = datum['necrotic_forefoot_ulcer.jpg']
  if (wide && reframed) {
    check('a dark red granulating bed is no longer read as mostly necrotic',
          Math.round(wide.necro * 100) < 20, `${Math.round(wide.necro * 100)} %`)
    check('two framings of one wound give the same necrosis reading',
          Math.abs(wide.necro - reframed.necro) < 0.05,
          `${Math.round(wide.necro * 100)} % vs ${Math.round(reframed.necro * 100)} %`)
  }
  if (eschar) {
    check('genuine eschar is still reported as predominantly necrotic',
          Math.round(eschar.necro * 100) >= 50, `${Math.round(eschar.necro * 100)} %`)
  }

  /* ── what justifies printing the percentage at all ──────────────────────────────────
     The caveat on the estimate line used to say only what the number is NOT. A reader cannot
     weigh a figure from a denial, so it now carries the three things that let someone judge
     it: how many images it learned from, what the label actually was, and how well it agrees
     with that label.

     The figure that matters here is the AUC, because the two arms do not share one — 0.80
     whole-photo against 0.83 wound-crop. It is therefore asserted to EQUAL the active arm's
     own metrics rather than to equal any particular number: a hardcoded 0.86 would pass a
     literal check against the arm it was copied from and be wrong under the other, which is
     exactly how "76 % likelihood of infection" outlived the label it described. */
  {
    const btn = await page.$('button.sample[data-src="samples/sloughy_heel_ulcer.jpg"]')
    if (btn) {
      await page.evaluate('lastSeg = null; lastPred = null')
      await btn.click()
      await page.waitForFunction(
        `lastSeg !== null && typeof lastPred !== 'undefined' && lastPred !== null
         && !document.getElementById('decide').classList.contains('hidden')`,
        null, { timeout: 120000 }).catch(() => {})
      const e = await page.evaluate(`({
        /* The sentence wraps across source lines, so its rendered text carries newlines and
           runs of spaces. Collapse them before matching: the assertion is about the words. */
        shown: (document.getElementById('pubResult').textContent || '').replace(/\\s+/g, ' '),
        armAuc: (active && active.metrics && active.metrics.infection)
                  ? active.metrics.infection.auc : null,
        arm: (active && active.name) || null,
        n: (CARDS[active.name] || {}).train_images || null,
        estCount: infEstimates().length
      })`)
      if (e.estCount > 0) {
        check('the estimate says how many photographs it was trained on',
              e.n !== null && new RegExp(`Trained on ${e.n} photographs`).test(e.shown),
              `n=${e.n}`)
        check('the estimate says its label was a colour rule, not a culture',
              /labelled by a colour rule rather than by culture/.test(e.shown)
                && /slough fraction > 0\.10 OR necrosis fraction > 0\.15/.test(e.shown))
        const printed = (e.shown.match(/agrees with that rule at AUC (\d\.\d\d)/) || [])[1]
        check('the printed AUC is the active arm\u2019s own figure, not a written-in number',
              printed !== undefined && e.armAuc !== null
                && printed === e.armAuc.toFixed(2),
              `${e.arm}: printed ${printed}, card ${e.armAuc === null ? 'none' : e.armAuc.toFixed(2)}`)
        check('the justification still ends on what the number is not',
              /not independent evidence of infection/.test(e.shown))
        check('the old bare caveat is not printed alongside it',
              !/It reads slough and necrosis colour, not infection/.test(e.shown))
      } else {
        check('the reference sample yields an estimate to justify', false, 'the head abstained')
      }
    }
  }

  /* The sentence depends on a file that can fail to arrive. If the card does not load, the
     line must fall back to the short true statement rather than print "Trained on null
     photographs" or an AUC of NaN. That branch is reached here by refusing metrics.json in a
     throwaway context, because a defensive branch nobody exercises is a branch nobody knows
     the state of. */
  {
    const ctxNC = await browser.newContext({ viewport: { width: 760, height: 1400 } })
    const nc = await ctxNC.newPage()
    const ncErrors = []
    nc.on('pageerror', e => ncErrors.push(e.message))
    await nc.route('**/metrics.json', r => r.abort())
    await nc.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
    await nc.evaluate(`['ack1','ack2'].forEach(i=>{const e=document.getElementById(i); if(e&&!e.checked) e.click()})`)
    await nc.click('#enter').catch(() => {})
    await nc.waitForFunction(
      `!/Preparing/.test((document.getElementById('modelPill')||{}).textContent || '')`,
      null, { timeout: 120000 }).catch(() => {})
    await nc.evaluate(`(document.querySelector('[data-tab="findings"]')||{click(){}}).click()`)
    const nb = await nc.$('button.sample[data-src="samples/sloughy_heel_ulcer.jpg"]')
    if (nb) {
      await nc.evaluate('lastSeg = null; lastPred = null')
      await nb.click()
      await nc.waitForFunction(
        `lastSeg !== null && typeof lastPred !== 'undefined' && lastPred !== null
         && !document.getElementById('decide').classList.contains('hidden')`,
        null, { timeout: 120000 }).catch(() => {})
      const nr = await nc.evaluate(`({ cards: Object.keys(CARDS).length,
        est: infEstimates().length,
        txt: (document.getElementById('pubResult').textContent || '').replace(/\\s+/g, ' ') })`)
      check('without its model card the estimate still states the caveat',
            nr.cards === 0 && nr.est > 0
              && /reads slough and necrosis colour, not infection/.test(nr.txt),
            `cards=${nr.cards} est=${nr.est}`)
      check('without its model card the estimate invents no provenance',
            !/Trained on/.test(nr.txt) && !/NaN|undefined/.test(nr.txt))
      check('refusing the model card raises no page error', ncErrors.length === 0,
            ncErrors.join('; '))
    }
    await ctxNC.close()
  }

  /* ── the segmentation model does not cover the pressure-injury arm ──────────────────────
     The outline model is FUSeg: diabetic foot ulcers only. On a pressure injury it returns a
     mask of about the size it always returns, in the wrong place, so an area in centimetres
     would be a confident wrong number. Until this change the app printed one.

     What makes this worth a check of its own is that nothing in the numbers betrays it. The
     masks are not tiny, so the existing segUnsure test cannot see them; they are the ordinary
     size the model always gives. The guard is therefore the wound type, and a check on the
     wound type is the only kind that can hold it. */
  {
    const ctxPi = await browser.newContext({ viewport: { width: 760, height: 1400 } })
    const pi = await ctxPi.newPage()
    const piErrors = []
    pi.on('pageerror', e => piErrors.push(e.message))
    await pi.goto(`${APP}?arm=pi`, { waitUntil: 'domcontentloaded' })
    await pi.evaluate(`['ack1','ack2'].forEach(i=>{const e=document.getElementById(i); if(e&&!e.checked) e.click()})`)
    await pi.click('#enter').catch(() => {})
    await pi.waitForFunction(
      `!/Preparing/.test((document.getElementById('modelPill')||{}).textContent || '')`,
      null, { timeout: 120000 }).catch(() => {})
    /* The CARD, not segArm(): segArm() falls back to 'dfu' when the field is missing, so
       asking it would pass whether or not the card actually carries the fact. */
    check('the segmentation card names the arm it was trained for',
          await pi.evaluate(`(segMetrics||{}).applies_to_arm`) === 'dfu')
    check('the pressure-injury arm knows the outline model does not cover it',
          await pi.evaluate(`segCovers()`) === false)

    await pi.evaluate(`(document.querySelector('[data-tab="findings"]')||{click(){}}).click()`)
    const tiles = await pi.evaluate(
      `Array.from(document.querySelectorAll('.sample')).filter(b=>!b.classList.contains('hidden')).length`)
    check('the pressure-injury healing pair is on the findings strip', tiles === 5, `${tiles} tiles`)

    for (const f of ['heal_pi_day0.jpg', 'heal_pi_day42.jpg']) {
      const btn = await pi.$(`button.sample[data-src="samples/${f}"]`)
      if (!check(`${f} is offered in the pressure-injury arm`, !!btn)) continue
      await pi.evaluate('lastSeg = null; lastTissue = null')
      await btn.click()
      const ok = await pi.waitForFunction(
        `lastSeg !== null && typeof lastTissue !== 'undefined' && lastTissue !== null`,
        null, { timeout: 120000 }).then(() => true).catch(() => false)
      if (!check(`${f} finishes inference`, ok)) continue
      /* A scale is set deliberately: without one the absence of centimetres proves nothing,
         because a missing ruler would explain it. With one, the only thing left that can
         withhold the number is the guard. */
      await pi.evaluate(`pxPerCm = 20; showWound(lastSeg)`)
      await pi.waitForTimeout(200)
      const w = await pi.evaluate(`({
        area: document.getElementById('wArea').textContent,
        size: document.getElementById('sizeVal').textContent,
        hint: document.getElementById('sizeHint').textContent,
        unsure: document.getElementById('segUnsure')
                  ? !document.getElementById('segUnsure').classList.contains('hidden') : null,
        notice: document.getElementById('piSegGap')
                  ? document.getElementById('piSegGap').textContent : ''
      })`)
      check(`${f} is given no area in centimetres even with a scale set`,
            !/\d\s*cm²/.test(w.area) && !/\d\s*cm²/.test(w.size), `${w.area} | ${w.size}`)
      check(`${f} says a ruler is not what is missing`,
            /will not fix it/i.test(w.hint) && /trained only on/i.test(w.hint))
      check(`${f} flags the outline as not to be trusted`, w.unsure === true)
      check(`${f} explains that the outline model was trained on another wound type`,
            /trained on 787 diabetic foot ulcer photographs/i.test(w.notice)
              && /does not find the wound/i.test(w.notice), w.notice.slice(0, 80))
    }

    /* And the end of the road: the healing comparison itself. */
    await pi.evaluate(`captureHealSlot('a')`)
    await pi.waitForTimeout(300)
    const slot = await pi.evaluate(
      `(() => { const s = loadHealSlots().a; return { st: s.area_state, area: s.area_cm2, seg: s.seg_arm } })()`)
    check('a pressure-injury capture is recorded as unmeasurable, with the reason',
          slot.st === 'untrained_arm' && slot.area === null && slot.seg === 'dfu',
          JSON.stringify(slot))
    const why = await pi.evaluate(`(healCompare(loadHealSlots().a, null) || {}).why || ''`)
    check('the comparison refuses it and says no ruler would help',
          /no ruler and no .*re-shoot can make this measurable/i.test(why), why.slice(0, 90))
    check('the pressure-injury arm raises no page error', piErrors.length === 0, piErrors.join('; '))
    await ctxPi.close()
  }

  /* The other half of the guard: the arm it DOES cover must be untouched. A refusal that
     spread to foot ulcers would be a worse regression than the bug it fixes. */
  {
    const ctxD = await browser.newContext({ viewport: { width: 760, height: 1400 } })
    const dp = await ctxD.newPage()
    await dp.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
    await dp.evaluate(`['ack1','ack2'].forEach(i=>{const e=document.getElementById(i); if(e&&!e.checked) e.click()})`)
    await dp.click('#enter').catch(() => {})
    await dp.waitForFunction(
      `!/Preparing/.test((document.getElementById('modelPill')||{}).textContent || '')`,
      null, { timeout: 120000 }).catch(() => {})
    await dp.evaluate(`(document.querySelector('[data-tab="findings"]')||{click(){}}).click()`)
    {
      await dp.evaluate('lastSeg = null; lastTissue = null')
      await dp.evaluate(`(async () => { const i = new Image(); i.src = 'samples/heal_dfu_day0.jpg'
        await i.decode(); await useImage(i, 'Sample H (healing, first visit)') })()`)
      await dp.waitForFunction(`lastSeg !== null && typeof lastTissue !== 'undefined' && lastTissue !== null`,
                               null, { timeout: 120000 }).catch(() => {})
      await dp.evaluate(`pxPerCm = 20; showWound(lastSeg)`)
      await dp.waitForTimeout(200)
      const d = await dp.evaluate(`({
        size: document.getElementById('sizeVal').textContent,
        notice: !!document.getElementById('piSegGap') })`)
      check('a foot ulcer is still measured in centimetres', /\d+(\.\d+)?\s*cm²/.test(d.size), d.size)
      check('the foot-ulcer arm carries no not-covered notice', d.notice === false)
      await dp.evaluate(`captureHealSlot('a')`)
      await dp.waitForTimeout(250)
      const st = await dp.evaluate(`(() => { const s = loadHealSlots().a; return s.area_state })()`)
      check('a foot-ulcer capture is still recorded as measured', st === 'measured', st)
    }
    await ctxD.close()
  }

  /* The infected verdict, reached through the interface rather than by poking at internals.
     A release check that stubs the app's own state stops being a check on the app. */
  const setTap = async (k, v) => {
    const sel = await page.$(`#pubResult select.tapsel[data-s="${k}"]`)
    if (!sel) return false
    await page.selectOption(`#pubResult select.tapsel[data-s="${k}"]`, v)
    await page.waitForTimeout(600)
    return true
  }
  if (await setTap('pus', 'y')) await capture('pus present · one criterion')
  if (await setTap('abscess', 'y')) await capture('pus + abscess · severe')
  const infectedSeen = seenText.some(s => s.text.includes('LIKELY INFECTION'))
  check('examiner-confirmed severe sign still escalates', infectedSeen)
  await setTap('pus', ''); await setTap('abscess', '')

  // ── grading sub-tabs ────────────────────────────────────────────────────────────────────
  await page.click('#tabGrading')
  await page.waitForTimeout(800)
  const tabs = await page.evaluate(
    `[...document.querySelectorAll('#gradeTabBar button')].map(b => [b.dataset.g, b.innerText.replace(/\\s+/g,' ').trim()])`)
  log(`  grading sub-tabs: ${tabs.map(t => t[1]).join(' | ') || '(none)'}`)
  check('two grading sub-tabs render', tabs.length === 2, tabs.map(t => t[1]).join(' | '))
  for (const [key, label] of tabs) {
    await page.click(`#gradeTabBar button[data-g="${key}"]`)
    await page.waitForTimeout(500)
    const n = await page.evaluate(`document.querySelectorAll('#askFind select').length`)
    await capture(`grading · ${key}`)
    const want = { wagner: 5, texas: 4 }[key]
    if (want) check(`${key} tab asks ${want} questions`, n === want, `asked ${n}`)
    check(`the ${key} result comes straight after its last question`, await page.evaluate(`(() => {
      const r = id => document.getElementById(id).getBoundingClientRect(), gap = r('ruleLab').top - r('askFind').bottom
      return r('ruleOut').height > 40 && gap >= 0 && gap < 40 && !/above/.test(document.getElementById('askLead').textContent) })()`))
  }

  /* The antibiotic has its own tab since v11.94. docs/antibiotic-tab-check.mjs tests it in full. */
  await page.click('#tabAbx'); await page.waitForTimeout(400); await capture('antibiotic tab')
  check('the Antibiotic tab asks its eight questions, and gives no result before them',
        await page.evaluate(`document.querySelectorAll('#abxAsk select').length`) === 8 && /No result yet/.test(await page.innerText('#abxBox')))

  /* The model card, in the state a reader actually meets it. Nothing in this scan had ever
     opened it: the label rule was only ever captured from the provenance table on Findings,
     so when that table was removed the phrase read as "never rendered" although the app
     still shows it. A scan that never visits a screen cannot speak for it. */
  await page.click('#tabTrain').catch(() => {})
  await page.waitForTimeout(400)
  const pin = await page.$('#passInput')
  if (pin) { await pin.fill('12345678'); await page.keyboard.press('Enter'); await page.waitForTimeout(1200) }
  await page.click('#tabTrain').catch(() => {})
  await page.waitForTimeout(2200)
  await capture('study team · model card')
  check('the model card has loaded its figures',
        !/Loading…/.test(await page.evaluate(`(document.getElementById('modelCard')||{}).innerText||'Loading…'`)))
  /* Back to the tester's view, so nothing below inherits study mode. */
  await page.evaluate(`(() => { try { setStudyMode(false) } catch (e) {} })()`)
  await page.click('#tabFindings').catch(() => {})
  await page.waitForTimeout(400)

  // ── C. the assertions, against rendered text only ───────────────────────────────────────
  const all = seenText.map(s => s.text).join('\n\u0000\n')
  log(`\n  states visited: ${seenText.length}`)

  for (const phrase of REQUIRED) {
    const where = seenText.filter(s => s.text.includes(phrase)).map(s => s.label)
    check(`visible: "${phrase}"`, where.length > 0,
          where.length ? `${where.length} state(s), first: ${where[0]}` : 'never rendered')
  }
  for (const phrase of FORBIDDEN) {
    const where = seenText.filter(s => s.text.includes(phrase)).map(s => s.label)
    check(`never visible: "${phrase}"`, where.length === 0,
          where.length ? `RENDERED IN: ${where.join(', ')}` : 'not in any visited state')
  }

  // ── D. runtime health ───────────────────────────────────────────────────────────────────
  check('no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '))
  check('no failed requests', failedRequests.length === 0, failedRequests.join(' | '))
  check('no HTTP >= 400', badResponses.length === 0, badResponses.join(' | '))
  } // end: core

  // ── D2. the case log, with a log in it ─────────────────────────────────────────
  /* Everything above runs against an EMPTY case log, because a fresh browser profile has one.
     That left the whole case-log path unvisited, and it is where a real defect lived for an
     unknown length of time: culture_positive was written only when organisms were entered, so a
     fresh row carried `undefined`, and the guards on it tested `!== null`, which undefined
     passes. An uncultured row counted as having a culture result and drew an "agrees with C&S"
     chip against a culture that did not exist. Forty checks passed throughout.

     So the log is seeded and the card is read. The seed covers the states the card can report,
     and the chip assertion is deliberately two-sided: EXACTLY ONE row has both a culture and a
     prediction, so exactly one chip must appear. "No chips" would pass if the feature were
     deleted, and that is not what we want to know.

     This runs in a separate browser context. Nothing is written to anyone's real profile, and
     the context is discarded with the run. */
  if (want('caselog')) {
  const ctx2 = await browser.newContext({ viewport: { width: 760, height: 1400 } })
  const pg2 = await ctx2.newPage()
  const seedErrors = []
  pg2.on('pageerror', e => seedErrors.push(e.message))
  pg2.on('console', m => { if (m.type() === 'error') seedErrors.push('console: ' + m.text()) })

  await pg2.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pg2.waitForTimeout(1500)

  /* Read the key from the page rather than hardcoding it, so a rename cannot leave this
     silently seeding a key nothing reads — which would look exactly like a pass. */
  const logKey = await pg2.evaluate(`typeof LOG_KEY !== 'undefined' ? LOG_KEY : ''`)
  check('the case-log storage key is readable', !!logKey, logKey || 'LOG_KEY not found')

  if (logKey) {
    await pg2.evaluate(`(() => {
      const now = Date.now(), day = 86400000, K = ${JSON.stringify(logKey)}
      const mk = (i, over) => Object.assign({
        id: 'RC|' + i, when: new Date(now - i * day).toISOString(),
        case_id: 'P' + (100 + i), image: 'RC_' + (100 + i) + '.JPG',
        disease: 'diabetic foot ulcer', grader: 'Release Check', gt_wagner: '3',
        gt_grade: '', gt_stage: '', ai_label: '', organisms: [], outcome: '',
        skin_type: '', thumb: '', sheet_sent: null, p_infection: null
        /* culture_positive is deliberately ABSENT from the defaults. That is how rows written
           before v11.15 actually look, and absence — not null — is what the original defect
           turned on: the guards tested "!== null", which "undefined" passes. Seeding it as null
           hides the very fault this stage exists to catch, and did: the first version of this
           seed set it to null, the defect was put back in a throwaway copy, and the check
           passed anyway. */
      }, over || {})
      localStorage.setItem(K, JSON.stringify([
        mk(1),                                                                  // needs everything
        mk(2, { organisms: ['Staph aureus'], culture_positive: true,
                outcome: 'Healed', skin_type: 'IV',
                sheet_sent: new Date().toISOString() }),                        // culture, no prediction
        mk(3, { organisms: ['E. coli'], culture_positive: true,
                p_infection: 0.81, ai_label: 'suspected', skin_type: 'III' }),  // BOTH -> the one chip
        /* THE PROBE. A prediction, and no culture_positive key at all. A correct guard draws no
           chip here; the old "!== null" guard draws one, giving two chips and failing below. */
        mk(4, { p_infection: 0.42, ai_label: 'none', skin_type: 'II' }),
        mk(40),                                                                 // predates tracking
        /* An image in the log with NO Wagner grade. It exercises the "No Wagner grade" line of
           the readiness table, which is the only place such an image is visible at all, and it
           renders that line's longer caption — the string whose width, under the old nowrap
           label rule, pushed Both and Target off the right of the card on a desktop. Without an
           ungraded row seeded here the width check could not see that fault: it passed with the
           fault restored, which is exactly the kind of check this file exists not to have. */
        mk(5, { gt_wagner: '', skin_type: 'V' })
      ]))
      localStorage.setItem(K + '_exported', String(now - 27 * day))
      localStorage.setItem(K + '_sheettrack', String(now - 5 * day))
      localStorage.setItem('wound_vision_sheet_url', 'https://script.google.com/macros/s/RELEASECHECK/exec')
    })()`)

    await pg2.reload({ waitUntil: 'domcontentloaded' })
    await pg2.waitForTimeout(1800)
    try {
      if (await pg2.isVisible('#ack1')) { await pg2.check('#ack1'); await pg2.check('#ack2') }
      if (await pg2.isVisible('#enter')) {
        await pg2.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
        await pg2.click('#enter')
      }
    } catch (e) { /* gate already passed in this profile */ }
    await pg2.waitForTimeout(1200)

    // the case log is on the Dashboard, which is study-gated
    await pg2.evaluate(`(() => { try { setStudyMode(true) } catch (e) {} })()`)
    await pg2.waitForTimeout(400)
    try { await pg2.click('#tabData') } catch (e) { /* reported by the checks below */ }
    await pg2.waitForTimeout(1200)

    const seen = await pg2.evaluate(`(() => ({
      /* \\s, not \s. This string is a TEMPLATE LITERAL evaluated in the page, so JavaScript
         resolves \s to a plain "s" before the regex is ever compiled: /\s+/ silently became
         /s+/ and the whitespace collapse turned into an s-remover. "still needs" came back as
         " till need ", and the assertion looking for "still needs" failed on text the app had
         rendered perfectly. */
      rows: [...document.querySelectorAll('#logList li')].map(li => li.innerText.replace(/\\s+/g, ' ').trim()),
      chips: document.querySelectorAll('#logList .agree').length,
      storage: (document.getElementById('logStorage') || {}).innerText || '',
      dash: (document.getElementById('tab-data') || {}).innerText || ''
    }))()`)

    const rowText = seen.rows.join(' | ')
    log(`\n  seeded log: ${seen.rows.length} rows rendered, ${seen.chips} agreement chip(s)`)
    seen.rows.forEach(r => log('    | ' + r.slice(0, 120)))

    check('seeded log renders its rows', seen.rows.length >= 5, `${seen.rows.length} rows`)
    check('no "model ?" placeholder', !/model \?/.test(rowText),
          (rowText.match(/model \?/g) || []).length + ' occurrence(s)')
    check('an incomplete row says what it needs', /still needs/.test(rowText))
    check('exactly one agreement chip, on the row with culture AND prediction',
          seen.chips === 1, seen.chips + ' chips — 0 means the comparison never renders, 2 means it fires on a row with no culture result')
    check('storage note leads with the risk', /No server holds your cases/.test(seen.storage), seen.storage.slice(0, 90))
    check('storage note reports Sheet coverage', /Confirmed written to the Google Sheet/.test(seen.storage))
    check('storage note separates export from send', /Last CSV export/.test(seen.storage))
    check('no page or console errors with a populated log', seedErrors.length === 0, seedErrors.join(' | '))

    /* The readiness table must fit its card on a DESKTOP. It briefly did not: `td.lab` was
       nowrap with no cap, so the longest caption in the table set the class column's width for
       every row and pushed Both and Target off the right of the card. Nothing caught it,
       because the phone check deliberately permits that table to scroll inside its wrapper —
       correct behaviour at 390px, a fault at 760. So the width is asserted at both ends. */
    const deskRmx = await pg2.evaluate(`(() => {
      const w = document.querySelector('.rmxwrap'), t = document.querySelector('.rmx')
      if (!w || !t) return null
      const th = [...t.querySelectorAll('tr')[0].querySelectorAll('th')]
      return { wrap: w.clientWidth, tbl: Math.round(t.getBoundingClientRect().width),
               scrolls: w.scrollWidth > w.clientWidth + 1,
               lastCol: th.length ? th[th.length - 1].innerText.trim() : '' }
    })()`)
    /* Every row must have exactly as many cells as the header has columns. Obvious, and
       unchecked until now — which is how the ungraded row kept an extra dash after the Trained
       column was removed in v11.35 and shipped with eleven cells under ten headings, putting
       every figure on that row one column right of its heading. A table whose rows are the
       wrong width does not look broken; it looks like data. */
    const shape = await pg2.evaluate(`(() => {
      const t = document.querySelector('.rmx'); if (!t) return null
      const cols = t.querySelectorAll('tr')[0].querySelectorAll('th').length
      const bad = []
      ;[...t.querySelectorAll('tr')].forEach(r => {
        if (r.classList.contains('grp')) {
          const th = r.querySelector('th')
          if (th && +th.getAttribute('colspan') !== cols)
            bad.push('group row spans ' + th.getAttribute('colspan') + ' of ' + cols)
          return
        }
        const n = r.querySelectorAll('td').length
        if (!n) return
        if (n !== cols) bad.push(((r.querySelector('td.lab') || {}).innerText || '?')
                                 .split('\\n')[0] + ': ' + n + ' cells')
      })
      return { cols, bad }
    })()`)
    check('every row in the readiness table has one cell per column',
          !!shape && shape.bad.length === 0,
          shape ? `${shape.cols} columns; ${shape.bad.join('; ') || 'all rows match'}` : 'no table')

    /* A grader who has not started yet must still have a column. Driving the columns off the
       log hid exactly the people a readiness table is for: a column of zeros is the finding,
       an absent column reads as though the person is not on the study. Seeded with ONE grader
       in the log, so the other three can only appear if they come from the roster. */
    const rosterCols = await pg2.evaluate(`(() => {
      const keep = localStorage.getItem('dfu_vision_cases_v1')
      localStorage.setItem('dfu_vision_cases_v1', JSON.stringify([{ id: 'B|solo.jpg|120|Dr Naim',
        image: 'solo.jpg', grader: 'Dr Naim', gt_wagner: '2', disease: 'diabetic foot ulcer',
        when: new Date().toISOString() }]))
      renderDashboard()
      const t = document.querySelector('.rmx')
      const heads = [...t.querySelectorAll('tr')[0].querySelectorAll('th')].map(h => h.innerText.trim())
      const fixed = ['CLASS','IMAGES','C&S +VE','NO GROWTH','TARGET']
      const named = heads.filter(h => !fixed.includes(h))
      const w = document.querySelector('.rmxwrap')
      const out = { named, roster: GRADERS.length, scrolls: w.scrollWidth > w.clientWidth + 1 }
      localStorage.setItem('dfu_vision_cases_v1', keep); renderDashboard()
      return out
    })()`)
    check('every grader on the study team gets a column before they have graded anything',
          rosterCols.named.length === Math.min(rosterCols.roster, 4),
          `${rosterCols.named.length} of ${rosterCols.roster}: ${rosterCols.named.join(', ')}`)
    check('and the table still fits with them all present', !rosterCols.scrolls)

    /* With the WHOLE study team recorded, not the one or two the seed happens to carry. The
       number of grader columns is what decides this table's width, and a cap raised one too
       far pushes it to 606px inside a 536px card. Seeded here so the width below is measured
       against the worst case the app can actually produce. */
    await pg2.evaluate(`(() => {
      const G = ['Dr Naim', 'Dr Farah Hana Binti Hasan', 'Dr Arfa Zhafran bin Arshad', 'Dr Arajeendra Prasad']
      const log = JSON.parse(localStorage.getItem('dfu_vision_cases_v1') || '[]')
      G.forEach((g, gi) => { for (let i = 0; i < 4 - gi; i++) log.push({
        id: 'B|team' + gi + i + '.jpg|120|' + g, image: 'team' + gi + i + '.jpg', grader: g,
        gt_wagner: String((i % 4) + 1), disease: 'diabetic foot ulcer', when: new Date().toISOString() }) })
      localStorage.setItem('dfu_vision_cases_v1', JSON.stringify(log))
      renderDashboard()
    })()`)
    const teamRmx = await pg2.evaluate(`(() => {
      const w = document.querySelector('.rmxwrap'), t = document.querySelector('.rmx')
      const heads = [...t.querySelectorAll('tr')[0].querySelectorAll('th')].map(h => h.innerText.trim())
      return { wrap: w.clientWidth, tbl: Math.round(t.getBoundingClientRect().width),
               scrolls: w.scrollWidth > w.clientWidth + 1,
               named: heads.filter(h => !['CLASS','IMAGES','C&S +VE','NO GROWTH','TARGET'].includes(h)) }
    })()`)
    check('the table still fits its card with the whole study team recorded',
          !teamRmx.scrolls, `table ${teamRmx.tbl}px in a ${teamRmx.wrap}px card, columns for ${teamRmx.named.join(', ')}`)
    /* RETIRED in v11.39, when the explanatory note under the table was removed at the
       author's request. Three checks read that note: that every grader was named in it, that
       it said how columns are chosen, and that it no longer described the pre-v11.36 rule.
       None can hold against a table that no longer explains itself, and leaving them red
       would be worse than deleting them. What they protected is carried by the structural
       checks instead — the roster column check, the row-shape check, the width checks —
       which assert the table is right rather than that it says so.
       Genuinely lost, and recorded here because nothing else now records it: a grader who is
       in the log but not on the roster is named nowhere on this screen, though their rows are
       still counted in Images. */
    const rmxFull = await pg2.evaluate(`(document.getElementById('readyMatrix')||{}).innerText || ''`)
    check('the table carries no explanatory note',
          !/How to read this table/.test(rmxFull) && !/What the target means/.test(rmxFull),
          rmxFull.slice(-70).replace(/\s+/g, ' '))

    check('the readiness table fits its card on a desktop',
          !!deskRmx && !deskRmx.scrolls,
          deskRmx ? `table ${deskRmx.tbl}px in a ${deskRmx.wrap}px card; last column "${deskRmx.lastCol}"`
                  : 'no .rmx on the dashboard')

    /* The per-class table is the one the collection is steered by, so it must be the first
       thing on the tab. An ordering assertion, not a pixel one: the table's top must sit above
       every other card on the tab, and no earlier card may exist in the DOM. It sat third for
       several versions and nothing said so, because order is not something text can see. */
    const rmxPos = await pg2.evaluate(`(() => {
      /* Only cards that are actually on screen. The tab also holds the other arm's cards with
         display:none, and a hidden element's rect is all zeros, which would make the highest
         card 0px for ever and the comparison meaningless. */
      const cards = [...document.querySelectorAll('#tab-data section.card')]
                      .filter(c => c.getBoundingClientRect().height > 0)
      const t = document.querySelector('.rmx')
      if (!t || !cards.length) return null
      const own = t.closest('section.card')
      const tops = cards.map(c => Math.round(c.getBoundingClientRect().top))
      return { index: cards.indexOf(own), total: cards.length,
               cardTop: Math.round(own.getBoundingClientRect().top), minTop: Math.min(...tops) }
    })()`)
    /* And the case log last. It is the raw record, read when you want to confirm a sitting
       saved, not when you want to know where the collection stands; first on the tab it put
       hundreds of file-name rows between you and every summary. Same reason as above for
       asserting order rather than pixels. */
    const logPos = await pg2.evaluate(`(() => {
      const cards = [...document.querySelectorAll('#tab-data section.card')]
                      .filter(c => c.getBoundingClientRect().height > 0)
      const own = document.getElementById('logCard')
      if (!own || !cards.length) return null
      const tops = cards.map(c => Math.round(c.getBoundingClientRect().top))
      return { index: cards.indexOf(own), total: cards.length,
               cardTop: Math.round(own.getBoundingClientRect().top), maxTop: Math.max(...tops) }
    })()`)
    /* The usage card. Its figures are honest only as long as its wording is, so what is
       checked is the wording as much as the numbers: a tile labelled "users" on a store that
       can only see one browser is the single way this card could mislead a reader. */
    const useTxt = await pg2.evaluate(`(document.getElementById('useCard') || {}).innerText || ''`)
    const useLabels = await pg2.evaluate(
      `[...document.querySelectorAll('#useCard .tile .k, #useCard .tile .s')].map(e => e.textContent).join(' | ')`)
    /* The paragraph went in v11.39; the claim did not. The card's hint still reads "this
       device only", which is the same statement in three words, and it is the one line on
       that card that stops a count of browsers being read as a count of people. */
    check('the usage card still says the figures are this device only',
          /this device only/i.test(useTxt), useTxt.slice(0, 80).replace(/\s+/g, ' '))
    check('no usage tile claims to count users or people', !/\busers?\b|\bpeople\b/i.test(useLabels),
          useLabels.match(/.{0,30}(users?|people).{0,30}/i)?.[0] || useLabels.slice(0, 60))
    check('the usage card counts each tab separately',
          /Findings opened/.test(useTxt) && /Grading opened/.test(useTxt) && /Healing opened/.test(useTxt))
    check('the usage card counts uploads apart from demo images',
          /Photographs uploaded/.test(useTxt) && /Demo images used/.test(useTxt))
    check('the usage card counts completed analyses and gradings',
          /Analyses completed/.test(useTxt) && /Gradings recorded/.test(useTxt))
    /* One store, not two. A second usage tally beside the first is the defect this file has
       already seen with the culture counts: two numbers for one question, free to disagree. */
    check('there is one usage store, not two',
          await pg2.evaluate(`!localStorage.getItem('wv_use_v1') && typeof USE_KEY === 'string'`))
    check('the same figure is not printed in two cards',
          !/Sittings on this device/.test(await pg2.evaluate(`(document.getElementById('dashTiles')||{}).innerText||''`)))

    /* The Sheet route for usage. The behaviour is checked in docs/usage-check.mjs, which
       stubs fetch; what belongs here is the wording and the default, because those are what a
       one-line edit breaks and what a reader relies on. */
    const sheetTxt = await pg2.evaluate(`(() => {
      const d = document.getElementById('sheetSync'); if (!d) return ''
      const was = d.open; d.open = true; const t = d.innerText; d.open = was; return t
    })()`)
    check('sending the usage line is off until it is ticked',
          await pg2.evaluate(`(() => { const b = document.getElementById('sheetUsage'); return !!b && b.checked === false })()`))
    check('the what-leaves-the-device note mentions the usage line', /usage box above is ticked/i.test(sheetTxt),
          sheetTxt.slice(0, 80).replace(/\s+/g, ' '))
    check('the note says the usage line carries no patient data', /no patient data of any kind/i.test(sheetTxt))
    check('the usage card offers a send button and a copy button',
          await pg2.evaluate(`!!document.getElementById('useSend') && !!document.getElementById('useCopy')`))

    /* The header pill. A tester must get the build and no jargon; the study team must get the
       machine state, because "cpu" instead of "webgl" is the first thing to check when someone
       says the app is slow, and nobody else can act on that word. */
    /* The models load in about a second from the local file and about nine from the
       deployment, so reading the pill straight away passed on every local run and failed on
       the live one for the whole of v11.46 — the suite reported a broken pill when the pill
       was fine. The claim is about what the study team eventually sees, not about how fast
       the models arrive: wait for the pill to leave the preparing state, and if it never
       does, fall through and let the assertion fail with the text it actually held. */
    await pg2.waitForFunction(
      `!/Preparing/.test((document.getElementById('modelPill')||{}).textContent || '')`,
      null, { timeout: 60000 }).catch(() => {})
    const pillStudy = await pg2.evaluate(`(document.getElementById('modelPill')||{}).textContent || ''`)
    check('the study team sees the backend and the load time in the pill',
          /webgl|cpu/.test(pillStudy) && /\ds/.test(pillStudy), pillStudy)
    check('the study team also sees the build', /v\d+\.\d+/.test(pillStudy), pillStudy)

    /* Technical detail. The green study-team bar was removed in v11.33 and this control moved
       to the header; nothing in this suite noticed, because nothing covered it. It is the only
       way to reach 24 elements — Grad-CAM, the overlay readouts, the timing — so losing it
       would have taken those with it silently. Checked now: it exists, it is for the study
       team only, and it actually flips the class the 24 elements hang off. */
    const detailState = await pg2.evaluate(`(() => {
      const b = document.getElementById('detailBtn')
      if (!b) return { gone: true }
      const before = document.body.classList.contains('detail-full')
      b.click()
      const after = document.body.classList.contains('detail-full')
      const label = b.textContent
      b.click()
      return { gone: false, before, after, label,
               back: document.body.classList.contains('detail-full'),
               tech: document.querySelectorAll('.tech').length }
    })()`)
    check('the technical-detail control still exists', !detailState.gone)
    check('it flips the class the technical elements hang off',
          detailState.before !== detailState.after && detailState.back === detailState.before,
          JSON.stringify(detailState))
    check('it says which state it is in', /on|off/i.test(detailState.label || ''), detailState.label)
    check('there is technical detail for it to govern', detailState.tech > 10, String(detailState.tech))
    check('the lock back to the tester view is reachable',
          await pg2.evaluate(`(() => { const b = document.getElementById('lockBtn')
            return !!b && !b.classList.contains('hidden') })()`))

    check('the case log is the last card on the dashboard',
          !!logPos && logPos.index === logPos.total - 1 && logPos.cardTop >= logPos.maxTop - 1,
          logPos ? `it is ${logPos.index + 1} of ${logPos.total} visible, top ${logPos.cardTop}px, lowest ${logPos.maxTop}px`
                 : 'no #logCard on the dashboard')

    check('the readiness table is the first card on the dashboard',
          !!rmxPos && rmxPos.index === 0 && rmxPos.cardTop <= rmxPos.minTop + 1,
          rmxPos ? `its card is ${rmxPos.index + 1} of ${rmxPos.total} visible, top ${rmxPos.cardTop}px, highest ${rmxPos.minTop}px`
                 : 'no .rmx inside a card on the dashboard')

    const rmxText = await pg2.evaluate(`(() => (document.getElementById('readyMatrix') || {}).innerText || '')()`)
    const tileText = await pg2.evaluate(`(() => (document.getElementById('dashTiles') || {}).innerText || '')()`)
    /* An image logged with no Wagner grade appears in no Wagner row, so without this line the
       column simply summed to less than the log and nothing said why. */
    check('the readiness table has a line for ungraded images', /No Wagner grade/.test(rmxText),
          rmxText.slice(0, 80).replace(/\s+/g, ' '))
    /* Rows and images are different numbers and both are on this screen. Each must name which. */
    check('the case-log tile names its unit as rows', /Case-log rows/.test(tileText))
    check('the case-log tile also gives the image count', /\d+ images? \u00b7 one row per grader/.test(tileText),
          (tileText.match(/Case-log rows[\s\S]{0,60}/) || [''])[0].replace(/\s+/g, ' '))
    check('the tissue tile says cases, not class ticks', /Cases with tissue findings/.test(tileText))
    /* Superseded by the table, which names every grader and splits them per class. */
    check('the bare Graders tile is gone', !/^Graders$/m.test(tileText))

    /* The targets were a blanket 40 placeholder for two builds. They are now per class and
       carry a stated basis, so the thing to protect is that the basis is on the screen next to
       the numbers — a target with no stated derivation is the "default 40" problem wearing
       different digits. */
    const tgt = await pg2.evaluate(`(() => {
      const t = document.querySelector('.rmx')
      if (!t) return null
      const vals = {}
      t.querySelectorAll('input[data-rmx]').forEach(i => { vals[i.dataset.rmx] = i.value })
      const withWhy = [...t.querySelectorAll('td.t')].filter(c => c.querySelector('input'))
      return { vals, titled: withWhy.filter(c => (c.title || '').length > 5).length,
               total: withWhy.length }
    })()`)
    check('targets differ by class rather than one blanket number',
          !!tgt && new Set(Object.values(tgt.vals)).size > 1,
          tgt ? JSON.stringify(tgt.vals) : 'no target inputs found')
    /* RELATIVE, not absolute. The first version of this check asserted those four equal 40 and
       so passed under a blanket 40 for every class — the very placeholder it exists to catch.
       What matters is that the signs which can escalate care are held to a HIGHER bar than an
       ordinary class, which a uniform table cannot satisfy however large its number. */
    const HIGH = ['pus', 'abscess', 'wet_gangrene', 'periwound_erythema']
    const ORD  = ['w1', 'w2', 'w3', 'granulation', 'necrosis']
    const lowMax = tgt ? Math.max(...ORD.map(k => Number(tgt.vals[k]) || 0)) : 0
    check('signs that can escalate care are held to a higher target than ordinary classes',
          !!tgt && HIGH.every(k => (Number(tgt.vals[k]) || 0) > lowMax),
          tgt ? `escalating: ${HIGH.map(k => k + '=' + tgt.vals[k]).join(' ')} vs highest ordinary ${lowMax}` : '')
    check('every target states its basis', !!tgt && tgt.total > 0 && tgt.titled === tgt.total,
          tgt ? `${tgt.titled} of ${tgt.total} target cells carry a reason` : '')
    /* RETIRED with the note in v11.39. The caveat it asserted — that a full bar means the
       agreement study is powered, not that the class is ready to train — is now carried only
       by the handover and by targetWhy() on each target cell's tooltip. */
  }
  await ctx2.close()
  } // end: caselog

  /* ── D2. does the page fit a phone? ───────────────────────────────────────
     Added because a 27px horizontal page overflow lived on EVERY tab in study mode and no check
     noticed: 49 checks all read text, and text reads the same whether or not the page scrolls
     sideways under it. On a phone a sideways page drags the whole app out from under a thumb.

     It measures documentElement.scrollWidth against clientWidth, which is the browser's own
     answer, and it names the widest offending element so a failure is diagnosable rather than
     merely red. Elements inside an overflow-x container are excluded deliberately: a wide table
     that scrolls INSIDE its card is correct behaviour, not a fault, and counting it would make
     this check fire on the thing it is supposed to permit.

     Study mode is on, because that is what reveals the lock pill that caused the original fault,
     and the tester's view would have passed. */
  if (want('phone')) {
  const ctx3 = await browser.newContext({ viewport: { width: 390, height: 1200 } })
  const pg3 = await ctx3.newPage()
  await pg3.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pg3.waitForTimeout(1500)
  try {
    if (await pg3.isVisible('#ack1')) { await pg3.check('#ack1'); await pg3.check('#ack2') }
    if (await pg3.isVisible('#enter')) {
      await pg3.waitForSelector('#enter:not([disabled])', { timeout: 12000 })
      await pg3.click('#enter')
    }
  } catch (e) { /* the measurements below report whatever state we reached */ }
  await pg3.waitForTimeout(600)
  await pg3.evaluate(`(() => { try { setStudyMode(true) } catch (e) {} })()`)
  await pg3.waitForTimeout(400)

  for (const [sel, label] of [['#tabHome', 'home'], ['#tabFindings', 'findings'],
                              ['#tabGrading', 'grading'], ['#tabAbx', 'antibiotic'], ['#tabReferral', 'referral'], ['#tabHealing', 'healing'],
                              ['#tabTrain', 'study team'], ['#tabUsage', 'usage'],
                              ['#tabData', 'dashboard']]) {
    try { await pg3.click(sel) } catch (e) { continue }
    await pg3.waitForTimeout(700)
    const m = await pg3.evaluate(`(() => {
      const vw = document.documentElement.clientWidth
      let worst = null
      document.querySelectorAll('*').forEach(el => {
        const b = el.getBoundingClientRect()
        if (!(b.width > 0) || b.right <= vw + 1) return
        const st = getComputedStyle(el)
        if (st.display === 'none' || el.offsetParent === null) return
        /* Walk up for a scroll container. If one exists, this element is clipped and is not
           what moves the page. */
        let q = el.parentElement
        while (q) {
          const ov = getComputedStyle(q).overflowX
          if (ov === 'auto' || ov === 'scroll' || ov === 'hidden') return
          q = q.parentElement
        }
        const id = el.tagName + (el.id ? '#' + el.id : '')
        if (!worst || b.right > worst.right) worst = { id, right: Math.round(b.right) }
      })
      return { vw, sw: document.documentElement.scrollWidth, worst }
    })()`)
    const over = m.sw > m.vw
    check(`no sideways page scroll at 390px · ${label}`, !over,
          over ? `scrollWidth ${m.sw} vs ${m.vw}` +
                 (m.worst ? ` — widest unclipped: ${m.worst.id} right=${m.worst.right}` : '')
               : `scrollWidth ${m.sw}`)
  }

  /* And the wide table must still scroll inside its own card rather than be cut off, which is
     the behaviour the exclusion above assumes. Asserting it here keeps that assumption honest. */
  const rmx = await pg3.evaluate(`(() => {
    const w = document.querySelector('.rmxwrap'), t = document.querySelector('.rmx')
    if (!w || !t) return null
    return { wrap: w.clientWidth, tbl: Math.round(t.getBoundingClientRect().width),
             scrollable: w.scrollWidth > w.clientWidth + 1 }
  })()`)
  check('the readiness table scrolls inside its card on a phone',
        !!rmx && rmx.scrollable && rmx.wrap <= 390,
        rmx ? `table ${rmx.tbl}px in a ${rmx.wrap}px wrapper, scrollable=${rmx.scrollable}`
            : 'no .rmxwrap / .rmx on the page')
  await ctx3.close()
  } // end: phone

  /* ── D3. laterality ────────────────────────────────────────────────
     Neither site list carried a side, so "Heel" did not say which heel. A diabetic foot patient
     commonly has more than one ulcer, so without it two photographs of DIFFERENT wounds are
     indistinguishable in the record — and a before-and-after comparison would subtract one
     wound from another and call the difference healing.

     This drives the real panel rather than reading LOG_COLS, because a column that exists and a
     question a grader can actually answer are different claims. The question lives inside a
     collapsed <details>, and innerText is empty for anything inside one, so the section is
     opened first: the same trap that once let a hidden build stamp pass its own assertion. */
  if (want('laterality')) {
  const ctx4 = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pg4 = await ctx4.newPage()
  await pg4.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pg4.waitForTimeout(1800)
  try {
    if (await pg4.isVisible('#ack1')) { await pg4.check('#ack1'); await pg4.check('#ack2') }
    if (await pg4.isVisible('#enter')) {
      await pg4.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pg4.click('#enter')
    }
  } catch (e) { /* the checks below report whatever state we reached */ }
  await pg4.waitForTimeout(1200)
  await pg4.evaluate(`(() => { try { setStudyMode(true) } catch (e) {} })()`)
  await pg4.waitForTimeout(400)
  let sideSeen = null
  try {
    await pg4.click('#tabTrain')
    await pg4.waitForTimeout(700)
    await pg4.setInputFiles('#poolInput', SAMPLE)
    await pg4.waitForTimeout(3000)
    await pg4.evaluate(`(() => { const d = document.getElementById('labAsk').closest('details'); if (d) d.open = true })()`)
    await pg4.waitForTimeout(400)
    sideSeen = await pg4.evaluate(`(() => {
      const rows = [...document.querySelectorAll('#labAsk .askrow')]
      const row = f => rows.find(x => (x.querySelector('select') || {}).getAttribute('data-f') === f)
      const side = row('side'), site = row('site')
      if (!side) return { present: false }
      return { present: true,
               visible: side.offsetParent !== null,
               label: side.querySelector('b').innerText.trim(),
               opts: [...side.querySelectorAll('option')].map(o => o.text.trim()),
               afterSite: !!site && rows.indexOf(site) + 1 === rows.indexOf(side) }
    })()`)
  } catch (e) { sideSeen = { present: false, why: String(e).slice(0, 90) } }

  check('a grader is asked which side the wound is on',
        !!sideSeen && sideSeen.present && sideSeen.visible,
        sideSeen ? JSON.stringify(sideSeen).slice(0, 150) : 'the labelling panel was not reached')
  check('the side question offers left and right',
        !!sideSeen && (sideSeen.opts || []).includes('Left') && (sideSeen.opts || []).includes('Right'),
        sideSeen ? (sideSeen.opts || []).join(' | ') : '')
  check('side sits with the site it qualifies', !!sideSeen && sideSeen.afterSite === true)

  /* And it has to survive to the export, or the wound cannot be identified downstream. */
  const sideCol = await pg4.evaluate(`(() => {
    try { return { inCols: LOG_COLS.indexOf('side') > -1,
                   afterBodySite: LOG_COLS.indexOf('side') === LOG_COLS.indexOf('body_site') + 1 } }
    catch (e) { return { inCols: false } } })()`)
  check('side is a case-log column', !!sideCol && sideCol.inCols, JSON.stringify(sideCol))
  await ctx4.close()
  } // end: laterality

  /* ── D4. healing progress ────────────────────────────────────────────
     The gates are the feature. A healing percentage computed from two photographs taken at
     different camera distances is not a weak measurement, it is a meaningless one, so what is
     checked here is mostly what the app REFUSES to say. healCompare is exercised directly
     because it is the arithmetic; the screen is then checked for the sentence a reader acts on. */
  if (want('healing')) {
  const ctx5 = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pg5 = await ctx5.newPage()
  await pg5.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pg5.waitForTimeout(1800)
  try {
    if (await pg5.isVisible('#ack1')) { await pg5.check('#ack1'); await pg5.check('#ack2') }
    if (await pg5.isVisible('#enter')) {
      await pg5.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pg5.click('#enter')
    }
  } catch (e) { /* reported by the checks below */ }
  await pg5.waitForTimeout(1200)

  check('the healing tab is reachable without the study-team passcode',
        await pg5.isVisible('#tabHealing'))

  /* Healing is a clinical screen, so it sits with the clinical ones and before the locked
     pair, not stranded between them. */
  const tabOrder = await pg5.evaluate(`[...document.querySelectorAll('.tabs button')].map(b => b.dataset.tab)`)
  check('the antibiotic sits after grading, then the note, then healing, before the study-team tabs',
        tabOrder.indexOf('antibiotic') === tabOrder.indexOf('grading') + 1
          && tabOrder.indexOf('referral') === tabOrder.indexOf('antibiotic') + 1
          && tabOrder.indexOf('healing') === tabOrder.indexOf('referral') + 1
          && tabOrder.indexOf('healing') < tabOrder.indexOf('train'),
        tabOrder.join(' | '))

  const gates = await pg5.evaluate(`(() => {
    if (typeof healCompare !== 'function') return null
    const M = o => Object.assign({ area_state:'measured', area_cm2:10, photo_date:'2026-01-01',
                                   tissue:{gran:.4,slough:.4,necro:.2} }, o)
    return {
      noScale:  healCompare(M({ area_state:'no_scale', area_cm2:null }), M({ photo_date:'2026-01-29' })),
      sparse:   healCompare(M({ area_state:'sparse' }),  M({ photo_date:'2026-01-29' })),
      backwards:healCompare(M({ photo_date:'2026-02-01' }), M({ photo_date:'2026-01-01' })),
      halved:   healCompare(M({}), M({ area_cm2:5,   photo_date:'2026-01-29' })),
      tiny:     healCompare(M({}), M({ area_cm2:9.2, photo_date:'2026-01-29' })),
      grew:     healCompare(M({}), M({ area_cm2:14,  photo_date:'2026-01-29' })),
      shortGap: healCompare(M({}), M({ area_cm2:5,   photo_date:'2026-01-04' })),
      earlyWarn:healCompare(M({ area_state:'no_scale', area_cm2:null }), null)
    }
  })()`)

  /* The refusal names the missing scale and says what to do about it. It no longer says
     "ruler": the scale was never a ruler, it is a typed length and two taps, and a clinician
     whose photograph has a dressing of known width in it should not be told it is worthless. */
  check('no scale on a photograph means no healing measurement',
        !!gates && gates.noScale.ok === false
          && /no scale was set on it/.test(gates.noScale.why)
          && /something of known length/.test(gates.noScale.why)
          && !/ruler/.test(gates.noScale.why),
        gates ? gates.noScale.why : 'healCompare not found')
  check('an outline too small to measure means no healing measurement',
        !!gates && gates.sparse.ok === false)
  check('the later photograph must be dated after the earlier one',
        !!gates && gates.backwards.ok === false)
  check('half the area gone in four weeks reads as on track',
        !!gates && gates.halved.ok && Math.round(gates.halved.par) === 50
                && gates.halved.benchmark === 'on' && gates.halved.noise === false)
  check('a change below the noise floor is not reported as progress',
        !!gates && gates.tiny.ok && gates.tiny.noise === true,
        gates ? 'par ' + gates.tiny.par.toFixed(1) : '')
  check('a wound that grew reports a negative reduction',
        !!gates && gates.grew.ok && gates.grew.par < 0)
  check('a short interval is not read against the four-week benchmark',
        !!gates && gates.shortGap.ok && gates.shortGap.benchmark === null,
        gates ? 'days ' + gates.shortGap.days : '')
  /* The warning has to arrive with the FIRST capture. After the second photograph exists the
     first can never be given a ruler, so a late warning is no warning. */
  check('a missing ruler is reported on the first capture, not the second',
        !!gates && gates.earlyWarn.ok === false && /cannot be added later/.test(gates.earlyWarn.why),
        gates ? gates.earlyWarn.why : '')

  await pg5.click('#tabHealing')
  await pg5.waitForTimeout(700)
  const healText = await pg5.evaluate(`(() => (document.getElementById('tab-healing') || {}).innerText || '')()`)
  /* The worked-example paragraph was removed at Dr Naim's request, so the check that asserted
     it went with it rather than being weakened into something that would pass either way.

     The scale claim had to change too, and in the direction that matters: the screen used to
     say a photograph "cannot be given a scale afterwards", which stopped being true the moment
     the scale control appeared on the slot. What is still irreversible is the frame itself --
     nothing of known length in it, nothing to measure against, ever. A check that let the old
     sentence survive would be asserting a falsehood. */
  const healFlat = healText.replace(/\s+/g, ' ')
  check('the healing screen no longer claims a scale cannot be set afterwards',
        !/cannot be given a scale afterwards/i.test(healFlat), healFlat.slice(0, 160))
  check('it says instead that the scale can be set here, on the slot',
        /scale can be set afterwards, here on the slot/i.test(healFlat), healFlat.slice(0, 220))
  check('and that this only works if something of known length is in the frame',
        /only\s+if something of known length is in the frame/i.test(healFlat), healFlat.slice(0, 260))
  check('a frame with nothing in it to measure against still has to be retaken',
        /cannot be measured at all, and must be taken again/i.test(healFlat), healFlat.slice(0, 300))
  check('the healing screen still names a ruler as the easy option, not the only one',
        /A ruler is easiest, but any object whose true length you know will do/i.test(healFlat),
        healFlat.slice(0, 200))
  check('the healing screen nowhere requires a ruler',
        !/without a ruler cannot be measured/i.test(healText)
          && !/set the scale with the ruler/i.test(healText),
        healText.slice(0, 200).replace(/\s+/g, ' '))

  /* The control itself, read off the element rather than off the page text, because it sits
     on another tab. textContent works on a hidden element where innerText returns ''. */
  const scaleUi = await pg5.evaluate(`(() => ({
    btn: (document.getElementById('scaleBtn') || {}).textContent || '',
    hint: (document.querySelector('.scalebar .small') || {}).textContent || '',
    cm: !!document.getElementById('scaleCm')
  }))()`)
  check('the scale control asks for a length, not for a ruler',
        !/ruler/i.test(scaleUi.btn) && /known length/i.test(scaleUi.btn) && scaleUi.cm,
        JSON.stringify(scaleUi.btn))
  check('the scale control says any object of known length will do',
        /true length.*something visible in the photograph/i.test(scaleUi.hint.replace(/\s+/g, ' ')),
        scaleUi.hint.replace(/\s+/g, ' ').slice(0, 140))
  check('the healing screen does not headline a tissue percentage',
        !/granulation increase|slough reduc/i.test(healText))

  /* A screen that asks for two photographs of a patient says what becomes of them on the
     screen itself, not in a policy elsewhere. Each clause is a fact about this build. */
  /* The sentence used to be "No image is stored". The slots now show the photograph, so it
     had to become exact: nothing is WRITTEN, and the thumbnails go when the page does. The
     check follows the claim rather than the old wording, and section D3 below proves the
     claim is true rather than merely printed. */
  check('the healing screen says no image is written to the device',
        /no image or file name is written to this device/i.test(healText),
        healText.slice(0, 140).replace(/\s+/g, ' '))
  check('the healing screen says the photographs it shows are not kept',
        /held only while this page is open/i.test(healText))
  /* The claim, not its wording or its capitalisation. This screen has no export at all now,
     so the earlier phrasing promised a button that no longer exists. */
  check('the healing screen says no image or measurement leaves the device',
        /no image or measurement\s+leaves it/i.test(healText))
  check('the healing screen stores no comparison and exports no data',
        !/Save this comparison|Export healing/i.test(healText)
          && await pg5.evaluate(`!document.getElementById('healSave') && !document.getElementById('healExport')`))
  /* The context fields (dressing, poor-healing factors, HbA1c) were taken out: the screen is
     for trying the measurement out, and fields nothing reads are just more to fill in. The
     check that they did not affect the result went with them; this one holds the removal,
     because a half-restored form is an easy accident and a silent one. */
  check('the healing screen carries no context form',
        await pg5.evaluate(`!document.getElementById('healCtx') && !document.getElementById('healDress')
                            && !document.getElementById('healA1c') && !document.getElementById('healFactors')`))
  /* ── D2. the demo pair button ───────────────────────────────────────────────

     The tab used to be empty until the reader did six steps across two tabs, and the one
     thing it had to teach - that the app refuses a measurement it cannot stand behind, and
     says why - was behind all six. The button does those steps.

     What matters here is not that the button works but that it does the REAL steps. Three
     ways it could lie, each checked below:

       - it could skip the scale, and then the refusal would read "no ruler scale", which
         blames the photographer for something that is the model's fault. Both slots must
         carry a px_per_cm.
       - it could date both captures today, and then the comparison would refuse because the
         later photograph is not after the earlier one - again a reason that has nothing to
         do with the images. The dates must differ, in the right order.
       - it could read the ruler in the photograph's own pixels and forget that the measurement
         arithmetic works in the viewer's. That is a clean factor of 12.8 on this sample, and
         it prints 3.6 cm² for a wound the length of a shin without looking absurd to anyone
         who has not measured it. The area must land in a band read off the ruler. */
  const demoTiles = await pg5.evaluate(`Object.entries(HEAL_DEMO).flatMap(([dis, list]) =>
    list.map(x => ({ dis, src: x.src, n: x.scale.split(',').map(Number) })))`)
  check('four healing samples carry a ruler scale, two per arm',
        demoTiles.length === 4
          && demoTiles.filter(t => t.dis === 'dfu').length === 2
          && demoTiles.filter(t => t.dis === 'pi').length === 2,
        `${demoTiles.length} entries`)
  check('every stored ruler scale is five finite numbers with a positive length',
        demoTiles.every(t => t.n.length === 5 && t.n.every(Number.isFinite) && t.n[4] > 0),
        JSON.stringify(demoTiles.map(t => t.n)))

  /* The foot pair came off in v11.97: its later photograph cannot be outlined, so the demo never reached a
     result. The flow is still run here by name, because it is the worked case of a refusal. */
  check('the foot side offers no demo pair and no demo button',
        !(await pg5.isVisible('#healDemo')) && await pg5.evaluate(`!document.querySelector('.healoffer')`)
          && !/demo/i.test(healText), healText.slice(0, 160).replace(/\s+/g, ' '))
  check('and its empty slots still say so', await pg5.evaluate(`document.querySelectorAll('.healempty').length === 2`))

  await pg5.evaluate(`void loadHealDemo()`)
  await pg5.waitForFunction(`!document.getElementById('healDemo').disabled`, null, { timeout: 180000 })
  await pg5.waitForTimeout(600)
  demo = await pg5.evaluate(`(() => {
    const s = loadHealSlots()
    return { a: s.a || null, b: s.b || null,
             v: healCompare(s.a || null, s.b || null),
             note: (document.getElementById('healDemoNote') || {}).textContent || '',
             screen: (document.getElementById('tab-healing') || {}).innerText || '' }
  })()`)
  check('the demo pair fills both slots',
        !!(demo.a && demo.b), JSON.stringify({ a: !!demo.a, b: !!demo.b }))
  check('the demo set a real scale on both photographs',
        !!(demo.a && demo.b && demo.a.px_per_cm > 0 && demo.b.px_per_cm > 0),
        JSON.stringify({ a: demo.a && demo.a.px_per_cm, b: demo.b && demo.b.px_per_cm }))
  check('the demo dates the earlier photograph before the later one',
        !!(demo.a && demo.b && demo.a.photo_date < demo.b.photo_date),
        JSON.stringify({ a: demo.a && demo.a.photo_date, b: demo.b && demo.b.photo_date }))
  check('the demo spaces the pair by the interval in the filenames (21 days)',
        !!(demo.a && demo.b
           && Math.round((Date.parse(demo.b.photo_date) - Date.parse(demo.a.photo_date)) / 86400000) === 21),
        JSON.stringify({ a: demo.a && demo.a.photo_date, b: demo.b && demo.b.photo_date }))
  check('the demo measures the first photograph',
        !!(demo.a && demo.a.area_state === 'measured' && demo.a.area_cm2 > 0),
        JSON.stringify({ state: demo.a && demo.a.area_state, area: demo.a && demo.a.area_cm2 }))
  /* The band, read off the photograph's own ruler: the bed runs about 19 cm along the shin and
     a few centimetres across, so anything from 20 to 80 cm² is an outline doing its job and
     anything outside it is the scale, not the model. The fit-factor slip lands at ~590. */
  check('the measured area is the size the ruler says it is (20\u201380 cm\u00b2)',
        !!(demo.a && demo.a.area_cm2 >= 20 && demo.a.area_cm2 <= 80),
        String(demo.a && demo.a.area_cm2))
  /* Name the reason, not just the photograph: "the later photograph must be dated after the
     earlier one" also mentions a later photograph, and would let a dating bug pass here. */
  check('the demo refuses the later photograph for the outline, not for a missing ruler',
        demo.b && demo.b.area_state === 'sparse' && demo.b.area_cm2 === null
          && !demo.v.ok && /later photograph/i.test(demo.v.why)
          && /outline was too small to measure/i.test(demo.v.why)
          && !/ruler scale/i.test(demo.v.why) && !/dated after/i.test(demo.v.why),
        JSON.stringify({ state: demo.b && demo.b.area_state, why: demo.v.why }))
  check('the demo says on screen that it ran the whole flow',
        /whole flow/i.test(demo.note), demo.note.slice(0, 120))
  check('the button is usable again after the demo',
        await pg5.evaluate(`!document.getElementById('healDemo').disabled`))

  /* ── D2b. the date belongs to the photograph ────────────────────────────────────────────

     Found while chasing a figure that would not reproduce. captureHealSlot() used to carry
     the previous occupant's date into the slot, so replacing the later photograph with one
     taken three weeks afterwards kept the first one's date: new image, new outline, new area,
     old date, and nothing on screen saying so.

     That is not cosmetic. The reduction is reported per day and the four-week benchmark is
     read off the interval, so a stale date can turn a real improvement into "behind the
     benchmark" or the reverse. Both directions are checked, because the fix must not throw
     away a date a clinician set for the photograph that is still in the slot - which is what
     happens when they re-capture after fixing a scale. */
  const ctxD = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pgD = await ctxD.newPage()
  await pgD.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgD.waitForTimeout(1800)
  try {
    if (await pgD.isVisible('#ack1')) { await pgD.check('#ack1'); await pgD.check('#ack2') }
    if (await pgD.isVisible('#enter')) {
      await pgD.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgD.click('#enter')
    }
  } catch {}
  await pgD.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })
  await pgD.click('#tabHealing')
  await pgD.waitForTimeout(500)
  const dates = await pgD.evaluate(`(async () => {
    const put = async (src, name) => {
      const i = new Image(); i.src = src; await i.decode(); await useImage(i, name)
    }
    const out = {}
    await put('samples/heal_dfu_day0.jpg', 'Sample H (healing, first visit)')
    pxPerCm = demoScalePxPerCm('527,280,911,280,9'); showWound(lastSeg); captureHealSlot('a')
    let o = loadHealSlots(); o.a.photo_date = '2026-03-13'; saveHealSlots(o)

    // the same photograph again, as after fixing a scale: the hand-set date must survive
    await put('samples/heal_dfu_day0.jpg', 'Sample H (healing, first visit)')
    pxPerCm = demoScalePxPerCm('527,280,911,280,9'); showWound(lastSeg); captureHealSlot('a')
    out.sameImage = loadHealSlots().a.photo_date

    // a different photograph: the date must not be inherited
    await put('samples/heal_dfu_day21.jpg', 'Sample I (healing, 3 weeks on)')
    pxPerCm = demoScalePxPerCm('431,806,1255,787,17'); showWound(lastSeg); captureHealSlot('a')
    const a = loadHealSlots().a
    out.newImage = a.photo_date; out.newName = a.image
    out.today = new Date().toISOString().slice(0, 10)

    const z = loadHealSlots(); delete z.a; delete z.b; saveHealSlots(z)
    healThumbs.a = healThumbs.b = null; renderHealing()
    return out
  })()`)
  check('re-capturing the same photograph keeps a hand-set date',
        dates.sameImage === '2026-03-13', JSON.stringify(dates))
  check('replacing a slot with a different photograph does not inherit its date',
        dates.newImage === dates.today && /Sample I/.test(dates.newName),
        JSON.stringify(dates))
  await ctxD.close()

  /* ── D3. the slot photographs, and the claim made about them ────────────────────────────

     The slots show the photograph now, because a filename and a number ask the reader to take
     on trust which wound they are looking at, and on this screen the whole point is that the
     two are the same wound. Showing it is cheap. Writing it to the device is not: the case log
     stores `thumb: ''` on purpose, the entry screen says no images are stored, and a thumbnail
     left in localStorage on a shared ward tablet outlives the clinician who captured it.

     So the pixels live in a variable. Three things are checked, and the middle one is the
     only one that matters for a patient:

       - the photographs appear, or the change did nothing;
       - localStorage holds no image, however the slot is written. This is the check that
         would catch someone later "fixing" the reload behaviour by persisting the thumbnail;
       - after a reload the figures survive and the photographs do not, with the placeholder
         saying so - which is what the screen promises two paragraphs above. */
  const shots = await pg5.evaluate(`(() => ({
    shown: document.querySelectorAll('.healshot').length,
    placeholders: document.querySelectorAll('.healgone').length,
    raw: localStorage.getItem('wv_healing_slots_v1') || '',
    slotKeys: Object.keys(JSON.parse(localStorage.getItem('wv_healing_slots_v1') || '{}').a || {})
  }))()`)
  check('both slots show the photograph they hold',
        shots.shown === 2 && shots.placeholders === 0,
        JSON.stringify({ shown: shots.shown, placeholders: shots.placeholders }))
  check('a filled slot no longer offers a demo photograph',
        await pg5.evaluate(`document.querySelectorAll('.healoffer').length === 0`))
  check('no image is written to the device',
        !/data:image/i.test(shots.raw) && !/base64/i.test(shots.raw),
        `${shots.raw.length} bytes stored`)
  check('the stored slot carries no pixel field',
        !shots.slotKeys.some(k => /thumb|image_data|png|jpe?g|pixels|data_url/i.test(k)),
        shots.slotKeys.join(','))
  /* A slot is ~500 bytes of figures. A 160 px JPEG thumbnail is ~5 KB as a data URI, so a
     size ceiling catches a pixel field whose name nobody thought to forbid above. */
  check('the stored slots stay the size of figures, not of pictures',
        shots.raw.length < 3000, `${shots.raw.length} bytes`)

  await pg5.reload({ waitUntil: 'domcontentloaded' })
  await pg5.waitForTimeout(1800)
  try {
    if (await pg5.isVisible('#ack1')) { await pg5.check('#ack1'); await pg5.check('#ack2') }
    if (await pg5.isVisible('#enter')) {
      await pg5.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pg5.click('#enter')
    }
  } catch {}
  await pg5.waitForTimeout(1200)
  await pg5.click('#tabHealing')
  await pg5.waitForTimeout(700)
  const reloaded = await pg5.evaluate(`(() => ({
    shown: document.querySelectorAll('.healshot').length,
    placeholders: document.querySelectorAll('.healgone').length,
    text: (document.getElementById('tab-healing') || {}).innerText || ''
  }))()`)
  check('a reload keeps the figures',
        /45\.|cm\u00b2/.test(reloaded.text) && /Sample H/.test(reloaded.text),
        reloaded.text.slice(0, 120).replace(/\s+/g, ' '))
  check('a reload loses the photographs, as the screen says it will',
        reloaded.shown === 0 && reloaded.placeholders === 2,
        JSON.stringify({ shown: reloaded.shown, placeholders: reloaded.placeholders }))
  check('the empty slot says the photograph is not kept',
        /not kept/i.test(reloaded.text), reloaded.text.slice(0, 160).replace(/\s+/g, ' '))
  await ctx5.close()
  } // end: healing

  /* The same button on the pressure-injury arm, where the honest answer is that nothing can
     be measured at all. If this ever starts printing an area, the arm guard has gone. */
  if (want('piarm')) {
  const ctx6 = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pg6 = await ctx6.newPage()
  await pg6.goto(`${APP}?arm=pi`, { waitUntil: 'domcontentloaded' })
  await pg6.waitForTimeout(1800)
  try {
    if (await pg6.isVisible('#ack1')) { await pg6.check('#ack1'); await pg6.check('#ack2') }
    if (await pg6.isVisible('#enter')) {
      await pg6.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pg6.click('#enter')
    }
  } catch {}
  await pg6.waitForTimeout(1200)
  await pg6.click('#tabHealing')
  await pg6.waitForTimeout(700)
  /* The empty slot offers the photograph that belongs in it. The hazard this introduces is
     a picture inside a slot being read as a measurement that exists, so the checks are about
     how it is marked, not only that it is there. */
  const offers = await pg6.evaluate(`(() => ({
    n: document.querySelectorAll('.healoffer').length,
    srcs: [...document.querySelectorAll('.healoffer img')].map(i => i.getAttribute('src')),
    text: [...document.querySelectorAll('.healoffer')].map(o => o.innerText.replace(/\\s+/g, ' ')),
    dashed: [...document.querySelectorAll('.healoffer')]
      .every(o => getComputedStyle(o).borderStyle === 'dashed'),
    stillEmpty: document.querySelectorAll('.healempty').length
  }))()`)
  check('each empty slot offers the photograph that belongs in it',
        offers.n === 2
          && /heal_pi_day0/.test(offers.srcs[0] || '')
          && /heal_pi_day42/.test(offers.srcs[1] || ''),
        JSON.stringify(offers.srcs))
  check('the offered photograph is marked as not captured',
        offers.text.length === 2 && offers.text.every(t => /not captured/i.test(t)),
        JSON.stringify(offers.text.map(t => t.slice(0, 60))))
  check('the offer is drawn as a suggestion, not as a captured photograph',
        offers.dashed && offers.stillEmpty === 2,
        JSON.stringify({ dashed: offers.dashed, nothingCapturedYet: offers.stillEmpty }))

  /* Inside the card its thumbnail read as a photograph already supplied. */
  check('an empty slot offers its demo below the card, not inside it',
        await pg6.evaluate(`!document.querySelector('.healcard .healoffer') && !!document.querySelector('#healSlotA > .healoffer')`))
  await pg6.click('[data-heal-demo="a"]')
  await pg6.waitForFunction(`document.querySelectorAll('.healshot').length >= 1`, null, { timeout: 180000 })
  check('tapping the offer fills that slot and leaves the other offered',
        await pg6.evaluate(`Object.keys(loadHealSlots()).join() === 'a' && document.querySelectorAll('.healoffer').length === 1`))

  await pg6.click('#healDemo')
  await pg6.waitForFunction(`!document.getElementById('healDemo').disabled`, null, { timeout: 180000 })
  await pg6.waitForTimeout(600)
  const demoPi = await pg6.evaluate(`(() => {
    const s = loadHealSlots()
    return { a: s.a || null, b: s.b || null, v: healCompare(s.a || null, s.b || null) }
  })()`)
  check('the pressure-injury demo fills both slots',
        !!(demoPi.a && demoPi.b))
  check('the pressure-injury demo measures neither photograph',
        !!(demoPi.a && demoPi.b
           && demoPi.a.area_state === 'untrained_arm' && demoPi.b.area_state === 'untrained_arm'
           && demoPi.a.area_cm2 === null && demoPi.b.area_cm2 === null),
        JSON.stringify({ a: demoPi.a && demoPi.a.area_state, b: demoPi.b && demoPi.b.area_state,
                         aArea: demoPi.a && demoPi.a.area_cm2, bArea: demoPi.b && demoPi.b.area_cm2 }))
  check('the pressure-injury demo blames the arm, not the ruler or the photograph',
        !demoPi.v.ok && /trained only on diabetic foot ulcer/i.test(demoPi.v.why)
          && !/ruler scale/i.test(demoPi.v.why),
        demoPi.v.why && demoPi.v.why.slice(0, 160))
  check('the pressure-injury demo still dates the pair in order',
        !!(demoPi.a && demoPi.b && demoPi.a.photo_date < demoPi.b.photo_date),
        JSON.stringify({ a: demoPi.a && demoPi.a.photo_date, b: demoPi.b && demoPi.b.photo_date }))
  await ctx6.close()

  /* Pressed on a slow connection. The photograph used to be skipped while the models were still
     arriving, under a message saying both had been analysed. */
  for (const [arm, broken] of [['pi', false], ['dfu', false], ['pi', true]]) {
    const cx = await browser.newContext({ viewport: { width: 900, height: 1200 } }), p = await cx.newPage(), warns = []
    p.on('console', m => { if (/^counter/.test(m.text())) warns.push(m.text().slice(0, 120)) })
    let open; const gate = new Promise(r => { open = r })
    await p.route(/\/tissue\/model\.json/, async r => { await gate; await r.continue().catch(() => {}) })
    await p.route(/\/dfu\/model\/model\.json|\/model\/model\.json/, async r => { if (broken) return r.abort(); await r.continue() })
    await p.goto(`${APP}?arm=${arm}`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800)
    await p.evaluate(`openTab('healing'); document.getElementById('healDemo').click()`)
    const slots = () => p.evaluate(`(s => ({ a: s.a || null, b: s.b || null, note: document.getElementById('healDemoNote').textContent }))(loadHealSlots())`)
    if (broken) {
      await p.waitForFunction(`!document.getElementById('healDemo').disabled`, null, { timeout: 60000 })
      const s = await slots()
      check('if the app cannot load, the demo says so and does not claim to have run', !s.a && !s.b && /could not be loaded/.test(s.note) && !/whole flow/.test(s.note), s.note)
    } else {
      await p.waitForFunction(`!!segModel`, null, { timeout: 90000 }); await p.waitForTimeout(500)
      const early = await slots()
      await p.evaluate(`pickHealPhoto('a', new File(['x'], 'own.jpg', { type: 'image/jpeg' }))`)
      const own = await p.evaluate(`document.body.innerText.includes('still loading') && !loadHealSlots().a`)
      open(); await p.waitForFunction(`!document.getElementById('healDemo').disabled`, null, { timeout: 120000 })
      const s = await slots()
      check(`${arm}: the demo pair waits for the app to finish loading, and says so`, !early.a && !early.b && /still loading/.test(early.note) && own, JSON.stringify(early))
      check(`${arm}: then it fills both slots`, !!(s.a && s.b) && s.a.image !== s.b.image && /whole flow/.test(s.note), JSON.stringify({ a: s.a && s.a.image, b: s.b && s.b.image, n: s.note.slice(0, 60) }))
      if (arm === 'pi') { await p.waitForTimeout(5200); check('the counter raises no hidden error on the pressure-injury side', warns.length === 0, warns[0]) }
    }
    open(); await cx.close()
  }
  } // end: piarm

  /* ── D4. one slot at a time ─────────────────────────────────────────────────────────────

     The pair button does the whole flow in one tap, which is good for reading and wrong as a
     model of the work: a real pair is built at two visits three weeks apart, one slot each.
     Tapping the photograph offered inside a slot does that one step. The assertion worth
     making is not that it works but that it ENDS IN THE SAME PLACE as the button - same area,
     same refusal, same dates - because two routes to one screen that disagree are worse than
     one route. */
  if (want('oneslot')) {
  const ctx7 = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pg7 = await ctx7.newPage()
  await pg7.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pg7.waitForTimeout(1800)
  try {
    if (await pg7.isVisible('#ack1')) { await pg7.check('#ack1'); await pg7.check('#ack2') }
    if (await pg7.isVisible('#enter')) {
      await pg7.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pg7.click('#enter')
    }
  } catch {}
  await pg7.waitForTimeout(1200)
  await pg7.click('#tabHealing')
  await pg7.waitForTimeout(700)

  await pg7.evaluate(`void loadHealDemoOne('a')`)
  await pg7.waitForFunction(`document.querySelectorAll('.healshot').length >= 1`, null, { timeout: 180000 })
  await pg7.waitForTimeout(500)
  const half = await pg7.evaluate(`(() => {
    const s = loadHealSlots()
    return { slots: Object.keys(s), shots: document.querySelectorAll('.healshot').length,
             offers: document.querySelectorAll('.healoffer').length,
             note: (document.getElementById('healDemoNote') || {}).textContent || '' }
  })()`)
  check('filling one slot fills only that slot',
        half.slots.length === 1 && half.slots[0] === 'a'
          && half.shots === 1 && half.offers === 0,
        JSON.stringify({ slots: half.slots, shots: half.shots, offers: half.offers }))
  check('after one slot the screen says the other is still needed',
        /load the other one/i.test(half.note), half.note.slice(0, 140))

  await pg7.evaluate(`void loadHealDemoOne('b')`)
  await pg7.waitForFunction(`document.querySelectorAll('.healshot').length >= 2`, null, { timeout: 180000 })
  await pg7.waitForTimeout(500)
  const oneByOne = await pg7.evaluate(`(() => {
    const s = loadHealSlots()
    return { a: s.a, b: s.b, v: healCompare(s.a || null, s.b || null),
             offers: document.querySelectorAll('.healoffer').length,
             raw: localStorage.getItem('wv_healing_slots_v1') || '' }
  })()`)
  check('two taps leave no demo offer on the screen',
        oneByOne.offers === 0, String(oneByOne.offers))
  /* The same numbers the button produced, asserted against the button's own result rather
     than against a figure typed in here, so the two routes cannot drift apart.

     That makes this the one check that needs another section's result. Run on its own it has
     nothing to compare against, and saying so is better than quietly passing: a cross-route
     check that silently becomes a no-op is worse than no check. */
  if (demo === null) log('    skipped: "one slot at a time lands where the pair button lands"'
                         + ' — needs the healing section; run --only healing,oneslot')
  else check('one slot at a time lands where the pair button lands',
        !!(oneByOne.a && demo.a && oneByOne.b && demo.b)
          && oneByOne.a.area_state === demo.a.area_state
          && oneByOne.b.area_state === demo.b.area_state
          && Math.abs(oneByOne.a.area_cm2 - demo.a.area_cm2) < 0.01
          && oneByOne.a.photo_date === demo.a.photo_date
          && oneByOne.b.photo_date === demo.b.photo_date
          && oneByOne.v.why === demo.v.why,
        JSON.stringify({ oneByOne: oneByOne.a && [oneByOne.a.area_state, oneByOne.a.area_cm2, oneByOne.a.photo_date],
                         button:   demo.a   && [demo.a.area_state,   demo.a.area_cm2,   demo.a.photo_date] }))
  check('the slot-by-slot route writes no image to the device either',
        !/data:image/i.test(oneByOne.raw) && oneByOne.raw.length < 3000,
        `${oneByOne.raw.length} bytes`)
  await ctx7.close()
  } // end: oneslot

  /* ── D5. measuring the wound by hand ────────────────────────────────────────────────────

     Dr Naim refused to accept "outline too small to measure" as the end of the road, and he
     was right: the model failing is not the clinician failing. Sample I already carried a
     scale read off its own printed ruler - the refusal was never about the ruler - but the
     segmenter returned six pixels, and six pixels times a correct scale is 0.13 cm², which is
     worse than refusing. So the wound can now be measured without the model, greatest length
     by greatest perpendicular width, the way a wound unit does it at the bedside.

     The check that earns its place is the last one. Length x width treats the wound as a
     rectangle and runs well above a traced outline of the same wound, so a reduction computed
     across one of each measures the change of instrument. That pair must be refused however
     plausible the number looks. */
  if (want('byhand')) {
  const ctxM = await browser.newContext({ viewport: { width: 900, height: 1400 } })
  const pgM = await ctxM.newPage()
  await pgM.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgM.waitForTimeout(1800)
  try {
    if (await pgM.isVisible('#ack1')) { await pgM.check('#ack1'); await pgM.check('#ack2') }
    if (await pgM.isVisible('#enter')) {
      await pgM.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgM.click('#enter')
    }
  } catch {}
  await pgM.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })

  const tapPair = async (x1, y1, x2, y2) => {
    const r = await pgM.evaluate(`(() => { const b = document.getElementById('viewer').getBoundingClientRect()
      return { x: b.left, y: b.top, w: b.width, h: b.height } })()`)
    const X = u => r.x + u / 448 * r.w, Y = u => r.y + u / 448 * r.h
    await pgM.mouse.click(X(x1), Y(y1)); await pgM.waitForTimeout(140)
    await pgM.mouse.click(X(x2), Y(y2)); await pgM.waitForTimeout(240)
  }
  const openImg = async (src, name) => {
    await pgM.evaluate(`(document.querySelector('[data-tab="findings"]') || { click(){} }).click()`)
    await pgM.evaluate(`(async () => { const i = new Image(); i.src = '${src}'; await i.decode()
      await useImage(i, '${name}') })()`)
    await pgM.waitForTimeout(700)
  }

  await openImg('samples/heal_dfu_day21.jpg', 'Sample I (healing, 3 weeks on)')
  check('the hand measurement is offered but inert until a scale is set',
        await pgM.evaluate(`(() => { const b = document.getElementById('measBtn')
          return !!b && b.disabled && /needs a scale/i.test(document.getElementById('measHint').textContent) })()`))

  /* The note about an uncertain outline must name a button the reader can see. */
  const note = await pgM.evaluate(`(() => { const n = document.getElementById('segUnsure'), was = n.className; n.classList.remove('hidden')
    const see = () => { const b = [...n.querySelectorAll('b')].filter(e => e.offsetParent).map(e => e.textContent), btn = [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => e.textContent.trim()); return { b, ok: b.length === 1 && btn.includes(b[0]), t: n.innerText } }
    const pub = see(); document.body.classList.add('detail-full'); const label = document.getElementById('boxBtn').textContent, full = see(); document.body.classList.remove('detail-full'); n.className = was; return { pub, full, label } })()`)
  check('the uncertain-outline note names a button a clinician can see', note.pub.ok && note.pub.b[0] === 'Measure the wound myself' && /do not rely on the tissue percentages/.test(note.pub.t), JSON.stringify(note.pub))
  check('and the study team still sees the button that redraws the outline', note.full.ok && note.full.b[0] === note.label && !/Take the photo again/.test(note.full.t), JSON.stringify(note.full))

  /* The length box has no default: an untouched 1 beside 5 cm of ruler gave an area 25 times too small. */
  const sc = () => pgM.evaluate(`({ v: document.getElementById('scaleCm').value, bad: document.getElementById('scaleCm').getAttribute('aria-invalid'), focus: document.activeElement.id, picking, px: pxPerCm, btn: document.getElementById('scaleBtn').textContent, toast: document.getElementById('toast').textContent })`)
  await pgM.click('#scaleBtn'); let s0 = await sc()
  check('the ruler length starts empty, and the scale asks for it first', s0.v === '' && s0.bad === 'true' && s0.focus === 'scaleCm' && !s0.picking && /Type the true length/.test(s0.toast), JSON.stringify(s0))
  await tapPair(100, 300, 200, 300); check('tapping the photograph then sets nothing', (await sc()).px === null)
  await pgM.fill('#scaleCm', '0'); await pgM.click('#scaleBtn'); check('nor does a length of nought', !(await sc()).picking)
  await pgM.fill('#scaleCm', '5'); check('typing clears the red box', (await sc()).bad === null)
  await pgM.click('#scaleBtn'); await pgM.fill('#scaleCm', ''); await tapPair(100, 300, 200, 300); s0 = await sc()
  check('a length cleared before the second tap is asked for again, not taken as 1', s0.px === null && s0.picking && s0.bad === 'true', JSON.stringify(s0))
  await pgM.fill('#scaleCm', '5'); await tapPair(100, 300, 200, 300); s0 = await sc()
  check('with a length typed, the scale is set from it', Math.abs(s0.px - 20) < .5 && s0.btn === 'Reset scale', JSON.stringify(s0))
  await pgM.click('#scaleBtn'); check('and it can be reset on the same photograph without typing again', (await sc()).picking); await pgM.click('#scaleBtn')
  await openImg('samples/heal_dfu_day21.jpg', 'Sample I (healing, 3 weeks on)'); s0 = await sc()
  check('a new photograph does not inherit the length typed for the last one', s0.v === '' && s0.px === null, JSON.stringify(s0))

  await pgM.evaluate(`(() => { pxPerCm = demoScalePxPerCm('431,806,1255,787,17'); showWound(lastSeg); renderMeasUi() })()`)
  check('a scale enables it',
        await pgM.evaluate(`!document.getElementById('measBtn').disabled`))

  await pgM.click('#measBtn')
  check('it asks for the length first',
        /longest part/i.test(await pgM.evaluate(`document.getElementById('measBtn').textContent`)))
  await tapPair(32, 215, 300, 215)
  check('then for the width, at a right angle',
        /widest point/i.test(await pgM.evaluate(`document.getElementById('measBtn').textContent`))
          && /right angle/i.test(await pgM.evaluate(`document.getElementById('measHint').textContent`)))
  await tapPair(165, 196, 165, 240)

  const hand = await pgM.evaluate(`(() => ({
    len: manualMeas && +manualMeas.lenCm.toFixed(2), wid: manualMeas && +manualMeas.widCm.toFixed(2),
    area: manualMeas && +manualMeas.areaCm2.toFixed(2),
    val: (document.getElementById('sizeVal') || {}).textContent || '',
    hint: (document.getElementById('sizeHint') || {}).textContent || '' }))()`)
  /* The model refused this photograph outright; the hand measurement must produce a real
     number on it, in the range a leg wound actually occupies. */
  check('a photograph the outline model refused can be measured by hand',
        hand.area > 5 && hand.area < 400
          && Math.abs(hand.area - hand.len * hand.wid) < 0.05,
        JSON.stringify(hand.area))
  check('the readout says the clinician measured it, not the model',
        /by hand/i.test(hand.val) && /You measured this, not the model/i.test(hand.hint),
        hand.val)
  check('the readout names the convention and that it overestimates',
        /length .{0,3} width treats the wound as a rectangle/i.test(hand.hint.replace(/\s+/g, ' '))
          && /27 %/.test(hand.hint), hand.hint.slice(0, 180).replace(/\s+/g, ' '))

  /* Two marks on the photograph do not move when the scale is corrected; the centimetres must. */
  const rescale = async cm => { await pgM.fill('#scaleCm', String(cm)); await pgM.click('#scaleBtn'); await tapPair(100, 100, 200, 100); await pgM.waitForTimeout(300) }
  const mm = () => pgM.evaluate(`({ l: manualMeas.lenCm, w: manualMeas.widCm, a: manualMeas.areaCm2, px: pxPerCm, val: document.getElementById('sizeVal').textContent, hint: document.getElementById('measHint').textContent, toast: document.getElementById('toast').textContent, note: referText() })`)
  const px0 = await pgM.evaluate('pxPerCm'); await rescale(1); const m1 = await mm(); await rescale(5); const m5 = await mm()
  check('correcting the scale corrects a size measured by hand', Math.abs(m5.a / m1.a - 25) < .01 && Math.abs(m5.l - hand.len * px0 / m5.px) < .1, JSON.stringify([m1, m5]).slice(0, 300))
  check('the readout, the hint and the referral note all show the corrected size', [m5.val, m5.hint].every(t => t.includes(`${m5.l.toFixed(1)} \u00d7 ${m5.w.toFixed(1)} cm`)) && m5.note.includes(`${m5.l.toFixed(1)} x ${m5.w.toFixed(1)} cm`) && /Your measurement is now/.test(m5.toast), JSON.stringify([m5.val, m5.hint, m5.toast]))
  await pgM.evaluate(`(() => { window.__s = [lastSeg.found, lastSeg.diamPx]; lastSeg.found = true; lastSeg.diamPx = 200 })()`); await rescale(30)
  check('a length that makes the wound impossibly large is questioned, not just confirmed', /check the length you typed/.test((await mm()).toast), (await mm()).toast)
  await pgM.evaluate(`[lastSeg.found, lastSeg.diamPx] = window.__s`); await pgM.fill('#scaleCm', String(100 / px0)); await pgM.click('#scaleBtn'); await tapPair(100, 100, 200, 100)
  check('and back at the first scale the size is the first size', Math.abs((await mm()).a - hand.area) < hand.area * .02, JSON.stringify([(await mm()).a, hand.area]))

  await pgM.evaluate(`(document.querySelector('[data-tab="healing"]') || { click(){} }).click()`)
  await pgM.evaluate(`captureHealSlot('b')`)
  await pgM.waitForTimeout(300)
  const slotB = await pgM.evaluate(`JSON.stringify(loadHealSlots().b)`).then(JSON.parse)
  check('the slot records the hand measurement and its two axes',
        slotB.area_source === 'manual' && slotB.area_state === 'measured'
          && slotB.len_cm > 0 && slotB.wid_cm > 0 && slotB.area_cm2 > 0,
        JSON.stringify([slotB.area_source, slotB.area_state, slotB.area_cm2]))

  /* A model-measured earlier photograph beside the hand-measured later one. */
  await openImg('samples/heal_dfu_day0.jpg', 'Sample H (healing, first visit)')
  await pgM.evaluate(`(() => { pxPerCm = demoScalePxPerCm('527,280,911,280,9'); showWound(lastSeg) })()`)
  await pgM.evaluate(`(document.querySelector('[data-tab="healing"]') || { click(){} }).click()`)
  await pgM.evaluate(`(() => { captureHealSlot('a')
    const o = loadHealSlots(); o.a.photo_date = '2026-11-29'; saveHealSlots(o) })()`)
  await pgM.waitForTimeout(250)
  const mixed = await pgM.evaluate(`(() => { const s = loadHealSlots()
    return { a: s.a.area_source, b: s.b.area_source, v: healCompare(s.a, s.b) } })()`)
  check('a hand measurement is never compared with a model outline',
        mixed.a === 'model' && mixed.b === 'manual' && mixed.v.ok === false
          && /measured by hand/i.test(mixed.v.why) && /outline model/i.test(mixed.v.why),
        JSON.stringify(mixed.v.why || '').slice(0, 160))
  check('and the refusal says how to fix it rather than just refusing',
        /measure the earlier one by hand as well/i.test(mixed.v.why || ''),
        (mixed.v.why || '').slice(0, 200))

  /* Both by hand: a real comparison out of a pair the app used to refuse entirely. */
  await openImg('samples/heal_dfu_day0.jpg', 'Sample H (healing, first visit)')
  await pgM.evaluate(`(() => { pxPerCm = demoScalePxPerCm('527,280,911,280,9'); showWound(lastSeg); renderMeasUi() })()`)
  await pgM.click('#measBtn')
  await tapPair(100, 207, 335, 207)
  await tapPair(215, 180, 215, 235)
  await pgM.evaluate(`(document.querySelector('[data-tab="healing"]') || { click(){} }).click()`)
  /* Both ends are pinned, not just the earlier one. Dating the later slot from today's clock
     made the interval grow by a day each midnight, and the 21 asserted below duly failed the
     morning after it was written. A check that depends on the date it is run on tests the
     calendar. */
  await pgM.evaluate(`(() => { captureHealSlot('a')
    const o = loadHealSlots(); o.a.photo_date = '2026-11-29'; o.b.photo_date = '2026-12-20'
    saveHealSlots(o) })()`)
  await pgM.waitForTimeout(300)
  const both = await pgM.evaluate(`(() => { const s = loadHealSlots()
    return { a: s.a.area_source, b: s.b.area_source, v: healCompare(s.a, s.b) } })()`)
  check('two hand measurements do compare, and give a real reduction',
        both.a === 'manual' && both.b === 'manual' && both.v.ok === true
          && both.v.days === 21 && both.v.par > 0 && both.v.a > both.v.b,
        JSON.stringify(both.v))

  /* The measurement belongs to the photograph it was taken on. Carrying it onto the next
     image would attach one wound's axes to another's picture. */
  await openImg('samples/heal_dfu_day21.jpg', 'Sample I (healing, 3 weeks on)')
  check('a new photograph clears the hand measurement',
        await pgM.evaluate(`manualMeas === null && measuring === 0
          && document.getElementById('measBtn').disabled === true`))
  await ctxM.close()
  } // end: byhand


  if (want('slotscale')) {
  /* ── D9. the scale and the measurement live on the slot ─────────────────────────────────

     v11.61 put the remedy on the slot but reached it by jumping to the Findings tab and arming
     the tool there. Dr Naim rejected that twice, and reverting it put the dead end back. The
     controls are now on the slot itself, working on its own 448 px view, which is the same
     coordinate space px_per_cm was always expressed in -- so none of the measurement maths
     changed, only where the tapping happens.

     The check that earns its place is the scale-afterwards one. The screen now tells the
     clinician a scale can be set later; that is only true because the outline's pixel COUNT is
     kept at capture, and if anyone drops size_px the sentence silently becomes a lie while
     every other check still passes. */
  const ctxS = await browser.newContext({ viewport: { width: 900, height: 1700 } })
  const pgS = await ctxS.newPage()
  const sErrs = []
  pgS.on('pageerror', e => sErrs.push(String(e).slice(0, 140)))
  await pgS.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgS.waitForTimeout(1800)
  try {
    if (await pgS.isVisible('#ack1')) { await pgS.check('#ack1'); await pgS.check('#ack2') }
    if (await pgS.isVisible('#enter')) {
      await pgS.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgS.click('#enter')
    }
  } catch {}
  await pgS.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })
  await pgS.evaluate(`(document.querySelector('[data-tab="healing"]') || { click(){} }).click()`)
  await pgS.waitForTimeout(400)

  check('the slots are named for the dressing, not for which is earlier',
        await pgS.evaluate(`[...document.querySelectorAll('.healhd')].map(e => e.textContent.trim()).join('/')`)
          === 'Pre-dressing image/Post-dressing image')

  await pgS.evaluate(`loadHealDemo()`)
  await pgS.waitForTimeout(14000)
  check('every captured slot carries its own view and its own tools',
        await pgS.evaluate(`document.querySelectorAll('[data-heal-view]').length === 2
                            && document.querySelectorAll('[data-heal-scale]').length === 2`))

  const tapS = async (w, x1, y1, x2, y2) => {
    const sel = `[data-heal-view="${w}"]`
    await pgS.evaluate(`document.querySelector('${sel}').scrollIntoView({ block: 'center' })`)
    await pgS.waitForTimeout(200)
    const r = await pgS.evaluate(`(() => { const b = document.querySelector('${sel}').getBoundingClientRect()
      return { x: b.left, y: b.top, w: b.width, h: b.height } })()`)
    const X = u => r.x + u / 448 * r.w, Y = u => r.y + u / 448 * r.h
    await pgS.mouse.click(X(x1), Y(y1)); await pgS.waitForTimeout(160)
    await pgS.mouse.click(X(x2), Y(y2)); await pgS.waitForTimeout(350)
  }
  await pgS.click('[data-heal-measure="b"]'); await pgS.waitForTimeout(300)
  check('arming the measurement does not move the clinician to another tab',
        await pgS.evaluate(`[...document.querySelectorAll('[id^=tab-]')]
          .filter(e => !e.classList.contains('hidden')).map(e => e.id).join(',')`) === 'tab-healing')
  await tapS('b', 100, 207, 335, 207); await tapS('b', 215, 180, 215, 235)
  const measured = await pgS.evaluate(`(() => { const s = loadHealSlots().b
    return { src: s.area_source, area: s.area_cm2 && +s.area_cm2.toFixed(2), state: s.area_state,
             tab: [...document.querySelectorAll('[id^=tab-]')].filter(e => !e.classList.contains('hidden')).map(e => e.id).join(',') } })()`)
  check('a slot the outline model refused can be measured where it is shown',
        measured.src === 'manual' && measured.area > 20 && measured.state === 'measured'
          && measured.tab === 'tab-healing', JSON.stringify(measured))

  check('the later photograph starts with no ruler length', await pgS.inputValue('[data-heal-cm="b"]') === '')
  /* Beside the same wound measured by hand three weeks before: the app rightly refuses to compare a hand size with a traced one. */
  await pgS.evaluate(`window.__was = { ...loadHealSlots().b, photo_date: isoDaysAgo(21) }`)
  const hb = () => pgS.evaluate(`(() => { const s = loadHealSlots().b, r = healCompare(window.__was, s); return { l: s.len_cm, w: s.wid_cm, a: s.area_cm2, d: s.diam_cm, px: s.px_per_cm, src: s.area_source, par: r.par, rb: r.b, txt: document.getElementById('healSlotB').textContent, toast: document.getElementById('toast').textContent } })()`)
  const reB = async cm => { await pgS.fill('[data-heal-cm="b"]', String(cm)); await pgS.click('[data-heal-scale="b"]'); await pgS.waitForTimeout(200); await tapS('b', 100, 100, 200, 100) }
  const b0 = await hb(); await reB(2); const b2 = await hb(); await reB(4); const b4 = await hb()
  check('correcting the scale on a slot corrects its hand measurement', b4.src === 'manual' && Math.abs(b4.l / b2.l - 2) < .03 && Math.abs(b4.a / b2.a - 4) < .1 && b4.d === b4.l && Math.abs(b2.l * b2.px - b0.l * b0.px) < .01, JSON.stringify([b0, b2, b4]).slice(0, 400))
  check('and the healing percentage and the screen follow it', Math.abs(b4.par - 100 * (1 - b4.a / b0.a)) < .01 && Math.abs(b2.par - 100 * (1 - b2.a / b0.a)) < .01 && b4.txt.includes(b4.a.toFixed(2)) && /Your measurement is now/.test(b4.toast), JSON.stringify([b4.par, b2.par, b4.toast]))

  /* Strip the scale off the earlier slot but keep its pixel count, which is exactly the state
     a photograph captured without a ruler lands in. */
  const after = await pgS.evaluate(`(() => { const o = loadHealSlots()
    o.a.px_per_cm = null; o.a.area_cm2 = null; o.a.area_state = 'no_scale'; o.a.area_source = 'model'
    saveHealSlots(o); renderHealing()
    return { sizePx: o.a.size_px, cleared: o.a.area_cm2 } })()`)
  check('the outline pixel count survives capture, so a later scale has something to work on',
        after.sizePx > 0, JSON.stringify(after))
  /* Typed, not assigned. An assignment to .value fires no input event, so this check used to
     pass over the very defect it was meant to cover: pressing "Set scale" re-renders the slot,
     and the re-render rebuilt the box from s.scale_cm -- which is written only once a scale
     HAS been set. The number typed a moment earlier was discarded, the box fell back to 1,
     and the tap that followed divided by 1 cm. Dr Naim's screenshot showed the box reading 1
     with his own figure gone. Both the surviving value and the resulting px/cm are asserted,
     because an area alone comes out plausible-looking at the wrong scale. */
  /* No default length: an untouched 1 on one photograph makes an unchanged wound look nearly healed. */
  const hs = () => pgS.evaluate(`(() => { const e = document.querySelector('[data-heal-cm="a"]'); return { v: e.value, bad: e.getAttribute('aria-invalid'), focus: document.activeElement === e, pick: !!healPick, px: loadHealSlots().a.px_per_cm, toast: document.getElementById('toast').textContent } })()`)
  let h0 = await hs(); check('the earlier photograph starts with no ruler length', h0.v === '')
  await pgS.click('[data-heal-scale="a"]'); h0 = await hs()
  check('Set scale asks for the length first', h0.bad === 'true' && h0.focus && !h0.pick && /Type the true length/.test(h0.toast), JSON.stringify(h0))
  await tapS('a', 132, 140, 228, 140); check('tapping the photograph then sets nothing on the slot', !(await hs()).px)
  await pgS.fill('[data-heal-cm="a"]', '4'); check('typing clears the red box on the slot', (await hs()).bad === null)
  await pgS.click('[data-heal-scale="a"]'); await pgS.waitForTimeout(200); await pgS.fill('[data-heal-cm="a"]', ''); await tapS('a', 132, 140, 228, 140); h0 = await hs()
  check('a slot length cleared before the second tap is asked for again', !h0.px && h0.pick && h0.bad === 'true', JSON.stringify(h0))
  await pgS.click('[data-heal-scale="a"]'); await pgS.waitForTimeout(200); check('the scale can still be cancelled with the box empty', !(await hs()).pick)
  await pgS.fill('[data-heal-cm="a"]', '9')
  await pgS.click('[data-heal-scale="a"]'); await pgS.waitForTimeout(250)
  check('the typed length survives pressing Set scale',
        await pgS.inputValue('[data-heal-cm="a"]') === '9')
  await tapS('a', 132, 140, 228, 140)
  const rescued = await pgS.evaluate(`(() => { const s = loadHealSlots().a
    return { px: s.px_per_cm && +s.px_per_cm.toFixed(2), area: s.area_cm2 && +s.area_cm2.toFixed(2),
             state: s.area_state } })()`)
  check('setting the scale afterwards really does produce an area, as the screen promises',
        rescued.px > 0 && rescued.area > 0 && rescued.state === 'measured', JSON.stringify(rescued))
  /* 96 px across a 9 cm object. Read against 1 cm it would be 96 px/cm and the area ~80x small. */
  check('the scale is computed against the length the clinician typed, not against 1 cm',
        Math.abs(rescued.px - 96 / 9) < 0.2, JSON.stringify(rescued))

  /* A slot refused as "sparse" cannot be rescued by a ruler, however good: its outline covers
     fewer than 150 of the model's cells. Promising an area there sends the clinician round a
     loop that never closes, and scaling that pixel count wrote a figure of a fraction of a
     square centimetre into a slot whose state still said the outline was too small to measure. */
  const sparseHint = await pgS.evaluate(`(() => { const o = loadHealSlots()
    o.b.area_source = 'model'; o.b.area_state = 'sparse'; o.b.area_cm2 = null; o.b.px_per_cm = null
    saveHealSlots(o); renderHealing()
    const c = document.querySelector('[data-heal-measure="b"]').closest('.healtools')
    return c.nextElementSibling.textContent.trim() })()`)
  check('a slot the outline refused is pointed at the hand measurement, not at a scale',
        /Measure length/.test(sparseHint) && !/set one to get an area/.test(sparseHint), sparseHint)
  await pgS.fill('[data-heal-cm="b"]', '5')
  await pgS.click('[data-heal-scale="b"]'); await pgS.waitForTimeout(250)
  await tapS('b', 150, 300, 250, 300)
  const sparseAfter = await pgS.evaluate(`(() => { const s = loadHealSlots().b
    return { px: s.px_per_cm && +s.px_per_cm.toFixed(2), area: s.area_cm2, state: s.area_state } })()`)
  check('a scale on a refused slot sets the scale and nothing else',
        sparseAfter.px === 20 && sparseAfter.area === null && sparseAfter.state === 'sparse',
        JSON.stringify(sparseAfter))

  /* ── the file picker on the slot ──────────────────────────────────────────────────────────
     The slot used to take a photograph only by way of the Analysis tab. Choosing a file here
     runs the same pipeline -- fileToImage, which honours the EXIF orientation tag a phone
     writes on a portrait shot -- and captures when the analysis lands, not before. */
  await pgS.evaluate(`(() => { const o = loadHealSlots(); delete o.a; delete o.b; saveHealSlots(o)
    healThumbs.a = healThumbs.b = null; healViews.a = healViews.b = null
    healCm = { a: null, b: null }; renderHealing() })()`)
  await pgS.waitForTimeout(300)
  check('an empty slot offers a file picker, and does not call it an upload',
        await pgS.evaluate(`(() => { const e = document.querySelector('[data-heal-file="a"]')
          return !!e && /Choose a photograph/.test(e.textContent) })()`))
  check('the picker is a real file input, so the photograph never leaves the device',
        await pgS.evaluate(`(() => { const i = document.querySelector('[data-heal-input="a"]')
          return !!i && i.type === 'file' && /image/.test(i.accept) })()`))
  await pgS.setInputFiles('[data-heal-input="a"]', 'dfu/samples/heal_dfu_day0.jpg')
  await pgS.waitForTimeout(14000)
  const picked = await pgS.evaluate(`(() => { const s = loadHealSlots().a
    if (!s) return { captured: false }
    return { captured: true, image: s.image, size_px: s.size_px, state: s.area_state,
             view: !!healViews.a, btn: document.querySelector('[data-heal-file="a"]').textContent.trim(),
             tab: [...document.querySelectorAll('[id^=tab-]')].filter(e => !e.classList.contains('hidden')).map(e => e.id).join(',') } })()`)
  /* The file name can be a patient's name, and the slot stays on a shared device. */
  await pgS.setInputFiles('[data-heal-input="a"]', { name: 'AHMAD 900101-14-5555.jpg', mimeType: 'image/jpeg', buffer: readFileSync('dfu/samples/heal_dfu_day0.jpg') })
  await pgS.waitForFunction(`healNames.a.startsWith('AHMAD') && lastSeg`, null, { timeout: 60000 }); await pgS.waitForTimeout(300)
  const nm = () => pgS.evaluate(`({ kept: /AHMAD|900101/.test(JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })), shown: /AHMAD/.test(document.getElementById('healSlotA').textContent), figures: (loadHealSlots().a || {}).size_px > 0 })`)
  await pgS.fill('[data-heal-cm="a"]', '7'); await pgS.click('[data-heal-scale="a"]'); await pgS.waitForTimeout(200)
  await pgS.setInputFiles('[data-heal-input="a"]', { name: 'AHMAD two.jpg', mimeType: 'image/jpeg', buffer: readFileSync('dfu/samples/heal_dfu_day0.jpg') })
  await pgS.waitForFunction(`healNames.a === 'AHMAD two.jpg'`, null, { timeout: 60000 }); await pgS.waitForTimeout(300)
  h0 = await hs(); check('a new photograph on the slot starts with an empty length and no half-set scale', h0.v === '' && !h0.pick && !h0.px, JSON.stringify(h0))
  const nm1 = await nm(); check('a photograph’s file name is shown while the page is open and never stored', nm1.shown && !nm1.kept && nm1.figures, JSON.stringify(nm1))
  await pgS.evaluate(`(() => { const o = loadHealSlots(); o.a.photo_date = '2026-03-13'; saveHealSlots(o); const r = JSON.parse(localStorage.wv_healing_slots_v1); r.a.image = 'AHMAD 900101-14-5555.jpg'; r.b = { ...r.a, image: 'Sample I (healing, 3 weeks on)' }; localStorage.wv_healing_slots_v1 = JSON.stringify(r) })()`)
  { const p2 = await pgS.context().newPage(); await p2.goto(pgS.url(), { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(800)
    const old = await p2.evaluate(`({ raw: localStorage.wv_healing_slots_v1, a: loadHealSlots().a, b: loadHealSlots().b, all: JSON.stringify({ ...localStorage }) })`)
    check('a name stored by an older version is wiped on opening, and the figures and date are kept', !/AHMAD|900101/.test(old.all) && old.a.size_px > 0 && old.a.photo_date === '2026-03-13' && old.b.image === 'Sample I (healing, 3 weeks on)', old.raw.slice(0, 300)); await p2.close() }
  check('choosing a file analyses it and captures it into the slot it was chosen on',
        picked.captured && picked.size_px > 0 && picked.view === true, JSON.stringify(picked))
  check('choosing a file leaves the clinician on the healing tab',
        picked.tab === 'tab-healing', picked.tab)
  check('a filled slot offers to replace its photograph',
        /Choose a different photograph/.test(picked.btn || ''), picked.btn)
  check('no page error while measuring on the slot', sErrs.length === 0, sErrs.join(' | '))
  await ctxS.close()

  } // end: slotscale

  if (want('unfinished')) {
  /* ── D9b. the case in hand ──────────────────────────────────────────────────────────────
     Work must survive a flat battery without one patient's answers ever reaching another's
     grade, on a device several people share. So most of what follows is about what is NOT
     shown, NOT used and NOT kept. */
  const ctxU = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pgU = await ctxU.newPage()
  const uErrs = []
  pgU.on('pageerror', e => uErrs.push(String(e).slice(0, 160)))
  const openU = async (arm = 'dfu', models = true) => {
    await pgU.goto(`${APP}?arm=${arm}`, { waitUntil: 'domcontentloaded' })
    if (await pgU.isVisible('#enter')) { await pgU.check('#ack1'); await pgU.check('#ack2'); await pgU.click('#enter') }
    if (models) await pgU.waitForFunction(`!/Preparing/.test(document.getElementById('modelPill').textContent)`, null, { timeout: 120000 })
  }
  const J = x => pgU.evaluate(x), txt = id => pgU.innerText('#' + id)
  const press = (act, v) => J(`document.querySelector('#tab-grading [data-c="${act}"]${v ? `[data-v="${v}"]` : ''}')?.click()`)   // a missing button fails the next check by name
  const pick = (id, v) => pgU.selectOption(`#askFind select[data-f="${id}"]`, v)
  const stored = () => J(`JSON.parse(localStorage.getItem('wv_cases_v1') || '[]')`)
  const loadU = (file, name) => J(`(async () => { const i = new Image(); i.src = 'samples/${file}'; await i.decode(); await useImage(i, '${name}') })()`)
  const goG = () => pgU.click('#tabGrading')
  /* Looked for on its own tab, and then back: from Grading it is out of sight either way. */
  const noNoteU = async () => { await pgU.click('#tabReferral'); const r = !(await pgU.isVisible('#referCard')) && await pgU.isVisible('#referWait'); await goG(); return r && !(await pgU.isVisible('#referGo')) }
  const same = (x, y) => JSON.stringify(Object.entries(x).sort()) === JSON.stringify(Object.entries(y).sort())

  await openU(); await goG()
  check('an empty Grading tab says what to do first and that nothing is lost',
        /Nothing to grade yet/.test(await txt('gradeWait')) && /nothing can be lost/.test(await txt('gradeWait')))
  check('and does not ask about a case nobody started',
        !(await pgU.isVisible('#caseBar')) && !(await pgU.isVisible('#casePanel')) && !(await pgU.isVisible('#caseEnd')))
  await press('nophoto')
  await pick('ulcer', 'yes'); await pick('depth', 'tendon'); await pick('gangrene', 'none')
  check('the questions can be answered, and a grade reached, with no photograph',
        /Wagner 2/.test(await txt('ruleOut')) || /Wagner/.test(await txt('ruleOut')) && /outstanding|answer/.test(await txt('gradeBody')))
  check('Findings stays empty when there is no photograph', !(await pgU.isVisible('#decide')) && await J(`document.getElementById('decide').classList.contains('hidden')`))
  check('the referral note says no photograph was taken', /Size: not measured \(no photograph taken\)/.test(await pgU.inputValue('#refText')))
  await pgU.selectOption('#caseBar [data-cs="side"]', 'Left'); await pgU.selectOption('#caseBar [data-cs="site"]', 'Heel')
  await J(`document.getElementById('refHx').value = 'TYPED-HISTORY'; document.getElementById('refHx').oninput()`)
  const code = await J(`kase.code`)
  check('the case is named by code, foot and site', new RegExp(code + '.*left heel').test(await txt('caseBar')))
  const st1 = await stored(), raw1 = await J(`localStorage.getItem('wv_cases_v1')`)
  check('the answers are on the device', st1.length === 1 && st1[0].a.depth === 'tendon' && st1[0].a.side === 'Left')
  check('nothing typed, no photograph and no file name is kept with them',
        !/TYPED|image|jpg|data:/.test(raw1) && Object.keys(st1[0]).sort().join() === 'a,check,code,demo,g,started,touched', raw1.slice(0, 160))
  const t1 = st1[0].touched; await pgU.waitForTimeout(30); await goG(); await J('renderDecide()')
  check('redrawing the screen does not restart the 12 hours', (await stored())[0].touched === t1)

  /* The battery dies. */
  await openU()
  check('after a reload the app opens on the unfinished case', await pgU.isVisible('#casePanel') && /Your work is still here/.test(await txt('casePanel')))
  const ask = await txt('tab-grading')
  check('it names the case, and says what was not kept', ask.includes(code) && /left heel/.test(ask) && /3 of 9 answers/.test(ask) && /photo.*Findings.*referral note were not kept/.test(ask))
  check('no answer is shown or used until the patient is confirmed',
        !/tendon|Ulcer present/i.test(ask) && await J(`Object.keys(answers.dfu).length === 0`) && !(await pgU.isVisible('#gradeCard')) && await noNoteU())
  await press('open', code)
  check('confirming brings every answer back', same(await J(`answers.dfu`), st1[0].a) && await pgU.isVisible('#gradeCard'))

  /* The wrong patient was opened: two more answers were given, one of them a change. */
  await pick('ptb', 'pos'); await pick('depth', 'bone')
  await press('wrong')
  check('asking changes nothing', /added 2 answers/.test(await txt('casePanel')) && await J(`answers.dfu.depth === 'bone'`) && !(await pgU.isVisible('#gradeCard')))
  await press('wrongno')
  check('"right patient" carries on untouched', await J(`answers.dfu.ptb === 'pos' && kase.code === '${code}'`) && await pgU.isVisible('#gradeCard'))
  await press('wrong'); await press('wrongyes')
  const split = await stored(), old = split.find(c => c.code === code), fresh = split.find(c => c.code !== code)
  check('the first case goes back to exactly how it was opened', old && same(old.a, st1[0].a), JSON.stringify(old))
  check('only what was added moves, and none of it is in use',
        fresh && fresh.check.length === 2 && await J(`Object.keys(answers.dfu).length === 0`) && !(await pgU.isVisible('#gradeCard')) && await noNoteU())
  await openU()
  check('a flat battery at that point loses neither case', (await stored()).length === 2 && /2 cases/.test(await txt('casePanel')))
  const other = fresh.code
  await press('open', other)
  check('answers still to check are still held back after a reload', /Check these/.test(await txt('casePanel')) && await J(`Object.keys(answers.dfu).length === 0`))
  await press('chkno', '0'); await press('chkyes', '0')
  check('a removed answer is gone and a confirmed one is used', await J(`Object.keys(answers.dfu).length === 1`) && await pgU.isVisible('#gradeCard'), await J(`JSON.stringify(answers.dfu)`))

  /* Photographs. The case's own button joins the case; any other new photograph still asks. */
  await J(`abxGates.allergy = 'severe'; renderDecide()`)
  const [fc] = await Promise.all([pgU.waitForEvent('filechooser'), pgU.click('#caseBar [data-c="gal"]')])
  const jpg = Buffer.from(await (await fetch(`${APP}samples/sloughy_heel_ulcer.jpg`)).arrayBuffer())
  await fc.setFiles({ name: 'ward.jpg', mimeType: 'image/jpeg', buffer: jpg })
  await pgU.waitForFunction(`currentImg && lastPred`, null, { timeout: 60000 })
  check('a photograph taken inside a case joins it, on the same tab, with the allergy kept',
        await J(`abxGates.allergy === 'severe' && !referStale && Object.keys(answers.dfu).length === 1`) && await pgU.isVisible('#gradeCard'))
  await loadU('large_ankle_ulcer.jpg', 'next.jpg'); await goG()
  check('any other new photograph still asks whose it is', await pgU.isVisible('#refGate') && await J(`Object.keys(answers.dfu).length === 0`))
  await J(`document.getElementById('refNew').click()`)
  check('a new patient clears the last case and takes a new code', !(await stored()).some(c => c.code === other) && await J(`kase.code !== '${other}'`))

  /* A photograph open when the wrong patient is found. */
  await pick('ulcer', 'yes'); await press('wrong'); await press('wrongyes')
  check('the open photograph is one of the things to check', /photo now open/i.test(await txt('casePanel')))
  await press('photono')
  check('removing it takes it off every screen', await J(`!currentImg && !lastPred && document.getElementById('analyse').classList.contains('hidden') && document.getElementById('decide').classList.contains('hidden')
        && !document.getElementById('imgCanvas').getContext('2d').getImageData(0, 0, 448, 448).data.some(Boolean)`))
  await press('chkyes', '0')

  /* Closed while the photograph is still being read. */
  await J(`(async () => { const i = new Image(); i.src = 'samples/large_ankle_ulcer.jpg'; await i.decode(); photoForCase = true; window.__run = useImage(i, 'x.jpg'); renderDecide(); caseFinish(); await window.__run })()`)
  check('a photograph closed mid-reading does not come back', await J(`!currentImg && !lastPred && ['analyse','results','woundPanel','decide'].every(id => document.getElementById(id).classList.contains('hidden'))`))
  check('finishing clears that case and leaves the other', (await stored()).map(c => c.code).join() === code, JSON.stringify(await stored()))

  /* Twelve hours, damaged storage, and a browser that will not store. */
  await J(`localStorage.setItem('wv_cases_v1', JSON.stringify([{ code:'A3C4', started:1, touched: Date.now() - 12.1 * 3600e3, a:{ ulcer:'yes' }, g:{}, check:[] }]))`)
  await openU('dfu', false)
  check('after 12 hours the case is gone from the device, not only from the screen',
        !(await pgU.isVisible('#casePanel')) && await J(`localStorage.getItem('wv_cases_v1') === null`))
  await J(`localStorage.setItem('wv_cases_v1', JSON.stringify([{ code:'A3C4', started:Date.now(), touched: Date.now(), a:{ ulcer:'maybe', depth:'bone', site:'<img src=x>' }, g:{ allergy:'zzz' }, check:[{ k:'a', id:'nope', v:'x' }] }, 5, { code:'<b>' }]))`)
  await openU('dfu', false)
  check('an answer the questions no longer offer is dropped, not shown', /1 of 9 answers/.test(await txt('casePanel')) && !(await txt('casePanel')).includes('<img'))
  await press('open', 'A3C4')
  check('and never reaches the grade', await J(`JSON.stringify([answers.dfu, abxGates])`) === '[{"depth":"bone"},{}]')
  await J(`Storage.prototype.setItem = () => { throw new Error('blocked') }`)
  await pick('ulcer', 'yes')
  check('when the browser will not store, the app says so', /Not saved/.test(await txt('caseBar')) && /not saved/.test(await txt('caseEnd')))

  /* No internet. */
  await openU('dfu', false)
  await press('open', 'A3C4')
  await ctxU.setOffline(true); await pgU.waitForTimeout(150)
  const offTxt = await txt('offNote')
  check('losing the internet lets work carry on, and warns not to close the page',
        await pgU.isVisible('#offPill') && /You can carry on/.test(offTxt) && /saved on this/.test(offTxt) && /Keep this page open/.test(offTxt))
  await press('offok')
  check('the message goes and the mark stays', !(await pgU.isVisible('#offNote')) && await pgU.isVisible('#offPill'))
  await pick('ptb', 'neg')
  check('an answer given offline is kept', (await stored())[0].a.ptb === 'neg')
  check('nothing runs off the side of a phone', await J(`document.documentElement.scrollWidth <= innerWidth`))
  const small = await J(`[...document.querySelectorAll('#caseBar button,#caseBar select,#casePanel button,#caseEnd button,#emptyMsg button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 43.5).length`)
  check('every new button is big enough for a gloved finger', small === 0, String(small))
  await ctxU.setOffline(false); await pgU.waitForTimeout(150)
  check('and the mark goes when the internet is back', !(await pgU.isVisible('#offPill')))

  /* The other arm. */
  await openU('pi', false); await goG()
  check('the pressure injury arm is as it was', !(await pgU.isVisible('#casePanel')) && !(await pgU.isVisible('#caseBar'))
        && /Take or upload a photograph under Findings first/.test((await txt('gradeWait')).replace(/\s+/g, ' ')) && !/Nothing to grade/.test(await txt('gradeWait')))
  check('the case screens run without an error', uErrs.length === 0, uErrs.join(' | '))
  await ctxU.close()
  } // end: unfinished

  if (want('toodark')) {
  /* ── D9c. too dark to read ──────────────────────────────────────────────────────────────
     Dimmed copies of wounds with no dead tissue were reported as "Necrosis: Present". The rule
     that stops it must judge the light and never the patient's skin, so both are tested. */
  const ctxD = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pgD = await ctxD.newPage()
  const dErrs = []
  pgD.on('pageerror', e => dErrs.push(String(e).slice(0, 160)))
  const J = x => pgD.evaluate(x), txt = id => pgD.innerText('#' + id)
  const openD = async arm => {
    await pgD.goto(`${APP}?arm=${arm}`, { waitUntil: 'domcontentloaded' })
    if (await pgD.isVisible('#enter')) { await pgD.check('#ack1'); await pgD.check('#ack2'); await pgD.click('#enter') }
    await pgD.waitForFunction(`!/Preparing/.test(document.getElementById('modelPill').textContent)`, null, { timeout: 120000 })
    /* Exposure is halved per stop in linear light, which is what a camera with too little of it does. */
    await J(`window.__dim = async (file, stops) => {
      const i = new Image(); i.src = 'samples/' + file; await i.decode()
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight
      const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height)
      const lut = Array.from({ length: 256 }, (_, v) => { let l = v / 255; l = (l <= .04045 ? l / 12.92 : ((l + .055) / 1.055) ** 2.4) * 2 ** -stops
        return Math.round(255 * (l <= .0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - .055)) })
      for (let k = 0; k < d.data.length; k += 4) for (let j = 0; j < 3; j++) d.data[k + j] = lut[d.data[k + j]]
      g.putImageData(d, 0, 0); return c }
      window.__fileOf = async (file, stops) => { const b = await new Promise(async r => (await __dim(file, stops)).toBlob(r, 'image/png'))
        return Array.from(new Uint8Array(await b.arrayBuffer())) }; 0`)
  }
  const tabF = () => pgD.click('#tabFindings')
  const pngOf = async (file, stops, name) => ({ name, mimeType: 'image/png', buffer: Buffer.from(await J(`__fileOf('${file}', ${stops})`)) })
  const shown = id => J(`(e => !!e && !!e.offsetParent)(document.getElementById('${id}'))`)
  const necro = () => J(`(document.getElementById('pubResult').innerText.match(/Necrosis or eschar[\\s\\S]*?(Present|Not seen|Not assessed)/) || [])[1]`)

  await openD('dfu'); await tabF()
  /* Only the light is judged here, so the models are set aside and all of them take a second. */
  const lights = await J(`(async () => { const keep = backbone; backbone = null; const out = {}
    for (const f of ${JSON.stringify(['heal_dfu_day0', 'heal_dfu_day21', 'heal_pi_day0', 'heal_pi_day42', 'landscape_offcentre', 'large_ankle_ulcer', 'necrotic_forefoot_ulcer',
      'pi_cavity', 'pi_granulating', 'pi_sloughy', 'plantar_granulating_ulcers', 'portrait_phone', 'sloughy_heel_ulcer', 'small_leg_ulcer'])}){
      useImage(await __dim(f + '.jpg', 0), f); const a = photoDark; useImage(await __dim(f + '.jpg', 4), f); out[f] = [a, photoDark] }
    const c = document.createElement('canvas'); c.width = c.height = 400; const g = c.getContext('2d')
    g.fillStyle = 'rgb(48,30,22)'; g.fillRect(0, 0, 400, 400); g.fillStyle = 'rgb(190,190,185)'; g.fillRect(0, 0, 400, 12)
    useImage(c, 'x'); out.skin = [photoDark, L_(48, 30, 22)]
    g.fillStyle = 'rgb(48,30,22)'; g.fillRect(0, 0, 400, 400); useImage(c, 'x'); out.noRuler = photoDark
    backbone = keep; return out; function L_(...p){ return srgbToLab(...p)[0] } })()`)
  const names = Object.keys(lights).filter(k => Array.isArray(lights[k]) && k !== 'skin')
  check('no sample photograph is turned away', names.length === 14 && names.every(k => lights[k][0] === false), names.filter(k => lights[k][0]).join())
  check('every one of them is, with a sixteenth of the light', names.every(k => lights[k][1] === true), names.filter(k => !lights[k][1]).join())
  check('very dark skin in a well-lit photograph is not mistaken for a dark photograph', lights.skin[0] === false && lights.skin[1] < 16, JSON.stringify(lights.skin))

  await openD('dfu'); await tabF()
  await J(`window.__seg = 0; { const s0 = segment; segment = async () => { __seg++; return s0() } }`)
  await pgD.setInputFiles('#fileInput', await pngOf('sloughy_heel_ulcer.jpg', 4, 'dark.png'))
  await pgD.waitForFunction(`currentName === 'dark.png' && lastSeg`, null, { timeout: 60000 })
  const m0 = await txt('darkNote')
  check('a dark photograph says so, and what to do', await shown('darkNote') && /Too dark to read/.test(m0) && /the AI gives no findings/.test(m0) && /Turn on a light/.test(m0))
  check('it does not claim answers that were never given', /You have not answered anything yet/.test(m0) && /This photo is not saved/.test(m0))
  check('the outline and tissue views are not offered', !(await shown('camToggle')))
  check('the AI was not run on it', await J(`__seg === 0 && !lastPred && !lastTissue && !lastSeg?.found`))
  check('nothing the AI would have said is on screen',
        !(await shown('decide')) && !(await shown('results')) && !(await shown('woundPanel')) && !(await shown('status')))
  check('both buttons are big enough and nothing runs off a phone', await J(`[...document.querySelectorAll('#darkNote button')].filter(b => b.getBoundingClientRect().height >= 43.5).length === 2 && document.documentElement.scrollWidth <= innerWidth`))

  await J(`document.querySelector('#darkNote [data-c="darkok"]')?.click()`)   // a missing button fails the next check by name
  check('carrying on opens the examination questions with the AI off', await shown('decide') && /AI is off/.test(await txt('darkNote')) && !(await shown('status')))
  check('dead tissue reads "Not assessed", never "Present" and never "Not seen"', await necro() === 'Not assessed', await necro())
  check('and it says why', /did not read this photograph, because it is too dark/.test(await txt('pubResult')) && /does not mean absent/.test(await txt('pubResult')))
  await J(`(s => { if (s){ s.value = 'y'; s.onchange() } })(document.querySelector('#pubResult select[data-s="pus"]'))`)
  check('what the examiner sees can still be entered', await J(`pubSigns.pus === true`))
  await pgD.click('#tabGrading')
  await pgD.selectOption('#askFind select[data-f="ulcer"]', 'yes'); await pgD.selectOption('#askFind select[data-f="depth"]', 'tendon')
  const note = await pgD.inputValue('#refText')
  check('Grading still works and says the AI is off', await shown('gradeCard') && /AI is off/.test(await txt('caseBar')))
  check('the referral note says the photograph was too dark, and quotes nothing from it', /too dark for the app to read/.test(note) && !/Wound bed:/.test(note), note.slice(0, 200))

  /* The same foot again, with the light on. */
  const again = async (name, stops) => {
    const pic = await pngOf('sloughy_heel_ulcer.jpg', stops, name)
    const [fc] = await Promise.all([pgD.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null), J(`document.querySelector('#caseBar [data-c="retake"]')?.click()`)])
    fc ? await fc.setFiles(pic) : await pgD.setInputFiles('#caseCam', pic) }
  await again('still-dark.png', 4)
  await pgD.waitForFunction(`currentImg && !darkKept && aiOff() && lastSeg`, null, { timeout: 20000 }).catch(() => {})
  check('a second dark photograph is stopped again, and the answers are counted truthfully', /Your 2 answers are saved on this/.test(await J(`document.getElementById('darkNote').textContent`)))
  await again('bright.png', 0)
  await pgD.waitForFunction(`lastPred && !aiOff() && document.getElementById('pubResult').innerHTML`, null, { timeout: 90000 }).catch(() => {})
  check('a brighter one is read, and the answers stay with the foot', await J(`answers.dfu.depth === 'tendon' && !referStale && lastTissue && __seg === 1`))
  check('the message goes once the photograph can be read', await J(`!document.getElementById('camToggle').classList.contains('hidden') && document.getElementById('darkNote').innerHTML === ''`) && !/AI is off/.test(await txt('caseBar')))

  /* Just above the limit it is read, and the row that darkness can mislead says so. */
  await tabF()
  const dimRow = () => J(`(e => e ? e.offsetParent ? e.closest('.sxr').innerText : 'hidden' : '')(document.querySelector('.dimwarn'))`)
  check('a well-lit photograph carries no dim warning', await dimRow() === '')
  const noteNow = () => J(`renderDecide(), document.getElementById('refText').value`)
  const lit = await noteNow()
  check('nor does its referral note', /Wound bed:/.test(lit) && !/photo was dim/.test(lit), lit.slice(0, 200))
  await J(`(async () => { await useImage(await __dim('sloughy_heel_ulcer.jpg', 1.5), 'dim.png') })()`)
  const dr = await dimRow()
  check('a dim photograph is still read, and its necrosis row says to check by eye', await J(`!aiOff() && photoDim && !!lastTissue && document.querySelectorAll('.dimwarn').length === 1`) && /^Necrosis or eschar/.test(dr) && /Photo is dim, check by eye/.test(dr), dr)

  await J(`referStale && document.getElementById('refSame').click()`)
  const dimNote = await noteNow()
  check('the referral note of a dim photograph carries the caution, straight after the figures', /Wound bed:[^\n]*necrosis[^\n]*\nCAUTION: the photo was dim[^\n]*Check the wound by eye/.test(dimNote), dimNote.slice(0, 400))

  /* The camera was opened for a retake and closed again: the next photograph may be anyone's. */
  await J(`retake = true; (async () => { useImage(await __dim('large_ankle_ulcer.jpg', 4), 'someone.png') })()`)
  await pgD.waitForFunction(`currentName === 'someone.png'`)
  check('any other dark photograph still asks whose answers those are', await J(`referStale && Object.keys(answers.dfu).length === 0`) && /Grading will ask whose/.test(await J(`document.getElementById('darkNote').textContent`)))

  /* A slow reading must not finish on top of the dark photograph that replaced it. */
  await J(`(async () => { const a = await __dim('large_ankle_ulcer.jpg', 0), b = await __dim('sloughy_heel_ulcer.jpg', 4)
    const first = useImage(a, 'first'); await new Promise(r => setTimeout(r, 120)); useImage(b, 'second'); await first; await new Promise(r => setTimeout(r, 300)) })()`)
  check('a slower earlier reading does not land on the dark photograph', await J(`currentName === 'second' && !lastPred && !lastTissue && !lastSeg?.found`) && await J(`['results','woundPanel','status'].every(i => document.getElementById(i).classList.contains('hidden'))`))

  /* A dark photograph on a Healing slot. */
  await J(`pickHealPhoto('a', new File([new Uint8Array(${JSON.stringify([...(await pngOf('sloughy_heel_ulcer.jpg', 4, 'h')).buffer])})], 'slot.png', { type: 'image/png' }))`)
  check('Healing takes no outline, area or tissue figure from it', await J(`(s => s && healNames.a === 'slot.png' && !s.image && !s.found && !s.area_cm2 && !s.tissue)(loadHealSlots().a)`))

  /* The other arm. */
  await openD('pi'); await tabF()
  await J(`(async () => { await useImage(await __dim('pi_sloughy.jpg', 0.5), 'pi-dim') })()`)
  check('nor does it carry the dim warning', await J(`photoDim && !document.querySelector('.dimwarn')`))
  await J(`(async () => { await useImage(await __dim('pi_cavity.jpg', 4), 'pi-dark') })()`)
  check('the pressure injury arm is as it was', !(await shown('darkNote')) && await J(`!aiOff() && !!lastPred && document.getElementById('darkNote').innerHTML === ''`))
  check('the dark photograph screens run without an error', dErrs.length === 0, dErrs.join(' | '))
  await ctxD.close()
  } // end: toodark

  if (want('refer')) {
  /* ── D10. the referral note ─────────────────────────────────────────────────────────────
     A letter leaves the app and is read by someone who cannot ask it anything, so the failures
     that matter are quiet ones: a gap that reads as a normal finding, an urgency that reassures,
     and one patient's findings under another patient's photograph. */
  const ctxR = await browser.newContext({ viewport: { width: 900, height: 1500 } })
  const pgR = await ctxR.newPage()
  const rErrs = []
  pgR.on('pageerror', e => rErrs.push(String(e).slice(0, 140)))
  await pgR.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgR.waitForTimeout(1500)
  try {
    if (await pgR.isVisible('#ack1')) { await pgR.check('#ack1'); await pgR.check('#ack2') }
    if (await pgR.isVisible('#enter')) {
      await pgR.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgR.click('#enter')
    }
  } catch {}
  await pgR.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })
  const loadR = (file, name) => pgR.evaluate(`(async () => { const i = new Image(); i.src = 'samples/${file}'
    await i.decode(); await useImage(i, '${name}'); openTab('grading') })()`)
  const setR = o => pgR.evaluate(`answers.dfu = ${JSON.stringify(o)}; renderDecide()`)
  /* Pressed in the page rather than by pointer: when a button is wrongly hidden, the check after
     it should say so. A pointer click would time out and end the run with nothing reported. */
  const pressR = id => pgR.evaluate(`document.getElementById('${id}').click()`)
  const note = () => pgR.inputValue('#refText')
  const level = o => pgR.evaluate(`referUrgency(${JSON.stringify(o)}).level`)
  await loadR('sloughy_heel_ulcer.jpg', 'ward photo')

  const blank = await note()
  check('an unanswered examination prints its gaps, all nine of them',
        (blank.split('EXAMINATION')[1].split('CLASSIFICATION')[0].match(/NOT RECORDED/g) || []).length === 9)
  check('no urgency is offered as settled before the examination',
        /URGENCY: NOT SETTLED/.test(blank))
  check('the name and I.C. are blanks, not fields',
        /Patient: _{10}/.test(blank) && /I\.C\. \/ RN: _{10}/.test(blank))
  check('the note carries no model opinion on infection or depth',
        !/pattern|suspected|probab|likely/i.test(blank), blank.slice(0, 80))

  /* A complete examination with nothing wrong, then each danger sign added to it alone. */
  const clear = { ulcer: 'yes', depth: 'superficial', ptb: 'neg', abscess: 'no', infection: 'no',
                  ischaemia: 'no', gangrene: 'none', erythema: 'none', systemic: 'no' }
  check('a complete clear examination is still seen within one working day', await level(clear) === 'day')
  for (const [k, v] of [['systemic', 'yes'], ['gangrene', 'local'], ['gangrene', 'extensive'], ['ischaemia', 'yes'],
                        ['abscess', 'yes'], ['ptb', 'pos'], ['depth', 'bone'], ['depth', 'joint'], ['erythema', 'gt2']])
    check(`${k}=${v} alone makes it same day`, await level({ ...clear, [k]: v }) === 'same')
  for (const [k, v] of [['ischaemia', 'unk'], ['ptb', 'nd'], ['systemic', undefined], ['gangrene', undefined]])
    check(`${k} left ${v || 'unanswered'} keeps the urgency unsettled`, await level({ ...clear, [k]: v }) === 'open')
  check('a danger sign outranks everything still unanswered', await level({ systemic: 'yes' }) === 'same')

  await setR({ ulcer: 'yes', infection: 'yes' })
  check('a grade reached before every finding is in is printed as provisional',
        /Infection: Mild infection.*PROVISIONAL, not recorded:.*systemic signs/.test(await note()))
  /* Every question on the Antibiotic tab answered, and the note still short of three. */
  { const { ulcer, ...abxOnly } = clear, asks = () => pgR.evaluate(`[...document.querySelectorAll('#refAskF select')].map(x => x.dataset.ask).join()`)
    await pgR.evaluate(`abxGates = {}`); await setR({ ...abxOnly, ptb: 'nd' }); await pgR.click('#tabReferral'); await pgR.waitForTimeout(200)
    check('what the note is missing is asked just above it', await asks() === 'ulcer,allergy,egfr' && await pgR.isVisible('#ask_ulcer') && /3 answers missing/.test(await pgR.innerText('#refAskH')), await asks())
    check('"not done" is not called "not recorded"', /Not recorded: break in the skin\. Not done or not known: probe-to-bone\./.test(await note()), (await note()).slice(0, 600))
    await pgR.selectOption('#ask_ulcer', 'yes'); await pgR.selectOption('#ask_allergy', 'no'); await pgR.selectOption('#ask_egfr', 'ge60'); const full = await note()
    check('each answer there reaches the note', /Break in the skin: Ulcer present/.test(full) && /Wagner: 1/.test(full) && /Penicillin allergy: No known allergy/.test(full) && /Renal function: eGFR 60 or above/.test(full), full.slice(-900))
    check('and Grading has it too', await pgR.evaluate(`answers.dfu.ulcer === 'yes' && abxGates.allergy === 'no'`) && /Nothing is missing/.test(await pgR.innerText('#refAskH')))
    await pgR.fill('#refHx', 'typed history'); check('what is typed in the boxes reaches the note', /History: typed history/.test(await note())); await pgR.fill('#refHx', '')
    const c = await pgR.evaluate(`[kase && kase.code, document.getElementById('refCaseWhat').textContent]`); check('the case code is explained', !c[0] || (c[1].includes(c[0]) && /random code/.test(c[1]) && /not the patient/.test(c[1])), c)
    await pgR.evaluate(`abxGates = {}`); await pgR.click('#tabGrading') }
  await setR({ ...clear, abscess: 'yes' })
  const clash = await note()
  check('"not infected" beside an abscess is flagged, not printed as uninfected',
        /CONFLICTING FINDINGS/.test(clash) && !/Infection: Uninfected/.test(clash))

  /* Edits belong to the clinician. */
  /* The note has its own tab, but a same-day sign must be seen where it was answered. */
  await setR({ ...clear, gangrene: 'local' })
  check('a same-day sign is announced on Grading, without opening the note',
        await pgR.isVisible('#goUrg') && /SAME DAY/.test(await pgR.innerText('#goUrg')) && !(await pgR.isVisible('#referCard')))
  await setR(clear)
  await pgR.click('#goRefer')
  check('the button on Grading opens the note, at the top', await pgR.isVisible('#referCard') && await pgR.evaluate(`scrollY`) === 0 && await pgR.evaluate(`document.querySelector('.tabs .on').id`) === 'tabReferral')
  check('the note names the case it was written from', await pgR.evaluate(`document.getElementById('refCase').textContent.includes(kase.code)`))
  await pgR.fill('#refHx', 'HISTORY-MARKER')
  check('what is typed reaches the note', /History: HISTORY-MARKER/.test(await note()))
  await pgR.fill('#refText', 'MY OWN WORDING')
  await setR({ ...clear, systemic: 'yes' })
  check('an edited note is not overwritten, and says it is out of date',
        await note() === 'MY OWN WORDING' && await pgR.isVisible('#refStale'))
  check('the urgency above an edited note still updates', /SAME DAY/.test(await pgR.innerText('#refUrg')))
  await pressR('refRebuild')
  check('rebuilding brings the note back to the findings', /URGENCY: SAME DAY/.test(await note()))

  await pgR.evaluate(`window.print = () => { window.__sheet = document.getElementById('refSheet').textContent }`)
  await pgR.click('#refPrint')
  await pgR.emulateMedia({ media: 'print' })
  const printed = await pgR.evaluate(`({ same: window.__sheet === document.getElementById('refText').value,
    only: [...document.body.children].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id).join(',') })`)
  check('printing prints the note and nothing else on the page', printed.same && printed.only === 'refSheet', JSON.stringify(printed))
  await pgR.emulateMedia({ media: 'screen' })
  await pgR.evaluate(`window.dispatchEvent(new Event('afterprint'))`)
  check('the page comes back after printing', await pgR.isVisible('#referCard'))
  check('nothing typed into the note is written to the device',
        !(await pgR.evaluate(`JSON.stringify({ ...localStorage, ...sessionStorage })`)).includes('HISTORY-MARKER'))

  /* The next patient. Without this the previous examination is printed under a new photograph. */
  await pgR.evaluate(`answers.dfu.gangrene = 'extensive'; abxGates.allergy = 'severe'; renderDecide()`)
  check('the first patient is graded Wagner 5, so there is something to carry over',
        await pgR.evaluate(`ruleWagner(answers.dfu).label`) === 'Wagner 5')
  await loadR('plantar_granulating_ulcers.jpg', 'next photo')
  check('a new photograph asks whose findings these are, and shows no note until answered',
        await pgR.isVisible('#refGate') && !(await pgR.isVisible('#referGo')) && await (async () => { await pgR.click('#tabReferral')
          const r = !(await pgR.isVisible('#referCard')) && /question first/.test(await pgR.innerText('#referWait')); await pgR.click('#referWait .refBack'); return r && await pgR.isVisible('#refGate') })())
  check('no grade or antibiotic is on screen while that is unanswered',
        !(await pgR.isVisible('#gradeBody')))
  /* Read off every screen, because Findings and the progress strip use the same answers. */
  const leaked = await pgR.evaluate(`(() => {
    const t = ['ruleOut', 'abxBox', 'jstrip', 'jnow', 'classBig', 'classDesc', 'decide']
      .map(i => (document.getElementById(i) || {}).textContent || '').join(' ')
    return { wagner5: /Wagner 5/.test(t), held: Object.keys(answers.dfu).length + Object.keys(abxGates).length } })()`)
  check("the previous patient's grade is on no other screen either", !leaked.wagner5 && leaked.held === 0, JSON.stringify(leaked))
  await loadR('large_ankle_ulcer.jpg', 'third photo')
  check('opening a further photograph does not make the question go away', await pgR.isVisible('#refGate'))
  await pressR('refNew')
  const fresh = await note()
  check('"new patient" clears the examination, the history and the allergy',
        !/HISTORY-MARKER/.test(fresh) && /URGENCY: NOT SETTLED/.test(fresh)
          && await pgR.evaluate(`!Object.keys(answers.dfu).length && !Object.keys(abxGates).length`))
  check('answering brings the Grading screen back, ungraded',
        await pgR.isVisible('#gradeBody') && await pgR.evaluate(`ruleWagner(answers.dfu).label`) === null)
  await setR(clear)
  await pgR.evaluate(`abxGates.allergy = 'mild'`)
  await loadR('heal_dfu_day0.jpg', 'Sample H (healing, first visit)')
  await pressR('refSame')
  const kept = await note()
  check('"same patient" keeps the examination', /URGENCY: WITHIN 1 WORKING DAY/.test(kept))
  check('"same patient" keeps the allergy too', /Penicillin allergy: Non-severe/.test(kept))
  check('a demo photograph is marked as not a patient', /NOT A PATIENT/.test(kept) && !/NOT A PATIENT/.test(fresh))
  await pgR.evaluate(`pxPerCm = demoScalePxPerCm('527,280,911,280,9'); showWound(lastSeg); renderDecide()`)
  check('a scaled photograph puts its size on the note, and says how it was measured',
        /Size: 38\.0 cm2.*outline traced by the app/.test(await note()), (await note()).match(/Size:.*/)[0])
  await pgR.setViewportSize({ width: 390, height: 844 })
  const rows = await pgR.evaluate(`[...document.querySelectorAll('.tabs button')].map(b => [b.id, b.offsetHeight, b.scrollWidth - b.clientWidth])`)
  check('on a phone the nine tabs are two even rows, each name on one line', rows.length === 9 && rows.every(r => r[1] <= 42 && r[2] <= 0), JSON.stringify(rows))
  await pgR.click('#tabReferral')
  check('a reload from the note would open Grading, where the answers are', await pgR.evaluate(`localStorage.getItem('wv_last_tab_v1:dfu')`) === 'grading')
  check('no page error while writing the note', rErrs.length === 0, rErrs.join(' | '))
  await pgR.goto(`${APP}?arm=pi`, { waitUntil: 'domcontentloaded' })
  await pgR.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })
  await loadR('pi_cavity.jpg', 'pi one')
  check('the first photograph of a session asks nothing',
        await pgR.isVisible('#gradeBody') && !(await pgR.isVisible('#refGate')))
  check('the pressure-injury arm does not offer a diabetic foot note', !(await pgR.isVisible('#referCard')) && !(await pgR.$('#tabReferral')) && !(await pgR.isVisible('#referGo')))
  await pgR.evaluate(`answers.pi = { deepest: 'deep' }; renderDecide()`)
  await loadR('pi_sloughy.jpg', 'pi two')
  check('a pressure injury stage does not carry over to the next photograph',
        await pgR.isVisible('#refGate') && await pgR.evaluate(`ruleNpiap(answers.pi).label`) === null)
  await pressR('refSame')
  check('"same patient" still works on the pressure-injury side', !(await pgR.isVisible('#refGate')) && await pgR.evaluate(`answers.pi.deepest`) === 'deep' && rErrs.length === 0, rErrs.join(' | '))
  await ctxR.close()

  } // end: refer

  /* ── D6. the measured area must not depend on which browser opened the page ──────────────

     Dr Naim's screen read 22.93 cm² and granulation 60 / slough 30 / necrosis 4 where this
     machine read 45.85 cm² and 31 / 23 / 3, on the same build, the same photograph and the
     same demo scale. The scale was never the explanation: VIEW is a constant, there is no
     devicePixelRatio anywhere, and the samples carry no EXIF orientation, so pxPerCm is
     11.947 on every device and his figure required a genuinely smaller mask.

     It was the resampling. segment() reduces the centre square to 224 px for the model, and
     it handed that reduction to drawImage without setting a single smoothing flag, so the
     filter was whatever the device chose. On this photograph that choice was worth a 2.26x
     spread -- 724 px with nearest neighbour, 1356 with a box average, 1636 with Chrome's
     default; 20.29, 38.00 and 45.85 cm² for one wound. imageSmoothingQuality would not have
     fixed it, being implementation-defined itself, so the filter is now computed in
     JavaScript: a box average, which is what PIL's BILINEAR does on a reduction and so what
     ml/train_segmentation.py fed the model while it learned. The shipped number moved from
     45.85 to 38.00 cm² because 45.85 was never the trained-for answer.

     The check that earns its place is the repeat-run one. A pinned filter that still varies
     between runs would be no better than the browser's. */
  if (want('resample')) {
  const ctxR = await browser.newContext({ viewport: { width: 900, height: 1200 } })
  const pgR = await ctxR.newPage()
  const rErrs = []
  pgR.on('pageerror', e => rErrs.push(String(e).slice(0, 140)))
  await pgR.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgR.waitForTimeout(1800)
  try {
    if (await pgR.isVisible('#ack1')) { await pgR.check('#ack1'); await pgR.check('#ack2') }
    if (await pgR.isVisible('#enter')) {
      await pgR.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgR.click('#enter')
    }
  } catch {}
  await pgR.waitForFunction(`!/Preparing/.test((document.getElementById('modelPill') || {}).textContent || '')`,
                            null, { timeout: 120000 })

  const rSrc = await (await fetch(APP)).text()
  check('segment() reduces through the pinned box filter, not through drawImage',
        rSrc.includes('segResample = drawReduced(cc, currentImg, cx0, cy0, side, SEG)')
        && !rSrc.includes('cc.drawImage(currentImg, cx0, cy0, side, side, 0, 0, SEG, SEG)'))
  check('the crop offsets are whole source pixels, so drawImage cannot interpolate them',
        rSrc.includes('const cx0 = Math.round((w - side) / 2), cy0 = Math.round((h - side) / 2)'))

  const rRun = await pgR.evaluate(`(async () => {
    const out = []
    for (let n = 0; n < 3; n++){
      const i = new Image(); i.src = 'samples/heal_dfu_day0.jpg?r=' + n; await i.decode()
      await useImage(i, 'Sample H (healing, day 0)')
      await new Promise(r => setTimeout(r, 800))
      out.push({ path: segResample, px: lastSeg && lastSeg.sizePx })
    }
    const scale = demoScalePxPerCm('527,280,911,280,9')
    return { out, scale: +scale.toFixed(3),
             area: +(lastSeg.sizePx * 4 / (scale * scale)).toFixed(2) } })()`)
  check('the reduction really ran as a box average on a real photograph',
        rRun.out.every(r => r.path === 'box'), JSON.stringify(rRun.out.map(r => r.path)))
  check('three runs of one photograph give the identical mask',
        new Set(rRun.out.map(r => r.px)).size === 1, JSON.stringify(rRun.out.map(r => r.px)))
  check('the demo scale is the device-independent 11.947 px/cm',
        Math.abs(rRun.scale - 11.947) < 0.01, String(rRun.scale))
  check('the measured area is the trained-for box-filter figure, not the browser default',
        rRun.area > 30 && rRun.area < 45, String(rRun.area))

  /* The two-head branch of drawGradCam read its class index as +cls with no fallback, where the
     single-head branch next to it guards with (|| 0). An unselected camTarget therefore reached
     tf.slice as NaN and threw "begin[1] + size[1] (NaN) would overflow input.shape[1] (2)". */
  const rCam = await pgR.evaluate(`(async () => {
    const t = document.getElementById('camTarget'); if (!t) return 'no camTarget'
    const keep = t.value; t.value = ''
    try { await drawGradCam(); return 'ok' } catch(e){ return String(e).slice(0, 90) }
    finally { t.value = keep } })()`)
  check('an unselected Grad-CAM target does not throw a NaN slice', rCam === 'ok', String(rCam))
  /* ── D7. the classifier crop and the study embeddings, pinned the same way ───────────────

     segment() was not the only place a model input was resized by whoever wrote the browser.
     cropCanvas() feeds the grade and infection heads, and on the first demo photograph it is a
     7.1x reduction -- 1600x1030 source into 224x144 -- so those classifications carried the
     device too. Pinning it moved the infection probability from 0.475 to 0.360 and the
     deep-or-extensive grade from 0.776 to 0.696 on that photograph: the readout, not a rounding.

     embed() is pinned for a stronger reason than display. Its 1280-d vectors are stored and a
     classifier is later trained on them, so an unpinned filter would write the device into the
     training set itself.

     The check that earns its place is the upscale one. Sample I's ROI is 110 source pixels
     enlarged to 224, where there is no footprint to average over; averaging anyway would be
     nearest-neighbour replication, worse than the browser's bilinear. That case must take the
     direct path, and be seen to. */
  check('the classifier crop reduces through the pinned filter',
        rSrc.includes('clsResample = drawReducedRect(ctx, currentImg, x0, y0, x1 - x0, y1 - y0')
        && !rSrc.includes('ctx.drawImage(currentImg, x0, y0, x1 - x0, y1 - y0,'))
  check('the classifier fallback crop is pinned too',
        rSrc.includes("clsResample = drawReducedRect(ctx, $('imgCanvas'), box.l, box.t, box.s, box.s, 0, 0, IMG, IMG)"))
  check('the stored study embeddings are pinned, so training cannot carry the device',
        rSrc.includes('embResample = drawReducedRect(ctx, img, 0, 0, w, h,')
        && !rSrc.includes('ctx.drawImage(img, 0, 0, w, h, Math.round((IMG-dw)/2)'))

  const rCls = await pgR.evaluate(`(async () => {
    const seen = []
    for (const f of ['heal_dfu_day0.jpg', 'heal_dfu_day21.jpg']){
      const i = new Image(); i.src = 'samples/' + f; await i.decode()
      await useImage(i, 'Sample'); await new Promise(r => setTimeout(r, 900))
      seen.push({ file: f, cls: clsResample, ss: lastBox ? +lastBox.s.toFixed(1) : null,
                  inf: lastPred && +lastPred.infection[0].toFixed(4) })
    }
    return seen })()`)
  check('a classifier crop that reduces is averaged, not left to the browser',
        rCls[0].cls === 'box', JSON.stringify(rCls[0]))
  check('a classifier crop that enlarges takes the direct path instead of replicating pixels',
        rCls[1].cls === 'direct', JSON.stringify(rCls[1]))

  const rDet = await pgR.evaluate(`(async () => { const out = []
    for (let n = 0; n < 3; n++){
      const i = new Image(); i.src = 'samples/heal_dfu_day0.jpg?c=' + n; await i.decode()
      await useImage(i, 'Sample H (healing, day 0)'); await new Promise(r => setTimeout(r, 800))
      out.push(+lastPred.grade[1].toFixed(5)) }
    return out })()`)
  check('three runs give the identical classification, not merely a similar one',
        new Set(rDet).size === 1, JSON.stringify(rDet))

  /* ── D8. the viewer canvas, because the tissue percentages are read off it ───────────────

     tissueMap() does getImageData on $('imgCanvas') and counts granulation, slough and necrosis
     from those pixels, so the 448 px letterbox draw was a clinical input wearing the clothes of a
     display draw. On the demo photograph that is a 3.57x reduction, and it too was handed to the
     browser.

     Pinning it moved granulation 31.56 -> 31.93 and necrosis 3.98 -> 3.76 on this machine, which
     is small because Chrome's reduction was already close to an average. The size of the change
     here is not the point; its absence on another device is.

     The check that earns its place is the letterbox one. The pinned path ends in putImageData,
     which ignores the transform and writes raw pixels at an offset, so an off-by-one there would
     shift the photograph inside the frame while every number above it still looked plausible --
     and every coordinate the app maps through fit, the hand measurement included, would be wrong
     by that much. */
  check('the viewer canvas reduces through the pinned filter too',
        rSrc.includes('viewResample = drawReducedRect(ctx, img, 0, 0, w, h, ox, oy, dw, dh)')
        && !rSrc.includes('\n  ctx.drawImage(img, 0, 0, w, h, ox, oy, dw, dh);'))
  check('the tissue percentages are still counted off that same canvas',
        rSrc.includes("$('imgCanvas').getContext('2d').getImageData(0, 0, VIEW, VIEW)"))

  const rView = await pgR.evaluate(`(async () => {
    const i = new Image(); i.src = 'samples/heal_dfu_day0.jpg?v=1'; await i.decode()
    await useImage(i, 'Sample H (healing, day 0)'); await new Promise(r => setTimeout(r, 900))
    const d = document.getElementById('imgCanvas').getContext('2d').getImageData(0, 0, 448, 448).data
    let first = -1, last = -1
    for (let y = 0; y < 448; y++){
      let lit = false
      for (let x = 0; x < 448 && !lit; x++){ const o = (y * 448 + x) * 4
        if (d[o] > 8 || d[o+1] > 8 || d[o+2] > 8) lit = true }
      if (lit){ if (first < 0) first = y; last = y }
    }
    return { path: viewResample, first, last,
             fit: { ox: fit.ox, oy: fit.oy, dw: fit.dw, dh: fit.dh } } })()`)
  check('the viewer reduction really ran as a box average',
        rView.path === 'box', String(rView.path))
  check('the photograph still starts exactly at the top of the letterbox',
        rView.first === rView.fit.oy, `first row ${rView.first}, fit.oy ${rView.fit.oy}`)
  check('and still ends exactly at its bottom, so fit maps coordinates unchanged',
        rView.last === rView.fit.oy + rView.fit.dh - 1,
        `last row ${rView.last}, expected ${rView.fit.oy + rView.fit.dh - 1}`)

  const rTis = await pgR.evaluate(`(async () => { const out = []
    for (let n = 0; n < 3; n++){
      const i = new Image(); i.src = 'samples/heal_dfu_day0.jpg?t=' + n; await i.decode()
      await useImage(i, 'Sample H (healing, day 0)'); await new Promise(r => setTimeout(r, 850))
      const f = lastTissue.frac
      out.push([+f.gran.toFixed(6), +f.slough.toFixed(6), +f.necro.toFixed(6)]) }
    return out })()`)
  check('three runs give the identical tissue percentages',
        new Set(rTis.map(JSON.stringify)).size === 1, JSON.stringify(rTis))

  check('no page error during the resampling checks', rErrs.length === 0, rErrs.join(' | '))
  await ctxR.close()
  } // end: resample

  // ── E. the weaker source scan, for states the browser never reached ─────────────────────
  if (want('patientqr')) {
  /* ── D11. the patient's QR code ─────────────────────────────────────────────────────────
     A wrong code looks exactly like a right one, and the person who finds out is a patient at
     home. So the drawing is read back module by module rather than compared with a copy. */
  const ctxQ = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const pgQ = await ctxQ.newPage()
  await pgQ.goto(`${APP}?arm=dfu`, { waitUntil: 'domcontentloaded' })
  await pgQ.waitForTimeout(1200)
  try {
    if (await pgQ.isVisible('#ack1')) { await pgQ.check('#ack1'); await pgQ.check('#ack2') }
    if (await pgQ.isVisible('#enter')) {
      await pgQ.waitForSelector('#enter:not([disabled])', { timeout: 15000 })
      await pgQ.click('#enter')
    }
  } catch {}
  await pgQ.evaluate(`openTab('grading')`)
  check('Grading no longer carries the patient code', !(await pgQ.isVisible('#ptQr')) && !(await pgQ.$('#tab-grading svg[role="img"]')))
  await pgQ.evaluate(`openTab('home')`)
  check('the patient record card is on Home, before any photograph', await pgQ.isVisible('#homePatient') && await pgQ.isVisible('#ptQr'))
  const qr = await pgQ.evaluate(`(() => {
    const svg = document.getElementById('ptQr'), path = svg.querySelector('path'), root = svg.createSVGPoint()
    const side = svg.viewBox.baseVal.width, n = side - 8, m = []
    for (let y = 0; y < n; y++) { m.push([]); for (let x = 0; x < n; x++) {
      root.x = x + 4.5; root.y = y + 4.5; m[y].push(path.isPointInFill(root) ? 1 : 0) } }
    const b = path.getBBox(), r = svg.getBoundingClientRect(), l = document.getElementById('ptLink')
    return { m, quiet: b.x >= 4 && b.y >= 4 && b.x + b.width <= side - 4 && b.y + b.height <= side - 4,
             w: r.width, href: l.href, shown: l.textContent } })()`)
  /* Version 4, level M: 33 modules, two blocks of 32 data codewords, interleaved. */
  const readQr = m => {
    const n = m.length; if (n !== 33) return `size ${n}`
    const f = [0,1,2,3,4,5,7,8].map(i => m[8][i]).concat([7,5,4,3,2,1,0].map(i => m[i][8]))
    const mask = parseInt(f.slice(2, 5).join(''), 2) ^ 0b101
    const flip = [(y,x)=>(y+x)%2, (y)=>y%2, (y,x)=>x%3, (y,x)=>(y+x)%3, (y,x)=>((y>>1)+Math.floor(x/3))%2,
                  (y,x)=>(y*x)%2+(y*x)%3, (y,x)=>((y*x)%2+(y*x)%3)%2, (y,x)=>((y+x)%2+(y*x)%3)%2][mask]
    const fixed = (y, x) => (y < 9 && x < 9) || (y < 9 && x >= n - 8) || (y >= n - 8 && x < 9) || y === 6 || x === 6
                         || (Math.abs(y - 26) < 3 && Math.abs(x - 26) < 3)
    const bits = []
    for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--
      for (let i = 0; i < n; i++) { const y = up ? n - 1 - i : i
        for (const x of [c, c - 1]) if (!fixed(y, x)) bits.push(m[y][x] ^ (flip(y, x) === 0 ? 1 : 0)) } }
    const cw = []; for (let i = 0; i < 64; i++) cw.push(parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2))
    const flat = [0, 1].flatMap(k => cw.filter((_, i) => i % 2 === k)).map(v => v.toString(2).padStart(8, '0')).join('')
    if (flat.slice(0, 4) !== '0100') return 'not byte mode'
    const len = parseInt(flat.slice(4, 12), 2)
    return Array.from({ length: len }, (_, i) => String.fromCharCode(parseInt(flat.slice(12 + i * 8, 20 + i * 8), 2))).join('')
  }
  const says = readQr(qr.m)
  check('the code reads as the patient record, and nothing else',
        says === 'https://htpn-clinical-checker.vercel.app/dfu/patient/', says)
  check('the link beside it is the same address', qr.href === says && says.endsWith(qr.shown.trim()), qr.shown)
  check('it has the white margin a camera needs, and is big enough to scan off a phone', qr.quiet && qr.w >= 200, `${qr.w}`)
  const page = APP.replace(/index\.html$/, '').replace(/\/?$/, '/') + 'patient/'
  const there = await fetch(page)
  check('the page it opens is there', there.ok && /My wound record/.test(await there.text()), `${page} ${there.status}`)
  const told = await pgQ.innerText('#homePatient')
  check('staff are told what to tell the patient, and that it is a prototype',
        /Nobody at the hospital is watching/.test(told) && /go to hospital/.test(told) && /Home Screen/.test(told) && /Not yet approved/.test(told))
  check('there is one drawing of the code in the app, not two to keep alike', await pgQ.evaluate(`document.querySelectorAll('#ptQrArt').length === 1 && !document.querySelector('[href="#ptQrArt"]')`))
  check('Home still fits a phone, with the showcase first', await pgQ.evaluate(`document.documentElement.scrollWidth <= innerWidth
        && document.getElementById('band').getBoundingClientRect().top < document.getElementById('homePatient').getBoundingClientRect().top`))
  check('staff are reminded to show the carer the danger signs, and why',
        await pgQ.isVisible('#ptCarer') && /carer the danger signs/.test(told) && /drowsy or confused/.test(told))
  /* The reminder says where the signs are, so that has to stay true of the patient's page. */
  const pgP = await ctxQ.newPage()
  await pgP.goto(page, { waitUntil: 'domcontentloaded' })
  await pgP.selectOption('#sSide', 'left'); await pgP.selectOption('#sSite', 'heel')
  await pgP.check('#sOk'); await pgP.click('#sGo')
  await pgP.waitForSelector('#vHome:not(.hidden)', { timeout: 15000 })
  check('and they are on the first screen of the record, as it says',
        await pgP.isVisible('#nowList') && await pgP.isVisible('#dangerList'))
  await pgP.close()
  check('the card fits a phone', await pgQ.evaluate(`document.documentElement.scrollWidth <= innerWidth`))
  await pgQ.goto(`${APP}?arm=pi`, { waitUntil: 'domcontentloaded' })
  await pgQ.waitForTimeout(800)
  await pgQ.evaluate(`openTab('home')`)
  check('the pressure-injury arm does not offer a foot wound record', !(await pgQ.isVisible('#homePatient')))
  await ctxQ.close()
  } // end: patientqr

  if (want('source')) {
  const served = await (await fetch(APP)).text()
  const stripped = served
    .replace(/<!--[\s\S]*?-->/g, ' ')          // HTML comments
    .replace(/\/\*[\s\S]*?\*\//g, ' ')         // JS block comments
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1') // JS line comments, sparing https://
  log('\n  source scan (comments stripped) — advisory, never fails the run:')
  let warned = 0
  for (const phrase of FORBIDDEN) {
    const inRaw = served.includes(phrase), inCode = stripped.includes(phrase)
    if (inCode) { warned++; log(`    WARN  "${phrase}" survives outside comments — look at it`) }
    else if (inRaw) log(`    ok    "${phrase}" appears only in comments`)
  }
  if (!warned) log('    nothing reachable found outside comments')
  } // end: source

  await finish(browser)
}

const finish = async browser => {
  await browser.close()
  const failed = results.filter(r => !r.ok)
  log('\n  ' + '─'.repeat(72))
  for (const r of results) log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail && !r.ok ? '  — ' + r.detail : ''}`)
  log('  ' + '─'.repeat(72))
  log(`  ${results.length - failed.length} of ${results.length} checks passed`)
  /* Say which sections ran. A partial run that looks like a full one is how a missing section
     gets mistaken for a passing one. */
  log(ONLY ? `  sections: ${RAN.join(', ')}  — PARTIAL RUN, not a deploy gate\n`
           : `  sections: all ${RAN.length}\n`)
  if (failed.length) {
    log('  FAILED:')
    for (const r of failed) log(`    ${r.name}${r.detail ? ' — ' + r.detail : ''}`)
    log('')
  }
  process.exit(failed.length ? 1 : 0)
}

main().catch(async e => { console.error('\n  release check could not run:', e.message, '\n'); process.exit(2) })
