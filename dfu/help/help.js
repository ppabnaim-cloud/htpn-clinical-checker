/* The help bubble on Home. It is not a chatbot: a question is matched, on this device, against the
   approved user guide (guide.js), and the guide's own words are shown with their page. It writes no
   sentence of its own, so it cannot invent an answer, and nothing typed is sent, saved or logged.

   Hidden until a language is approved in guide.js. index.html?arm=dfu&help=draft shows it early, marked
   as a draft. Tests: node docs/help-check.mjs                                                        */
import { GUIDE, VERSION, okPages } from './guide.js'

/* ── finding the answer ── */
/* Other words people use for each part of each page. Search words only; they are never shown.
   Order: a page, then its parts. A part is a heading and what follows it, up to the next heading. */
const FIND = {
  en: [['ai app do does can purpose replace doctor examination prototype validated detect outline line slough necrosis dead tissue redness measure', 'where come comes result results wagner texas antibiotic grading grade findings referral urgency healing fill filled answer automatic decide choose source', 'unsure uncertain sure wrong mistake error accurate accuracy trust reliable miss missed assessed off confident'],
    ['photo picture image take taking camera capture snap oval box place name face steps good', 'signal signals light focus distance angle shiny flash lighting mean means', 'problem open blurred blur blurry dark better found previous last visit match gallery failed fail working work allow permission followup'],
    ['scale ruler set calibrate centimetre centimetres cm size measure measurement length tap mark marks findings', 'scale healing second ruler', 'scale reset wrong ruler object coin level angle outline line myself width manual hand draw redraw without new photo'],
    ['save saved store stored keep kept long delete deleted erase upload uploaded send sent privacy private data server cloud leave count counted information disappear gone lost close who see sees seen photo picture image referral note', 'case code letters number l4m6 random id', 'shared share ward device tablet finish clear next colleague nurse answers filename file gallery copy', 'internet offline wifi connection network online study team record records']],
  ms: [['ai aplikasi buat boleh fungsi tujuan ganti doktor pemeriksaan prototaip sah kesan garisan slough nekrosis tisu mati kemerahan ukur', 'mana datang keputusan hasil wagner texas antibiotik grading gred findings rujukan segera healing isi jawapan automatik tentukan sumber', 'pasti yakin salah silap ralat tepat ketepatan percaya terlepas assessed maksud'],
    ['gambar foto ambil mengambil kamera tangkap bujur kotak letak letakkan nama muka langkah baik', 'isyarat cahaya lampu fokus jarak sudut berkilat maksud light focus distance angle', 'masalah buka kabur gelap lebih dikesan lepas lawatan padan galeri gagal rosak benarkan sebelum'],
    ['skala pembaris tetapkan menetapkan kalibrasi sentimeter cm saiz ukur ukuran panjang sentuh taip tanda findings', 'skala healing kedua pembaris', 'skala reset salah pembaris objek syiling aras sudut garisan sendiri lebar tangan lukis tanpa tiada'],
    ['simpan disimpan menyimpan lama padam dipadam hantar dihantar muat naik privasi sulit data pelayan awan kira maklumat hilang tutup lihat nampak gambar nota rujukan', 'kod kes huruf nombor l4m6 rawak', 'kongsi dikongsi wad peranti tablet selesai habis seterusnya rakan fail galeri salinan', 'internet luar talian wifi sambungan rangkaian kajian study team rekod']] }
/* Ready question: how many parts of the page answer it. */
const FIRST = [1, 1, 2, 1]
const STOP = new Set(('a an the is are was be been i we you he she it my your our this that these those of in on at to for from with and or if so as by about do does did can could should would will shall may might must how what when which why where there here please tell me us need want get got use using used wound wounds vision patient patients have has any some just not no available again work works screen say says said too very instead doing really still '
  + 'yang dan di ke dari daripada untuk dengan pada ini itu ia saya anda kita kami adalah ialah apa apakah bagaimana macam mana bila adakah kenapa mengapa boleh bolehkah perlu perlukah mahu nak hendak ada tidak tak dalam atau jika kalau akan telah sudah oleh sebagai lagi juga tolong sila luka pesakit kah lah guna gunakan').split(' '))
const SAME = { picture: 'photo', pictures: 'photo', image: 'photo', images: 'photo', pic: 'photo', pics: 'photo', foto: 'gambar', imej: 'gambar', centimetre: 'cm', centimetres: 'cm', centimeter: 'cm', centimeters: 'cm', sentimeter: 'cm', put: 'place', letak: 'letakkan' }
const stem = w => root(SAME[w] || w).replace(/e$/, '')
const root = w => w.replace(/(nya|kah|lah)$/, '').replace(/^(di|me[mn]?g?)(?=[a-z]{4})/, '').replace(/(ing|ed|es|s|kan)$/, x => w.length - x.length >= 3 ? '' : x)
export const tokens = s => [...new Set(s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !STOP.has(w)).map(stem).filter(w => !STOP.has(w)))]
const flat = b => b[0] === 'table' ? [...b[1], ...b[2].flat()].join(' ') : Array.isArray(b[1]) ? b[1].join(' ') : b[1]
export const partsOf = (l, p) => { const pg = GUIDE[l].pages[p - 1], out = [{ page: p, blocks: [] }]
  for (const b of pg.blocks) { if (b[0] === 'h') out.push({ page: p, blocks: [] }); out.at(-1).blocks.push(b) }
  if (p === 3) { const [a, c, ...r] = out; return [{ page: p, blocks: [...a.blocks, ...c.blocks] }, ...r] }          // "a photo has no real size" is the start of how to set one
  return out }
const index = {}
function build(l) {
  if (index[l]) return index[l]
  const parts = GUIDE[l].pages.flatMap((_, i) => partsOf(l, i + 1).map((x, k) => ({ ...x, keys: new Set([...tokens(FIND[l][i][k] || ''), ...(k ? [] : tokens(GUIDE[l].pages[i].title))]), body: new Set(tokens(x.blocks.map(flat).join(' '))) })))
  const df = {}; for (const x of parts) for (const t of new Set([...x.keys, ...x.body])) df[t] = (df[t] || 0) + 1
  return index[l] = { parts, rare: t => Math.log(1 + parts.length / (df[t] || .5)) } }

/* A long number, or a Malaysian name pattern. An ordinary first name cannot be told from any other
   word, which is why the warning never leaves the screen. */
export const personal = s => /\d[\d\s-]{5,}\d/.test(s) || /\b(bin|binti|bte|a\/[lp]|encik|puan|cik|mr|mrs|mdm|madam|haji|hajah)\b[.]?\s+\S/i.test(s)
/* Asking for a clinical decision. It errs towards refusing, and the guide holds no such answer anyway. */
export const clinical = s => /\b(diagnos\w*|prescri\w*|preskripsi|dos(e|es|age|is|ej)?|mg|ubat\w*|medic(ine|ation)\w*|drugs?|antibiot\w*|\w*(cillin|clav|floxacin|mycin|penem|cef\w+)|cef\w+|metronidazole|augmentin|amputat\w*|amputasi|debrid\w*|dressings?|balutan|dressing\w*|osteomyelitis|cellulitis|selulitis|sepsis|septic|gangren\w*|infect\w*|\w*jangkit\w*|treat\w*|(me|di|pe)?rawat\w*|(di|me)?potong\w*|heal(ed)?\s+(well|fast)|admit|surgery|pembedahan)\b/i.test(s)
  || /\b(wagner|texas|grade|gred|stage|tahap)\s*[0-5]\b/i.test(s) || /\b(what|which|is (this|it)|apa|apakah|adakah)\b.*\b(grade|gred|stage|wagner|texas)\b/i.test(s) || /\b(grade|gred(kan)?|stage)\b.*\b(this|my|ini|for me)\b/i.test(s)
const aboutApp = s => /\b(where|come|comes|from|the ai|the app|app'?s|fill|filled|automatic\w*|page|tab|mean|means|ai|aplikasi|datang|daripada mana|dari mana|isi|mengisi|maksud|muka surat)\b/i.test(s)

/* → { kind: 'id' | 'no' | 'none' | 'ok', part } */
export function answer(l, q, pages) {
  if (personal(q)) return { kind: 'id' }
  const { parts, rare } = build(l), t = tokens(q), no = clinical(q)
  let best = null
  for (const x of parts) { if (!pages.includes(x.page)) continue
    let got = 0, all = 0, hit = 0
    for (const w of t) { const r = rare(w); all += r; if (x.keys.has(w)) { got += r; hit++ } else if (x.body.has(w)) got += r * .55 }
    const s = all ? got / all : 0
    if (hit && s >= .56 && (!best || s > best.s + 1e-9 || (Math.abs(s - best.s) < 1e-9 && hit > best.hit))) best = { s, hit, part: x } }
  if (no && !(best && aboutApp(q))) return { kind: 'no' }
  return best ? { kind: no ? 'no' : 'ok', part: best.part } : { kind: 'none' } }

/* ── the window ── */
const CSS = `#helpBub{position:fixed;right:16px;bottom:16px;width:56px;height:56px;padding:0;border-radius:50%;border:2px solid #fff;background:#0f7f6d;color:#fff;box-shadow:0 6px 20px rgba(11,31,58,.35);z-index:60;display:grid;place-items:center;cursor:pointer}
#helpBub[hidden],#helpWin[hidden]{display:none}#helpBub:focus-visible,#helpWin :focus-visible{outline:3px solid #ffb454;outline-offset:2px}
#helpWin{position:fixed;right:16px;bottom:16px;width:390px;max-width:calc(100vw - 24px);max-height:min(640px,calc(100vh - 24px));max-height:min(640px,calc(100dvh - 24px));display:flex;flex-direction:column;background:#fff;color:#0b1f3a;border-radius:18px;box-shadow:0 16px 50px rgba(11,31,58,.4);z-index:61;font:14.5px/1.45 var(--sans,sans-serif);overflow:hidden}
#helpWin .t{display:flex;align-items:center;gap:8px;background:#0b1f3a;color:#fff;padding:8px 8px 8px 16px}#helpWin .t h2{flex:1;margin:0;font:600 16px var(--sans,sans-serif);color:#fff}
#helpWin .t button{min-width:44px;min-height:44px;border:1px solid #8fa0b1;border-radius:10px;background:transparent;color:#fff;font:600 14px var(--sans,sans-serif);cursor:pointer}#helpWin .t button[aria-pressed=true]{background:#fff;color:#0b1f3a}#helpWin .t .x{font-size:22px;line-height:1}
#helpWin .w{background:#fff3dc;border-left:4px solid #e0962b;padding:8px 14px;font-weight:600}#helpWin .dr{background:#8a2a12;color:#fff;padding:5px 16px;font-size:13px;font-weight:600}
#helpWin .b{padding:12px 16px;display:flex;flex-direction:column;gap:9px;overflow:auto;overscroll-behavior:contain;min-height:0}#helpWin p{margin:0;font-size:14.5px}#helpWin .b>*{flex:none}
#helpWin .q{min-height:46px;text-align:left;border:1.5px solid #9fb3c8;border-radius:12px;background:#fff;color:#0b1f3a;font:600 14.5px/1.3 var(--sans,sans-serif);padding:9px 13px;cursor:pointer}
#helpWin .me{align-self:flex-end;max-width:90%;background:#e8eef4;border-radius:14px 14px 3px 14px;padding:8px 13px;overflow-wrap:anywhere}
#helpWin .a{border:1.5px solid #bcdcd4;background:#f5fbf9;border-radius:14px 14px 14px 3px;padding:12px 14px;display:grid;gap:8px}#helpWin .a.n{border-color:#c9d3de;background:#f6f8fa}
#helpWin .a h3{margin:3px 0 0;font:600 15px var(--sans,sans-serif);color:#0b5f52}#helpWin .a ol,#helpWin .a ul{margin:0;padding-left:21px;display:grid;gap:5px}#helpWin .box{background:#fff3dc;border-left:4px solid #e0962b;padding:7px 11px}
#helpWin table{width:100%;border-collapse:collapse;font-size:14px}#helpWin th{text-align:left;font-size:13px;background:#e3edf0;padding:5px 7px}#helpWin td{border-bottom:1px solid #c9d8da;padding:6px 7px;vertical-align:top;overflow-wrap:break-word}
#helpWin dl{margin:0;display:grid;gap:7px}#helpWin dt{font-weight:600}#helpWin dd{margin:0;padding:0 0 7px;border-bottom:1px solid #c9d8da}
#helpWin .s{border-bottom:1px solid #bcdcd4;padding-bottom:8px;font-size:13.5px}#helpWin .s a{color:#0b5f52;font-weight:600}
#helpWin form{display:flex;gap:8px;padding:10px 16px 14px;border-top:1px solid #d5dfe8;margin:0}#helpWin input{flex:1;min-width:0;min-height:46px;font:16px var(--sans,sans-serif);border:1.5px solid #6d8196;border-radius:12px;padding:8px 12px;background:#fff;color:#0b1f3a}#helpWin .go{min-height:46px;border:0;border-radius:12px;background:#0f7f6d;color:#fff;font:600 15px var(--sans,sans-serif);padding:0 16px;cursor:pointer}
/* It rises twice, rests, and does so again until it has been opened once. Never for anyone who has asked their device for less motion. */
@keyframes helpBob{0%,20%,40%,100%{transform:none}10%,30%{transform:translateY(-8px)}}#helpBub.move{animation:helpBob 5s ease-in-out 1s infinite}#helpBub.move:hover,#helpBub.move:focus-visible{animation:none}@media (prefers-reduced-motion:reduce){#helpBub.move{animation:none}}
body.helpon,body.helpon #gate{padding-bottom:88px}@media (max-width:560px){#helpWin{right:12px;bottom:12px}}@media print{#helpBub,#helpWin{display:none!important}}`

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const show = ([k, v, rows]) => k === 'h' ? `<h3>${rich(v)}</h3>` : k === 'ol' || k === 'ul' ? `<${k}>${v.map(x => `<li>${rich(x)}</li>`).join('')}</${k}>`
  : k !== 'table' ? `<p class="${k}">${rich(v)}</p>` : v.length < 3 ? `<table><tr>${v.map(x => `<th scope="col">${rich(x)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(x => `<td>${rich(x)}</td>`).join('')}</tr>`).join('')}</table>`
  : `<dl>${rows.map(r => `<dt>${rich(r[0])}</dt><dd>${r.slice(1).map((x, i) => `${esc(v[i + 1])}: ${rich(x)}`).join('<br>')}</dd>`).join('')}</dl>`

export function start(draft) {
  const pages = Object.fromEntries(Object.keys(GUIDE).map(l => [l, draft ? [1, 2, 3, 4] : okPages(l)])), langs = Object.keys(pages).filter(l => pages[l].length)
  if (!langs.length || document.getElementById('helpBub')) return false
  let L = langs.includes('ms') && /^ms/i.test(navigator.language || '') ? 'ms' : langs[0], view = null, raf = 0
  const el = (tag, id) => { const e = document.createElement(tag); e.id = id; e.hidden = true; document.body.append(e); return e }
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css)
  const bub = el('button', 'helpBub'), win = el('section', 'helpWin'), home = document.getElementById('tab-home'), gate = document.getElementById('gate')
  bub.type = 'button'; bub.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v12H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5" stroke-linecap="round"/></svg>'
  win.setAttribute('role', 'dialog'); win.setAttribute('aria-labelledby', 'helpH')
  const isOpen = () => !win.hidden, atGate = () => !gate.classList.contains('hidden'), here = () => atGate() || !home.classList.contains('hidden')
  bub.classList.add('move'); let was = null

  /* The bubble gives way: it sits at the lowest place on the right edge with no control under it, and
     goes away for the moment if there is none. */
  const place = () => { raf = 0; if (bub.hidden) return
    const W = document.documentElement.clientWidth, H = innerHeight, x0 = W - 76, x1 = W - 12, taken = []
    for (const c of (atGate() ? gate : document).querySelectorAll('button,a[href],input,select,textarea,summary,label,[role=button],[tabindex="0"]')) { if (c === bub || win.contains(c)) continue; const r = c.getBoundingClientRect(); if (r.width && r.right > x0 && r.left < x1 && r.bottom > 0 && r.top < H) taken.push(r) }
    let b = 16; while (b <= H - 80 && taken.some(r => r.top < H - b + 4 && r.bottom > H - b - 68)) b += 4
    bub.style.visibility = b <= H - 80 ? '' : 'hidden'; bub.style.bottom = b + 'px' }
  const soon = () => { raf ||= requestAnimationFrame(place) }
  /* On the first screen it lives inside that screen, so that Tab reaches it straight after Continue and not
     after everything hidden behind. Going in closes the window. */
  const sync = () => { const h = here(), g = atGate(); if (g !== was) { if (was !== null) { win.hidden = true; win.textContent = ''; view = null }; was = g; (g ? gate : document.body).append(bub, win) }
    if (!h) win.hidden = true; bub.hidden = !h || isOpen(); document.body.classList.toggle('helpon', h); place() }

  function draw(focus) {
    const g = GUIDE[L], u = g.ui, src = p => `<div class="s"><b>${u.source}:</b> ${esc(g.name)}, ${u.version} ${VERSION}, ${g.page} ${p}${draft ? '' : `<br><a href="help/wound-vision-user-guide-${L}.pdf#page=${p}" target="_blank" rel="noopener">${u.pdf}</a>`}</div>`
    const say = m => `<div class="a n"><b>${esc(m[0])}</b><span>${esc(m[1])}</span></div>`
    bub.setAttribute('aria-label', u.open); bub.setAttribute('aria-expanded', isOpen()); bub.setAttribute('aria-controls', 'helpWin'); win.lang = L; if (!isOpen()) return
    const ready = pages[L].map(p => `<button type="button" class="q" data-p="${p}">${esc(g.pages[p - 1].title)}</button>`).join('')
    let body
    if (!view) body = `<p>${esc(u.limit)}</p><b id="helpPick">${u.pick}</b>${ready}`
    else { const all = view.page && partsOf(L, view.page), parts = !view.page ? [] : view.whole ? all : view.k != null ? [all[view.k]] : all.slice(0, view.page === 3 ? 1 : FIRST[view.page - 1])
      body = (view.q ? `<div class="me">${esc(view.q)}</div>` : '') + `<div id="helpAns" tabindex="-1" style="display:grid;gap:9px;outline:0">${view.kind === 'ok' ? '' : say(u[view.kind])}${parts.length ? `<div class="a">${src(view.page)}${view.k ? `<b>${esc(g.pages[view.page - 1].title)}</b>` : ''}${parts.flatMap(x => x.blocks).map(show).join('')}</div>` : ''}</div>`
        + (parts.length && parts.length < all.length ? `<button type="button" class="q" data-whole>${u.whole}</button>` : '') + (view.kind === 'none' ? `<b>${u.pick}</b>${ready}` : `<button type="button" class="q" data-back>&larr; ${u.back}</button>`) }
    win.innerHTML = `<div class="t"><h2 id="helpH">${u.title}</h2>${langs.length > 1 ? langs.map(l => `<button type="button" data-l="${l}" aria-pressed="${l === L}" aria-label="${l === 'ms' ? 'Bahasa Melayu' : 'English'}">${l === 'ms' ? 'BM' : 'EN'}</button>`).join('') : ''}<button type="button" class="x" aria-label="${u.close}">&times;</button></div>`
      + (draft ? `<div class="dr">${esc(g.draft)}</div>` : '') + `<div class="w">${esc(u.warn)}</div><div class="b">${body}</div><form><input maxlength="200" aria-label="${u.ph}" placeholder="${u.ph}" autocomplete="off" autocapitalize="sentences" spellcheck="false"><button class="go">${u.ask}</button></form>`
    const f = focus && win.querySelector(focus); if (f) f.focus({ preventScroll: true }) }
  const open = () => { bub.classList.remove('move'); win.hidden = false; view = null; draw('.q'); sync() }
  const close = back => { if (!isOpen()) return; win.hidden = true; view = null; win.textContent = ''; draw(); sync(); if (back) bub.focus({ preventScroll: true }) }

  bub.onclick = open
  win.onclick = e => { const b = e.target.closest('button'); if (!b) return
    if (b.classList.contains('x')) close(true)
    else if (b.dataset.l) { L = b.dataset.l; if (view && (!view.ready || !pages[L].includes(view.page))) view = null; if (view) { view.q = GUIDE[L].pages[view.page - 1].title }; draw(`[data-l="${L}"]`) }          // a typed question is in one language only
    else if (b.dataset.p) { view = { kind: 'ok', page: +b.dataset.p, q: b.textContent, ready: true }; draw('#helpAns') }
    else if ('whole' in b.dataset) { view.whole = true; draw('#helpAns') } else if ('back' in b.dataset) { view = null; draw('.q') } }
  win.addEventListener('submit', e => { e.preventDefault(); const i = win.querySelector('input'), q = i.value.trim(); i.value = ''; if (!q) { i.focus(); return }
    const r = answer(L, q, pages[L]); view = { kind: r.kind, q: r.kind === 'id' ? '' : q }
    if (r.part) { view.page = r.part.page; view.k = partsOf(L, view.page).findIndex(x => JSON.stringify(x.blocks) === JSON.stringify(r.part.blocks)) }
    draw('#helpAns') })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { e.stopPropagation(); close(true) } }, true)
  document.addEventListener('pointerdown', e => { if (isOpen() && !win.contains(e.target)) close(false) })
  const mo = new MutationObserver(sync); mo.observe(home, { attributes: true, attributeFilter: ['class'] }); mo.observe(gate, { attributes: true, attributeFilter: ['class'] })
  addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); gate.addEventListener('scroll', soon, { passive: true }); const ro = new ResizeObserver(soon); ro.observe(home); if (gate.firstElementChild) ro.observe(gate.firstElementChild)
  draw(); sync(); return true
}
