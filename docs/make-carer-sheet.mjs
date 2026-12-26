/* The danger signs on one A4 page, for the carer to keep at home.
     node docs/make-carer-sheet.mjs out.pdf [--approved]
   Signs, warnings and QR code are read out of the app, never retyped, so a change of wording there
   needs only a rerun here. It prints DRAF / DRAFT until --approved, which is for after a clinician
   and a Malay speaker have both signed the checking sheet. No name or I.C. number belongs on it. */
import { createRequire } from 'module'
import { readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const app = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), read = f => readFileSync(join(app, f), 'utf8')
const out = process.argv[2], approved = process.argv.includes('--approved')
if (!out || out.startsWith('--')) { console.error('usage: node docs/make-carer-sheet.mjs out.pdf [--approved]'); process.exit(2) }
const src = read('patient/index.html'), take = (re, name) => new Function(src.match(re)[0] + `;return ${name}`)()
const T = take(/const T = \{[\s\S]*?\n\};/, 'T'), DANGER = take(/const DANGER = \[[\s\S]*?\]\];/, 'DANGER'), NOW = take(/const NOW = \[.*?\];/, 'NOW')
const main = read('index.html'), qr = main.match(/<svg id="ptQr"[\s\S]*?<\/svg>/)[0], link = main.match(/id="ptLink" href="([^"]+)"/)[1].replace('https://', '')
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const two = (ms, en) => `<b>${e(ms)}</b><span>${e(en)}</span>`
const signs = keep => DANGER.filter(d => NOW.includes(d[0]) === keep).map(d => `<li>${two(d[2], d[1])}</li>`).join('')
const join2 = keys => two(keys.map(k => T.ms[k]).join(' '), keys.map(k => T.en[k]).join(' '))
/* "Any one" is said outright: a list on paper can look like something to be completed. */
const head = k => two(T.ms[k], T.en[k]) + `<em>${e('Jika ada mana-mana satu tanda ini · If there is any one of these signs')}</em>`
const first = s => s.split('. ')[0] + '.'
const html = `<!doctype html><html lang="ms"><meta charset="utf-8"><title>Tanda bahaya luka kaki</title><style>
@page{size:A4;margin:9mm 13mm}*{box-sizing:border-box;margin:0;padding:0}
body{font:11.5pt/1.28 'DM Sans',Arial,sans-serif;color:#111;-webkit-print-color-adjust:exact}
b,span{display:block}.draft{border:1.5pt dashed #111;text-align:center;padding:3pt;font-size:10pt;margin-bottom:7pt}
h1{font-size:25pt;line-height:1.1}h1+p{font-size:13pt;margin:1pt 0 8pt}
section{border:2.5pt solid #111;border-radius:7pt;margin-bottom:9pt;overflow:hidden;break-inside:avoid}
header{padding:5pt 12pt 6pt}header b{font-size:20pt;line-height:1.12}header span{font-size:12.5pt}
header em{display:block;font-style:normal;font-weight:700;font-size:11.5pt;margin-top:4pt}
.now{border-color:#A31A10}.now header{background:#A31A10;color:#fff}.today header{background:#F3D9A4}
ul{list-style:none;padding:3pt 12pt}li{padding:4pt 0 4pt 25pt;position:relative;border-bottom:.6pt solid #999}li:last-child{border:0}
li::before{content:'';position:absolute;left:4pt;top:9.5pt;width:8pt;height:8pt;border:4pt solid #111;border-radius:50%}
li b{font-size:15pt;line-height:1.2}li span{font-size:11.5pt;color:#333}
.then{padding:5pt 12pt 6pt;border-top:1.4pt solid #111}.then b{font-size:12.5pt}.then span{font-size:10.5pt;color:#333}
.foot{display:grid;grid-template-columns:27mm 1fr 1fr;gap:12pt;align-items:start}.foot svg{width:27mm;height:27mm;display:block}
.foot b{font-size:10.5pt}.foot span{font-size:9.5pt;color:#333}.line{border-bottom:1pt solid #111;height:16pt;margin-bottom:7pt}</style>
${approved ? '' : '<div class="draft"><b>DRAF · DRAFT</b>Belum diluluskan untuk pesakit · Not yet approved for patients</div>'}
<h1>Tanda bahaya luka kaki</h1><p>Foot wound danger signs. For the carer to keep at home.</p>
<section class="now"><header>${head('nowH')}</header><ul>${signs(true)}</ul><div class="then">${two(
  [T.ms.nowWait, 'Jangan biarkan pesakit pergi seorang diri.', T.ms.now999].join(' '), [T.en.nowWait, 'Do not let the patient go alone.', T.en.now999].join(' '))}</div></section>
<section class="today"><header>${head('alarmH')}</header><ul>${signs(false)}</ul><div class="then">${two(first(T.ms.alarmP2), first(T.en.alarmP2))}</div></section>
<div class="foot">${qr}<div>${two('Rekod luka di telefon anda', 'Wound record on your own phone')}<span>Membuka rekod baharu yang kosong, bukan rekod pesakit.</span><span>Opens a new, blank record, not the patient’s.</span><span>${link}</span></div>
<div>${two('Telefon klinik', 'Clinic phone')}<div class="line"></div>${two('Lawatan seterusnya', 'Next visit')}<div class="line"></div></div></div></html>`
const b = await chromium.launch(), p = await b.newPage()
await p.setContent(html); const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true }); await b.close()
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
if (pages !== 1) { console.error(`${pages} pages, and a carer will lose the second. Nothing written.`); process.exit(1) }
writeFileSync(out, pdf)
console.log(`${out}: ${DANGER.length} signs, ${NOW.length} of them "now"${approved ? '' : ', marked as a draft'}`)
