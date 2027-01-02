/* Release check for the patient's own record, dfu/patient/.
     node docs/patient-check.mjs [base url]      default http://127.0.0.1:8777  (server rooted at dfu/)
   A deployed site serves it under /dfu/, which is added for any other host.
   The parts use separate browser contexts, so they run at the same time. */
import { createRequire } from 'module'
import { readFileSync, writeFileSync, mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const HERE = dirname(fileURLToPath(import.meta.url)), S = join(HERE, '../dfu/samples')
const base = (process.argv[2] || 'http://127.0.0.1:8777').replace(/\/$/, '')
const URL_ = base + (/127\.0\.0\.1|localhost/.test(base) ? '' : '/dfu') + '/patient/'
const P0 = join(S, 'heal_dfu_day0.jpg'), P1 = join(S, 'heal_dfu_day21.jpg'), tmp = mkdtempSync(join(tmpdir(), 'wv-'))
let n = 0; const bad = []
const check = (name, ok, extra = '') => { n++; if (!ok) bad.push(name); console.log(`  ${ok ? 'ok  ' : 'FAIL'}  ${name}${ok || !extra ? '' : '  — ' + extra}`) }
const b = await chromium.launch()
async function open(q = '', o = {}){
  const c = await b.newContext({ viewport:{ width:390, height:780 }, locale:'en-GB', acceptDownloads:true, ...o }), p = await c.newPage()
  p.setDefaultTimeout(15000); p.errs = []; p.sent = []; p.asked = []; p.yes = true
  p.on('pageerror', e => p.errs.push(e.message))
  p.on('request', r => { if (!/^(blob|data):/.test(r.url())) p.sent.push(r.method() + ' ' + r.url()) })
  p.on('dialog', d => { p.asked.push(d.message()); return p.yes ? d.accept() : d.dismiss() })
  await p.goto(URL_ + q); await p.waitForFunction(`!document.getElementById('vStart').classList.contains('hidden') || !document.getElementById('vHome').classList.contains('hidden')`)
  return p
}
const start = async p => { await p.selectOption('#sSide', 'left'); await p.selectOption('#sSite', 'leg'); await p.check('#sOk'); await p.click('#sGo'); await p.waitForSelector('#vHome:not(.hidden)') }
const day = k => { const d = new Date(Date.now() - k * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const add = async (p, kind, { file, date, signs = ['none'], note, dress, by } = {}) => {
  await p.click(kind === 'photo' ? '#addPhoto' : '#addDress')
  if (file){ await p.setInputFiles('#eFile', file); await p.waitForSelector('#ePrev:not(.hidden)') }
  if (date) await p.fill('#eDate', date)
  if (dress) await p.selectOption('#eType', dress); if (by) await p.selectOption('#eBy', by); if (note) await p.fill('#eNote', note)
  for (const s of signs) await p.check(`#eChecks input[value=${s}]`)
  await p.click('#eSave')
}
const closed = p => p.waitForFunction(`!document.getElementById('dEntry').open`)
const text = (p, s) => p.locator(s).innerText()

async function patient(){
  const p = await open()
  check('a new phone starts with what the app does not do', /does not check your wound/.test(await text(p, '#vStart')) && /Nobody at the hospital can see it/.test(await text(p, '#vStart')))
  check('it says it is a prototype', /Not yet approved/.test(await text(p, '#vStart')))
  check('it cannot be started without accepting that nobody is watching', await p.isDisabled('#sGo'))
  await start(p)
  check('danger signs and 999 are on the first screen, before any entry', /Fever/.test(await text(p, '#dangerList')) && /999/.test(await text(p, '#nowList')))

  /* The list is one a clinician signs, so a sign cannot drop out of it unnoticed. */
  const LIST = ['fever', 'spread', 'black', 'cold', 'pus', 'pain', 'unwell']
  check('the danger signs are exactly the agreed list', await p.evaluate(`DANGER.map(d => d[0]).join()`) === LIST.join())
  await add(p, 'photo', { signs:[] }); check('a photo entry needs a photo', /Choose a photo/.test(await text(p, '#eWhy')))
  await p.setInputFiles('#eFile', P0); await p.waitForSelector('#ePrev:not(.hidden)'); await p.click('#eSave')
  check('nothing is saved until the danger signs are answered', /danger sign/.test(await text(p, '#eWhy')) && await p.evaluate(`entries.length`) === 0)
  await p.check('#eChecks input[value=fever]'); await p.check('#eChecks input[value=none]')
  check('"none" and a danger sign cannot both be ticked', !(await p.isChecked('#eChecks input[value=fever]')))
  check('every one of them is asked at an entry', (await p.locator('#eChecks input').evaluateAll(a => a.map(i => i.value).join())) === LIST.join() + ',none')
  await p.fill('#eDate', day(-3)); await p.click('#eSave')
  check('a future date is refused', /future/.test(await text(p, '#eWhy')))
  await p.fill('#eDate', day(21)); await p.click('#eSave'); await closed(p)
  check('with no danger sign it says only that the entry is saved', /^Saved\. Show it at your next visit\.$/.test(await text(p, '#toast')) && !(await p.isVisible('#alarm')))

  await add(p, 'dressing', { signs:['pus', 'fever'], date:day(2), dress:'foam', by:'family', note:'<img src=x onerror=window.pwned=1>' }); await closed(p)
  check('a danger sign says go to hospital today', await p.isVisible('#alarm') && /Go to hospital today/.test(await text(p, '#alarm')) && /Bad smell/.test(await text(p, '#alarm')))
  check('what is typed is shown as text, not run', await p.evaluate(`!window.pwned`) && /onerror/.test(await text(p, '#timeline')))
  await p.reload(); await p.waitForSelector('#vHome:not(.hidden)')
  check('the record is still there after closing the page', await p.evaluate(`entries.length`) === 2)
  check('and so is the warning', await p.isVisible('#alarm'))
  await add(p, 'dressing', { dress:'gauze' }); await closed(p)
  check('a later entry with no signs does not cancel the warning', await p.isVisible('#alarm'))
  p.yes = false; await p.click('#seen'); check('nor does tapping "seen" and then saying no', await p.isVisible('#alarm'))
  p.yes = true; await p.click('#seen'); await p.waitForSelector('#alarm', { state:'hidden' })
  check('it clears once the patient confirms they were examined', /examined by a doctor/.test(p.asked.at(-1)))

  const photo = await p.evaluate(`(() => { const u = new Uint8Array(entries.find(e => e.photo).photo); return { jpg:u[0] === 255 && u[1] === 216, exif:new TextDecoder('latin1').decode(u.slice(0, 400)).includes('Exif'), n:u.length } })()`)
  check('photos are stored re-encoded, with no camera data', photo.jpg && !photo.exif && photo.n < 1.5e6, JSON.stringify(photo))
  const words = await p.evaluate(`document.getElementById('vHome').innerText`)
  check('the patient is shown no grade, antibiotic or verdict on healing', !/Wagner|Texas|antibiotic|heal(ing|ed)|improv|better|smaller|cm²/i.test(words), (words.match(/Wagner|Texas|antibiotic|heal(ing|ed)|improv|better|smaller|cm²/i) || [''])[0])

  /* The clinic's side of the same phone. */
  await add(p, 'photo', { file:P1 }); await closed(p); await p.click('#toClinic')
  let c = await text(p, '#clinicBody')
  check('the clinic sees the danger signs with their date', /Bad smell or pus/.test(c) && /Fever/.test(c) && /Patient says seen by/.test(c))
  check('and that the entries are not verified', /Not verified\. Examine the foot/.test(c))
  check('no size is claimed before someone measures', !/cm²/.test(c) && /no automatic outline is used/.test(c))
  const measure = async (i, pts, cm) => {
    await p.locator('[data-meas]').nth(i).click(); await p.waitForFunction(`document.getElementById('dMeas').open`); await p.fill('#mCm', String(cm))
    for (const [x, y] of pts){ const q = await p.evaluate(`(() => { const c = document.getElementById('mCanvas'), r = c.getBoundingClientRect(); return { x:${x} / c.width * r.width, y:${y} / c.height * r.height } })()`); await p.click('#mCanvas', { position:q }) }
    const h = await text(p, '#mHint'); if (await p.isEnabled('#mSave')){ await p.click('#mSave'); await p.waitForFunction(`!document.getElementById('dMeas').open`) } return h }
  /* 400 px is 10 cm, so 800 × 400 px must read 20 × 10 cm and 200 cm². */
  const h1 = await measure(1, [[200, 200], [600, 200], [200, 300], [1000, 300], [500, 400], [500, 800]], 10), m1 = h1.match(/([\d.]+) × ([\d.]+) cm, area ([\d.]+)/)
  check('six taps give the right size', m1 && Math.abs(m1[1] - 20) < .3 && Math.abs(m1[2] - 10) < .3 && Math.abs(m1[3] - 200) < 6, h1)
  const h2 = await measure(0, [[200, 200], [600, 200], [200, 300], [960, 300], [500, 400], [500, 780]], 10)
  c = await text(p, '#clinicBody')
  check('a 10 % change is called measurement error, not progress', /1\d % smaller over 21 days/.test(c) && /not a reliable change/.test(c), h2 + ' ' + (c.match(/\d+ % [^\n]*/) || [''])[0])
  check('the chart has a table beside it with every value', await p.locator('.chart circle[r="5"]').count() === 2 && (c.match(/cm²/g) || []).length >= 2)
  const say = await p.evaluate(`(() => { const e = (d, a) => ({ date:d, size:{ a } }), f = (a, d) => (trendOf([e('2026-01-01', 100), e(plus('2026-01-01', d), a)]) || {}).say || ''; return [f(140, 14), f(70, 28), f(40, 28), f(60, 0)] })()`)
  check('a wound that grew says reassess today', /larger\. Reassess today/.test(say[0]), say[0])
  check('less than half smaller at four weeks says reassess', /Less than half/.test(say[1]), say[1])
  check('a good reduction is still "size only"', /Size only/.test(say[2]), say[2])
  check('two photographs on one day are not a trend', say[3] === '')
  await p.locator('[data-meas]').nth(0).click(); await p.click('#mUndo'); const u = await p.isDisabled('#mSave'); await p.click('#mCancel')
  check('an unfinished measurement cannot be saved', u)

  await p.fill('#pNext', day(-7)); await p.fill('#pEvery', '2'); await p.fill('#pNote', 'Keep it dry'); await p.click('#pSave'); await p.waitForFunction(`rec.plan.every === 2`)
  check('a gap longer than the plan is counted', /longer than the planned 2 days|None longer/.test(await text(p, '#clinicBody')))
  await p.click('#toHome'); const plan = await text(p, '#planBox')
  check('the patient sees the clinic’s plan', /Next visit/.test(plan) && /Keep it dry/.test(plan) && /Next dressing change/.test(plan))

  /* A copy, taken off this phone and restored on another. */
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#backup')]), f = join(tmp, 'copy.json'); await dl.saveAs(f)
  check('the copy’s file name holds nothing about the patient', /^wound-record-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()))
  const q = await open(); await q.setInputFiles('#restoreFile', f); await q.waitForSelector('#vHome:not(.hidden)')
  const same = x => x.evaluate(`JSON.stringify(entries.map(e => [e.id, e.date, e.type, e.danger, e.seen, e.note, e.meas && [e.meas.cm, e.meas.pts], e.photo && e.photo.byteLength]).sort())`)
  check('restoring it on another phone gives the same record', await same(p) === await same(q))
  const evil = JSON.parse(readFileSync(f)); evil.entries[0].id = '"><img src=x onerror=window.pwned=1>'; writeFileSync(join(tmp, 'evil.json'), JSON.stringify(evil)); writeFileSync(join(tmp, 'junk.json'), '{"a":1}')
  const before = await same(q)
  for (const j of ['evil.json', 'junk.json']){ await q.setInputFiles('#restoreFile', join(tmp, j)); await q.waitForFunction(`/not a wound record/.test(document.getElementById('toast').textContent)`); await q.evaluate(`document.getElementById('toast').textContent = ''`) }
  check('a damaged or tampered copy is refused and changes nothing', await same(q) === before && await q.evaluate(`!window.pwned`))
  await q.click('#wipe'); await q.waitForSelector('#vStart:not(.hidden)'); await q.reload(); await q.waitForSelector('#vStart:not(.hidden)')
  check('deleting the record asks twice and really deletes it', q.asked.length === 2 && await q.evaluate(`entries.length === 0 && rec === null`))

  const out = p.sent.concat(q.sent).filter(r => !/^GET /.test(r) || !(r.includes(new URL(URL_).host) || /fonts\.(googleapis|gstatic)\.com/.test(r)))
  check('nothing leaves the phone', out.length === 0, out.join(' '))
  check('no errors on the page', p.errs.concat(q.errs).length === 0, p.errs.concat(q.errs).join(' | '))
}

async function words(){
  const p = await open('', { locale:'ms-MY' })
  check('a Malay phone opens in Malay', /Rekod luka saya/.test(await text(p, 'header')))
  await start(p); await add(p, 'photo', { file:P0, signs:['fever'] }); await closed(p)
  check('the warning is in Malay', /Pergi ke hospital hari ini/.test(await text(p, '#alarm')) && /Demam/.test(await text(p, '#alarm')))
  /* Each sign alone must raise the warning, in both languages. */
  const quiet = await p.evaluate(`(() => { const keep = entries, bad = []
    for (const l of ['en', 'ms']) for (const d of DANGER) { lang = l; entries = [{ id:'zzzzzz', made:1, type:'photo', date:today(), wound:rec.wounds[0].id, danger:[d[0]], note:'' }]; renderHome()
      const a = document.getElementById('alarm'); if (a.classList.contains('hidden') || !a.textContent.includes(d[l === 'ms' ? 2 : 1])) bad.push(l + ' ' + d[0]) }
    entries = keep; lang = 'ms'; render(); return bad })()`)
  /* A cold foot, and drowsy or confused, say "now", alone or with other signs. Nothing else does. */
  const urgent = await p.evaluate(`(() => { const keep = entries, out = {}, box = document.getElementById('alarm')
    const say = (l, danger) => { lang = l; entries = [{ id:'zzzzzz', made:1, type:'photo', date:today(), wound:rec.wounds[0].id, danger, note:'' }]; renderHome(); return box.innerText }
    out.en = say('en', ['cold']); out.ms = say('ms', ['cold']); out.mixed = say('en', ['fever', 'cold'])
    out.drowsy = say('en', ['unwell']); out.drowsyMs = say('ms', ['unwell']); out.both = say('en', ['unwell', 'fever', 'cold'])
    out.others = DANGER.filter(d => !['cold', 'unwell'].includes(d[0])).map(d => say('en', [d[0]])).filter(x => !/^Go to hospital today/.test(x) || /emergency/.test(x)).length
    say('en', ['cold']); out.clinic = (renderClinic(), document.getElementById('clinicBody').textContent)
    out.home = [document.getElementById('nowList').textContent, document.getElementById('dangerList').textContent]
    entries = keep; lang = 'ms'; render(); return out })()`)
  check('a cold foot says go to the emergency department now, in English', /^Go to the emergency department now/.test(urgent.en) && /Do not wait/.test(urgent.en) && /999/.test(urgent.en) && !/today/.test(urgent.en), urgent.en)
  check('and in Malay', /^Pergi ke jabatan kecemasan sekarang/.test(urgent.ms) && /Jangan tunggu/.test(urgent.ms) && !/hari ini/.test(urgent.ms), urgent.ms)
  check('it outranks another sign reported with it, and both are named', /^Go to the emergency department now/.test(urgent.mixed) && /Fever/.test(urgent.mixed) && /suddenly cold/.test(urgent.mixed), urgent.mixed)
  check('drowsy or confused says now too, for its own reason', /^Go to the emergency department now/.test(urgent.drowsy) && /blood sugar/.test(urgent.drowsy) && /Do not go alone/.test(urgent.drowsy) && /999/.test(urgent.drowsy) && !/enough blood|today/.test(urgent.drowsy), urgent.drowsy)
  check('and in Malay, for the same reason', /^Pergi ke jabatan kecemasan sekarang/.test(urgent.drowsyMs) && /gula dalam darah/.test(urgent.drowsyMs) && !/cukup darah|hari ini/.test(urgent.drowsyMs), urgent.drowsyMs)
  check('a cold foot does not borrow that reason', !/blood sugar/.test(urgent.en))
  check('with both, both reasons are given', /enough blood/.test(urgent.both) && /blood sugar/.test(urgent.both) && /Fever/.test(urgent.both), urgent.both)
  check('no other sign is raised to "now"', urgent.others === 0)
  check('the first screen lists both under "now", and not under "today"', ['suddenly cold', 'drowsy'].every(w => urgent.home[0].includes(w) && !urgent.home[1].includes(w)))
  check('the clinic sees that the patient was told to go now', /Told to go to emergency now/.test(urgent.clinic))
  check('any one sign, on its own, raises a warning that names it', quiet.length === 0, quiet.join(', '))
  const left = await p.evaluate(`Object.keys(T.en).filter(k => !T.ms[k] || (T.ms[k] === T.en[k]))`)
  check('every sentence has its own Malay version', left.length === 0, left.join(' '))
  await p.click('#toClinic'); check('the clinic view is in English whatever the patient reads', /Fever or shivering/.test(await text(p, '#clinicBody')))
  await p.click('#toHome'); await p.click('[data-lang=en]'); check('one tap changes the language, record intact', /Go to hospital today/.test(await text(p, '#alarm')))
  /* Two wounds must never be mixed. */
  await p.click('#addWound'); await p.selectOption('#wSide', 'right'); await p.selectOption('#wSite', 'heel'); await p.click('#wSave'); await p.waitForFunction(`rec.wounds.length === 2`)
  await add(p, 'dressing', { dress:'foam' }); check('with two wounds, an entry must say which', /Which wound/.test(await text(p, '#eWhy')))
  await p.selectOption('#eWound', { index:2 }); await p.click('#eSave'); await closed(p); await p.click('#toClinic')
  check('the clinic sees each wound on its own', await p.locator('#clinicBody [data-wound]').count() === 2 && /No photographs yet/.test(await p.locator('[data-wound]').nth(1).innerText()))
  check('no errors on the page', p.errs.length === 0, p.errs.join(' | '))
}

async function layout(){
  const wide = p => p.evaluate(`document.documentElement.scrollWidth - innerWidth`)
  const real = await open(); await start(real)
  await real.goto(URL_ + '?demo'); await real.waitForSelector('#vHome:not(.hidden)')
  check('the example says it is an example', /Example only/.test(await text(real, '#demoBar')))
  check('a long history starts with the latest six, and the rest is one tap away', await real.locator('#timeline li').count() === 6)
  await real.click('#more'); check('nothing is left out after that tap', await real.locator('#timeline li').count() === await real.evaluate(`entries.length`))
  const home = await wide(real); await real.click('#toClinic'); await real.waitForSelector('.chart')
  const px = await real.evaluate(`Math.min(...[...document.querySelectorAll('.chart text')].map(e => parseFloat(e.getAttribute('font-size')) * document.querySelector('.chart').getBoundingClientRect().width / 340))`)
  check('the chart can be read on a phone', px >= 11.5, `${px}`)
  check('no sideways scrolling on a phone', home <= 0 && await wide(real) <= 0, `${home}`)
  await real.goto(URL_); await real.waitForSelector('#vHome:not(.hidden)')
  check('opening the example leaves the real record alone', await real.evaluate(`entries.length === 0 && rec.code !== 'EXAMPLE' && rec.wounds.length === 1`))
  await real.goto(URL_.slice(0, -1) + '?demo'); await real.waitForSelector('#vHome:not(.hidden)')
  check('a link typed without the last slash still works', real.url().endsWith('/patient/?demo') && await real.evaluate(`entries.length`) === 11)
  const s = await open('', { viewport:{ width:320, height:568 }, locale:'ms-MY' }); const a = await wide(s); await start(s); const z = await wide(s); await s.click('#addDress')
  check('nor on the smallest phone, in Malay', a <= 0 && z <= 0 && await s.evaluate(`(() => { const d = document.getElementById('dEntry'); return d.scrollWidth <= d.clientWidth + 1 })()`), `${a} ${z}`)
  const small = await s.evaluate(`[...document.querySelectorAll('button,select,input')].filter(e => e.offsetParent && e.type !== 'checkbox' && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.textContent)`)
  check('every control is big enough to tap', small.length === 0, small.join(' '))
  const i = await open('', { userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' })
  check('an iPhone is told to use the Home Screen first', await i.isVisible('#iosTip') && !(await real.isVisible('#iosTip')))
  const m = await (await real.request.get(URL_ + 'manifest.webmanifest')).json(), ic = await Promise.all(m.icons.map(x => real.request.get(URL_ + x.src)))
  check('it can be installed: manifest and icons load', m.display === 'standalone' && ic.every(r => r.ok()))
  const src = await (await real.request.get(URL_)).text()
  check('no model and no server call is in the page', !/tf\.min|model\.json|XMLHttpRequest|sendBeacon|script\.google/.test(src) && (src.match(/fetch\(/g) || []).length === 1)
  check('nothing on it is labelled "Upload"', !/upload|muat naik/i.test(src))
}
const t0 = Date.now(), r = await Promise.allSettled([patient(), words(), layout()])
r.forEach(x => { if (x.status === 'rejected'){ n++; bad.push('crashed: ' + x.reason.message.split('\n')[0]); console.log('  FAIL ', x.reason.message) } })
await b.close()
console.log(`\n  ${n - bad.length} of ${n} checks passed  [${((Date.now() - t0) / 1000).toFixed(0)}s]`); if (bad.length) console.log('  FAILED:\n   - ' + bad.join('\n   - '))
process.exit(bad.length ? 1 : 0)
