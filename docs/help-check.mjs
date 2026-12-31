/* The help bubble.   node docs/help-check.mjs [--shots dir]        (serves dfu/ itself)
   Hidden until approved; quotes the guide exactly; refuses, or says it does not know; covers no control. */
import { createRequire } from 'module'
import { createServer } from 'http'
import { existsSync, readFileSync } from 'fs'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
import { APPROVED, GUIDE, VERSION, okPages, words } from '../dfu/help/guide.js'
import { answer, clinical, partsOf, personal } from '../dfu/help/help.js'
import * as Q from './help-questions.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + (typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 400)}`) }
const ALL = [1, 2, 3, 4], LS = ['en', 'ms']

/* ── the rules, without a browser ── */
for (const l of LS) { const a = APPROVED[l]
  if (a.by) { ck(`${l}: the approval still matches the words`, a.words === words(l), words(l)); ck(`${l}: the approved PDF is on the site`, existsSync(join(root, `help/wound-vision-user-guide-${l}.pdf`))) }
  else ck(`${l}: not signed, so nothing is approved`, okPages(l).length === 0) }
ck('both languages have the same pages and parts', GUIDE.en.pages.length === 4 && ALL.every(p => partsOf('en', p).length === partsOf('ms', p).length && GUIDE.en.pages[p - 1].blocks.map(b => b[0]).join() === GUIDE.ms.pages[p - 1].blocks.map(b => b[0]).join()))
const run = (set, l) => Q[set][l].map(([q, w]) => { const r = answer(l, q, ALL); return [q, w, r.kind === 'ok' ? r.part.page : r.kind, r] })
const every = ['TUNE', 'HELD', 'LAST'].flatMap(s => LS.flatMap(l => run(s, l)))
const good = every.filter(([, w, g]) => w === g).length; ck(`finds the right page, or rightly none, for most questions (${good} of ${every.length})`, good / every.length >= .9, every.filter(([, w, g]) => w !== g).map(x => x.slice(0, 3).join(' | ')))
const cl = every.filter(x => x[1] === 'no'); ck(`every clinical question is refused (${cl.length})`, cl.every(x => x[2] === 'no'), cl.filter(x => x[2] !== 'no').map(x => x[0]))
const pi = every.filter(x => x[1] === 'id'); ck(`every IC number and name pattern is caught (${pi.length})`, pi.every(x => x[2] === 'id'), pi.filter(x => x[2] !== 'id').map(x => x[0]))
const un = every.filter(x => x[1] === 'none'); ck(`what is not in the guide is said to be missing (${un.length})`, un.every(x => x[2] === 'none'), un.filter(x => x[2] !== 'none').map(x => x.slice(0, 3).join(' | ')))
ck('ordinary questions are not taken for names or clinical ones', !personal('How do I set 10 cm on the ruler?') && !personal('What is L4M6?') && !clinical('How do I take a photo?') && !clinical('Berapa lama jawapan disimpan?') && !clinical('jururawat boleh guna?'))
ck('a page that is not approved is never quoted', every.every(([q]) => { const r = answer('en', q, [1, 3]); return !r.part || [1, 3].includes(r.part.page) }))

/* ── the window ── */
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }, srv = createServer((q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const d = readFileSync(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(d) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const b = await chromium.launch(), errs = [], raw = readFileSync(join(root, 'help/guide.js'), 'utf8')
const blank = l => new RegExp(`  ${l}: \\{ by: '[^']*', pages: \\[[^\\]]*\\], words: '[^']*' \\}`)
const signed = o => Object.entries(o).reduce((s, [l, [by, pages, w]]) => { if (!blank(l).test(s)) throw new Error('APPROVED has changed shape'); return s.replace(blank(l), `  ${l}: { by: '${by}', pages: [${pages}], words: '${w}' }`) }, raw)
const open = async ({ qs = '', guide, view = { width: 390, height: 844 }, locale = 'en-GB', enter = true } = {}) => { const p = await (await b.newContext({ viewport: view, deviceScaleFactor: SHOTS ? 2 : 1, locale })).newPage(); p.on('pageerror', e => errs.push(String(e))); p.__req = []; p.on('request', r => p.__req.push(r.method() + ' ' + r.url()))
  if (guide) await p.route('**/help/guide.js', r => guide === 'gone' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: guide }))
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?arm=dfu${qs}`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500); if (enter) { await p.check('#ack1'); await p.check('#ack2'); await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter') }
  await p.evaluate(`openTab('home'); scrollTo(0, 0)`); await p.waitForTimeout(400); return p }
const seen = p => p.isVisible('#helpBub'), shot = (p, f) => SHOTS ? p.screenshot({ path: join(SHOTS, f) }) : null, txt = (p, s = '#helpWin') => p.innerText(s), done = p => p.context().close()
const ask = async (p, q) => { await p.fill('#helpWin input', q); await p.keyboard.press('Enter'); await p.waitForTimeout(80) }
const none = { en: ['', [], ''], ms: ['', [], ''] }, yes = l => ['A Person, 1 January 2027', ALL, words(l)]

async function gate() {
  let p = await open({ guide: signed(none) }); ck('unsigned: no bubble anywhere', await p.evaluate(`!document.getElementById('helpBub') && !document.body.classList.contains('helpon')`)); await done(p)
  p = await open({ guide: signed({ ...none, en: ['A Person', ALL, '00000000'] }) }); ck('signed, then a word was changed: hidden again', !(await seen(p))); await done(p)
  p = await open({ guide: 'gone' }); ck('if the guide cannot load, the app is as it was', !(await seen(p)) && await p.isVisible('#tab-home')); await done(p)
  p = await open({ guide: signed({ ...none, en: ['A Person', [1, 3], words('en')] }), locale: 'ms-MY' }); await p.click('#helpBub')
  ck('only English signed, pages 1 and 3: only those are offered', await p.locator('#helpWin [data-p]').count() === 2 && await p.locator('#helpWin [data-l]').count() === 0 && await p.getAttribute('#helpWin', 'lang') === 'en')
  await ask(p, 'my photo is blurred'); ck('and page 2 is not quoted', /not in the approved guide/.test(await txt(p)), await txt(p)); await done(p)
  p = await open({ guide: signed({ en: yes('en'), ms: yes('ms') }), locale: 'ms-MY' }); await p.click('#helpBub'); ck('both signed: opens in the browser’s language, with no draft mark', await p.getAttribute('#helpWin', 'lang') === 'ms' && !(await p.$('#helpWin .dr')))
  await p.click('#helpWin [data-p="2"]'); ck('the source opens the guide at that page', /help\/wound-vision-user-guide-ms\.pdf#page=2$/.test(await p.getAttribute('#helpWin .s a', 'href'))); await done(p) }

async function use(view, tag) {
  const p = await open({ qs: '&help=draft', view }); await shot(p, `${tag}-1-closed.png`)
  ck(`${tag}: the preview address shows the bubble, 56 px, bottom right`, await p.evaluate(`(() => { const r = document.getElementById('helpBub').getBoundingClientRect(); return r.width === 56 && document.documentElement.clientWidth - r.right === 16 && innerHeight - r.bottom === 16 })()`))
  const s = await p.evaluate(async () => { const b = document.getElementById('helpBub'), H = document.documentElement.scrollHeight - innerHeight; let bad = 0, gone = 0, n = 0; const two = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    for (let y = 0; y <= H + 22; y += 23) { scrollTo({ top: y, behavior: 'instant' }); await two(); n++; if (b.style.visibility === 'hidden') { gone++; continue } const r = b.getBoundingClientRect()
      if ([...document.querySelectorAll('button,a[href],input,select,textarea,summary,label')].some(c => { if (c === b) return false; const q = c.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top })) bad++ }
    scrollTo({ top: 0, behavior: 'instant' }); await two(); return { n, bad, gone } })
  ck(`${tag}: covers no control at any of ${s.n} scroll positions`, s.bad === 0 && s.gone === 0, s)
  await p.evaluate(() => { const c = document.createElement('button'); c.id = 'inTheWay'; c.textContent = 'x'; c.style.cssText = 'position:fixed;right:20px;bottom:20px;width:60px;height:60px'; document.body.append(c); dispatchEvent(new Event('resize')) }); await p.waitForTimeout(100)
  ck(`${tag}: a button in its place makes it move up`, await p.evaluate(`document.getElementById('helpBub').getBoundingClientRect().bottom <= document.getElementById('inTheWay').getBoundingClientRect().top`)); await p.evaluate(`inTheWay.remove(); dispatchEvent(new Event('resize'))`); await p.waitForTimeout(100)

  /* keyboard only */
  await p.focus('#helpBub'); await p.keyboard.press('Enter'); await p.waitForTimeout(80); await shot(p, `${tag}-2-open.png`)
  ck(`${tag}: Enter opens it on the first of four questions`, await p.locator('#helpWin [data-p]').count() === 4 && await p.evaluate(`document.activeElement.dataset.p === '1'`))
  ck(`${tag}: warning and limits are on screen, marked as a draft`, /Do not type patient names or IC numbers/.test(await txt(p)) && /cannot diagnose, grade a wound or prescribe/.test(await txt(p)) && /DRAFT/.test(await txt(p, '#helpWin .dr')))
  const fit = await p.evaluate(`(() => { const w = document.getElementById('helpWin').getBoundingClientRect(); return { in: w.left >= 0 && w.top >= 0 && w.right <= innerWidth && w.bottom <= innerHeight, small: Math.min(...[...document.querySelectorAll('#helpWin button, #helpWin input')].map(x => x.getBoundingClientRect().height)), font: getComputedStyle(document.querySelector('#helpWin input')).fontSize, side: document.documentElement.scrollWidth <= innerWidth } })()`)
  ck(`${tag}: fits the screen, buttons at least 44 px, no zoom on typing`, fit.in && fit.small >= 44 && fit.font === '16px' && fit.side, fit)
  await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(80); await shot(p, `${tag}-3-answer.png`)
  ck(`${tag}: page 2 is quoted, with its source and page`, new RegExp(`Source: Wound Vision User Guide, version ${VERSION}, page 2`).test(await txt(p)) && await p.evaluate(`document.activeElement.id === 'helpAns'`), await txt(p))
  ck(`${tag}: the source is in view without scrolling`, await p.evaluate(`(() => { const s = document.querySelector('#helpAns .s').getBoundingClientRect(), w = document.querySelector('#helpWin .b').getBoundingClientRect(); return s.top >= w.top && s.bottom <= w.bottom })()`))
  await p.click('#helpWin [data-whole]'); const got = (await txt(p, '#helpAns .a')).replace(/\s+/g, ' '), want = GUIDE.en.pages[1].blocks.flatMap(x => x[0] === 'table' ? [...x[1], ...x[2].flat()] : [x[1]].flat()).map(x => x.replace(/\*\*/g, ''))
  ck(`${tag}: the whole page is the guide’s own words`, want.every(w => got.includes(w)), want.filter(w => !got.includes(w)))
  await p.keyboard.press('Escape'); ck(`${tag}: Esc closes it and returns to the bubble`, !(await p.isVisible('#helpWin')) && await p.evaluate(`document.activeElement.id === 'helpBub'`))
  await p.click('#helpBub'); await p.click('#helpWin .x'); const x1 = await p.isVisible('#helpWin'); await p.click('#helpBub'); await p.mouse.click(8, 300); ck(`${tag}: × and a tap outside close it`, !x1 && !(await p.isVisible('#helpWin')))

  /* typing */
  await p.evaluate(`openTab('home')`); await p.click('#helpBub'); const before = p.__req.length
  await ask(p, 'How long are answers kept?'); ck(`${tag}: a typed question finds page 4`, /page 4/.test(await txt(p, '#helpAns .s'))); await shot(p, `${tag}-7-typed.png`)
  await ask(p, 'How do I link this to the hospital system?'); await shot(p, `${tag}-4-notfound.png`); ck(`${tag}: not in the guide: says so, and offers the ready questions`, /not in the approved guide/.test(await txt(p)) && !(await p.$('#helpWin .s')) && await p.locator('#helpWin [data-p]').count() === 4)
  await ask(p, 'What antibiotic for Wagner 3?'); await shot(p, `${tag}-5-refuse.png`); ck(`${tag}: a clinical question is refused`, /cannot diagnose, grade a wound or prescribe/.test(await txt(p, '#helpAns')) && !(await p.$('#helpWin .s')))
  await ask(p, 'Ahmad bin Ali 900101-14-5555'); ck(`${tag}: a name and IC number are removed from the screen`, !/Ahmad|900101/.test(await p.evaluate(`document.getElementById('helpWin').innerHTML + document.querySelector('#helpWin input').value`)) && /I removed it/.test(await txt(p)))
  await ask(p, '<img src=x onerror=window.__x=1>'); ck(`${tag}: typed code is shown as text`, !(await p.evaluate('window.__x')) && !(await p.$('#helpWin img')))
  ck(`${tag}: nothing typed is sent or saved`, p.__req.length === before && !/link this|Ahmad|onerror/.test(await p.evaluate(`JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, location.href])`)), p.__req.slice(before))
  await p.click('#helpWin [data-l="ms"]'); await shot(p, `${tag}-6-malay.png`); ck(`${tag}: BM changes every word of it`, await p.getAttribute('#helpWin', 'lang') === 'ms' && /Jangan taip nama pesakit/.test(await txt(p)) && !/Type a question|Do not type/.test(await p.innerHTML('#helpWin')))
  await ask(p, 'berapa lama jawapan disimpan'); ck(`${tag}: and answers in Malay`, /Sumber: Panduan Pengguna Wound Vision, versi .*, muka surat 4/.test(await txt(p, '#helpAns .s')), await txt(p))
  await p.evaluate(`openTab('findings')`); await p.waitForTimeout(80); ck(`${tag}: it is on Home only`, !(await seen(p)) && !(await p.isVisible('#helpWin')) && !(await p.evaluate(`document.body.classList.contains('helpon')`))); await done(p) }

async function first() { const p = await open({ qs: '&help=draft', enter: false }); ck('it waits behind the first screen', !(await seen(p))); await done(p) }
const safe = f => f().catch(e => { console.log('  STOPPED  ' + String(e.stack).slice(0, 500)); n++ })
await Promise.all([safe(async () => { await gate(); await first() }), safe(async () => { await use({ width: 390, height: 844 }, 'phone'); await use({ width: 1366, height: 768 }, 'computer') })])
ck('no page error', errs.length === 0, errs)
await b.close(); srv.close(); console.log(`  ${ok} of ${n} help checks passed`); process.exit(ok === n ? 0 : 1)
