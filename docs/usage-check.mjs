/* Usage counters, checked against a real browser.
 *
 *   node docs/usage-check.mjs      (with the app served at 127.0.0.1:8777)
 *
 * Separate from release-check.mjs because it drives a long sequence — load the models, run an
 * analysis, capture a healing pair — and a check that takes two minutes does not belong in a
 * suite people run before every push. release-check.mjs carries the wording checks, which are
 * the ones that can go wrong in a one-line edit.
 */
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
let pass = 0, fail = 0
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`) }
const b = await chromium.launch()
const pg = await b.newPage({ viewport: { width: 900, height: 1300 } })
const errs = []
pg.on('pageerror', e => errs.push(e.message))
await pg.goto('http://127.0.0.1:8777/?arm=dfu'); await pg.waitForTimeout(2200)
if (await pg.isVisible('#ack1')) { await pg.check('#ack1'); await pg.check('#ack2') }
if (await pg.isVisible('#enter')) { await pg.waitForSelector('#enter:not([disabled])', { timeout: 20000 }); await pg.click('#enter') }
await pg.waitForTimeout(1500)
ck('no page errors on load', errs.length === 0, errs[0])

const use = async () => { const u = await pg.evaluate('loadUse()'); u.ev = u.ev || {}; return u }
let u = await use()
ck('a sitting is counted at load', u.sittings >= 1, JSON.stringify(u.sittings))
ck('the landing tab is not counted as a tap', !u.ev['dfu.tab.findings'], JSON.stringify(u.ev))
// Returning to Findings because study mode was left is not someone choosing the Findings tab.
await pg.evaluate(`openTab('findings')`); await pg.waitForTimeout(200)
u = await use()
ck('a programmatic return to Findings is not counted as a tap', !u.ev['dfu.tab.findings'], JSON.stringify(u.ev))
ck('a day is counted', u.days === 1 && !!u.first, JSON.stringify({ d: u.days, f: u.first }))

await pg.click('#tabGrading'); await pg.waitForTimeout(400)
await pg.click('#tabHealing'); await pg.waitForTimeout(400)
await pg.click('#tabFindings'); await pg.waitForTimeout(400)
u = await use()
ck('tapping a tab is counted', u.ev['dfu.tab.grading'] === 1 && u.ev['dfu.tab.healing'] === 1 && u.ev['dfu.tab.findings'] === 1, JSON.stringify(u.ev))

await pg.waitForFunction('typeof backbone !== "undefined" && !!backbone', null, { timeout: 90000 })
await pg.click('.sample'); await pg.waitForTimeout(600)
u = await use()
ck('a demo image is counted as a demo, not an upload', u.ev['dfu.demo'] === 1 && !u.ev['dfu.upload'], JSON.stringify(u.ev))

await pg.waitForFunction(`!document.getElementById('results').classList.contains('hidden')`, null, { timeout: 120000 })
await pg.waitForTimeout(800)
u = await use()
ck('a completed analysis is counted', u.ev['dfu.analysis'] === 1, JSON.stringify(u.ev))

await pg.setInputFiles('#fileInput', 'dfu/samples/portrait_phone.jpg'); await pg.waitForTimeout(900)
u = await use()
ck('an uploaded photograph is counted as an upload', u.ev['dfu.upload'] === 1, JSON.stringify(u.ev))

// the counters must never record a name or a time of day
const raw = await pg.evaluate(`localStorage.getItem('wv_usage_v1')`)
ck('the store holds no file name', !/\.jpg|\.png|portrait_phone/i.test(raw), raw.slice(0, 120))
ck('the store holds no per-event timestamps', (raw.match(/T\d\d:\d\d/g) || []).length <= 2, raw.slice(0, 160))

const tsv = await pg.evaluate('useRowTsv()')
ck('the copy line has one header row and one value row', tsv.split('\n').length === 2, JSON.stringify(tsv.slice(0, 60)))
ck('the copy line has matching column counts',
   tsv.split('\n')[0].split('\t').length === tsv.split('\n')[1].split('\t').length,
   tsv.split('\n').map(l => l.split('\t').length).join(' vs '))

// healing: a capture counts, a comparison counts only when it is measurable
await pg.evaluate(`saveHealSlots({})`)
await pg.click('#tabHealing'); await pg.waitForTimeout(500)
await pg.evaluate(`saveHealSlots({a:{image:'v1',photo_date:'2026-11-02',area_state:'measured',area_cm2:6.2,px_per_cm:41,tissue:{gran:.3,slough:.5,necro:.2},found:true}}); renderHealing()`)
await pg.evaluate(`bumpUse('heal.capture')`)   // simulate the first capture
u = await use()
const capA = u.ev['dfu.heal.capture']
await pg.evaluate(`(() => { const s = loadHealSlots(); s.b = {image:'v2',photo_date:'2026-11-30',area_state:'measured',area_cm2:3.1,px_per_cm:40,tissue:{gran:.6,slough:.3,necro:.1},found:true}; saveHealSlots(s); bumpUse('heal.capture'); if (healCompare(s.a, s.b).ok) bumpUse('heal.compare'); renderHealing() })()`)
u = await use()
ck('a healing capture is counted', u.ev['dfu.heal.capture'] === capA + 1, String(u.ev['dfu.heal.capture']))
ck('a measurable pair counts one comparison', u.ev['dfu.heal.compare'] === 1, String(u.ev['dfu.heal.compare']))
await pg.evaluate('renderHealing(); renderHealing(); renderHealing()')
u = await use()
ck('looking at the healing tab again does not add comparisons', u.ev['dfu.heal.compare'] === 1, String(u.ev['dfu.heal.compare']))

// the card itself
await pg.click('#tabData'); await pg.waitForTimeout(500)
const pin = await pg.$('#passInput')
if (pin) { await pin.fill('12345678'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(1400) }
await pg.click('#tabData'); await pg.waitForTimeout(1000)
const cardTxt = await pg.evaluate(`(document.getElementById('useCard') || {}).innerText || ''`)
ck('the card says it counts this browser, not people', /counts this browser, not people/i.test(cardTxt))
ck('the card says there is no server', /no server/i.test(cardTxt))
ck('the card says two graders on one tablet appear as one', /one tablet appear here as one/i.test(cardTxt))
ck('the card is on the dashboard once', await pg.evaluate(`document.querySelectorAll('#useCard').length`) === 1)
const tileLabels = await pg.evaluate(`[...document.querySelectorAll('#useCard .tile .k, #useCard .tile .s')].map(e => e.textContent).join(' | ')`)
ck('no tile claims to count users or people', !/\busers?\b|\bpeople\b/i.test(tileLabels), tileLabels.match(/.{0,30}(users?|people).{0,30}/i)?.[0])
const stamps = await pg.evaluate(`(() => { const u = loadUse(); return [u.first, u.last] })()`)
ck('first and last use are written in the same format', /T\d\d:/.test(stamps[0]) === /T\d\d:/.test(stamps[1]), stamps.join(' / '))
ck('the card shows the tab counts', /Grading opened/.test(cardTxt) && /Healing opened/.test(cardTxt))
ck('the card shows what was done', /Analyses completed/.test(cardTxt) && /Photographs uploaded/.test(cardTxt))
ck('no page errors overall', errs.length === 0, errs[0])
console.log(`\n${pass} of ${pass + fail} usage assertions passed`)
await b.close()
process.exit(fail ? 1 : 0)
