/* A study photograph whose file name looks like a patient must not come in, be stored or be sent.
   node docs/file-name-check.mjs [--names list.txt] [--shots dir]     names: real file names, none of which may be stopped */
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

const ask = l => p.evaluate(l => l.map(n => riskyName(n)), l)
const IC = ['900101-14-5555.jpg', '900101145555.png', 'wound 580714 10 5321.jpg', 'DFU_650923_08_1234_left.JPG', '900101-145555.jpg', '90010114-5555.jpg', 'foot(710228-01-6789).jpeg', 'IMG 550630–14–5011.heic', '250131-14-5555.jpg', 'K12_481231115432_2.jpg']
const NAME = ['Ahmad bin Ali.jpg', 'SITI_BINTI_OMAR.png', 'siti-binti-omar-2.jpg', 'AhmadBinAli.jpg', 'Nur Aisyah bt Hassan.jpg', 'Muthu a_l Raman.jpg', 'Devi a-p Kumar.jpg', 'Raj s-o Singh.jpg', 'Puan Rohani kaki.jpg', 'Encik_Tan.jpg', 'Mr Lee.jpg', 'Mdm-Wong-foot.jpg', 'haji osman 3.jpg', 'Aminah bte Yusof.jpg', 'BINTI2.jpg']
const FINE = ['P014_1.jpg', 'P014_v2_pre.jpg', 'HTPN12_3.jpg', '0011.png', 'foot-ulcer-0015_1.png', 'IMG_2451.JPG', 'IMG_20250131_103015.jpg', '20250131_103015.jpg', '20120131_1234.jpg', '250131_103015.jpg', 'PXL_20250131_103015123.jpg', 'IMG-20250131-WA0012.jpg',
  'WhatsApp Image 2025-01-31 at 10.20.30.jpeg', 'WhatsApp Image 2025-01-31 at 10.20.30 PM (1).jpeg', 'Screenshot 2026-12-31 at 08.15.10.png', '1705312345678.jpg', 'DSC00012.jpg', 'camera capture', 'camera 10:20:31', 'foot_ap_view.jpg', 'foot a-p view.jpg', 'wound b left.jpg', 'left heel 3 weeks.jpg',
  'robin.jpg', 'cabin foot.jpg', 'K003_wagner3_7.jpg', 'large_ankle_ulcer.jpg', 'Sample H (healing, first visit)', '202.jpg', 'image0 (2).jpeg', '6F2A9C10-31B4-4E0B-9D11-0A1B2C3D4E5F.jpg', '']
const bad = async (l, want) => { const g = await ask(l); return l.filter((n, i) => g[i] !== want) }
let x = await bad(IC, 'ic'); ck(`IC numbers are recognised (${IC.length} ways of writing one)`, !x.length, x)
x = await bad(NAME, 'name'); ck(`names with bin, binti, a/l, titles and so on are recognised (${NAME.length})`, !x.length, x)
x = await bad(FINE, ''); ck(`study codes, camera names, dates and times are not stopped (${FINE.length})`, !x.length, x)
x = await bad(['Ahmad.jpg', 'Tan Mei Ling.jpg', 'RN123456.jpg'], ''); ck('known gap, stated on purpose: an ordinary name or a hospital number is not recognised', !x.length, x)
if (arg('--names')) { const l = [...new Set((await readFile(arg('--names'), 'utf8')).split('\n').filter(Boolean))]; x = await bad(l, ''); ck(`none of ${l.length} real dataset file names is stopped`, l.length > 0 && !x.length, x) }

await p.evaluate(`setStudyMode(true); document.getElementById('tabTrain').click(); localStorage.setItem('wound_vision_sheet_url', 'https://script.google.com/macros/s/TEST/exec'); localStorage.setItem('wound_vision_sheet_auto', '1')`)
const jpg = await readFile(join(root, 'samples/sloughy_heel_ulcer.jpg')), F = n => ({ name: n, mimeType: 'image/jpeg', buffer: jpg })
const SECRET = /AHMAD|\bSITI|900101|580714/i, kept = () => p.evaluate(`JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })`), box = () => p.innerText('#nameBlock'), pool = () => p.evaluate(`pool.map(i => i.name)`)
await p.setInputFiles('#poolInput', [F('AHMAD bin ALI.jpg')]); await p.waitForSelector('#nameBlock:not(.hidden)')
ck('one risky photo: nothing is added, and the screen says why and what to do', !(await pool()).length && /1 photo not added/.test(await box()) && /AHMAD bin ALI/.test(await box()) && /P014_1\.jpg/.test(await box()), await box())
await p.waitForTimeout(700); ck('the message is on the screen without scrolling', await p.evaluate(`(r => r.top >= 0 && r.bottom <= innerHeight)(document.getElementById('nameBlock').getBoundingClientRect())`))
await p.setInputFiles('#poolInput', [F('AHMAD bin ALI.jpg'), F('P014_1.jpg'), F('SITI_900101-14-5555.jpg'), F('P015_1.jpg')])
ck('a mixed set: the safe ones come in, the risky ones do not', (await pool()).join() === 'P014_1.jpg,P015_1.jpg' && /2 photos not added/.test(await box()) && /IC number/.test(await box()), [await pool(), await box()])
await p.waitForTimeout(700); if (arg('--shots')) await p.screenshot({ path: join(arg('--shots'), 'phone.png') })
ck('the message fits a phone', await p.evaluate(`document.getElementById('nameBlock').scrollWidth <= document.getElementById('nameBlock').clientWidth && document.documentElement.scrollWidth <= innerWidth`))
await p.evaluate(`pool[0].wagner = '2'; pool[0].rec = { grader: 'Dr Naim' }; cur = 0; labChanged()`); await p.waitForTimeout(500)
ck('a safe case still saves', await p.evaluate(`loadLog().some(r => r.image === 'P014_1.jpg' && r.gt_wagner === '2')`))
ck('no risky name is written to the device', !SECRET.test(await kept()), (await kept()).match(SECRET))
ck('no risky name is sent anywhere', !sent.some(s => SECRET.test(decodeURIComponent(s.replace(/%(?![0-9a-f]{2})/gi, '%25')))), sent.length)
await p.setInputFiles('#poolInput', [F('P016_1.jpg')]); ck('the message goes when the next photos are fine', await p.evaluate(`document.getElementById('nameBlock').classList.contains('hidden') && pool.length === 3`))
await p.evaluate(([b64]) => { const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), mk = (n, d) => { const f = new File([u], n, { type: 'image/jpeg' }); Object.defineProperty(f, 'webkitRelativePath', { value: `set/${d}/${n}` }); return f }
  document.getElementById('dirInput').onchange({ target: { files: [mk('580714-10-5321.jpg', 'wagner_3'), mk('P017_1.jpg', 'wagner_3')] } }) }, [jpg.toString('base64')])
ck('a folder is checked the same way', (await pool()).includes('P017_1.jpg') && !(await pool()).some(n => /580714/.test(n)) && /1 image from/.test(await p.innerText('#toast')), await p.innerText('#toast'))
await p.setInputFiles('#importCsv', { name: 'c.csv', mimeType: 'text/csv', buffer: Buffer.from('id,when,image,case_id\n1,2026-01-01,SITI binti OMAR.jpg,X1\n2,2026-01-01,P090_1.jpg,900101-14-5555\n3,2026-01-01,P091_1.jpg,P091\n') }); await p.waitForTimeout(400)
ck('an imported case log leaves risky rows out and says so', await p.evaluate(`loadLog().some(r => r.image === 'P091_1.jpg') && !loadLog().some(r => /SITI|P090/.test(r.image))`) && /2 rows left out/.test(await p.innerText('#toast')), await p.innerText('#toast'))
const rec = (at) => ({ g: '2', unsure: false, why: '', ms: 9000, at, run: 0, app: 'v', seq: 1 })
await p.setInputFiles('#fairAdd', { name: 'g.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ kind: 'wound-vision-fair-grades', who: 'Dr Arajeendra Prasad', grades: { 'AHMAD bin ALI.jpg|9': rec('2026-01-01'), 'P014_1.jpg|9': rec('2026-01-02') } })) }); await p.waitForTimeout(400)
ck('a grader’s file is checked too', /1 grade added/.test(await p.innerText('#toast')) && /1 left out/.test(await p.innerText('#toast')) && !SECRET.test(await kept()), await p.innerText('#toast'))
await p.evaluate(n => { const m = loadLabels(); m['AHMAD bin ALI.jpg|' + n] = { w: '3', r: { grader: 'Dr Naim' } }; localStorage.setItem('wv_labels_v1', JSON.stringify(m)) }, jpg.length)
await p.setInputFiles('#poolInput', [F('AHMAD bin ALI.jpg')]); ck('grades saved earlier under a risky name are left alone, and the user is told', /has a grade saved earlier/.test(await box()) && await p.evaluate(n => loadLabels()['AHMAD bin ALI.jpg|' + n].w === '3', jpg.length), await box())
await p.setInputFiles('#poolInput', [F('Encik <img src=x onerror=window.__x=1>.jpg')]); await p.waitForTimeout(200); ck('a file name is shown as text, never run', !(await p.evaluate('window.__x')) && !(await p.evaluate(`document.querySelectorAll('#nameBlock img').length`)) && /Encik/.test(await box()), await box())
ck('no page error', !errs.length, errs)
console.log(`\n  ${ok} of ${all} file name checks passed`); await b.close(); srv.close(); process.exit(ok === all ? 0 : 1)
