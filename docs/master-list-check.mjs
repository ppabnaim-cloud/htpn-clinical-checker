/* The image master list on the foot Dashboard: one row an image, and what each still needs.
     node docs/master-list-check.mjs [--shots dir]       (serves dfu/ itself; made-up data only) */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { execFileSync } from 'child_process'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const srv = createServer(async (q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const b = await readFile(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const U = `http://127.0.0.1:${srv.address().port}/index.html`
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 400)}`) }
const b = await chromium.launch(), errs = []
const open = async (arm, w = 390) => { const cx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }), p = await cx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await p.route('**/*.bin', r => r.abort()); await p.goto(`${U}?arm=${arm}`, { waitUntil: 'domcontentloaded' }); await p.evaluate(`setStudyMode(true)`); if (await p.isVisible('#enter')) { await p.check('#ack1'); await p.check('#ack2'); await p.evaluate(`document.getElementById('enter').disabled = false`); await p.click('#enter') } return p }
const dash = p => p.evaluate(`openTab('data'); new Promise(r => setTimeout(r, 150))`)
const row = (p, name) => p.evaluate(`(() => { const r = masterRows().find(x => x.name === '${name}'); return r ? mstLine(r, 0).slice(2, 6).join('|') : 'no row' })()`)
const say = p => p.innerText('#mstSay')
const fair = (g, unsure) => ({ g, unsure: false, why: g ? '' : 'probe', ms: 5000, seq: 1, run: 1, at: '2027-01-01T02:00:00Z' })
try {
  const p = await open('dfu'); await dash(p)
  ck('with no images it says where to add them, and shows no figures', /No images yet.*step A/s.test(await say(p)) && !(await p.isVisible('#mstBody')))

  /* Through the real way in: files added in step A. */
  const jpg = await readFile(join(root, 'samples/small_leg_ulcer.jpg'))
  await p.evaluate(`(b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); addToPool(['P001_a.jpg', 'P001_b.jpg', 'P002_a.jpg', 'P010_a.jpg', 'P003_<i>x.jpg'].map(name => ({ name, file: new File([u], name, { type: 'image/jpeg' }) }))) })('${jpg.toString('base64')}')`)
  await dash(p)
  ck('every image added is listed at once, before any grade', /^5 of 5 images still need a ground truth/.test(await say(p)) && await p.locator('#mstTiles [data-st="none"] b').innerText() === '5', await say(p))
  await p.click('#mstBox summary'); const names = () => p.evaluate(`[...document.querySelectorAll('.msttab tbody tr td:nth-child(2)')].map(x => x.textContent)`)
  ck('one row each, in number order', (await names()).join() === 'P001_a.jpg,P001_b.jpg,P002_a.jpg,P003_<i>x.jpg,P010_a.jpg', await names())
  ck('a name cannot put code on the page', await p.evaluate(`!document.querySelector('.msttab i')`))
  ck('the patient code comes from the name', await p.evaluate(`masterRows()[1].code`) === 'P001')

  /* Graded in step B, by the real save. */
  await p.evaluate(`(() => { const i = pool.find(x => x.name === 'P001_a.jpg'); i.wagner = '2'; i.feats.add('slough'); i.rec.grader = 'Grader A'; saveLabels(); syncLabelsToLog() })()`); await dash(p)
  ck('one grader is not a ground truth', await row(p, 'P001_a.jpg') === 'Second grader needed|2|Grader A|One grader' && /^5 of 5/.test(await say(p)), await row(p, 'P001_a.jpg'))
  await p.evaluate(`(() => { const i = pool.find(x => x.name === 'P001_a.jpg'); i.rec = { ...i.rec, grader: 'Grader B' }; saveLabels(); syncLabelsToLog() })()`); await dash(p)
  ck('a second with the same grade is, and it says that they were not blinded', await row(p, 'P001_a.jpg') === 'Ground truth ready|2|Grader A + Grader B|Two graders, not hidden from each other' && /^4 of 5/.test(await say(p)), await row(p, 'P001_a.jpg'))
  ck('two graders are still one row', await p.evaluate(`masterRows().length`) === 5 && await p.evaluate(`loadLog().length`) === 2)
  await p.evaluate(`(() => { const i = pool.find(x => x.name === 'P001_b.jpg'); i.wagner = '1'; i.rec = { grader: 'Grader A' }; saveLabels(); i.wagner = '3'; i.rec = { grader: 'Grader B' }; saveLabels(); syncLabelsToLog() })()`)
  ck('a different second grade is a difference, not an answer', /^Graders differ\|(1 \/ 3|3 \/ 1)\|/.test(await row(p, 'P001_b.jpg')), await row(p, 'P001_b.jpg'))
  await p.evaluate(`(() => { const i = pool.find(x => x.name === 'P002_a.jpg'); i.wagner = '2'; i.rec = {}; saveLabels(); syncLabelsToLog() })()`)
  ck('a grade with no name says so', await row(p, 'P002_a.jpg') === 'Second grader needed|2|No name recorded|One grader', await row(p, 'P002_a.jpg'))

  /* Blind grading: nothing may leak before it is finished. */
  const K = await p.evaluate(`Object.fromEntries(pool.map(i => [i.name, labKey(i)]))`), setFair = o => p.evaluate(o => localStorage.setItem('wv_fair_v1', JSON.stringify({ v: 1, graders: {}, settle: {}, ...o })), o)
  const k1 = K['P010_a.jpg'], k2 = K['P003_<i>x.jpg']
  await setFair({ graders: { 'Grader A': { [k1]: fair('4') } } })
  ck('one blind grade: who, and not what', await row(p, 'P010_a.jpg') === 'Second grader needed|Hidden|Grader A|One grader', await row(p, 'P010_a.jpg'))
  ck('and every other grade is hidden meanwhile', !(await p.evaluate(`masterRows().map(r => r.w).join('')`)).match(/\d/), await p.evaluate(`masterRows().map(r => r.w)`))
  await setFair({ graders: { 'Grader A': { [k1]: fair('4'), [k2]: fair('2') }, 'Grader B': { [k1]: fair('4') } } })
  ck('both have read it but the round is not finished: still hidden', (await row(p, 'P010_a.jpg')).startsWith('Both graded, not compared yet|Hidden|'), await row(p, 'P010_a.jpg'))
  await setFair({ graders: { 'Grader A': { [k1]: fair('4'), [k2]: fair('2') }, 'Grader B': { [k1]: fair('4'), [k2]: fair('3') } } })
  ck('finished and the same: ready', await row(p, 'P010_a.jpg') === 'Ground truth ready|4|Grader A + Grader B|Two graders, each on their own', await row(p, 'P010_a.jpg'))
  ck('finished and different: to settle, without showing either grade', (await row(p, 'P003_<i>x.jpg')).startsWith('Graders differ|Hidden|'), await row(p, 'P003_<i>x.jpg'))
  await setFair({ graders: { 'Grader A': { [k1]: fair('4'), [k2]: fair('2') }, 'Grader B': { [k1]: fair('4'), [k2]: fair('3') } }, settle: { [k2]: { ...fair('3'), by: 'Grader C' } } })
  ck('settled by a third: ready', await row(p, 'P003_<i>x.jpg') === 'Ground truth ready|3|Grader C|Settled by a third person', await row(p, 'P003_<i>x.jpg'))
  await p.evaluate(`fairUse()`); const used = await row(p, 'P003_<i>x.jpg'); await p.evaluate(`localStorage.removeItem('wv_fair_v1')`)
  ck('the same after the grades are used for training', used === 'Ground truth ready|3|Grader C|Settled by a third person' && await row(p, 'P010_a.jpg') === 'Ground truth ready|4|Grader A + Grader B|Two graders, each on their own', [used, await row(p, 'P010_a.jpg')])
  await setFair({ graders: { 'Grader A': { [K['P002_a.jpg']]: fair('') }, 'Grader B': { [K['P002_a.jpg']]: fair('') } } }); await dash(p)
  ck('an image both say cannot be graded leaves the count', (await row(p, 'P002_a.jpg')).startsWith('Cannot be graded||') && /^1 of 4 images still needs/.test(await say(p)), [await row(p, 'P002_a.jpg'), await say(p)])
  await p.evaluate(`localStorage.removeItem('wv_fair_v1')`)

  /* Other labels, and what comes from elsewhere. */
  await p.evaluate(`(async () => { await maskPut('${K['P001_a.jpg']}', new Uint8Array(MASKN * MASKN)); const l = loadLog(); l.find(r => r.image === 'P001_a.jpg').organisms = ['Proteus']
    l.push({ id: 'B|P020_a.jpg|999|Grader B', image: 'P020_a.jpg', device: 'DOTHER', disease: 'diabetic foot ulcer', gt_wagner: '1', grader: 'Grader B', when: '2026-12-30T01:00:00Z' }, { id: 'B|S1_a.jpg|5|Grader B', image: 'S1_a.jpg', device: 'DOTHER', disease: 'pressure injury', npiap_stage: '2', grader: 'Grader B' }); saveLog(l) })()`); await dash(p); await p.waitForTimeout(200)
  ck('tissue, painting and culture are counted', /tissue findings 1, tissue painted 1/.test(await p.innerText('#mstAlso')) && await p.innerText('#mstCult [data-cu="got"] b') === '1', await p.innerText('#mstAlso'))
  ck('a case log brought in from another device adds its images, foot only', await row(p, 'P020_a.jpg') === 'Second grader needed|1|Grader B|One grader' && await row(p, 'S1_a.jpg') === 'no row')

  /* Filter, find, and the two ways out. */
  await p.click('#mstTiles [data-st="settle"]'); ck('a tile filters the list', (await names()).join() === 'P001_b.jpg' && await p.getAttribute('#mstTiles [data-st="settle"]', 'aria-pressed') === 'true', await names())
  await p.click('#mstTiles [data-st=""]'); await p.fill('#mstFind', 'p001'); ck('finding by patient code', (await names()).length === 2); await p.fill('#mstFind', '')
  await p.click('#mstCopy'); const t = (await p.evaluate('navigator.clipboard.readText()')).split('\n').map(l => l.split('\t')); ck('the copy has one line an image and the same columns', t.length === 7 && t.every(l => l.length === 19) && t[0][2] === 'Status', t)
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#mstXlsx')]), f = await d.path()
  const x = JSON.parse(execFileSync('python3', ['-I', '-c', `
import zipfile,re,json,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
import xml.dom.minidom as m
for n in z.namelist(): m.parseString(z.read(n))
s=z.read('xl/worksheets/sheet2.xml').decode(); a=z.read('xl/worksheets/sheet1.xml').decode()
print(json.dumps({'rows':s.count('<row>'),'filter':re.findall(r'autoFilter ref="([^"]+)',s),'pane':'state="frozen"' in s,'sum':re.findall(r'<t>([^<]*)</t></is></c><c><v>(\\d+)</v>',a)}))`, f]).toString())
  ck('the Excel file is sound, with a summary and filters', /^image-master-list-.*\.xlsx$/.test(d.suggestedFilename()) && x.rows === 7 && x.filter[0] === 'A1:S7' && x.pane, x)
  const left = (await say(p)).match(/^(\d+) of (\d+)/); ck('and its summary says what the page says', x.sum.some(r => r[0] === 'Pending' && r[1] === left[1]) && x.sum.some(r => r[0] === 'Images that can be graded' && r[1] === left[2]), [x.sum, left])

  /* Kept over a reload, removed when removed, cleared by a reset. */
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.evaluate(`setStudyMode(true)`); if (await p.isVisible('#enter')) { await p.check('#ack1'); await p.check('#ack2'); await p.evaluate(`document.getElementById('enter').disabled = false`); await p.click('#enter') } await dash(p)
  ck('it survives a reload, when the photos themselves do not', await p.evaluate(`masterRows().length`) === 6 && await p.evaluate('pool.length') === 0)
  await p.evaluate(`(b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); addToPool([{ name: 'wrong.jpg', file: new File([u], 'wrong.jpg') }]); window.confirm = () => true; cur = pool.findIndex(x => x.name === 'wrong.jpg') })('${jpg.toString('base64')}')`)
  const had = await p.evaluate(`masterRows().length`); await p.evaluate(`document.getElementById('labRemove').onclick()`); ck('an image removed in step B leaves the list', had === 7 && await p.evaluate(`masterRows().length`) === 6)
  ck('nothing runs off a phone', await p.evaluate('document.documentElement.scrollWidth <= innerWidth'))

  /* A large set, for speed and for the picture. */
  await p.evaluate(`(() => { const S = {}, L = {}, r = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }; for (let i = 1; i <= 600; i++){ const k = 'P' + String(Math.ceil(i / 2)).padStart(3, '0') + '_' + (i % 2 ? 'a' : 'b') + '.jpg|' + (90000 + i), z = r(k) % 10; S[k] = { name: k.split('|')[0], first: '2027-01-01T0' + (i % 9) + ':00:00Z', t: 'dfu' }
      if (z > 3){ const w = String(r('w' + k) % 5), two = z > 5, w2 = z === 9 ? String((+w + 1) % 5) : w; L[k] = { w: w2, f: z > 4 ? ['slough'] : [], s: 'III', t: 'dfu', e: {}, r: { grader: two ? 'Grader B' : 'Grader A' }, byGrader: { 'Grader A': { w, f: [] }, ...(two ? { 'Grader B': { w: w2, f: [] } } : {}) } } } }
    localStorage.setItem('wv_seen_images_v1', JSON.stringify(S)); localStorage.setItem('wv_labels_v1', JSON.stringify(L)); localStorage.removeItem('dfu_vision_cases_v1') })()`)
  await dash(p); const ms = await p.evaluate(`(() => { const t = performance.now(); renderMaster(true); return Math.round(performance.now() - t) })()`)
  const c = await p.evaluate(`(() => { const s = mstSum(masterRows()); return [s.left + s.n.ready + s.n.cant, Object.values(s.n).reduce((a, x) => a + x, 0), masterRows().length] })()`); ck('with 600 images the parts add up', c.every(x => x === 600), c); ck('and it draws quickly', ms < 400, ms); console.log(`        600 images drawn in ${ms} ms`)
  await p.evaluate(`document.getElementById('mstBox').open = true`); ck('100 rows at first, then more', (await names()).length === 100); await p.click('#mstMore'); ck('and 200 after a tap', (await names()).length === 200)
  ck('on a phone the status is seen without moving the table', await p.evaluate(`(() => { const t = document.querySelector('.msttab td.st').getBoundingClientRect(), b = document.querySelector('.mstscroll').getBoundingClientRect(); return t.left + 110 < b.right })()`))
  if (SHOTS) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.evaluate(`document.getElementById('mstSay').insertAdjacentHTML('beforebegin', '<p style="background:#B45309;color:#fff;font-weight:700;text-align:center;border-radius:8px;padding:4px">TEST DATA, NOT REAL IMAGES</p>')`); await p.locator('#masterCard').screenshot({ path: join(SHOTS, 'master-phone.png') }); await p.setViewportSize({ width: 1100, height: 900 }); await p.waitForTimeout(200); await p.locator('#masterCard').screenshot({ path: join(SHOTS, 'master-computer.png') }) }
  await p.evaluate(`trainClear('dfu')`); await dash(p); ck('a reset empties it', /No images yet/.test(await say(p)), await say(p))

  const q = await open('pi', 1100); await dash(q); ck('the pressure injury side is as it was', !(await q.isVisible('#masterCard')) && await q.isVisible('#useCard'))
  ck('no page raised an error', !errs.length, errs)
} catch (e) { n++; console.log('  STOPPED  ' + String(e.stack).slice(0, 600)) }
await b.close(); srv.close(); console.log(`  ${ok} of ${n} master list checks passed`); process.exit(ok === n ? 0 : 1)
