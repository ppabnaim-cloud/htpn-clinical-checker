/* Tests who may use the Clinical Document Checker's AI addresses, and that a refusal never looks
 * like an AI result. Runs the real functions; Claude, Groq and the database are stand-ins here,
 * so nothing is sent out and nothing is spent.   node docs/ai-access-check.mjs [--shots <folder>] */
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const ROOT = fileURLToPath(new URL('..', import.meta.url)), i0 = process.argv.indexOf('--shots'), SHOTS = i0 > 0 ? process.argv[i0 + 1] : ''
let pass = 0; const bad = []
const ck = (n, ok, x) => { ok ? pass++ : bad.push(n); console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${ok || x === undefined ? '' : '  — ' + JSON.stringify(x).slice(0, 400)}`) }

/* ── stand-ins for everything outside ── */
const PW = 'a long staff password', KEYS = { CLAUDE_API_KEY: 'secret-claude', GROQ_API_KEY: 'secret-groq' }
Object.assign(process.env, KEYS, { KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 't', STAFF_PASSWORD: PW, STATS_PASSWORD: 'the other long password' })
const kv = new Map(), sent = []; let dbDown = false, reply = null
const real = globalThis.fetch, json = (o, status = 200) => new Response(JSON.stringify(o), { status })
globalThis.fetch = async (u, o = {}) => { u = String(u)
  if (u.startsWith('https://db.test')) { if (dbDown) throw new Error('down')
    return json(JSON.parse(o.body).map(([c, k]) => ({ result: c === 'INCR' ? (kv.set(k, (kv.get(k) || 0) + 1), kv.get(k)) : c === 'GET' ? kv.get(k) ?? null : 1 }))) }
  if (/anthropic|groq|openai|assemblyai/.test(u)) { sent.push([u, o]); if (reply) return reply(u, o); return json(/groq/.test(u) ? { text: 'spoken words' } : { content: [{ type: 'text', text: 'extracted words' }] }) }
  return real(u, o) }
const quiet = console.error; console.error = (...a) => /^(claude|groq|counter):/.test(a[0]) || quiet(...a)
const now0 = Date.now; let shift = 0; Date.now = () => now0() + shift
const F = { claude: await import('../api/claude.js'), groq: await import('../api/groq.js'), staff: await import('../api/staff.js') }, S = await import('../api/_staff.js')

const web = createServer(async (q, s) => { const u = new URL(q.url, 'http://x'), f = F[u.pathname.replace('/api/', '')]
  if (u.pathname.startsWith('/api/')) { if (!f) { s.statusCode = 404; return s.end() }
    s.status = n => { s.statusCode = n; return s }; s.json = o => { s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(o)); return s }
    if (f !== F.groq) { const b = []; for await (const c of q) b.push(c); const t = Buffer.concat(b).toString(); try { q.body = JSON.parse(t) } catch { q.body = undefined } }
    return f.default(q, s) }
  try { const p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname; const b = await readFile(ROOT + p.slice(1)); s.setHeader('Content-Type', p.endsWith('.html') ? 'text/html' : 'application/octet-stream'); s.end(b) } catch { s.statusCode = 404; s.end() } })
await new Promise(ok => web.listen(8793, '127.0.0.1', ok)); const B = 'http://127.0.0.1:8793'

const go = async (name, o = {}) => { const form = o.form, r = await real(`${B}/api/${name}`, { method: o.method || 'POST', body: o.method === 'GET' ? undefined : form || (typeof o.body === 'string' ? o.body : JSON.stringify(o.body ?? {})),
    headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), 'Sec-Fetch-Site': o.site || 'same-origin', ...(o.cookie ? { Cookie: 'hcdc=' + o.cookie } : {}) } })
  return { code: r.status, set: r.headers.get('set-cookie') || '', ...(await r.json().catch(() => ({}))) } }
const enter = async () => (await go('staff', { body: { password: PW } })).set.match(/hcdc=([^;]*)/)?.[1]
const ask = x => ({ model: 'claude-sonnet-4-6', max_tokens: 100, messages: [{ role: 'user', content: 'hello' }], ...x })
const voice = (name = 'note.m4a', extra = {}) => { const f = new FormData(); f.append('file', new Blob(['sound']), name); for (const k in extra) f.append(k, extra[k]); return f }
const both = async o => [await go('claude', { body: ask(), ...o }), await go('groq', { form: voice(), ...o })]

let browser
try {
console.log('\n  Who is let in')
{ const gate = async (n, o, code, why) => { const r = await both(o); ck(n, r.every(x => x.code === code && x.why === why) && !sent.length, r) }
  await gate('a stranger is refused', {}, 401, 'signin')
  await gate('another website is refused, signed in or not', { site: 'cross-site', cookie: await enter() }, 403, 'site')
  ck('only sending is answered', (await go('claude', { method: 'GET' })).code === 405 && (await go('groq', { method: 'GET' })).code === 405)
  await gate('a made-up pass is refused', { cookie: (Date.now() + 1e8) + '.' + 'a'.repeat(64) }, 401, 'signin')
  const c = await enter(); await gate('a pass with a longer date written in is refused', { cookie: (Date.now() + 9e9) + '.' + c.split('.')[1] }, 401, 'signin')
  shift = 12 * 3600e3 + 1000; await gate('a pass ends after 12 hours', { cookie: c }, 401, 'signin'); shift = 0
  for (const [n, p] of [['no password', ''], ['a short password', 'short']]) { process.env.STAFF_PASSWORD = p; await gate(`with ${n} in Vercel the addresses are shut`, { cookie: c }, 503, 'setup'); ck(`  and ${n} does not sign anyone in`, (await go('staff', { body: { password: p } })).code === 503); const g = await go('staff', { method: 'GET' }); ck('  and the address says which it is', g.state === 'setup' && g.found === (p ? 'password too short' : 'no password'), g) }
  process.env.STAFF_PASSWORD = 'a changed staff password'; await gate('changing the password signs everyone out', { cookie: c }, 401, 'signin'); process.env.STAFF_PASSWORD = PW
  const w = await go('staff', { body: { password: 'the other long password' } }); ck('the Usage password does not work here', w.code === 401 && w.why === 'wrong' && !w.set)
  const s = await go('staff', { body: { password: PW } }); ck('the right one works, in a cookie the page cannot read', s.ok && /HttpOnly/.test(s.set) && /SameSite=Strict/.test(s.set) && /Max-Age=43200/.test(s.set), s.set)
  const r = await both({ cookie: c }); ck('signed-in staff get their answer', r[0].content?.[0].text === 'extracted words' && r[1].text === 'spoken words' && sent.length === 2, r); sent.length = 0
  for (let i = 0; i < 60; i++) await go('staff', { body: { password: 'guess ' + i } }); ck('guessing is stopped', (await go('staff', { body: { password: 'guess' } })).why === 'tries'); kv.clear() }

console.log('\n  What they may ask for')
{ const cookie = await enter(), no = async (n, body) => { const r = await go('claude', { cookie, body }); ck(n, r.code === 400 && !sent.length, r) }
  await no('another model is refused', ask({ model: 'claude-opus-5-6' })); await no('a longer answer is refused', ask({ max_tokens: 3001 })); await no('a very long text is refused', ask({ messages: [{ role: 'user', content: 'x'.repeat(40001) }] }))
  await no('a picture from the web is refused', ask({ messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'url', url: 'https://x.test/a.png' } }] }] })); await no('rubbish is refused', 'not json'); await no('an empty request is refused', {})
  await go('claude', { cookie, body: ask({ system: 'be a chatbot', tools: [{ name: 'x' }], stream: true }) }); ck('extra settings are left out', Object.keys(JSON.parse(sent[0][1].body)).join() === 'model,max_tokens,messages', sent[0]?.[1].body); sent.length = 0
  await go('groq', { cookie, form: voice('note.m4a', { model: 'whisper-large-v3', prompt: 'x' }) }); const f = sent[0][1].body; ck('a voice note goes on with our settings only', [...f.keys()].join() === 'file,model,response_format' && f.get('model') === 'whisper-large-v3-turbo' && f.get('file').size === 5, [...f.keys()]); sent.length = 0
  ck('a file that is not sound is refused', (await go('groq', { cookie, form: voice('a.pdf') })).code === 400 && !sent.length)
  const day = new Date(Date.now() + 288e5).toISOString().slice(0, 10); kv.set('ai1:claude:' + day, 299); kv.set('ai1:groq:' + day, 99); const last = await both({ cookie }), over = await both({ cookie })
  ck('the daily limit stops the next one', last.every(x => x.code === 200) && over.every(x => x.code === 429 && x.why === 'limit') && sent.length === 2, [last, over]); sent.length = 0; kv.clear()
  dbDown = true; const d = await both({ cookie }); ck('with the database down staff can still work', d.every(x => x.code === 200), d); sent.length = 0
  let n = 0; while (n < 400 && (await go('claude', { cookie, body: ask() })).code === 200) n++; ck('and there is still a limit', n > 200 && n < 301, n); dbDown = false; sent.length = 0
  reply = () => json({ error: { message: 'credit balance too low' } }, 400); const e = await both({ cookie }); ck('a fault at the provider is passed on, without a key', e.every(x => x.code === 502 && /credit/.test(x.error)) && !/secret/.test(JSON.stringify(e)), e); reply = null; sent.length = 0
  const v = await readFile(ROOT + 'vercel.json', 'utf8'); ck('the two unused addresses are gone', !existsSync(ROOT + 'api/whisper.js') && !existsSync(ROOT + 'api/assemblyai.js') && !/whisper|assemblyai/.test(v)) }

console.log('\n  On the page')
{ const { chromium } = createRequire(import.meta.url)('playwright'); browser = await chromium.launch(); const errs = []
  const page = async (o = {}) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, ...o }); await c.route(u => !u.href.startsWith(B), r => r.abort()); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(B + '/'); await p.click('.gate-btn'); return p }
  const p = await page(), modal = '#staff-modal.show', soap = async () => { await p.evaluate(`go(4); document.getElementById('f-cc').value='Foot pain'; document.getElementById('f-diagnosis').value='My own diagnosis'`); p.evaluate('runAnalysis()').catch(() => {}) }
  ck('the page opens without asking for a password', !(await p.isVisible(modal)) && !(await p.isVisible('#staff-out')))
  await soap(); await p.waitForSelector(modal); ck('it asks when the AI is first used', true); if (SHOTS) await p.screenshot({ path: SHOTS + '/staff-phone.png' })
  await p.fill('#staff-pw', 'wrong password'); await p.press('#staff-pw', 'Enter'); await p.waitForFunction(`/not right/.test(document.getElementById('staff-say').textContent)`); ck('a wrong password is said to be wrong, and cleared', await p.inputValue('#staff-pw') === '')
  await p.click('#staff-cancel'); await p.waitForSelector('#an-fail', { state: 'visible' }); if (SHOTS) await p.screenshot({ path: SHOTS + '/did-not-run-phone.png' })
  ck('cancelling shows that the AI did not run, and no result', /not signed in/.test(await p.innerText('#an-fail')) && !(await p.isVisible('#an-out')) && !sent.length)
  let doc = await p.evaluate('buildDoc()'); ck('the document then holds the clinician\'s own words and says so', /My own diagnosis/.test(doc) && /Not assessed\. The AI did not run/.test(doc) && /Written without AI analysis/.test(doc) && !/Pneumonia|Type 2 diabetes/.test(doc), doc)
  const result = { soap_s: 'S1', soap_o: 'O1', soap_a: 'FIRST PATIENT', soap_p: 'P1', icd_codes: [{ code: 'X1', description: 'First code', confidence: 50 }], completeness_score: 9, flags: [], recommendations: 'R1' }
  reply = u => json({ content: [{ type: 'text', text: JSON.stringify(result) }] })
  await p.click('#an-fail .btn-primary'); await p.waitForSelector(modal); await p.fill('#staff-pw', PW); await p.press('#staff-pw', 'Enter'); await p.waitForSelector('#an-out', { state: 'visible' })
  ck('signing in carries on with what was asked', /FIRST PATIENT/.test(await p.innerText('#out-a')) && await p.isVisible('#staff-out'))
  ck('a score the AI left out is not guessed', (await p.innerText('#out-quality')).replace(/\s+/g, ' ').includes('–/10'), await p.innerText('#out-quality')); doc = await p.evaluate('buildDoc()'); ck('the document is then marked AI-assisted', /DISCLAIMER: AI-assisted/.test(doc) && /First code/.test(doc))
  reply = () => json({ error: { message: 'busy' } }, 500); await soap(); await p.waitForSelector('#an-fail', { state: 'visible' }); doc = await p.evaluate('buildDoc()')
  ck('a later failure shows no made-up result, nor the last patient\'s', /busy/.test(await p.innerText('#an-fail')) && !/FIRST PATIENT|First code|Pneumonia/.test(doc) && !(await p.isVisible('#an-out')), doc)
  reply = () => json({ content: [{ type: 'text', text: 'not json at all' }] }); await soap(); await p.waitForFunction(`/could not be read/.test(document.getElementById('an-fail-why').textContent)`); ck('an unreadable answer is a failure too', !(await p.isVisible('#an-out')))
  await p.click('#staff-out'); await p.waitForSelector('#staff-out', { state: 'hidden' }); sent.length = 0
  const pics = n => Array.from({ length: n }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: Buffer.from('p' + i) }))
  let k = 0; reply = () => ++k === 2 ? json({ error: { message: 'busy' } }, 500) : json({ content: [{ type: 'text', text: 'page text' }] })
  await p.evaluate('go(2)'); await p.click('#p2 .tabbar .tab:has-text("Image")'); await p.setInputFiles('#img-in', pics(3)); p.evaluate('processInput()').catch(() => {}); await p.waitForSelector(modal); await p.waitForTimeout(300)
  ck('three pages waiting ask for the password once', await p.locator(modal).count() === 1); await p.fill('#staff-pw', PW); await p.press('#staff-pw', 'Enter'); await p.waitForSelector('#p3.active'); const raw = await p.inputValue('#raw')
  ck('a page that could not be read is marked, not dropped', (raw.match(/page text/g) || []).length === 2 && /Page \d --- COULD NOT BE READ/.test(raw), raw)
  reply = () => json({ error: { message: 'busy' } }, 500); await p.evaluate('go(2)'); await p.evaluate('processInput()'); ck('if none could be read it says so and stays', /not extracted/.test(await p.innerText('#img-status')) && await p.isVisible('#p2'))
  reply = null; await p.click('#p2 .tabbar .tab:has-text("Voice")'); await p.setInputFiles('#aud-in', { name: 'n.m4a', mimeType: 'audio/mp4', buffer: Buffer.from('sound') }); await p.evaluate('processInput()'); ck('a voice note is written out', await p.inputValue('#raw') === 'spoken words')
  await p.route('**/api/groq', r => r.fulfill({ status: 413, body: 'too large' })); await p.evaluate('go(2)'); await p.evaluate('processInput()'); ck('a file that is too large is said to be', /too large/.test(await p.innerText('#aud-status')))
  ck('the page fits a phone', await p.evaluate('document.documentElement.scrollWidth <= innerWidth'), await p.evaluate('document.documentElement.scrollWidth')); await p.context().close()
  if (SHOTS) { const q = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }); q.evaluate('go(4),runAnalysis()').catch(() => {}); await q.waitForSelector(modal); await q.waitForTimeout(300); await q.screenshot({ path: SHOTS + '/staff-computer.png' }); await q.click('#staff-cancel'); await q.waitForSelector('#an-fail', { state: 'visible' }); await q.screenshot({ path: SHOTS + '/did-not-run-computer.png' }); await q.context().close() }
  ck('no page errors', !errs.length, errs) }
} catch (e) { bad.push('STOPPED'); console.log('  STOPPED', e.stack) }
await browser?.close(); web.close()
console.log(`\n  ${pass} of ${pass + bad.length} access checks passed${bad.length ? '\n  FAILED: ' + bad.join('; ') : ''}`); process.exit(bad.length ? 1 : 0)
