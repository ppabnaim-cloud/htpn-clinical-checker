/* The Antibiotic tab: no result before the examination is in, severe never waits, and the pressure injury side is as it was.
   node docs/antibiotic-tab-check.mjs [--shots dir] */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dfu'), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1] }
const { chromium } = createRequire(import.meta.url)('playwright')
let ok = 0, all = 0; const ck = (n, c, m = '') => { all++; if (c) ok++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${n}${c || !m ? '' : '  — ' + (typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 400)}`) }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' }
const srv = createServer(async (q, r) => { let f = join(root, decodeURIComponent(q.url.split('?')[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  try { const d = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }).end(d) } catch { r.writeHead(404).end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = `http://127.0.0.1:${srv.address().port}/`
const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(String(e)))
const sent = []; await ctx.route(u => !u.href.startsWith(U), (r, q) => { sent.push(q.url() + (q.postData() || '')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"added":1}' }) })
await p.goto(U + '?arm=dfu')
if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter') }
p.setDefaultTimeout(5000); await p.waitForFunction("typeof renderAbx === 'function' && !document.getElementById('tab-home').classList.contains('hidden')", null, { timeout: 20000 })
const shots = arg('--shots'), shot = async (n, full) => { if (shots) await p.screenshot({ path: join(shots, n + '.png'), fullPage: !!full }) }
const txt = s => p.evaluate(s => (document.querySelector(s).innerText || '').replace(/\s+/g, ' ').trim(), s), vis = s => p.isVisible(s)
const gOpen = () => p.click('#tabGrading'), aOpen = () => p.click('#tabAbx'), g = (k, v) => p.selectOption(`#askFind select[data-f="${k}"]`, v), q = (k, v) => p.selectOption(`#abxq_${k}`, v)
const asked = (sel = '#abxAsk > .askrow') => p.evaluate(s => [...document.querySelectorAll(s + ' select')].map(x => x.dataset.f).join(), sel)
const set = o => p.evaluate(o => { answers.dfu = o; abxGates = {}; abxAsked = new Set(); renderDecide() }, o)
const noResult = async () => /No result yet/.test(await txt('#abxBox')) && !/regimen|mild|Preferred|Duration/i.test(await txt('#abxBox')) && !(await p.$('#abxBox select'))

ck('there is an Antibiotic tab, straight after Grading', await p.evaluate(`[...document.querySelectorAll('.tabs button')].map(b => b.dataset.tab).join()`) === 'home,findings,grading,antibiotic,referral,healing,train,data,usage')
await aOpen(); ck('before a case it says where to start', await vis('#abxWait') && !(await vis('#abxCard')) && /No result yet/.test(await txt('#abxWait'))); ck('and it needs no passcode', !(await vis('#passGate')))
await p.click('#abxWait .refBack'); ck('its button opens Grading', await vis('#tab-grading'))

/* The photograph alone, marked as badly infected on Findings. */
await p.click('#tabFindings'); await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => { useImage(i, 'Demo photo'); r() }; i.src = 'samples/heal_dfu_day0.jpg' }))
await p.waitForFunction('modelsDone && lastSeg', null, { timeout: 60000 }); await p.waitForTimeout(1500)
for (const k of ['pus', 'abscess']) await p.selectOption(`#pubResult select.tapsel[data-s="${k}"]`, 'y')
ck('Findings reads this photo as infected', /LIKELY INFECTION/i.test(await txt('#pubResult'))); await aOpen()
ck('and still no antibiotic is offered from a photograph', await noResult(), await txt('#abxBox')); await shot('1-photo-only')

/* Wagner answered under Grading. */
await gOpen(); ck('Grading has Wagner and Texas only', await p.evaluate(`[...document.querySelectorAll('#gradeTabBar button')].map(b => b.dataset.g).join()`) === 'wagner,texas' && !(await p.evaluate(`!!document.querySelector('#gradeBody #abxBox')`)))
ck('with the antibiotic waiting there in one line', /8 answers still needed/.test(await txt('#abxGoSay')), await txt('#abxGoSay'))
for (const [k, v] of [['ulcer', 'yes'], ['depth', 'superficial'], ['ptb', 'neg'], ['abscess', 'no'], ['gangrene', 'none']]) await g(k, v)
ck('the Wagner grade is given', /Wagner 1/.test(await txt('#ruleOut'))); ck('the line names what is left', /4 answers still needed Clinical infection, perfusion, extent of erythema, systemic signs\./.test(await txt('#abxGoSay')), await txt('#abxGoSay'))
await p.locator('#abxGo').scrollIntoViewIfNeeded(); await shot('2-grading'); await p.click('#goAbx'); ck('its button opens the tab', await vis('#abxCard'))
ck('only the four missing questions are asked', await asked() === 'infection,ischaemia,erythema,systemic', await asked()); ck('the four given are folded, and can be changed', /4 answers already given/.test(await txt('#abxAsk details')) && await asked('#abxAsk details') === 'depth,ptb,abscess,gangrene', await asked('#abxAsk details'))
ck('still no result', await noResult()); await shot('3-wagner-done', true)
await q('infection', 'yes'); ck('a question stays after it is answered', await asked() === 'infection,ischaemia,erythema,systemic'); await q('ischaemia', 'no'); await q('erythema', 'le2').catch(async () => q('erythema', await p.evaluate(`ASK.dfu.find(f => f.id === 'erythema').opts.map(o => o[0]).find(v => v !== 'none' && v !== 'gt2')`)))
ck('one short: still no result', await noResult() && /last question above/.test(await txt('#abxBox'))); await p.focus('#abxq_systemic'); await q('systemic', 'no')
ck('the last answer brings the result, just below', /Mild infection/.test(await txt('#abxBox')) && await p.evaluate(`(() => { const r = x => document.querySelector(x).getBoundingClientRect(); const d = r('#abxBox').top - r('#abxAsk').bottom; return d >= 0 && d < 30 })()`), await txt('#abxBox'))
ck('the keyboard stays on that question', await p.evaluate('document.activeElement.id') === 'abxq_systemic'); ck('the regimen waits for the allergy answer', !/\d ?mg/.test(await txt('#abxBox')), await txt('#abxBox')); ck('and its boxes are wide enough to read on a phone', await p.evaluate(`[...document.querySelectorAll('#abxBox select')].every(x => x.offsetWidth > 200)`))
await p.selectOption('#abxBox select[data-g="allergy"]', 'no'); ck('then it is shown, as decision support', /Preferred/i.test(await txt('#abxBox')) && /Decision support, not a prescription/.test(await txt('#abxBox')), await txt('#abxBox')); await shot('4-result', true)
await aOpen(); ck('on the next visit everything is folded and the result is first', await asked() === '' && /8 answers already given/.test(await txt('#abxAsk')) && await p.evaluate(`document.getElementById('abxBox').getBoundingClientRect().top < innerHeight / 2`))
await p.click('#abxAsk summary'); await p.selectOption('#abxq_ptb', 'pos'); ck('an answer changed there changes the result, and stays open', /Moderate/.test(await txt('#abxBox')) && await p.evaluate(`document.querySelector('#abxAsk details').open`), await p.evaluate(`document.querySelector('#abxAsk details').open`))
await gOpen(); ck('and the grade', /Wagner 3/.test(await txt('#ruleOut')) && /Moderate infection/.test(await txt('#abxGoSay')))
await p.click('#tabReferral'); ck('and the referral note', await p.evaluate(`/Moderate infection/.test(document.getElementById('refText').value) && /No known allergy/.test(document.getElementById('refText').value)`))

/* Safety. */
await set({ systemic: 'yes' }); await aOpen(); ck('signs of sepsis never wait for the other answers', /Severe infection/.test(await txt('#abxBox')) && /Admit today/.test(await txt('#abxBox')))
await gOpen(); ck('and are on Grading in red', /Severe infection.*Admit today/.test(await txt('#abxGoSay')) && await p.evaluate(`document.getElementById('abxGoSay').classList.contains('crit')`), await txt('#abxGoSay')); await p.locator('#abxGo').scrollIntoViewIfNeeded(); await shot('5-severe')
const clear = { ulcer: 'yes', depth: 'superficial', ptb: 'neg', abscess: 'no', infection: 'no', ischaemia: 'no', gangrene: 'none', erythema: 'none', systemic: 'no' }
await set(clear); await aOpen(); ck('not infected: no antibiotic', /Uninfected/.test(await txt('#abxBox')) && /Not indicated/.test(await txt('#abxBox')) && !/Preferred/i.test(await txt('#abxBox')))
for (const [k, v] of [['abscess', 'yes'], ['ptb', 'pos'], ['erythema', 'gt2']]) { await set({ ...clear, [k]: v }); const t = await txt('#abxBox'); ck(`"not infected" with ${k} ${v} is a conflict, not "Uninfected"`, /Findings conflict/.test(t) && !/Uninfected|Not indicated/.test(t), t) }
for (const k of ['depth', 'ptb', 'abscess', 'infection', 'ischaemia', 'gangrene', 'erythema', 'systemic']) { const o = { ...clear, infection: 'yes' }; delete o[k]; await set(o); ck(`no result while ${k} is unanswered`, await noResult() && await asked() === k, await asked()) }
await set({ ...clear, ulcer: 'no', depth: undefined, ptb: undefined }); ck('with no break in the skin, depth and probing are not asked', /Uninfected/.test(await txt('#abxBox')) && !/depth|ptb/.test(await asked() + await asked('#abxAsk details')))
/* Someone else's answers never stay on show. */
await set({ ...clear, infection: 'yes' }); await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => { useImage(i, 'next photo'); r() }; i.src = 'samples/heal_dfu_day21.jpg' })); await p.waitForTimeout(800); await aOpen()
ck('a new photo holds the tab back until the patient is settled', await vis('#abxWait') && !(await vis('#abxCard')) && /question first/.test(await txt('#abxWait')) && !/Mild/.test(await p.evaluate(`document.getElementById('tab-antibiotic').textContent`)))
await p.click('#abxWait .refBack'); await p.click('#refNew'); await aOpen(); ck('a new patient starts empty', await p.evaluate('abxMissing(answers.dfu).length') === 8 && await noResult())

/* Fits. */
for (const w of [320, 360, 375, 390, 430, 600, 768, 1000, 1280]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(120)
  const m = await p.evaluate(`(() => { const t = [...document.querySelectorAll('.tabs button')], r = t.map(b => b.getBoundingClientRect()), inner = t.map(b => { const g = document.createRange(); g.selectNodeContents(b); const x = g.getBoundingClientRect(), y = b.getBoundingClientRect(); return x.left >= y.left - 1.5 && x.right <= y.right + 1.5 }); return { rows: new Set(r.map(x => Math.round(x.top))).size, side: document.documentElement.scrollWidth - innerWidth, bad: t.filter((b, i) => !inner[i]).map(b => b.textContent.trim()), out: r.some(x => x.right > innerWidth + 1 || x.left < -1) } })()`)
  ck(`${w} px: nine tabs in ${m.rows} row${m.rows > 1 ? 's' : ''}, no word cut off`, m.rows <= 2 && m.side <= 0 && !m.bad.length && !m.out, m); if ([320, 768].includes(w)) await shot('tabs-' + w) }

/* The pressure injury side. */
await p.setViewportSize({ width: 390, height: 844 }); await p.goto('about:blank'); await p.goto(U + '?arm=pi'); if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter') }
await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => { useImage(i, 'pi photo'); r() }; i.src = 'samples/heal_dfu_day0.jpg' })); await p.waitForTimeout(1500); await p.click('#tabGrading')
ck('pressure injury: no Antibiotic tab, and it is still inside Grading', !(await p.$('#tabAbx')) && await p.evaluate(`[...document.querySelectorAll('#gradeTabBar button')].map(b => b.dataset.g).join()`) === 'npiap,abx' && !(await vis('#abxGo')))
await p.click('#gradeTabBar [data-g="abx"]'); ck('its panel sits above its questions as before', await p.evaluate(`(() => { const x = document.getElementById('abxBox'); return x.offsetHeight > 30 && !!x.closest('#gradeBody') && x.getBoundingClientRect().bottom <= document.getElementById('askFind').getBoundingClientRect().top })()`))
ck('no page errors', !errs.length, errs); ck('nothing was sent anywhere', !sent.some(x => !x.startsWith('https://fonts.')), sent)
console.log(`\n${ok} of ${all} passed`); await b.close(); srv.close(); process.exit(ok === all ? 0 : 1)
