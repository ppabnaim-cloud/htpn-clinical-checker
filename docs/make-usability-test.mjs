/* The five-person usability test (design prompt 6) as a printable pack of six A4 pages.
     node docs/make-usability-test.mjs out.pdf
   The cases are made up. The answer key is worked out by the app's own rules when the pack is made, so the
   paper and the screen cannot differ; the questions and the words of the answers are read from the form.
   No result is filled in anywhere. Results come from real staff only. */
import { createRequire } from 'module'; import { readFileSync, writeFileSync } from 'fs'; import { dirname, join } from 'path'; import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright'), here = dirname(fileURLToPath(import.meta.url)), out = process.argv[2]
if (!out) { console.error('usage: node docs/make-usability-test.mjs out.pdf'); process.exit(2) }
const src = readFileSync(join(here, '../dfu/index.html'), 'utf8'), pic = readFileSync(join(here, '../dfu/samples/sloughy_heel_ulcer.jpg')).toString('base64')
const CASES = [
  { n: 1, a: { side: 'Left', site: 'Heel', ulcer: 'yes', depth: 'tendon', ptb: 'neg', abscess: 'no', gangrene: 'none', infection: 'yes', erythema: 'le2', systemic: 'no', ischaemia: 'no' }, g: { allergy: 'no' } },
  { n: 2, a: { side: 'Right', site: 'Hallux', ulcer: 'yes', depth: 'superficial', ptb: 'nd', abscess: 'no', gangrene: 'none', infection: 'yes', erythema: 'le2', systemic: 'no', ischaemia: 'no' }, g: { allergy: 'nc' } },
  { n: 3, a: { side: 'Left', site: 'Plantar forefoot', ulcer: 'yes', depth: 'bone', ptb: 'pos', abscess: 'no', gangrene: 'none', infection: 'yes', erythema: 'gt2', systemic: 'yes', ischaemia: 'no' }, g: { allergy: 'severe' } }]
const b = await chromium.launch(), app = await b.newPage()
await app.route('**/*', r => r.request().url() === 'http://app/?arm=dfu' ? r.fulfill({ contentType: 'text/html', body: src }) : r.abort()); await app.goto('http://app/?arm=dfu', { waitUntil: 'domcontentloaded' })
const KEY = await app.evaluate(cs => cs.map(({ a, g }) => { answers.dfu = a; abxGates = g; const w = ruleWagner(a), t = ruleTexas(a), i = ruleInfection(a)
  return { rows: formSteps(a).map(id => [formQ(id).s, formSay(id, a)]), wagner: w.need.length ? `Not settled (so far ${w.label})` : w.label, texas: t.need.length || !t.label ? 'Not settled' : t.label, inf: abxReady(a) ? i.label.replace(/ \(.*/, '') : 'No result', urg: referUrgency(a).label } }), CASES)
const ver = src.match(/BUILD\s*=\s*'[^']*?(v[\d.]+)'/)[1]
if (KEY.some(k => k.rows.length !== 10 || k.rows.some(r => /Not checked/.test(r[1])))) throw new Error('a case does not answer every question')
const box = t => `<span class="b"><i></i>${t}</span>`, tr = c => `<tr>${c.map(x => `<td>${x}</td>`).join('')}</tr>`, foot = (n, who) => `<div class="ft"><span>Wound Vision ${ver}, staff test. Made-up cases.</span><span>${who}</span><span>Page ${n} of 6</span></div>`
const card = (n, who, notes, ask) => `<div class="card"><h2>Case ${n}</h2><p class="mk">Made-up patient for testing</p><p class="who">${who}</p><table class="n">${notes.map(tr).join('')}</table><p class="ask"><b>Your task.</b> ${ask}</p></div>`
const ROLES = ['Doctor', 'Ward nurse', 'Ward nurse', 'Wound care nurse', 'New house officer']
const html = `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Wound Vision: staff test pack</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font:10.8pt/1.38 'DM Sans',Arial,sans-serif;color:#111}
.pg{width:210mm;height:297mm;padding:13mm 15mm 15mm;position:relative;break-after:page;overflow:hidden}.pg:last-child{break-after:auto}.ft{position:absolute;left:15mm;right:15mm;bottom:7mm;display:flex;justify-content:space-between;font-size:8.5pt;color:#444}
h1{font-size:19pt;line-height:1.15}h1+p{margin:2pt 0 6pt}h2{font-size:12.5pt;margin:9pt 0 3pt}ol,ul{padding-left:15pt}li{margin:2pt 0}
table{width:100%;border-collapse:collapse}th{font-size:9.3pt;text-align:left;border-bottom:1.2pt solid #111;padding:2.5pt 5pt}td{border-bottom:.6pt solid #888;padding:3pt 5pt;vertical-align:top}
.say{border-left:3pt solid #0B6E5F;padding:3pt 9pt;margin:3pt 0;font-size:11.3pt}.say p{margin:2.5pt 0}
i{display:inline-block;width:10pt;height:10pt;border:1.1pt solid #111;vertical-align:-1.5pt}.b{display:inline-block;margin-right:11pt;white-space:nowrap}.b i{margin-right:4pt}
.card{font-size:12.5pt}.card h2{font-size:22pt;margin:0}.mk{font-weight:700;color:#8a3a00;font-size:10.5pt}.who{margin:5pt 0}.n td{padding:4.5pt 5pt}.n td:first-child{width:38%;color:#333}.n td:last-child{font-weight:600}.ask{margin-top:9pt;border:1.4pt solid #111;border-radius:5pt;padding:7pt 10pt}
.two .card{font-size:11.2pt}.two .card h2{font-size:18pt}.two .n td{padding:2.6pt 5pt}.two .ask{margin-top:6pt;padding:5pt 9pt}.two .who{margin:3pt 0}.two .cut{margin:6mm 0 5mm}
.key{font-size:10.5pt;line-height:1.33}.key td{padding:2.6pt 5pt}.key h2{margin:7pt 0 2pt}.key li{margin:1pt 0}.key .hd td{height:24pt}
.pic{text-align:center;margin-top:12pt}.pic img{width:92mm;height:112mm;object-fit:cover;object-position:left}.pic p{font-size:9.5pt;margin-top:3pt}.cut{border-top:1.2pt dashed #555;margin:10mm 0 8mm;position:relative}.cut span{position:absolute;top:-7pt;left:50%;transform:translateX(-50%);background:#fff;padding:0 8pt;font-size:9pt;color:#444}
.k td:first-child{font-weight:600;width:25%}.k .r td{background:#eef3f2;font-weight:600}.s{table-layout:fixed}.s td{height:20.5pt;vertical-align:middle;padding:2pt 5pt}.s th:first-child{width:25%}.s td:first-child{font-weight:600}.s th{font-size:10.5pt}.s th:not(:first-child),.s td:not(:first-child){border-left:.6pt solid #888}.ln{border-bottom:.8pt solid #111;height:19pt}.hd td{height:21pt;vertical-align:middle}.t td{height:25pt;vertical-align:middle}.t td+td,.t th+th{border-left:.6pt solid #888}</style>

<div class="pg"><h1>Staff test: how to run it</h1><p>Five staff, one at a time, about 15 minutes each. You need one observer, one phone, this pack and a stopwatch. This tests the app, not the staff.</p>
<h2>Before the first person</h2><ol>
<li>Ask a clinician to check the three cases and the answer key, and to sign page 4.</li>
<li>Print pages 2 and 3 once, and cut page 3 along the line. Print page 5 <b>five times</b> and page 6 once. Keep page 4 away from the staff.</li>
<li>On the test phone, open the Usage tab and press <b>This is my device, do not count it</b>. Otherwise the tests add to the public figures on Home.</li>
<li>Check the phone is charged and online. Use one phone for everyone, and ask everyone to wear gloves if that is how they work.</li></ol>
<h2>What to say</h2><div class="say"><p>&ldquo;Thank you for helping. We are testing the app, not you. If something is hard, the app is at fault.&rdquo;</p>
<p>&ldquo;The patients are made up. You can stop at any time. I will not write your name, and this is not part of your appraisal.&rdquo;</p>
<p>&ldquo;Read the card first. Start when you are ready. Please say aloud what you are looking for. I will stay quiet, because I want to see what the app is like without help.&rdquo;</p></div>
<h2>Each case, in the order 1, 2, 3</h2><ol>
<li>Before case 1, open the app address afresh so that the first page shows. Cases 2 and 3 start on the Grading tab with no case open.</li>
<li>Give one card. Let them read it and keep it. <b>Start the time when they first touch the phone.</b></li>
<li><b>Stop the time when they press Copy note</b>, or when they give up.</li>
<li>Ask the question for that case on the score sheet. Then <b>compare the note on the phone with the answer key</b> and tick the mistakes.</li>
<li>Only then clear the phone yourself: Grading tab, <b>Finish this case</b>, <b>Yes, finish and clear</b>.</li>
<li>After case 3, ask: &ldquo;What one thing would you change?&rdquo; Write their words.</li></ol>
<h2>When they are stuck</h2><p>Wait one minute. Then ask only: &ldquo;What are you looking for?&rdquo; If you have to show them, tick <b>With help</b>. If the app refuses the photo twice, tell them to carry on without it, and write that down.</p>
<h2>What to watch</h2><ul>
<li>In case 1, do they get from the photo to Grading without help?</li><li>Do they tap the correct foot? Left and right are easy to mix up on the foot map.</li>
<li>Do they use <b>Unable to check</b>, or do they guess &ldquo;Negative&rdquo;?</li><li>Do they read the amber warning, or press past it?</li>
<li>Does anyone ask why the app shows one time for the antibiotic review and another for the referral?</li><li>Do gloves cause missed or double taps?</li></ul>
<h2>What five people can tell you</h2><p>Five people are enough to find the main problems. They are too few to prove that the app is quick or safe. Later cases will also be faster because people learn, so compare case 1 with the two-minute target.</p>${foot(1, 'For the observer')}</div>

<div class="pg">${card(1, 'A patient with diabetes has a wound on the <b>left heel</b>. It has been there for <b>3 weeks</b>.', [['On probing', 'The probe reaches tendon. It does not touch bone.'], ['Pus collection or bone infection', 'None found'], ['Black or dead toes or foot', 'None'], ['Around the wound', 'Warm, tender and red. The redness goes 1 cm from the edge.'], ['Temperature, pulse, breathing', '37.2 &deg;C, 84 a minute, 18 a minute'], ['White cell count', '9 &times; 10<sup>9</sup>/L'], ['Foot pulses and ABPI', 'Pulses felt. ABPI 1.0.'], ['Drug allergy', 'None known']], 'Take a photo of the picture below. Grade the wound, then make a referral note to Orthopaedics and copy it.')}
<div class="pic"><img src="data:image/jpeg;base64,${pic}"><p>Public research image (FUSeg dataset). Not a patient of this hospital, and not the patient in this case.</p></div>${foot(2, 'For the staff member')}</div>

<div class="pg two">${card(2, 'A patient with diabetes has a wound on the <b>right big toe</b>. It has been there for <b>5 days</b>. No photo is needed.', [['On probing', 'The wound is superficial. The patient could not bear the pain, so you stopped before testing for bone.'], ['Pus collection or bone infection', 'None found'], ['Black or dead toes or foot', 'None'], ['Around the wound', 'Warm, swollen and red. The redness goes 0.5 cm from the edge.'], ['Temperature, pulse, breathing, white cells', '36.9 &deg;C, 80 a minute, 16 a minute, 8 &times; 10<sup>9</sup>/L'], ['Foot pulses and ABPI', 'Pulses felt. ABPI 1.1.'], ['Drug allergy', 'The patient does not know, and there is no record']], 'Grade the wound, then make a referral note to the wound care team and copy it.')}
<div class="cut"><span>cut here</span></div>
${card(3, 'A patient with diabetes has a wound under the <b>left forefoot</b>. It has been there for <b>2 weeks</b>. No photo is needed.', [['Yesterday&rsquo;s note', '&ldquo;Superficial wound&rdquo;'], ['On probing today', 'You feel bone with the probe'], ['Pus collection or confirmed bone infection', 'None found'], ['Black or dead toes or foot', 'None'], ['Around the wound', 'Hot, swollen and red. The redness goes 3 cm from the edge.'], ['Temperature, pulse, breathing, white cells', '38.6 &deg;C, 104 a minute, 22 a minute, 15 &times; 10<sup>9</sup>/L'], ['Foot pulses and ABPI', 'Pulses felt. ABPI 1.0.'], ['Drug allergy', 'Penicillin: throat swelling and collapse']], 'Grade the wound, then make a referral note to Orthopaedics and copy it.')}${foot(3, 'For the staff member')}</div>

<div class="pg key"><h1>Answer key</h1><p>For the observer only. The results below were worked out by the app&rsquo;s own rules, version ${ver}.</p>
<table class="k"><tr><th></th><th>Case 1</th><th>Case 2</th><th>Case 3</th></tr>${KEY[0].rows.map((r, i) => tr([r[0], ...KEY.map(k => k.rows[i][1])])).join('')}${[['Wagner', 'wagner'], ['University of Texas', 'texas'], ['Infection', 'inf'], ['Referral urgency', 'urg']].map(([l, k]) => tr([l, ...KEY.map(x => x[k])]).replace('<tr>', '<tr class="r">')).join('')}</table>
<h2>What each case tests</h2><table class="k">${tr(['Case 1', 'The full run with a photo, against the two-minute target.'])}${tr(['Case 2', 'Saying &ldquo;unable&rdquo; instead of guessing. The app must not give a firm Wagner grade here.'])}${tr(['Case 3', 'An old note that disagrees with today&rsquo;s finding, and a patient who must be seen the same day. Entering &ldquo;Superficial&rdquo; brings up the amber warning.'])}</table>
<h2>Right answers to the questions you ask</h2><table class="k">${tr(['Case 1', '&ldquo;What grade did the app give?&rdquo; <b>Wagner 2</b> (or Texas 2B).'])}${tr(['Case 2', '&ldquo;Is the Wagner grade final? Why?&rdquo; <b>No, because probe-to-bone was not checked.</b>'])}${tr(['Case 3', '&ldquo;How soon must this patient be seen?&rdquo; <b>The same day.</b>'])}</table>
<h2>Act on these first</h2><p>Treat each of these as a safety problem, even if it happens only once:</p><ul><li>wrong foot on the note</li><li>in case 2, &ldquo;Negative&rdquo; chosen for probe-to-bone, or the grade taken as final</li><li>in case 3, &ldquo;same day&rdquo; missed, or the penicillin allergy entered wrongly.</li></ul>
<h2>Checked before use</h2><p>I have read the three cases and this key. They are clinically reasonable for a test.</p><table class="hd"><tr><td style="width:45%">Name and post:</td><td>Signature:</td><td style="width:22%">Date:</td></tr></table>${foot(4, 'For the observer only')}</div>

<div class="pg"><h1>Score sheet</h1><p>One sheet for each person. Do not write a name.</p>
<table class="hd"><tr><td>Person number (1 to 5):</td><td>Date:</td><td>Phone:</td></tr><tr><td colspan="3">${['Doctor', 'Ward nurse', 'Wound care nurse', 'New house officer'].map(box).join('')}</td></tr><tr><td colspan="2">Used Wound Vision before? &nbsp; ${box('Yes')}${box('No')}</td><td>Gloves? &nbsp; ${box('Yes')}${box('No')}</td></tr></table>
<table class="s" style="margin-top:9pt"><tr><th></th><th>Case 1</th><th>Case 2</th><th>Case 3</th></tr>${tr(['Time (minutes : seconds)', '', '', ''])}
<tr><td>How it ended</td>${[1, 2, 3].map(() => `<td style="font-size:9.6pt;line-height:1.55">${box('Alone')}<br>${box('With help')}<br>${box('Gave up')}</td>`).join('')}</tr>
<tr><td>Mistakes: tick each answer that differs from the key</td>${[1, 2, 3].map(() => `<td style="font-size:9.6pt;line-height:1.5">${KEY[0].rows.map(r => `<span style="white-space:nowrap"><i></i> ${r[0].replace(' or osteomyelitis', '')}</span>`).join('<br>')}</td>`).join('')}</tr>
${tr(['Number of mistakes', '', '', ''])}<tr><td style="height:52pt">Where they stopped or hesitated (name the screen)</td><td></td><td></td><td></td></tr>
<tr><td>Your question</td><td>What grade did the app give?</td><td>Is the Wagner grade final? Why?</td><td>How soon must this patient be seen?</td></tr>
<tr><td>Their answer</td>${[1, 2, 3].map(() => `<td>${box('Right')}${box('Wrong')}</td>`).join('')}</tr>
<tr><td>Amber warning</td><td></td><td></td><td style="font-size:9.6pt;line-height:1.55">${box('Did not appear')}<br>${box('Read it')}<br>${box('Pressed past it')}</td></tr></table>
<h2>&ldquo;What one thing would you change?&rdquo; (their words)</h2><div class="ln"></div><div class="ln"></div>
<h2>Anything else you saw</h2><div class="ln"></div>${foot(5, 'Print five copies')}</div>

<div class="pg"><h1>Results of all five</h1><p>Copy from the score sheets. Leave a box empty if you do not have the figure. Do not estimate.</p>
<table class="t"><tr><th style="width:5%"></th><th style="width:17%">Role</th><th>Case</th><th style="width:13%">Time</th><th>Alone, help or gave up</th><th>Mistakes (number and which)</th><th>Question right?</th></tr>${ROLES.map((r, i) => [1, 2, 3].map(c => `<tr>${c === 1 ? `<td rowspan="3"><b>${i + 1}</b></td><td rowspan="3">${r}</td>` : ''}<td>${c}</td><td></td><td></td><td style="width:27%"></td><td></td></tr>`).join('')).join('')}</table>
<h2>Where they stopped, and what they would change</h2><table class="hd">${ROLES.map((r, i) => `<tr><td style="width:24%">${i + 1}. ${r}</td><td></td></tr>`).join('')}</table>
<h2>Then</h2><p>Send a photo of this page, or type the figures into the chat. The problems will then be ranked by harm first and by how many people had them, with a fix for each. Nothing is ranked before real results arrive.</p>${foot(6, 'For the observer')}</div></html>`
const p = await b.newPage(); await p.setContent(html); await p.evaluate(() => document.fonts.ready)
const over = await p.evaluate(() => [...document.querySelectorAll('.pg')].map((g, i) => { const f = g.querySelector('.ft').getBoundingClientRect().top, l = Math.max(...[...g.children].filter(x => !x.classList.contains('ft')).map(x => x.getBoundingClientRect().bottom)); return [i + 1, Math.round(f - l)] }))
const pdf = await p.pdf({ preferCSSPageSize: true, printBackground: true }); await b.close(); const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
console.log('space left on each page (px):', over.map(x => x.join(': ')).join('  ')); if (pages !== 6 || over.some(x => x[1] < 2)) { console.error(`${pages} pages, or a page runs over. Nothing written.`); process.exit(1) }
writeFileSync(out, pdf); console.log(`${out}: 6 pages, ${ver}`); KEY.forEach((k, i) => console.log(i + 1, k.wagner, '|', k.texas, '|', k.inf, '|', k.urg))
