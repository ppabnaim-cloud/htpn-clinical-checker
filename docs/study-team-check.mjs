/* The Study team section on the foot side: one next task, four steps, and the colouring tool.
     node docs/study-team-check.mjs [--shots dir]        (serves dfu/ itself; the app's own samples and made-up pictures only) */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg' }
const srv = createServer(async (q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const b = await readFile(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const U = `http://127.0.0.1:${srv.address().port}/index.html`
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + JSON.stringify(got).slice(0, 300)}`) }
const b = await chromium.launch(), errs = []
const open = async (w, arm = 'dfu', ctx) => {
  ctx = ctx || await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: w < 600 }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.stack).slice(0, 260)))
  await p.goto(U + '?arm=' + arm, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500)
  if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
  if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])', { timeout: 90000 }); await p.click('#enter') }
  await p.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click()`); await p.waitForTimeout(300); return p }
const T = (p, s) => p.innerText(s), vis = (p, s) => p.isVisible(s), J = (p, s) => p.evaluate(s)
const shot = (p, name, full) => SHOTS ? p.screenshot({ path: join(SHOTS, name + '.png'), fullPage: !!full }) : null
/* A wide and a tall picture made from one sample: each has the wound in a different place, so a map drawn to the wrong frame shows. */
const sample = (await readFile(join(root, 'samples/sloughy_heel_ulcer.jpg'))).toString('base64')
const make = p => p.evaluate(async b64 => { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b64)).blob()), out = []
  for (const [i, [w, h, dx, dy]] of [[900, 600, 150, 0], [600, 900, 0, 150], [600, 600, 0, 0], [600, 600, 0, 0]].entries()) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')
    g.fillStyle = '#9bb3c4'; g.fillRect(0, 0, w, h); if (i === 3) { g.fillStyle = '#040404'; g.fillRect(0, 0, w, h) } else g.drawImage(im, 0, 0, im.width, im.height, dx, dy, 600, 600)
    out.push({ file: new File([await new Promise(r => c.toBlob(r, 'image/jpeg', .95))], `T0${i + 1}.jpg`, { type: 'image/jpeg' }), name: `T0${i + 1}.jpg` }) }
  return addToPool(out) }, sample)

/* ── first visit ── */
let p = await open(390)
ck('first visit: one task, and it is to add photos', /START HERE/.test(await T(p, '#stHero')) && /Add your photos/.test(await T(p, '#stHero')) && (await p.locator('#stHero button').count()) === 1, await T(p, '#stHero'))
ck('the overview hides the long cards', !(await vis(p, '#trainCard')) && !(await vis(p, '#journeyCard')) && !(await vis(p, '#labelCard')) && !(await vis(p, '#fairCard')))
ck('the overview is short', (await J(p, 'document.documentElement.scrollHeight')) < 1900, await J(p, 'document.documentElement.scrollHeight'))
ck('five tabs, the first one marked', (await p.locator('#stTabs button').allInnerTexts()).join('|') === 'Overview|1. Add|2. Label|3. Colour|4. Train' && (await T(p, '#stTabs [aria-current]')) === 'Overview')
ck('no grade is claimed', /No photo is graded/.test(await T(p, '#stBars')) && !/NaN|undefined/.test(await T(p, '#tab-train')))
for (const i of [2, 3]) { await p.click(`#stTabs [data-i="${i}"]`); ck(`step ${i} without photos says how to start`, await vis(p, '#stEmpty') && await vis(p, '#stAdd') && !(await vis(p, '#colourCard'))) }
await p.click('#stTabs [data-i="4"]'); ck('training says what it needs, and nothing says "you can train"', /Add your photos in step 1/.test(await T(p, '#trainCard')) && !/You can train/i.test(await T(p, '#trainCard')) && await p.isDisabled('#trainBtn'), await T(p, '#trainCard'))
await p.click('#stTabs [data-i="0"]'); ck('backup and details are folded', !(await vis(p, '#resetCard'))); await p.focus('#stMore'); await p.keyboard.press('Enter')
ck('and open from the keyboard', await vis(p, '#resetCard') && await vis(p, '#formularyCard') && await vis(p, '#modelCardSection') && await vis(p, '#journeyCard') && await p.getAttribute('#stMore', 'aria-expanded') === 'true')
ck('no stray code in the text', !/\\u[0-9a-f]{4}/i.test(await T(p, '#tab-train'))); await p.click('#stMore')
const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#stDo')]); ck('the task button opens the photo picker', fc.isMultiple())

/* ── label ── */
await make(p); await J(p, 'stGo(0)')
ck('then the task is to label', /Label 4 photos/.test(await T(p, '#stHero')), await T(p, '#stHero')); await p.click('#stDo')
ck('the button goes to labelling', await vis(p, '#labelCard') && (await T(p, '#stTabs [aria-current]')) === '2. Label' && !(await vis(p, '#targetCard')) && !(await vis(p, '#maskBox')))
ck('no sideways scrolling', await J(p, 'document.documentElement.scrollWidth <= innerWidth'))
await J(p, `['3','4','3','4'].forEach((w, i) => { pool[i].wagner = w; if (i < 2) pool[i].feats.add('pus') }); labChanged()`)
ck('"Next" stops when nothing is left', await p.isDisabled('#labNext') && /All 4 photos are labelled/.test(await T(p, '#labDone'))); await p.click('#labOn')
ck('pus without colours comes next', /Colour 2 photos with pus/.test(await T(p, '#stHero')), await T(p, '#stHero'))
ck('the bars count what is labelled', /Grade 3\s*2 \/ /.test((await T(p, '#stBars')).replace(/\n/g, ' ')) && /No photos yet: Wagner 0, 1, 2 and 5/.test(await T(p, '#stBars')), await T(p, '#stBars'))

/* ── colour ── */
await p.click('#stDo'); await p.waitForTimeout(300)
ck('colouring opens on that photo, with a reason', await vis(p, '#colourCard #maskWrap') && /Photo 1 of 4/.test(await T(p, '#colAt')) && /find pus/.test(await T(p, '#colourCard')))
ck('no tissue is chosen for you', (await p.locator('#maskClasses .on').count()) === 0 && await p.isDisabled('#maskSave'))
const tap = async (fx, fy) => { await p.locator('#maskWrap').scrollIntoViewIfNeeded(); const r = await p.locator('#maskPaint').boundingBox(); await p.mouse.move(r.x + r.width * fx, r.y + r.height * fy); await p.mouse.down(); await p.mouse.move(r.x + r.width * fx + 12, r.y + r.height * fy + 4); await p.mouse.up() }
await tap(.5, .5); ck('drawing before choosing asks, and draws nothing', await J(p, '!maskArr || !maskArr.some(Boolean)') && /Choose a tissue/.test(await J(p, `document.body.innerText`)))
const rgb = await p.locator('#maskClasses button').evaluateAll(a => a.map(x => [x.innerText.trim(), getComputedStyle(x.querySelector('i')).backgroundColor.match(/\d+/g).map(Number), x.getBoundingClientRect().height]))
const C = Object.fromEntries(rgb.map(x => [x[0], x[1]])), far = (a, c) => Math.hypot(...a.map((v, i) => v - c[i]))
ck('pus no longer looks like slough or anything else', Object.entries(C).every(([k, v]) => k === 'Pus' || far(v, C.Pus) > 90), C); ck('the colour buttons are big enough to tap', rgb.every(x => x[2] >= 44), rgb)
const isBlank = `document.getElementById('maskSeed').disabled`
const seed = async () => { await p.click('#maskSeed'); await p.waitForFunction(`!${isBlank}`, null, { timeout: 60000 }); await p.waitForTimeout(80) }
await p.waitForFunction('!!segModel && !!tissueModel', null, { timeout: 90000 }); const before = await J(p, 'JSON.stringify([currentName, !!lastTissue, document.getElementById("imgCanvas").toDataURL().length])')
await seed(); const centre = () => J(p, `(() => { let x = 0, y = 0, n = 0; maskArr && maskArr.forEach((v, i) => { if (v && v !== 90) { x += i % 224; y += i / 224 | 0; n++ } }); return [x / n, y / n, n] })()`)
const c1 = await centre(); ck('the model colours this photo', c1[2] > 300, c1); ck('Findings is not touched by it', before === await J(p, 'JSON.stringify([currentName, !!lastTissue, document.getElementById("imgCanvas").toDataURL().length])'))
await p.click('#maskSave'); ck('unchanged model colours are not saved without a look', await vis(p, '#colAsk') && (await J(p, 'maskKeys()')).length === 0); await p.click('#colNo')
await p.click('#maskClasses button:has-text("Pus")'); await tap(.5, .5); ck('no colour name runs out of its button', await J(p, `[...document.querySelectorAll('#maskClasses .mchip')].every(x => x.scrollWidth <= x.clientWidth)`)); ck('once coloured, the model button says it starts again', /Start again from the model/.test(await T(p, '#maskSeed'))); ck('a stroke marks it as not saved', /not saved/.test(await T(p, '#colAt')) && /Pus/.test(await T(p, '#maskMix'))); await shot(p, 'colour-390', true)
const sum = () => J(p, 'maskArr ? Array.from(maskArr).reduce((a, v, i) => (a * 31 + v * (i + 1)) % 1000003, 7) : 0'), s1 = await sum()
await J(p, `pool[cur].feats.add('slough'); labChanged()`); await p.waitForTimeout(200); ck('a tick does not wipe unsaved colours', await sum() === s1)
await p.click('#colFwd'); await p.waitForTimeout(250); ck('the next photo starts clear', await J(p, '!maskArr || !maskArr.some(Boolean)') && /Photo 2 of 4/.test(await T(p, '#colAt')))
await seed(); const c2 = await centre(); ck('a wide and a tall photo of the same wound are coloured in the same place', Math.abs(c1[0] - c2[0]) < 8 && Math.abs(c1[1] - c2[1]) < 8 && Math.abs(c1[2] / c2[2] - 1) < .25, [c1, c2])
await p.click('#colPrev'); await p.waitForTimeout(250); ck('unsaved colours are still there on return', await sum() === s1 && /not saved/.test(await T(p, '#colAt')))
await p.click('#maskUndo').catch(() => {}); await p.click('#maskSave'); await p.waitForTimeout(500)
ck('saving moves to the next photo', (await J(p, 'maskKeys()')).length === 1 && /Photo 2 of 4/.test(await T(p, '#colAt')), await T(p, '#colAt'))
ck('what was saved is what was drawn', await J(p, `maskGet(labKey(pool[0])).then(a => Array.from(a).reduce((t, v, i) => (t * 31 + v * (i + 1)) % 1000003, 7))`) === s1)
await p.click('#maskSave'); await p.click('#colYes'); await p.waitForTimeout(500); ck('after a look, unchanged colours can be saved', (await J(p, 'maskKeys()')).length === 2)
await J(p, 'cur = 3; renderLabeller()'); await p.waitForTimeout(250); await p.click('#maskSeed'); await p.waitForFunction(`!${isBlank}`); ck('a photo that is too dark is refused in words, and can still be coloured', /too dark/.test(await T(p, '#colAsk')) && await J(p, '!maskArr || !maskArr.some(Boolean)'), await T(p, '#colAsk'))
/* Two photos opened quickly: the slower reading of the first must not land on the second. */
await J(p, 'cur = 0; renderLabeller(); cur = 2; renderLabeller()'); await p.waitForTimeout(400); ck('a late reading never lands on another photo', await J(p, '!maskArr || !maskArr.some(Boolean)'))
await J(p, 'stGo(0)'); await p.waitForTimeout(300); ck('the tiles count photos coloured, and those with pus', /^2\s*photos coloured/.test(await T(p, '#stTiles')) && /1\s*of them show pus/.test(await T(p, '#stTiles')), await T(p, '#stTiles')); await shot(p, 'home-390')
ck('the keyboard reaches every step', await (async () => { await p.focus('#stTabs [data-i="4"]'); await p.keyboard.press('Enter'); return vis(p, '#trainBtn') })())
ck('training shows its target beside the button, and no raw names', await vis(p, '#targetCard') && !/wagner_\d|step [A-D]\b|\bAssess\b/.test(await T(p, '#trainCard')), (await T(p, '#trainCard')).match(/.{20}(wagner_\d|step [A-D]\b|\bAssess\b).{20}/))
for (const i of [0, 1, 2, 3, 4]) { await p.click(`#stTabs [data-i="${i}"]`); await p.waitForTimeout(120); const bad = await J(p, `[document.documentElement.scrollWidth > innerWidth, /\\bAI\\b|[Ss]tep [A-D]\\b|\\\\u[0-9a-f]{4}|undefined|NaN/.exec(document.getElementById('tab-train').innerText), [...document.querySelectorAll('#stHome button, #colourCard button, #stEmpty button')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.5).map(x => x.id || x.innerText)]`); ck(`tab ${i}: fits the phone, buttons large enough, wording clean`, !bad[0] && !bad[1] && !bad[2].length, bad); if (i === 2 || i === 4) await shot(p, `tab${i}-390`, true) }

/* ── a second visit: the photos are gone, the labels are not ── */
const ctx = p.context(); await p.close(); p = await open(390, 'dfu', ctx); await p.waitForTimeout(400)
ck('a second visit says the labels are remembered', /WELCOME BACK/.test(await T(p, '#stHero')) && /4 labelled photos are remembered/.test(await T(p, '#stHero')) && /Grade 3/.test(await T(p, '#stBars')) && /^2/.test(await T(p, '#stTiles')), await T(p, '#stHero'))
await make(p); ck('and they come back with the photos', await J(p, `pool.filter(labelled).length`) === 4); await p.close()

/* ── the pressure injury side keeps its one page, and its own count ── */
p = await open(1280, 'pi', ctx); ck('pressure injury: one page, its own words, no steps', !(await vis(p, '#stHome')) && !(await vis(p, '#stMore')) && !(await vis(p, '#colourCard')) && await vis(p, '#trainCard') && await vis(p, '#journey') && await vis(p, '#formularyCard') && /How training works here/.test(await T(p, '#journeyCard')) && /Upload a sorted folder/.test(await T(p, '#tab-train')))
ck('pressure injury: the map and the target are where they were', await J(p, `document.getElementById('maskBox').closest('#labelCard') !== null && document.getElementById('targetCard').nextElementSibling.classList.contains('labfilter') && document.getElementById('maskBox').nextElementSibling.id === 'labExamBox' && !document.getElementById('maskBox').open && maskClass === 0`))
await p.close(); p = await open(1280); await make(p); await J(p, 'stGo(3)'); await p.waitForTimeout(400)
ck('on a computer the steps fit as well', await J(p, 'document.documentElement.scrollWidth <= innerWidth') && await vis(p, '#maskWrap')); await shot(p, 'colour-1280', true); await J(p, 'stGo(2)'); await p.waitForTimeout(200); await shot(p, 'label-1280', true); await J(p, 'stGo(0)'); await p.waitForTimeout(200); await shot(p, 'home-1280')
ck('no page errors', !errs.length, errs)
await b.close(); srv.close(); console.log(`\n  ${ok} of ${n} passed`); process.exit(ok === n ? 0 : 1)
