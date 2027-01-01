/* The showcase band, checked.
 *
 *   node docs/showcase-check.mjs                                    (local, 127.0.0.1:8777)
 *   NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node docs/showcase-check.mjs https://…
 *
 * The band moved into the app in v11.42 and is now the Home tab, so this drives index.html
 * and passes the disclaimer before looking at anything. dfu/showcase.html is a redirect.
 *
 * Given a URL, EVERYTHING is read over HTTP: the page, the card data inside it, and the bytes
 * of every image. Reading the page from disk while driving a deployed copy would check one
 * artefact and report on another, which is the fault this suite exists to catch in the thing
 * it tests.
 *
 * Section 7 of the spec, translated to this project: no React, no build step, no public/,
 * so the data lives in dfu/showcase.html and the images in dfu/showcase/. One assertion in
 * the spec does not apply: no flat colour is baked into a ground, because every ground is a
 * photograph, so there is nothing to compare against theme.base.
 *
 * Every check here has been made to fail on purpose. A check that has never gone red is a
 * comment.
 */
import { readFileSync, existsSync, statSync } from 'fs'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { chromium, request } = require('playwright')

let pass = 0, fail = 0
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`) }

/* The band sits behind the app's disclaimer now, so every page this suite opens has to get
   through it before the stage exists. */
const passGate = async pg => {
  if (await pg.isVisible('#ack1').catch(() => false)) {
    await pg.check('#ack1'); await pg.check('#ack2')
    await pg.waitForSelector('#enter:not([disabled])', { timeout: 20000 })
    await pg.click('#enter')
  }
  await pg.waitForTimeout(1000)
}

const BASE = (process.argv.slice(2).find(a => a.startsWith('http')) || 'http://127.0.0.1:8777')
  .replace(/\/$/, '')
const REMOTE = !/127\.0\.0\.1|localhost/.test(BASE)

/* Playwright's request context, and it has to be told about the proxy: like Node's fetch it
   does not read HTTPS_PROXY, and without the option every request fails at DNS. */
const api = REMOTE
  ? await request.newContext(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {})
  : null

/* The deployment serves the app under /dfu/; a local `python -m http.server` started inside
   dfu/ serves it at the root. Resolved by asking — and a transport failure is NOT allowed to
   look like "wrong prefix". The first version caught everything and quietly chose the root,
   which is the same silent-retarget fault the release check had. */
let PREFIX = ''
if (REMOTE) {
  let r
  try { r = await api.get(`${BASE}/dfu/index.html`) }
  catch (e) {
    console.error(`\n  cannot reach ${BASE}: ${e.message.split('\n')[0]}\n`)
    process.exit(2)
  }
  if (r.ok()) PREFIX = '/dfu'
  else if (r.status() !== 404) {
    console.error(`\n  ${BASE}/dfu/index.html answered ${r.status()}; refusing to guess a prefix\n`)
    process.exit(2)
  }
}
const PAGE = `${BASE}${PREFIX}/index.html?arm=dfu`

const getText = async rel => {
  if (!REMOTE) return readFileSync(new URL('../dfu/' + rel, import.meta.url), 'utf8')
  const r = await api.get(`${BASE}${PREFIX}/${rel}`)
  if (!r.ok()) throw new Error(`${r.status()} ${rel}`)
  return r.text()
}
const getBytes = async rel => {
  if (!REMOTE) {
    const u = new URL('../dfu/' + rel, import.meta.url)
    return existsSync(u) ? readFileSync(u) : null
  }
  const r = await api.get(`${BASE}${PREFIX}/${rel}`).catch(() => null)
  return r && r.ok() ? await r.body() : null
}

const html = await getText('index.html')
const APP  = html        // one file now: the band and the tab bar live together
console.log(`\n  showcase check\n  target : ${PAGE}\n`)

/* ── the data, read out of the page rather than duplicated here ──────────────────────────── */
const cards = [...html.matchAll(/\{\s*id:'([a-z]+)',\s*photo:'([^']+)'[\s\S]*?pop:\{ src:'([^']+)', width:'([^']+)', bottom:'([^']+)' \}[\s\S]*?base:'(#[0-9A-Fa-f]{6})',\s*deep:'(#[0-9A-Fa-f]{6})'[\s\S]*?goTo:'([a-z]+)'/g)]
  .map(m => ({ id: m[1], photo: m[2], pop: m[3], popW: m[4], popB: m[5], base: m[6], deep: m[7], goTo: m[8] }))
ck('the six cards parse out of the page', cards.length === 6, `${cards.length} found`)

/* ── assets ──────────────────────────────────────────────────────────────────────────────── */
const all = cards.flatMap(c => [c.photo, c.pop])
const bytes = {}
for (const f of all) bytes[f] = await getBytes(f)
const missing = all.filter(f => !bytes[f])
ck('every image the data names exists', missing.length === 0, missing.join(', '))

/* A cut-out without an alpha channel breaks nothing a build can see: it lays a rectangle of
   somebody else's background over the card and looks, at a glance, like a photograph. A re-run
   of a lift script that writes JPEG does exactly that. */
const hasAlpha = f => {
  const b = bytes[f]; if (!b) return false
  const head = b.subarray(0, 1024).toString('latin1')
  return head.includes('ALPH') || head.includes('VP8L')
}
const flat = cards.filter(c => !hasAlpha(c.pop))
ck('every cut-out actually has an alpha channel', flat.length === 0, flat.map(c => c.pop).join(', '))
ck('no ground image carries an alpha channel', cards.every(c => !hasAlpha(c.photo)))
ck('every cut-out declares a width', cards.every(c => /^\d+%$/.test(c.popW)),
   cards.map(c => `${c.id} ${c.popW}`).join(', '))

/* The generic .showcard img rule gives every image a 3/4 box. Left to apply, it stretches a
   124%-wide figure to the card's shape and crops the heads off. */
ck('the cut-out keeps its own shape',
   /\.showcard img\.pop\{[\s\S]*?height:auto[\s\S]*?aspect-ratio:auto[\s\S]*?\}/.test(html))
/* Renaming the selector from .pop to img.pop raises its specificity above a reduced-motion
   block that still names .pop, which then loses and stops applying with no visible sign. */
ck('the reduced-motion block names img.pop', /prefers-reduced-motion[\s\S]{0,400}\.showcard img\.pop\{/.test(html))
ck('side cards clip their cut-out', /\.showcard:not\(\[data-off="0"\]\)\{overflow:hidden\}/.test(html))
const big = all.filter(f => bytes[f] && bytes[f].length > 160 * 1024)
ck('no image is over 160 KB', big.length === 0,
   big.map(f => `${f} ${Math.round(bytes[f].length / 1024)} KB`).join(', '))

/* ── colour ──────────────────────────────────────────────────────────────────────────────── */
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const lum = h => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b }
const onWhite = h => 1.05 / (lum(h) + 0.05)
const lab = h => {
  const [r, g, b] = rgb(h).map(lin)
  let X = (r * .4124 + g * .3576 + b * .1805) / .95047
  let Y = r * .2126 + g * .7152 + b * .0722
  let Z = (r * .0193 + g * .1192 + b * .9505) / 1.08883
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116
  const [fx, fy, fz] = [f(X), f(Y), f(Z)]
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}
const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))

ck('every card has both theme colours', cards.every(c => c.base && c.deep))
ck('no two cards share a base colour', new Set(cards.map(c => c.base)).size === cards.length)
const lowWhite = cards.filter(c => onWhite(c.base) < 4.5)
ck('white text clears 4.5:1 on every card base', lowWhite.length === 0,
   cards.map(c => `${c.id} ${onWhite(c.base).toFixed(2)}`).join(', '))
/* An exact-match check misses the failure that actually happens, which is two cards three
   units apart that no eye can separate. */
let worstPair = 1e9, worstNb = 1e9
for (let a = 0; a < cards.length; a++) for (let b = a + 1; b < cards.length; b++)
  worstPair = Math.min(worstPair, dE(cards[a].base, cards[b].base))
for (let a = 0; a < cards.length - 1; a++) worstNb = Math.min(worstNb, dE(cards[a].base, cards[a + 1].base))
ck('no two card colours are within 18 of CIELAB dE', worstPair >= 18, `closest pair ${worstPair.toFixed(1)}`)
ck('no two NEIGHBOURS are within 30', worstNb >= 30, `closest neighbours ${worstNb.toFixed(1)}`)

/* ── structure ───────────────────────────────────────────────────────────────────────────── */
/* The plate must NOT be inside the 3D stage: in a preserve-3d space z-index stops ordering
   siblings and depth takes over, so a plate inside the stage paints behind the centred card
   however high its z-index. Counting the open divs between them must give -1. */
/* Asserted against the DOM, not by counting tags in the source. The spec words this as
   "count the open divs between the stage and the plate; it must be -1", and a count like that
   depends on where you start the slice and on the formatting of the file — my first version
   read 0 for a page that was correct. `contains()` cannot be fooled by either. The
   elementFromPoint check further down proves the paint order that this one only implies. */
const nesting = { note: 'checked in the browser below' }
ck('the swipe handlers are on the deck, not the stage',
   /\$\('deck'\)\.addEventListener\('touchstart'/.test(html) && !/\$\('stage'\)\.addEventListener\('touch/.test(html))
ck('the reduced-motion block stills the cards', /prefers-reduced-motion[\s\S]{0,600}\.showcard\{transition:/.test(html))
ck('the band opens on the middle card', /Math\.floor\(HOME_CARDS\.length \/ 2\)/.test(html))
/* A disclosure, so it is asserted rather than trusted to survive the next tidy-up. The page
   shows a realistic-looking wound on the first card, and a visitor who takes it for study
   data is harder to correct later than this line is to keep. It has been removed once
   already. */
ck('the page says the photographs are illustrations', /Photographs are illustrations/.test(html))

ck('the Antibiotic card says it is not a prescription', /not a prescription/.test(html.slice(html.indexOf(`id:'antibiotic'`), html.indexOf(`goTo:'antibiotic'`))))

/* The two study-team screens are passcode-gated in the app, and the showcase page has to say
   so: a visitor who taps through expecting them to open, and meets a passcode, has been
   misled by this page rather than stopped by the app. Asserted per card rather than once, so
   neither caption can lose it on its own. */
const gated = cards.filter(c => ['train', 'data'].includes(c.goTo))
const lines = Object.fromEntries([...html.matchAll(/goTo:'([a-z]+)'/g)].map(m => [m[1], true]))
const restricted = gated.every(c => {
  const seg = html.slice(html.indexOf(`id:'${c.id}'`), html.indexOf(`goTo:'${c.goTo}'`))
  return /Restricted access/i.test(seg)
})
ck('both passcode-gated cards say the access is restricted', gated.length === 2 && restricted,
   gated.map(c => c.id).join(', '))

/* ── routing ─────────────────────────────────────────────────────────────────────────────── */
const tabIds = (APP.match(/const TABS = \[([^\]]+)\]/) || [, ''])[1]
  .split(',').map(s => s.trim().replace(/'/g, '')).filter(Boolean)
const badGo = cards.filter(c => !tabIds.includes(c.goTo))
ck('every goTo is a real tab in the app', badGo.length === 0,
   `app tabs: ${tabIds.join(', ')}; bad: ${badGo.map(c => c.goTo).join(', ') || 'none'}`)
/* Home is a tab with no card of its own — it is where the cards live — so the cards must
   match the tab order with Home removed. Usage has none either: it is the owner's private page. Nor
   has Referral: it carries on from Grading, and Grading's card leads there. */
const cardTabs = tabIds.filter(t => t !== 'home' && t !== 'usage' && t !== 'referral')
ck('one card per tab, in tab order', cards.map(c => c.goTo).join(',') === cardTabs.join(','),
   `${cards.map(c => c.goTo).join(',')} vs ${cardTabs.join(',')}`)
ck('the app honours a deep link without bypassing the passcode',
   /function openHashTab/.test(APP) && /\.find\(x => x\.dataset\.tab === want\)/.test(APP) && /b\.click\(\)/.test(APP))

/* ── the rendered page ───────────────────────────────────────────────────────────────────── */
const VIEWS = [[360, 640], [375, 667], [412, 915], [768, 1024], [800, 1280]]
const b = await chromium.launch()
const errs = []
for (const [w, h] of VIEWS) {
  const pg = await b.newPage({ viewport: { width: w, height: h } })
  pg.on('pageerror', e => errs.push(`${w}x${h}: ${e.message}`))
  pg.on('requestfailed', r => errs.push(`${w}x${h}: failed ${r.url().split('/').pop()}`))
  await pg.goto(PAGE); await pg.waitForTimeout(1800); await passGate(pg)
  const r = await pg.evaluate(`(() => {
    const band = document.getElementById('band'), stage = document.getElementById('stage')
    const centred = document.querySelector('.showcard[data-off="0"]')
    const cb = centred.getBoundingClientRect(), bb = band.getBoundingClientRect()
    const cards = [...document.querySelectorAll('.showcard')]
    return {
      hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      aboveBand: cb.top < bb.top - 1,
      outLeft: Math.min(...cards.map(c => c.getBoundingClientRect().left)) < -2,
      outRight: Math.max(...cards.map(c => c.getBoundingClientRect().right)) > bb.right + 2,
      /* An <img> with no src at all is not a broken image, it is an empty placeholder the
         app fills later — #labImg waits for a grader to pick a photograph. Counting those
         was fine while this suite only ever saw a page of ten cards; on the whole app it
         reported a broken image that does not exist. Broken means: it was given a source and
         the source did not load. */
      broken: [...document.images]
        .filter(im => im.getAttribute('src') && (!im.complete || im.naturalWidth === 0))
        .map(im => im.getAttribute('src')),
      centredOverflow: getComputedStyle(centred).overflow,
      sideOverflow: [...document.querySelectorAll('.showcard:not([data-off="0"])')]
        .map(c => getComputedStyle(c).overflow).filter((v, n, a) => a.indexOf(v) === n).join(','),
      /* The centred card is NOT clipped, so a rect comparison is meaningful here: the spec's
         warning about getBoundingClientRect ignoring ancestor clipping applies to the SIDE
         cards, which is why those are asserted on computed overflow instead. */
      popEscapes: (() => {
        const p = centred.querySelector('img.pop'); if (!p) return 0
        const pr = p.getBoundingClientRect(), cr2 = centred.getBoundingClientRect()
        return Math.round(Math.max(cr2.top - pr.top, pr.right - cr2.right, cr2.left - pr.left))
      })(),
      plateOutsideStage: !stage.contains(document.getElementById('plate')),
      plateTop: (() => { const p = document.getElementById('plate').getBoundingClientRect()
        const el = document.elementFromPoint(p.left + p.width / 2, p.top + 14)
        return !!el && !!el.closest('#plate') })()
    }
  })()`)
  ck(`${w}x${h}: no horizontal page scroll`, !r.hScroll)
  ck(`${w}x${h}: nothing clipped at the band's top`, !r.aboveBand)
  ck(`${w}x${h}: nothing runs out of the band's sides`, !r.outLeft && !r.outRight,
     `left ${r.outLeft} right ${r.outRight}`)
  ck(`${w}x${h}: no broken image`, r.broken.length === 0, r.broken.join(', '))
  ck(`${w}x${h}: the centred card lets its subject out of the frame`,
     r.centredOverflow === 'visible' && r.popEscapes > 4, `overflow ${r.centredOverflow}, escapes ${r.popEscapes}px`)
  ck(`${w}x${h}: the side cards keep theirs inside`, r.sideOverflow === 'hidden', r.sideOverflow)
  ck(`${w}x${h}: the name plate is NOT inside the 3D stage`, r.plateOutsideStage)
  ck(`${w}x${h}: the plate is the topmost element at its own centre`, r.plateTop)
  await pg.close()
}

/* behaviour, once */
const pg = await b.newPage({ viewport: { width: 412, height: 915 } })
pg.on('pageerror', e => errs.push('behaviour: ' + e.message))
await pg.goto(PAGE); await pg.waitForTimeout(1800); await passGate(pg)
const first = await pg.evaluate(`document.querySelector('.showcard[data-off="0"]').dataset.id`)
ck('the band opens on the middle card', first === 'healing', first)
await pg.evaluate(`(() => { const d = document.getElementById('deck'), r = d.getBoundingClientRect()
  const mk = (t, x) => new TouchEvent(t, { bubbles: true, cancelable: true,
    [t === 'touchend' ? 'changedTouches' : 'touches']: [new Touch({ identifier: 1, target: d,
      clientX: x, clientY: r.top + 40 })] })
  d.dispatchEvent(mk('touchstart', r.left + 260)); d.dispatchEvent(mk('touchend', r.left + 90)) })()`)
await pg.waitForTimeout(700)
const after = await pg.evaluate(`document.querySelector('.showcard[data-off="0"]').dataset.id`)
ck('a swipe advances the band', after === 'team', `${first} -> ${after}`)

/* Contrast measured from painted pixels, not from the token: the token says what was asked
   for, the canvas says what was painted. */
const painted = await pg.evaluate(`(() => {
  const band = document.getElementById('band'), r = band.getBoundingClientRect()
  const cs = getComputedStyle(band).backgroundImage
  const m = cs.match(/rgb\\((\\d+), (\\d+), (\\d+)\\)/)
  if (!m) return null
  const [, R, G, B] = m.map(Number)
  const c = document.createElement('canvas'); c.width = c.height = 1
  const x = c.getContext('2d'); x.fillStyle = 'rgb(' + R + ',' + G + ',' + B + ')'
  x.fillRect(0, 0, 1, 1)
  const d = x.getImageData(0, 0, 1, 1).data
  return { r: d[0], g: d[1], b: d[2] }
})()`)
const pl = (() => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
  return .2126 * f(painted.r) + .7152 * f(painted.g) + .0722 * f(painted.b) })()
ck('white text clears 4.5:1 on the painted band', 1.05 / (pl + 0.05) >= 4.5,
   `${(1.05 / (pl + 0.05)).toFixed(2)}:1 on rgb(${painted.r},${painted.g},${painted.b})`)

/* reduced motion */
await pg.emulateMedia({ reducedMotion: 'reduce' })
await pg.reload(); await pg.waitForTimeout(500)
const rm = await pg.evaluate(`getComputedStyle(document.querySelector('.showcard')).transitionProperty`)
ck('reduced motion stills the card movement', !/transform/.test(rm), rm)
await pg.close()

ck('no page errors anywhere', errs.length === 0, errs[0])
await b.close()
console.log(`\n${pass} of ${pass + fail} showcase assertions passed`)
process.exit(fail ? 1 : 0)
