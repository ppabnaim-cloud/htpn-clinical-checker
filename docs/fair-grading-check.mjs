/* Fair grading: what a grader can see, what slows them down, and what two graders add up to.
     node docs/fair-grading-check.mjs [--shots dir]        (serves dfu/ itself; made-up pictures only) */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const srv = createServer(async (q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const b = await readFile(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${srv.address().port}/index.html`
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 320)}`) }
const b = await chromium.launch(), errs = [], N = 40, A = 'Dr Naim', B = 'Dr Farah Hana Binti Hasan'
const open = async (opt = {}, arm = 'dfu') => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, ...opt })).newPage(); p.on('pageerror', e => errs.push(String(e.stack).slice(0, 260)))
  await p.goto(URL_ + '?arm=' + arm, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(600)
  if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
  if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])'); await p.click('#enter') }
  await p.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click(); stGo(2)`); if (arm === 'dfu' && !opt.folded) await p.click('#fairBox > summary'); return p }
/* Names carry a case and a grade, as a sorted folder's do; the photograph itself is one of the app's own samples. */
const jpg = await readFile(join(root, 'samples/sloughy_heel_ulcer.jpg'))
const names = Array.from({ length: N }, (_, i) => `K${String(i >> 1).padStart(3, '0')}_wagner3_${i}.jpg`)
const add = p => p.evaluate(async ([b64, names]) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); addToPool(names.map(n => ({ file: new File([u], n, { type: 'image/jpeg' }), name: n }))); await new Promise(r => setTimeout(r, 60)) }, [jpg.toString('base64'), names])
const key = i => `${names[i]}|${jpg.length}`
/* Grades by plan. Truth cycles 0 to 5; the second grader differs on every eighth, and one is ungradable to both. */
const planA = i => i === 7 ? '' : String(i % 6), planB = i => i === 7 ? '' : i % 8 === 0 ? String(Math.min(5, i % 6 + 1)) : i === 9 ? '' : String(i % 6)
const run = (p, plan, max = 999) => p.evaluate(async ([plan, max]) => { const seen = []; let guard = 0
  Object.assign(FAIR, { look: 0, quickRun: 1e9, breakN: 1e9, breakMin: 1e9 })
  while (fair && guard++ < 400 && seen.length < max) {
    if (!document.getElementById('fairPause').classList.contains('hidden')) { if (fair.pause === 'done') break; document.getElementById('fairOn').click(); continue }
    if (!fair.ready) { await new Promise(r => setTimeout(r, 4)); continue }
    const k = fair.key, g = plan[k]; seen.push([k, fair.nx.again])
    if (g) document.querySelector(`#fairGrades [data-g="${g}"]`).click(); else { document.getElementById('fairCant').click(); document.querySelector('#fairWhy [data-w="probe"]').click() }
    document.getElementById('fairSave').click() }
  return seen }, [plan, max])
const plan = f => Object.fromEntries(names.map((_, i) => [key(i), f(i)]))
const T = (p, s) => p.innerText(s)
try {
  for (const [w, h] of [[390, 844], [1280, 900]]) { const f = await open({ folded: true, viewport: { width: w, height: h }, deviceScaleFactor: 2 }), c = await f.$('#fairCard'), bx = await c.boundingBox()
    ck(`${w}: it is folded to one line, which says what it is for, when, and how far it has got`, !(await f.isVisible('#fairGo')) && !(await f.isVisible('#fairOut')) && bx.height < 100 && /Two graders check each other/.test(await c.innerText()) && /before you label/.test(await c.innerText()) && /Not started/.test(await c.innerText()), [bx.height, await c.innerText()])
    if (SHOTS) await c.screenshot({ path: join(SHOTS, `fair-folded-${w}.png`) })
    ck(`${w}: the whole line is easy to tap`, (await (await f.$('#fairBox > summary')).boundingBox()).height >= 44)
    await f.focus('#fairBox > summary'); await f.keyboard.press('Enter'); ck(`${w}: it opens, by keyboard too, and nothing runs off the screen`, await f.isVisible('#fairGo') && await f.isVisible('#fairAdd + *, #fairSend') && await f.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    if (SHOTS) await c.screenshot({ path: join(SHOTS, `fair-open-${w}.png`) }); await f.context().close() }
  const p = await open({ deviceScaleFactor: 2 })
  ck('it asks for images and a name first', await p.isDisabled('#fairGo') && /step 1/.test(await T(p, '#fairHow')))
  await add(p); await p.selectOption('#fairWho', A)
  ck('then it is ready', !(await p.isDisabled('#fairGo')) && /40 of 40/.test(await T(p, '#fairHow')), await T(p, '#fairHow'))
  if (SHOTS) await (await p.$('#fairCard')).screenshot({ path: join(SHOTS, 'fair-card.png') })
  const boxes = await p.evaluate(`(() => { window.__runs = 0; const r = window.runInference; window.runInference = (...a) => { window.__runs++; return r(...a) }; return 1 })()`)
  await p.click('#fairGo'); const st = await T(p, '#fairPause')
  ck('the start page says what is hidden, and that some come twice', /deep learning result, other graders.*file name are hidden/.test(st) && /appear twice/.test(st) && /Do not discuss/.test(st), st)
  await p.click('#fairOn'); await p.waitForFunction(`fair.ready`)
  ck('one photo, six grades, not sure, cannot be graded', await p.isVisible('#fairImg') && await p.locator('#fairGrades button').count() === 6 && await p.isVisible('#fairUnsure') && await p.isVisible('#fairCant'))
  const leak = await p.evaluate(`(() => { const f = document.getElementById('fairRun'); return [f.outerHTML.includes('wagner3'), /K0\\d\\d/.test(f.outerHTML), document.title.includes('K0'), /AI|model/i.test(f.innerText)] })()`)
  ck('no file name, case or AI anywhere on it', !leak.some(Boolean), leak)
  ck('the definitions say they are not signed off', /not been signed off yet/.test(await T(p, '#fairDef')))
  const fit = await p.evaluate(`(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { pic: r('.fairpic').height, save: r('#fairSave').bottom, w: document.documentElement.scrollWidth, low: Math.min(...[...document.querySelectorAll('#fairRun button')].filter(b => b.offsetHeight).map(b => b.offsetHeight)) } })()`)
  ck('on a phone the photo, every grade and Save fit without scrolling', fit.save <= 844 && fit.pic >= 220 && fit.w <= 390 && fit.low >= 44, fit)
  await p.click('#fairGrades [data-g="2"]')
  ck('it cannot be saved at a glance', await p.isDisabled('#fairSave') && /You can save in/.test(await T(p, '#fairHint')), await T(p, '#fairHint'))
  if (SHOTS) await p.screenshot({ path: join(SHOTS, 'fair-phone.png') })
  await p.click('#fairZoom [data-z="4"]'); ck('it zooms, and can be moved', await p.evaluate(`(v => v.scrollWidth >= v.clientWidth * 3.9 && v.scrollLeft > 0)(document.getElementById('fairView'))`))
  await p.waitForFunction(`!document.getElementById('fairSave').disabled`, null, { timeout: 7000 }); ck('after a proper look it can', true)
  await p.click('#fairCant'); ck('"cannot be graded" needs a reason', await p.isDisabled('#fairSave') && await p.isVisible('#fairWhy') && /reason/.test(await T(p, '#fairHint')))
  ck('and the reasons leave Save on the screen', await p.evaluate(`document.getElementById('fairSave').getBoundingClientRect().bottom`) <= 844)
  if (SHOTS) await p.screenshot({ path: join(SHOTS, 'fair-cannot.png') })
  await p.click('#fairWhy [data-w="probe"]'); ck('and with one it can be saved', !(await p.isDisabled('#fairSave')))
  await p.click('#fairUnsure'); ck('taking that back brings the grades back', await p.isVisible('#fairGrades')); ck('"not sure" still asks for the closest grade', await p.isDisabled('#fairSave') && /closest grade/.test(await T(p, '#fairHint')))
  await p.click('#fairGrades [data-g="3"]'); const k1 = await p.evaluate('fair.key'); await p.click('#fairSave'); await p.waitForFunction(`fair.ready`)
  const r1 = await p.evaluate(`fairLoad().graders['${A}'][${JSON.stringify(k1)}]`); ck('the answer, the doubt and the time are kept', r1.g === '3' && r1.unsure && r1.ms >= 4000, r1)
  await p.click('#fairBack'); await p.waitForFunction(`fair.ready`); ck('the last one can be taken back', await p.evaluate('fair.key') === k1 && await p.isDisabled('#fairBack'))
  await p.evaluate('FAIR.look = 0'); await p.click('#fairGrades [data-g="1"]'); await p.waitForFunction(`!document.getElementById('fairSave').disabled`); await p.click('#fairSave'); await p.waitForFunction(`fair.ready`)
  ck('and the first answer is kept beside the new one', await p.evaluate(`(x => x.g === '1' && x.was.g === '3')(fairLoad().graders['${A}'][${JSON.stringify(k1)}])`))
  await p.keyboard.press('4'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); ck('a keyboard works', await p.evaluate(`Object.values(fairLoad().graders['${A}']).some(x => x.g === '4')`))
  for (let i = 0; i < 6 && !(await p.isVisible('#fairPause')); i++) { await p.waitForFunction(`fair.ready`); await p.click('#fairGrades [data-g="2"]'); await p.waitForFunction(`!document.getElementById('fairSave').disabled`); await p.click('#fairSave') }
  ck('five quick answers in a row bring up a pause', /going quickly/.test(await T(p, '#fairPause')), await T(p, '#fairPause'))
  if (SHOTS) await p.screenshot({ path: join(SHOTS, 'fair-quick.png') })
  await p.click('#fairOn'); await p.evaluate(`fair.restN = fair.n - 24; fair.quick = 0`); await p.waitForFunction(`fair.ready`); await p.click('#fairGrades [data-g="2"]'); await p.waitForFunction(`!document.getElementById('fairSave').disabled`); await p.click('#fairSave')
  ck('twenty-five without a rest bring up a break', /Time for a break/.test(await T(p, '#fairPause')))
  await p.click('#fairOff'); const had = await p.evaluate(`localStorage.getItem('wv_fair_v1')`), cnt = Object.keys(JSON.parse(had).graders[A]).length; await p.reload(); await p.waitForTimeout(500); await p.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click(); stGo(2)`); ck('after a reload the folded line says it is in progress', /In progress/.test(await T(p, '#fairState')) && !(await p.isVisible('#fairGo'))); await p.evaluate(`document.querySelector('#fairBox > summary').click()`); await add(p); await p.selectOption('#fairWho', A)
  ck('stopping and reloading loses nothing', cnt >= 5 && await p.evaluate(`localStorage.getItem('wv_fair_v1')`) === had && (await T(p, '#fairHow')).startsWith(`${N - cnt} of 40 still`) && /Carry on/.test(await T(p, '#fairGo')), await T(p, '#fairHow'))
  ck('step B shows none of it', await p.evaluate(`pool.every(x => !x.wagner) && !Object.values(loadLabels()).some(x => x.w)`))
  ck('the AI never ran', await p.evaluate(`!lastPred`))
  await p.context().close()

  /* Two graders, two devices, from the beginning. */
  const a = await open(); await add(a); await a.selectOption('#fairWho', A); await a.click('#fairGo'); const sa = await run(a, plan(planA))
  const firsts = sa.filter(x => !x[1]).map(x => x[0]), again = sa.filter(x => x[1]).map(x => x[0])
  ck('every photo is graded once', firsts.length === N && new Set(firsts).size === N, [firsts.length, sa.length])
  ck('some come back, and never within twenty photos', again.length >= 1 && sa.every(([k, r], i) => !r || i - sa.findIndex(x => x[0] === k) >= 20), again.length)
  ck('at the end it says so, and locks', /All photos are done/.test(await T(a, '#fairPause')) && /locked/.test(await T(a, '#fairPause'))); await a.click('#fairOff')
  ck('the folded line says it is in progress', /In progress/.test(await T(a, '#fairState')))
  ck('one grader sees no agreement figures', /stay hidden/.test(await T(a, '#fairRes')) && !/κ|%/.test(await T(a, '#fairRes')))
  const dl = a.waitForEvent('download'); await a.click('#fairSend'); const file = await (await dl).path()
  const c = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }); await add(c); await c.selectOption('#fairWho', B); await c.click('#fairGo')
  await c.click('#fairOn'); await c.waitForFunction(`fair.ready`); await c.click('#fairGrades [data-g="2"]'); await c.waitForTimeout(100)
  if (SHOTS) await c.screenshot({ path: join(SHOTS, 'fair-computer.png') })
  const sb = await run(c, plan(planB)); await c.click('#fairOff')
  ck('when all are graded there is nothing left to press', await c.isDisabled('#fairGo') && /All 40 graded/.test(await T(c, '#fairHow')))
  ck('the second grader gets a different order', JSON.stringify(sb.filter(x => !x[1]).map(x => x[0])) !== JSON.stringify(firsts))
  await c.setInputFiles('#fairAdd', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"no"}') }); await c.waitForTimeout(200)
  ck('a wrong file is refused', await c.evaluate(`Object.keys(fairLoad().graders).length`) === 1)
  await c.setInputFiles('#fairAdd', file); await c.waitForTimeout(400)
  const res = (await T(c, '#fairRes')).replace(/\s+/g, ' ')
  /* The same figures from the plan, by a different route: weighted kappa as 1 minus observed over expected. */
  const pr = names.map((_, i) => [planA(i), planB(i)]), g = pr.filter(x => x[0] && x[1]).map(x => x.map(Number)), m = l => l.reduce((x, y) => x + y, 0) / l.length
  const obs = m(g.map(([x, y]) => (x - y) ** 2)), exp = m(g.flatMap(([x]) => g.map(([, y]) => (x - y) ** 2))), k = 1 - obs / exp, same = g.filter(x => x[0] === x[1]).length, diff = pr.filter(x => x[0] !== x[1]).length
  ck('agreement is the hand-worked figure', res.includes(`${same} of ${g.length} (`) && res.includes(k.toFixed(2)), [k.toFixed(4), same, g.length, res])
  const ci = (res.match(/CI ([\d.]+) to ([\d.]+)/) || []).slice(1).map(Number); ck('with an interval round it', ci.length === 2 && ci[0] < k && ci[1] >= +k.toFixed(2) && ci[1] <= 1, ci)
  ck('each grader against their own repeats', (res.match(/agrees with own repeat (\d+) of \1/g) || []).length === 2, res)
  ck('what both could not grade, and what they differ on', /cannot be graded 1 /.test(res) && res.includes(`for a third person ${diff}`), res)
  ck('no photo is named as a disagreement', !/K0\d\d/.test(res))
  if (SHOTS) await (await c.$('#fairCard')).screenshot({ path: join(SHOTS, 'fair-results.png') })
  const third = await c.evaluate(`[...document.querySelectorAll('#fairThird option')].map(x => x.textContent)`); ck('neither grader can settle their own', !third.includes(A) && !third.includes(B) && third.length > 2, third)
  await c.selectOption('#fairThird', third[1]); await c.click('#fairSettle'); await c.click('#fairOn'); await c.waitForFunction(`fair.ready`)
  ck('the third person sees no answers either', !/Dr |earlier|other/i.test(await T(c, '#fairStage')), await T(c, '#fairStage'))
  const sc = await run(c, plan(() => '4')); await c.click('#fairOff'); ck('and sees only the photos they differ on', sc.length === diff, sc.length)
  await c.evaluate(`(m => { m[${JSON.stringify(key(2))}] = { w: '5', f: ['slough'], t: 'dfu', r: { grader: 'Dr Naim' } }; localStorage.setItem('wv_labels_v1', JSON.stringify(m)); pool.find(x => labKey(x) === ${JSON.stringify(key(2))}).wagner = '5' })(loadLabels())`)
  await c.click('#fairUse'); await c.waitForTimeout(300); const L = await c.evaluate('loadLabels()'), log = await c.evaluate('loadLog()')
  ck('agreed grades go to training under both names', L[key(1)].w === '1' && L[key(1)].r.grader === `Agreed: ${B} + ${A}`, L[key(1)])
  ck('settled ones under the third', L[key(8)].w === '4' && L[key(8)].r.grader === `Settled: ${third[1]}`, L[key(8)])
  ck('an ungradable photo is not given a grade', !(L[key(7)] && L[key(7)].w))
  ck('a grade already in step B is left alone', L[key(2)].w === '5' && L[key(2)].f[0] === 'slough')
  ck('the case log has one row for each', log.length === N - 1 && log.filter(r => /^Settled/.test(r.grader)).length === diff, [log.length, diff])
  const d2 = c.waitForEvent('download'); await c.click('#fairCsv'); const csv = (await readFile(await (await d2).path(), 'utf8')).split('\r\n')
  ck('the CSV has every reading', csv.length === 1 + sa.length + sb.length + diff && /not_sure/.test(csv[0]), [csv.length, sa.length, sb.length, diff])
  await c.reload(); await c.waitForTimeout(600); await c.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click(); stMoreSet(true)`); await c.waitForTimeout(300)
  ck('the reset card counts these grades', new RegExp(`${2 * N} two-grader grades`).test(await T(c, '#resetHave')), await T(c, '#resetHave'))
  await c.evaluate(`trainBackup().then(o => { window.__b = o; return trainClear('dfu') })`); ck('the reset clears them', await c.evaluate(`localStorage.getItem('wv_fair_v1')`) === null)
  await c.evaluate(`trainRestore(window.__b)`); ck('and the backup brings them back', await c.evaluate(`Object.keys(fairLoad().graders).length + ':' + Object.keys(fairLoad().settle).length`) === `2:${diff}`)
  const q = await open({}, 'pi'); ck('the pressure injury side is as it was', !(await q.isVisible('#fairCard')))
  ck('no page error', errs.length === 0, errs)
} catch (e) { console.log('  STOPPED  ' + String(e.stack).slice(0, 600) + ' ' + errs.join(' | ')); n++ }
await b.close(); srv.close(); console.log(`  ${ok} of ${n} fair grading checks passed`); process.exit(ok === n ? 0 : 1)
