/* The user guide, one PDF for each language: four pages, a page to sign, and the help window's own words.
     node docs/make-user-guide.mjs out-dir
   The words are in dfu/help/guide.js. Every button they name is looked for in the app first, and
   the pictures are taken from the app itself with its own demo photo, so neither can go stale unnoticed.
   It prints DRAFT / DRAF until APPROVED there is filled in. Page numbers match in both languages. Once a
   language is approved, run it with dfu/help as the out-dir: the help window links to the PDF there. */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
import { GUIDE, VERSION, okPages, words } from '../dfu/help/guide.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const out = process.argv[2]; if (!out) { console.error('usage: node docs/make-user-guide.mjs out-dir'); process.exit(2) }
mkdirSync(out, { recursive: true })
const app = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), src = readFileSync(join(app, 'index.html'), 'utf8'), ver = src.match(/BUILD\s*=\s*'[^']*?(v[\d.]+)'/)[1]

/* 1. the names in bold */
const plain = src.replace(/&rsquo;|\\u2019|’/g, "'").replace(/&times;|\\u00d7/g, '×')
const NAMES = ['Take photo', 'Use this photo', 'Take again', 'I cannot get a better one', 'Match last photo', "Use the phone's own camera", 'No wound found', 'Set the scale from a known length', 'Reset scale', 'Set scale',
  'Measure the wound myself', 'Measure length × width', 'Finish this case', 'Clear both', 'Not assessed', 'Study team', 'Light', 'Focus', 'Distance', 'Angle', 'Findings', 'Grading', 'Antibiotic', 'Referral', 'Healing']
const lost = NAMES.filter(n => !plain.includes(n)); if (lost.length) { console.error('No longer in the app: ' + lost.join(', ')); process.exit(1) }
for (const n of NAMES) for (const [l, g] of Object.entries(GUIDE)) if (!JSON.stringify(g.pages).replace(/’/g, "'").includes(n)) { console.error(`${l}: “${n}” is not mentioned`); process.exit(1) }

/* 2. the pictures */
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const srv = createServer((q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; const d = readFileSync(join(app, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(d) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2 })).newPage(), shot = {}
await p.addInitScript(() => { const c = document.createElement('canvas'), im = new Image(); c.width = 1080; c.height = 1440; im.src = 'samples/heal_dfu_day0.jpg'
  setInterval(() => { const x = c.getContext('2d'); x.fillStyle = '#b9bec2'; x.fillRect(0, 0, 1080, 1440); if (im.naturalWidth) { const h = 1080 * im.naturalHeight / im.naturalWidth; x.drawImage(im, 0, (1440 - h) / 2, 1080, h) } }, 60)
  navigator.mediaDevices.enumerateDevices = async () => [{ kind: 'videoinput', label: '' }]; navigator.mediaDevices.getUserMedia = async () => c.captureStream(15) })
await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?arm=dfu`, { waitUntil: 'domcontentloaded' }); await p.check('#ack1'); await p.check('#ack2')
await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter'); await p.waitForFunction('modelsDone', null, { timeout: 60000 })
await p.evaluate(`openTab('findings')`); await p.click('#camBtn'); await p.waitForFunction(`cam && cam.size`, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600)
shot.cam = await p.screenshot(); await p.click('#camClose')
await p.evaluate(() => new Promise(r => { const i = new Image(); i.onload = () => { useImage(i, 'Demo photo'); r() }; i.src = 'samples/heal_dfu_day0.jpg' }))
await p.waitForFunction('lastSeg', null, { timeout: 60000 }); await p.waitForTimeout(1500)
const [x1, y1, x2, y2, cm] = src.match(/heal_dfu_day0\.jpg'[\s\S]*?scale: '([^']+)'/)[1].split(',').map(Number)
await p.fill('#scaleCm', String(cm)); await p.click('#scaleBtn')
const at = await p.evaluate(ends => { const w = currentImg.naturalWidth, h = currentImg.naturalHeight, s = VIEW / Math.max(w, h), k = document.getElementById('viewer').getBoundingClientRect().width / VIEW
  return ends.map(([x, y]) => [(x * s + (VIEW - w * s) / 2) * k, (y * s + (VIEW - h * s) / 2) * k]) }, [[x1, y1], [x2, y2]])
for (const [x, y] of at) await p.locator('#viewer').click({ position: { x, y } })
await p.waitForTimeout(4500)
if (await p.innerText('#scaleBtn') !== 'Reset scale') throw new Error('the scale steps in the guide no longer work')
shot.scale = await p.locator('#viewer').screenshot()

/* 3. the pages */
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const table = ([h, rows], c = '') => `<table class="${c} n${h.length}"><tr>${h.map(x => `<th>${e(x)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${e(x)}</td>`).join('')}</tr>`).join('')}</table>`
const block = ([k, ...v]) => k === 'table' ? table(v) : k === 'ol' || k === 'ul' ? `<${k}>${v[0].map(x => `<li>${e(x)}</li>`).join('')}</${k}>` : k === 'h' ? `<h2>${e(v[0])}</h2>` : `<p class="${k}">${e(v[0])}</p>`
const css = `@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font:11.5pt/1.42 'DM Sans',Arial,sans-serif;color:#14202e;-webkit-print-color-adjust:exact}
.pg{width:210mm;height:297mm;padding:13mm 16mm 17mm;position:relative;break-after:page;overflow:hidden}.pg:last-child{break-after:auto}
.top{display:flex;justify-content:space-between;align-items:center;font-size:9.5pt;color:#4a5a6b;border-bottom:.8pt solid #9fb0c0;padding-bottom:5pt;margin-bottom:9pt}.top em{font-style:normal;font-weight:700;color:#8a2a12;border:1.2pt solid #8a2a12;border-radius:4pt;padding:1pt 7pt;white-space:nowrap}
h1{font-size:21pt;line-height:1.18;color:#0b1f3a;margin-bottom:7pt}h2{font-size:13pt;color:#0b5f52;margin:10pt 0 4pt}.p{margin-bottom:6pt}
.box{background:#fff3dc;border-left:4pt solid #e0962b;padding:7pt 11pt;margin:7pt 0;display:flow-root}figure.cam~h2{clear:right}figure.cam~table td:first-child{width:24%}figure.cam~table td{width:auto}ol,ul{padding-left:18pt}li{margin-bottom:3.4pt;padding-left:2pt}
table{width:100%;border-collapse:collapse;margin:4pt 0}th{text-align:left;font-size:10pt;background:#e6eef4;padding:4pt 7pt}td{border-bottom:.6pt solid #b5c2ce;padding:4.5pt 7pt;vertical-align:top}.n2 td{width:50%}.n3 td{width:33%}
figure.cam{width:46mm!important}figure{float:right;width:56mm;margin:0 0 5mm 7mm}figure img{width:100%;display:block;border:.8pt solid #9fb0c0;border-radius:6pt}figcaption{font-size:9pt;line-height:1.3;color:#4a5a6b;margin-top:3pt}
.foot{position:absolute;left:16mm;right:16mm;bottom:8mm;display:flex;justify-content:space-between;font-size:9.5pt;color:#4a5a6b}.foot b{font-size:11pt;color:#0b1f3a}
.sg td{height:27pt}.sg.n3 td:first-child{width:52%}.sg.n3 td:nth-child(2){width:13%}.gp td{height:33pt}.gp td:first-child{width:42%}.hp tr:first-child{display:none}.hp td{padding:9pt 7pt}.hp td:first-child{width:34%!important;font-weight:600}.wh td{height:31pt}.wh td:first-child{width:30%;font-weight:600}.wh td:last-child{width:15%}i.t{display:inline-block;width:11pt;height:11pt;border:1.1pt solid #14202e}`
const img = k => `data:image/png;base64,${shot[k].toString('base64')}`
const q = await b.newPage(), done = []
for (const [l, g] of Object.entries(GUIDE)) {
  const page = (n, body) => `<section class="pg"><div class="top"><span><b>${g.name}</b> &middot; ${g.sub}</span>${okPages(l).length ? '' : `<em>${g.draft}</em>`}</div><div class="in">${body}</div><div class="foot"><span>${l === 'en' ? 'Version' : 'Versi'} ${VERSION} &middot; ${g.about(ver)} &middot; ${l === 'en' ? 'code' : 'kod'} ${words(l)}</span><b>${g.page} ${n}</b></div></section>`
  const s = g.sign, signs = table([s.cols, [...g.pages.map((x, i) => [`${i + 1}. ${x.title}`, '\u0001', '']), [`6. ${s.help}`, '\u0001', '']]], 'sg').replace(/\u0001/g, '<i class="t"></i>')
  const html = `<!doctype html><html lang="${g.lang}"><meta charset="utf-8"><title>${g.name}</title><style>${css}</style>` + g.pages.map((x, i) => page(i + 1, `<h1>${e(x.title)}</h1>` + (x.shot ? `<figure class="${x.shot}"><img src="${img(x.shot)}" alt=""><figcaption>${g.shots[x.shot]}</figcaption></figure>` : '') + x.blocks.map(block).join(''))).join('')
    + page(5, `<h1>${s.title}</h1><p>${s.lead}</p>${signs}<h2>${s.gaps}</h2>${table([s.gapCols, s.gapRows.map(x => [x, ''])], 'gp')}<h2>${l === 'en' ? 'Signatures' : 'Tandatangan'}</h2>${table([s.whoCols, s.who.map(x => [x, '', '', ''])], 'wh')}<p style="margin-top:8pt">${s.foot}</p>`)
    + page(6, `<h1>${s.help}</h1><p>${s.helpLead}</p>${table([['', ''], [g.ui.warn, g.ui.limit, g.ui.none.join(' '), g.ui.no.join(' '), g.ui.id.join(' ')].map((x, i) => [s.helpRows[i], x])], 'hp')}`) + '</html>'
  await q.setContent(html); await q.evaluate(() => document.fonts.ready)
  const over = await q.evaluate(() => [...document.querySelectorAll('.pg')].map(x => Math.round(x.querySelector('.in').getBoundingClientRect().bottom - x.querySelector('.foot').getBoundingClientRect().top)))
  if (over.some(x => x > -6)) { console.error(`${l}: text runs into the foot of a page (${over.join(', ')}). Nothing written.`); process.exit(1) }
  const pdf = await q.pdf({ preferCSSPageSize: true, printBackground: true }), pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
  if (pages !== 6) { console.error(`${l}: ${pages} pages instead of 6. Nothing written.`); process.exit(1) }
  const f = join(out, `wound-vision-user-guide-${l}.pdf`); writeFileSync(f, pdf); done.push(`${f}: 6 pages, room left ${over.map(x => -x).join('/')} px`) }
await b.close(); srv.close(); console.log(done.join('\n')); process.exit(0)
