/* The Wagner definitions on one A4 page, for a clinician to approve before fair grading starts.
     node docs/make-wagner-signoff.mjs out.pdf
   The six definitions are read out of the app, never retyped, so the paper and the screen cannot differ.
   The questions are the cases those definitions leave open. They offer choices and recommend none: the
   answer is a clinical decision. After signing, put the name and date in FAIR_SIGNED in dfu/index.html. */
import { createRequire } from 'module'
import { readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../dfu/index.html'), 'utf8'), out = process.argv[2]
if (!out) { console.error('usage: node docs/make-wagner-signoff.mjs out.pdf'); process.exit(2) }
const DEFS = new Function(src.match(/const FAIR_DEFS = \[[\s\S]*?\]\];/)[0] + ';return FAIR_DEFS')(), ver = src.match(/BUILD\s*=\s*'[^']*?(v[\d.]+)'/)[1]
if (DEFS.length !== 6) throw new Error('expected six grades')
const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), box = t => `<span class="b"><i></i>${t}</span>`
const ASK = [
  ['Bone can be seen, but no abscess or bone infection is confirmed.', 'Bone alone is grade 2. A positive probe-to-bone test is grade 3.', ['Grade 2', 'Grade 3', 'Cannot be graded']],
  ['Slough, scab or callus hides the depth.', 'Cannot be graded.', ['Cannot be graded', 'Closest grade, marked “not sure”']],
  ['Pus can be seen, but no abscess is confirmed.', 'No rule.', ['Grade 3', 'Grade by depth', 'Cannot be graded']],
  ['Black tissue in the wound bed only.', 'No rule.', ['Grade 4', 'Grade by depth', 'Cannot be graded']],
  ['Gangrene of most of the foot, but not all of it.', 'Grade 4. Grade 5 is the whole foot.', ['Grade 4', 'Grade 5']],
  ['Two or more wounds in one photo.', 'No rule.', ['Grade the worst one', 'Cannot be graded']]]
const html = `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Wagner definitions: sign-off sheet</title><style>
@page{size:A4;margin:9mm 14mm}*{box-sizing:border-box;margin:0;padding:0}body{font:10.5pt/1.3 'DM Sans',Arial,sans-serif;color:#111}
h1{font-size:19pt;line-height:1.15}h1+p{margin:2pt 0 9pt}h2{font-size:12.5pt;margin:9pt 0 3pt}
table{width:100%;border-collapse:collapse}th{font-size:9.5pt;text-align:left;font-weight:600;border-bottom:1.2pt solid #111;padding:2pt 5pt}
td{border-bottom:.6pt solid #888;padding:3pt 5pt;vertical-align:middle}.d td{height:20pt}.d td:first-child{font-weight:700;font-size:13pt;width:34pt}
.d .a{width:44pt;text-align:center}.d .c{width:40%}
i{display:inline-block;width:10pt;height:10pt;border:1.1pt solid #111;vertical-align:-1.5pt}.b{display:inline-block;padding:.6pt 0;margin-right:11pt}.b i{margin-right:5pt}
.q td{vertical-align:top}.q td:first-child{width:15pt;font-weight:700}.q .now{width:27%}.q .o{width:39%}
.s td{height:25pt}.s td:first-child{width:27%;font-weight:600}.w{border-bottom:.8pt solid #111;height:20pt}.note{margin-top:7pt}</style>
<h1>Wagner definitions: sign-off sheet</h1><p>For grading foot wound photos in Wound Vision ${ver}. Not for deciding a patient&rsquo;s treatment.</p>
<h2>1. Is this wording right?</h2><table class="d"><tr><th>Grade</th><th>Wording on the grading screen</th><th class="a">Agree</th><th>Or change it to</th></tr>
${DEFS.map(([g, t]) => `<tr><td>${g}</td><td>${e(t)}</td><td class="a"><i></i></td><td class="c"></td></tr>`).join('')}</table>
<h2>2. How should graders handle these photos?</h2><table class="q"><tr><th></th><th>What the photo shows</th><th>The app&rsquo;s rule now</th><th>Your decision (tick one)</th></tr>
${ASK.map(([q, now, o], i) => `<tr><td>${i + 1}</td><td>${q}</td><td class="now">${now}</td><td class="o">${o.map(box).join('')}</td></tr>`).join('')}</table>
<h2>3. Which published source did you check this against?</h2><p>Published versions differ, for example on whether bone belongs in grade 2. Write the title, year and page.</p><div class="w"></div>
<h2>4. Signatures</h2><table class="s"><tr><th></th><th>Name and post</th><th>Signature</th><th>Date</th></tr>
${['Approved by', 'Grader 1 has read this', 'Grader 2 has read this', 'Third person has read this'].map(x => `<tr><td>${x}</td><td></td><td></td><td style="width:16%"></td></tr>`).join('')}</table>
<p class="note"><b>Sign before grading starts.</b> If a definition changes later, photos already graded need grading again.</p></html>`
const b = await chromium.launch(), p = await b.newPage()
await p.setContent(html); const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true }); await b.close()
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
if (pages !== 1) { console.error(`${pages} pages, not one. Nothing written.`); process.exit(1) }
writeFileSync(out, pdf); console.log(`${out}: ${DEFS.length} definitions, ${ASK.length} questions, ${ver}`)
