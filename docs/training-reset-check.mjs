/* Starting the training data again: what is cleared, what is kept, and that the backup puts it back.
     node docs/training-reset-check.mjs [--shots dir]       (serves dfu/ itself; made-up data only) */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFile, writeFile } from 'fs/promises'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const srv = createServer(async (q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const b = await readFile(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${srv.address().port}/index.html`
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 300)}`) }
const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true }), p = await cx.newPage(), errs = []
p.on('pageerror', e => errs.push(String(e).slice(0, 160)))
const ready = async () => { await p.waitForFunction(`typeof modelsDone !== 'undefined' && modelsDone`, null, { timeout: 90000 }) }
const enter = async () => { await p.waitForTimeout(500); if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') } if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])'); await p.click('#enter') } }
const team = async () => { await p.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click(); if (DISEASE === 'dfu') stMoreSet(true)`); await p.waitForTimeout(250) }
const all = () => p.evaluate(`(async () => { const o = {}; Object.keys(localStorage).sort().forEach(k => o[k] = localStorage.getItem(k))
  const m = {}; for (const k of (await maskKeys()).sort()) m[k] = Array.from(await maskGet(k)).join('')
  return { o, m, models: Object.keys(await tf.io.listModels()).sort() } })()`)
const TRAIN = ['wv_labels_v1', 'dfu_vision_cases_v1', 'wv_seen_images_v1', 'wv_train_runs_v1', 'dfu_vision_heads_v1']
const train = s => JSON.stringify([TRAIN.map(k => s.o[k] ?? null), s.m, s.models])
const save = async () => { const d = p.waitForEvent('download'); await p.click('#resetSave'); return (await d).path() }
const guess = () => p.evaluate(`(async () => { const m = loadHeadsMeta().find(x => x.key === 'dfu-head-1'), h = await tf.loadLayersModel('indexeddb://' + m.key); return Array.from(await h.predict(tf.ones([1, 8])).data()).map(x => x.toFixed(6)).join() })()`)
try {
  await p.goto(URL_ + '?arm=dfu', { waitUntil: 'domcontentloaded' }); await enter(); await ready()
  await team()
  ck('with nothing recorded it says so', /0 labelled images, 0 painted masks, 0 case log rows, 0 trained models/.test(await p.innerText('#resetHave')), await p.innerText('#resetHave'))
  await p.evaluate(`(async () => {
    localStorage.setItem('wv_labels_v1', JSON.stringify({ 'foot1.jpg|100': { w: '2', f: ['slough'], t: 'dfu', r: { grader: 'Grader A' }, byGrader: { 'Grader A': { w: '2', f: ['slough'] }, 'Grader B': { w: '3', f: [] } } },
      'foot2.jpg|200': { w: '3', f: [], t: 'dfu', r: { grader: 'Grader A' } }, 'sacrum1.jpg|300': { n: '3', f: [], t: 'pi', r: { grader: 'Grader A' } } }))
    localStorage.setItem('wv_seen_images_v1', JSON.stringify({ 'foot1.jpg|100': { name: 'foot1.jpg' }, 'sacrum1.jpg|300': { name: 'sacrum1.jpg' } }))
    localStorage.setItem('wv_train_runs_v1', JSON.stringify([{ when: '2026-12-01', target: 'wagner', classes: ['wagner_2', 'wagner_3'], accuracy: .5 }, { when: '2026-12-02', target: 'npiap', classes: ['npiap_2', 'npiap_3'], accuracy: .5 }]))
    localStorage.setItem('wound_vision_formulary_v1', '{"source":"KEEP-ME"}'); localStorage.setItem('wound_vision_grader', 'Grader A')
    localStorage.setItem('wound_vision_sheet_url', 'https://script.google.com/macros/s/TEST/exec'); localStorage.setItem('wound_vision_sheet_auto', '1')
    localStorage.setItem('wv_healing_slots_v1', '{"a":{"photo_date":"KEEP-HEALING"}}')
    await maskPut('foot1.jpg|100', new Uint8Array(MASKN * MASKN).map((_, i) => i % 3)); await maskPut('sacrum1.jpg|300', new Uint8Array(MASKN * MASKN).fill(90))
    const mk = async (key, name, classes) => { const h = tf.sequential({ layers: [tf.layers.dense({ units: 2, inputShape: [8], activation: 'softmax' })] }); await h.save('indexeddb://' + key); return { key, name, classes, metrics: {}, when: 'x' } }
    localStorage.setItem('dfu_vision_heads_v1', JSON.stringify([await mk('dfu-head-1', 'Foot', ['wagner_2', 'wagner_3']), await mk('dfu-head-2', 'Sacrum', ['npiap_2', 'npiap_3'])]))
    syncLabelsToLog() })()`)
  await team(); await p.evaluate(`document.getElementById('resetBox').open = true`); await p.waitForTimeout(200)
  const s0 = await all(), g0 = await guess()
  ck('it counts what is there', /3 labelled images, 2 painted masks, 3 case log rows, 2 trained models, 2 training runs/.test(await p.innerText('#resetHave')), await p.innerText('#resetHave'))
  ck('foot only is the first choice, and leaves the pressure injury work out', /^2 labelled images, 1 painted mask, 2 case log rows, 1 trained model, 1 training run/.test(await p.innerText('#resetWill')), await p.innerText('#resetWill'))
  await p.fill('#resetWord', 'RESET')
  ck('it cannot be cleared before a backup', await p.isDisabled('#resetGo') && await p.isDisabled('#resetSaved'))
  let file = await save(); await p.waitForTimeout(200)
  ck('nor before the user says the file is there', await p.isDisabled('#resetGo'))
  await p.check('#resetSaved'); await p.fill('#resetWord', 'yes'); ck('nor without the word', await p.isDisabled('#resetGo'))
  await p.fill('#resetWord', 'reset'); ck('then it can', !(await p.isDisabled('#resetGo')))
  ck('taking the word away stops it at once', await p.evaluate(`(() => { const w = document.getElementById('resetWord'); w.value = 'rese'; w.oninput(); const off = document.getElementById('resetGo').disabled; w.value = 'reset'; w.oninput(); return off })()`))
  if (SHOTS) await (await p.$('#resetCard')).screenshot({ path: join(SHOTS, 'reset-ready.png') })
  ck('saving a backup changed nothing', train(await all()) === train(s0))
  const text = await readFile(file, 'utf8'); ck('the backup leaves the Sheet address out', !text.includes('script.google.com') && text.includes('Grader B'))
  await p.evaluate(`maskPut('foot1.jpg|100', new Uint8Array(MASKN * MASKN).fill(1))`); await p.click('#resetGo'); await p.waitForTimeout(400)
  ck('work done after the backup stops it', /after the backup/.test(await p.innerText('#resetSay')) && (await all()).o.wv_labels_v1 === s0.o.wv_labels_v1)
  await p.evaluate(`maskPut('foot1.jpg|100', new Uint8Array(MASKN * MASKN).map((_, i) => i % 3))`)

  file = await save(); await p.check('#resetSaved'); await Promise.all([p.waitForEvent('load'), p.click('#resetGo')]); await enter(); await ready(); await team()
  const s1 = await all(), L1 = JSON.parse(s1.o.wv_labels_v1), log1 = JSON.parse(s1.o.dfu_vision_cases_v1)
  ck('the foot grades are gone, and do not come back on reload', Object.keys(L1).join() === 'sacrum1.jpg|300' && log1.length === 1 && log1[0].image === 'sacrum1.jpg', [Object.keys(L1), log1.map(r => r.image)])
  ck('the foot mask and model are gone', Object.keys(s1.m).join() === 'sacrum1.jpg|300' && s1.models.join() === 'indexeddb://dfu-head-2', [Object.keys(s1.m), s1.models])
  ck('the pressure injury work is exactly as it was', s1.m['sacrum1.jpg|300'] === s0.m['sacrum1.jpg|300'] && JSON.stringify(L1['sacrum1.jpg|300']) === JSON.stringify(JSON.parse(s0.o.wv_labels_v1)['sacrum1.jpg|300']))
  ck('settings, formulary, grader, Healing and the Sheet address are kept', ['wound_vision_formulary_v1', 'wound_vision_grader', 'wv_healing_slots_v1', 'wound_vision_sheet_url'].every(k => s1.o[k] === s0.o[k]))
  ck('automatic sending is off, and the first-tab step is explained', s1.o.wound_vision_sheet_auto === '0' && /first tab/.test((await p.innerText('#resetSince')).replace(/\s+/g, ' ')), await p.innerText('#resetSince'))
  if (SHOTS) await (await p.$('#resetCard')).screenshot({ path: join(SHOTS, 'reset-done.png') })

  const say = []; p.on('dialog', d => { say.push(d.message()); d.accept() })
  const put = async (name, body) => p.setInputFiles('#resetBack', { name, mimeType: 'application/json', buffer: Buffer.from(body) })
  await put('x.json', 'not a backup'); await p.waitForTimeout(300); const m1 = await p.innerText('#resetSay')
  await put('y.json', '{"kind":"other"}'); await p.waitForTimeout(300); const m2 = await p.innerText('#resetSay')
  const bad = JSON.parse(text); bad.masks['foot1.jpg|100'] = 'AAAA'; await put('z.json', JSON.stringify(bad)); await p.waitForTimeout(300)
  ck('a wrong or damaged file changes nothing, and says so', /could not be read/.test(m1) && /not a training backup/.test(m2) && /damaged/.test(await p.innerText('#resetSay')) && train(await all()) === train(s1), [m1, m2])
  await Promise.all([p.waitForEvent('load'), p.setInputFiles('#resetBack', file)]); await enter(); await ready()
  const s2 = await all()
  ck('restoring asks before it replaces newer work', /replaces what is in this browser/.test(say.join()), say)
  ck('restoring brings back every grade, both graders, mask, row and run', train(s2) === train(s0), TRAIN.filter(k => s2.o[k] !== s0.o[k]))
  ck('and the trained model gives the same answers', await guess() === g0)

  await team(); await p.evaluate(`document.getElementById('resetBox').open = true`); await p.check('[name="resetArm"][value="all"]'); await save(); await p.check('#resetSaved'); await p.fill('#resetWord', 'RESET')
  await Promise.all([p.waitForEvent('load'), p.click('#resetGo')]); await enter(); await ready(); const s3 = await all()
  ck('clearing both leaves none of it', TRAIN.every(k => !s3.o[k]) && !Object.keys(s3.m).length && !s3.models.length, [TRAIN.filter(k => s3.o[k]), s3.models])
  ck('the app still reads a wound afterwards', await p.evaluate(`(async () => { const i = new Image(); i.src = 'samples/sloughy_heel_ulcer.jpg'; await i.decode(); await useImage(i, 'x'); return !!lastPred && !!lastSeg && !!tissueModel })()`))
  ck('the page is no wider than a phone', await p.evaluate(`openTab('train'), document.documentElement.scrollWidth <= innerWidth`))
  const q = await cx.newPage(); await q.goto(URL_ + '?arm=pi', { waitUntil: 'domcontentloaded' }); await q.waitForTimeout(600); await q.evaluate(`setStudyMode(true); openTab('train')`)
  ck('the pressure injury side does not offer it', !(await q.isVisible('#resetCard')))
  ck('no page error', errs.length === 0, errs)
} catch (e) { console.log('  STOPPED  ' + String(e.stack).slice(0, 500)); n++ }
await b.close(); srv.close(); console.log(`  ${ok} of ${n} reset checks passed`); process.exit(ok === n ? 0 : 1)
