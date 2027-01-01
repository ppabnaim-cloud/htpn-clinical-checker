/* The visitor counter's rules, checked end to end.
 *
 *   node docs/counter-check.mjs                 # needs redis-server and Playwright on this machine
 *   node docs/counter-check.mjs --shots <dir>   # also draws the pages, filled with TEST figures
 *
 * The real server functions run against a real, empty Redis behind a small stand-in for Upstash's
 * web address, and a real browser drives the real app. Nothing here reaches the live counter. */
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { answer, show } from './form-helper.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')
const ROOT = new URL('..', import.meta.url).pathname, ix = process.argv.indexOf('--shots'), SHOTS = ix > 0 ? process.argv[ix + 1] : ''
let pass = 0; const bad = []
const ck = (n, ok, d) => { ok ? pass++ : bad.push(n); console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${!ok && d !== undefined ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 300) : ''}`) }

/* ── Redis, and the web address in front of it ── */
const RP = 6397, rs = spawn('redis-server', ['--port', RP, '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--dir', tmpdir()], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 500))
const sock = connect(RP, '127.0.0.1'), waits = []; let buf = Buffer.alloc(0)
const parse = i => { const e = buf.indexOf('\r\n', i); if (e < 0) return; const l = buf.toString('utf8', i + 1, e), c = String.fromCharCode(buf[i]), n = +l
  if (c === '+') return [l, e + 2]; if (c === '-') return [new Error(l), e + 2]; if (c === ':') return [n, e + 2]
  if (c === '$') { if (n < 0) return [null, e + 2]; if (buf.length < e + n + 4) return; return [buf.toString('utf8', e + 2, e + 2 + n), e + n + 4] }
  let p = e + 2; const a = []; for (let k = 0; k < n; k++) { const r = parse(p); if (!r) return; a.push(r[0]); p = r[1] } return [a, p] }
sock.on('data', d => { buf = Buffer.concat([buf, d]); for (let r; buf.length && (r = parse(0));) { buf = buf.subarray(r[1]); waits.shift()(r[0]) } })
const R = (...c) => new Promise(ok => { waits.push(ok); sock.write(`*${c.length}\r\n` + c.map(x => `$${Buffer.byteLength(String(x))}\r\n${x}\r\n`).join('')) })
let commands = 0, dbDown = false
const read = async q => { const b = []; for await (const c of q) b.push(c); return Buffer.concat(b).toString() }
const db = createServer(async (q, s) => { const cmds = JSON.parse(await read(q)); if (dbDown || q.headers.authorization !== 'Bearer t') { s.statusCode = 500; return s.end('{}') }
  commands += cmds.length; const out = []; for (const c of cmds) { const r = await R(...c); out.push(r instanceof Error ? { error: r.message } : { result: r }) } s.end(JSON.stringify(out)) }).listen(6398, '127.0.0.1')

/* ── the site: pages from the repository, /api from the real functions ── */
const PW = 'a long test password'
Object.assign(process.env, { KV_REST_API_URL: 'http://127.0.0.1:6398', KV_REST_API_TOKEN: 't', STATS_PASSWORD: PW, VERCEL_ENV: 'production' })
const count = await import('../api/count.js'), stats = await import('../api/stats.js'), core = await import('../api/_counter.js')
const quiet = console.error; console.error = (...a) => /^counter:/.test(a[0]) || quiet(...a)
const realNow = Date.now; let shift = 0; Date.now = () => realNow() + shift
const TYPES = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' }
let apiDown = false; const posts = [], gets = []
const web = createServer(async (q, s) => { const u = new URL(q.url, 'http://x')
  if (u.pathname.startsWith('/api/')) { const t = await read(q); (q.method === 'POST' ? posts : gets).push([u.pathname, t]); if (apiDown) { s.statusCode = 500; return s.end('broken') }
    q.body = t ? (() => { try { return JSON.parse(t) } catch { return t } })() : undefined; s.status = n => { s.statusCode = n; return s }; s.json = o => { s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(o)); return s }
    return (u.pathname === '/api/count' ? count : stats).default(q, s) }
  try { const p = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname, f = await readFile(ROOT + decodeURIComponent(p)); s.setHeader('Content-Type', TYPES[p.split('.').pop()] || 'application/octet-stream'); s.end(f) } catch { s.statusCode = 404; s.end() } }).listen(8790, '127.0.0.1')
const B = 'http://127.0.0.1:8790', UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const H = o => R('HGETALL', o).then(a => { const r = {}; for (let i = 0; i < a.length; i += 2) r[a[i]] = +a[i + 1]; return r })
const day = () => core.dayOf(Date.now()), D = (d = day()) => H('wv1:d:' + d)
const wipe = async () => { await R('FLUSHALL'); count.forget() }
class Who { constructor(ua = UA) { this.ua = ua; this.jar = {} }
  async go(path, b, h = {}) { const r = await fetch(B + path, { method: b === undefined ? 'GET' : 'POST', body: b === undefined ? undefined : typeof b === 'string' ? b : JSON.stringify(b),
      headers: { 'Content-Type': 'application/json', 'User-Agent': this.ua, 'Sec-Fetch-Site': 'same-origin', Cookie: Object.entries(this.jar).map(x => x.join('=')).join('; '), ...h } })
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); this.jar[k] = v; this.set = c } return { code: r.status, h: r.headers, ...(await r.json().catch(() => ({}))) } }
  visit(x) { return this.go('/api/count', { e: 'visit', d: 'phone', ...x }) }
  step(a, n, x) { return this.go('/api/count', { e: 'step', a, s: 'dfu', n, ...x }) } }
const totals = async () => { count.forget(); await R('DEL', 'wv1:sum3:' + day()); return new Who().go('/api/count') }
const range = async (d = day()) => (await core.report(d, d, '', Date.now())).range
const id = core.newId
const stamp = p => p.evaluate(() => { const d = document.createElement('div'); d.textContent = 'TEST FIGURES, NOT REAL USE'; d.style.cssText = 'position:absolute;top:0;left:0;right:0;z-index:9999;background:#B45309;color:#fff;font:700 15px/2.2 sans-serif;text-align:center'; const c = document.getElementById('cntCard') || document.body; if (c !== document.body) c.style.position = 'relative'; c.prepend(d); c.style.paddingTop = '46px' })

let browser
try {
console.log('\n  Counting rules')
{ await wipe(); const z = await totals()
  ck('with no past figures everything starts from nought', z.ok && z.total.visits === 0 && core.USES.every(k => z.uses[k].times === 0) && z.since === null, z)
  const a = new Who(); await a.visit(); await a.visit(); await a.visit()
  ck('refreshing the page does not add a visit', (await D()).visits === 1, await D())
  const [vk] = await R('KEYS', 'wv1:v:*'), ttl = await R('TTL', vk)
  ck('and will not for 30 minutes', ttl > 1790 && ttl <= 1800, ttl)
  await R('DEL', vk); await a.visit()
  let t = await totals(); ck('after that the same browser is a second visit and still one visitor', t.total.visits === 2 && (await range()).unique === 1, t.total)
  { const d = await D(); ck('and it is a return, while the first was not', d.first === 1 && d.again === 1, d) }
  const b = new Who(); await b.visit({ d: 'computer' }); t = await totals()
  ck('another browser is another visitor', t.total.visits === 3 && (await range()).unique === 2, t.total)
  const d = await D(); ck('phone or computer, and first or return, each add up to the visits', d['dev.phone'] === 2 && d['dev.computer'] === 1 && d.first === 2 && d.again === 1, d)
  ck('visiting alone is not active use', (await range()).active === 0)
  const x = id(); await a.step(x, 1); await a.step(x, 1); await a.step(id(), 1); t = await totals()
  ck('a visitor who starts two assessments is one active user', (await range()).active === 1 && (await D()).started === 2, await D())
  { const use = (w, t) => w.go('/api/count', { e: 'use', t }); await use(a, 'find'); await use(a, 'find'); await use(b, 'find'); await use(a, 'heal_out'); let u = (await totals()).uses
    ck('a tab is counted once a visit for each browser', u.find.times === 2 && u.heal_out.times === 1 && u.grade.times === 0, u)
    ck('the public figures hold no number of users', !/user|unique|active|visitor/i.test(JSON.stringify(await totals())), await totals())
    await use(a, 'find_own'); await use(a, 'find_own'); await use(b, 'find_demo'); const o = await D(); ck('own and demo photos are told apart, for the private page only', o['use.find_own'] === 1 && o['use.find_demo'] === 1 && !/find_/.test(JSON.stringify(await totals())), o)
    await R('DEL', ...(await R('KEYS', 'wv1:x:*'))); await use(a, 'find'); u = (await totals()).uses; ck('the next visit adds to the total', u.find.times === 3, u)
    const keep = shift; shift += 40 * 86400e3; u = await totals(); shift = keep; ck('and the total carries on into the next month', u.uses.find.times === 3 && u.total.visits === 3, u) }
  await a.step(x, 3); await a.step(x, 4); await a.step(x, 2); let s = await D()
  ck('an assessment sits at the furthest step it reached, and never goes back', s.s4 === 1 && s.s1 === 1 && !s.s2 && !s.s3, s)
  await a.step(x, 5); await a.step(x, 5); s = await D()
  ck('finishing twice completes it once', s.completed === 1 && s.s5 === 1, s)
  await b.step(id(), 5, { s: 'pi' }); s = await D()
  ck('a completed assessment has always been started, on its own side', s.started === 3 && s['started.pi'] === 1 && s['completed.pi'] === 1 && s['completed.dfu'] === 1, s)
  ck('the steps add up to the assessments started', [1, 2, 3, 4, 5].reduce((n, k) => n + (s['s' + k] || 0), 0) === s.started, s) }

{ await wipe(); shift = 0; const now = realNow(), m = new Date(now + 8 * 3600e3); m.setUTCHours(23, 50, 0, 0); shift = +m - 8 * 3600e3 - now
  const a = new Who(), x = id(), d1 = day(); await a.visit(); await a.step(x, 3); shift += 20 * 60e3; const d2 = day()
  ck('the day changes at midnight in Malaysia', d1 !== d2 && core.dayOf(Date.parse('2026-12-31T15:59:00Z')) === '2026-12-31' && core.dayOf(Date.parse('2026-12-31T16:01:00Z')) === '2027-01-01', [d1, d2])
  await a.step(x, 5); const one = await D(d1), two = await D(d2)
  ck('finished after midnight, it is completed on the day it was started', one.completed === 1 && !two.completed, [one, two])
  const t = await totals(); ck('the new day starts from nought and the total stays', !two.visits && t.total.visits === 1, t); shift = 0 }

{ await wipe(); let n = 0; for (let i = 0; i < 40; i++) { const w = new Who(); await w.visit(); n++ } const t = await range()
  ck('forty browsers are counted as forty, within the estimate', Math.abs(t.unique - n) <= 1, t)
  await R('DEL', ...(await R('KEYS', 'wv1:rl:*'))); await R('SET', 'wv1:rl:' + Math.floor(Date.now() / 60e3), 300)
  const w = await new Who().visit(); ck('a flood stops being counted', w.result === 'busy' && (await D()).visits === 40, w) }

console.log('\n  Who and what is left out')
{ await wipe(); const S0 = async () => (await D()).visits || 0
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/130.0 Safari/537.36', 'curl/8.5.0', '']) await new Who(ua).visit()
  ck('robots are not counted', await S0() === 0)
  await new Who('Mozilla/5.0 (Linux; Android 13; CUBOT P80) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36').visit(); ck('a Cubot phone is a phone, not a robot', await S0() === 1)
  process.env.VERCEL_ENV = 'preview'; const p = await new Who().visit(); process.env.VERCEL_ENV = 'production'; ck('a test copy of the site is not counted', p.result === 'test site' && await S0() === 1, p)
  const o = await new Who().go('/api/count', { e: 'visit' }, { 'Sec-Fetch-Site': 'cross-site' }); ck('another website cannot add to the count', o.code === 403 && await S0() === 1, o)
  const junk = [{ e: 'visit2' }, { e: 'use', t: 'abx' }, { e: 'use' }, { e: 'step', a: 'Ali bin Abu', s: 'dfu', n: 1 }, { e: 'step', a: id(), s: 'eye', n: 1 }, { e: 'step', a: id(), s: 'dfu', n: 9 }, 'not json', [], null]
  ck('anything unexpected is refused', (await Promise.all(junk.map(j => new Who().go('/api/count', j)))).every(r => r.code === 400))
  const w = new Who(); await w.visit({ l: 'Kajang ward 5', d: 'Ali', name: 'Ali bin Abu', ic: '800101-14-5555' }); await w.step(id(), 5, { via: 'Wagner 3' })
  const dump = []; for (const k of await R('KEYS', '*')) { const t = await R('TYPE', k); dump.push(k, t === 'hash' ? JSON.stringify(await H(k)) : String(await R('GET', k))) }
  const all = dump.join('\n'); ck('nothing a browser adds to its message is stored', !/Ali|Kajang|8001|Wagner|iPhone|Mozilla|127\.0/.test(all), all)
  ck('nor is the browser\'s random number', !all.includes(w.jar.wvid) && /^[0-9a-f]{32}$/.test(w.jar.wvid))
  ck('that number is a private cookie, sent only to the counter', (await w.visit(), /HttpOnly/.test(w.set) && /SameSite=Strict/.test(w.set) && /Path=\/api\/count;/.test(w.set)), w.set) }

console.log('\n  The private page\'s door')
const owner = new Who()
{ await wipe(); await new Who().visit()
  ck('no figures without signing in', (await new Who().go('/api/stats')).code === 401 && !(await new Who().go('/api/stats')).days)
  ck('a wrong password is refused', (await owner.go('/api/stats', { password: '12345678' })).code === 401 && !owner.jar.wvs)
  ck('the right one opens it', (await owner.go('/api/stats', { password: PW })).ok && (await owner.go('/api/stats')).days.length === 1)
  const f = new Who(); f.jar.wvs = (Date.now() + 1e9) + '.' + 'a'.repeat(64); ck('a forged pass does not', (await f.go('/api/stats')).code === 401)
  shift = 13 * 3600e3; ck('and it closes after 12 hours', (await owner.go('/api/stats')).code === 401); shift = 0
  for (const p of ['', 'short', '12345678']) { process.env.STATS_PASSWORD = p; if ((await new Who().go('/api/stats', { password: p })).code !== 503) bad.push('weak password accepted: ' + p) } process.env.STATS_PASSWORD = PW
  const why = async p => { process.env.STATS_PASSWORD = p; const r = (await new Who().go('/api/stats')).why; process.env.STATS_PASSWORD = PW; return r }
  ck('and says which of the two it is', await why('') === 'password-missing' && await why('short') === 'password-short')
  ck('it stays shut if the password is missing or short', !bad.some(x => /weak/.test(x)))
  await R('SET', 'wv1:pf:' + Math.floor(Date.now() / 600e3), 20); ck('guessing is stopped after 20 tries', (await new Who().go('/api/stats', { password: PW })).code === 429)
  const before = (await D()).visits; await owner.go('/api/stats', { mine: true }); await owner.visit(); await owner.step(id(), 5)
  ck('the owner\'s device is not counted once marked', (await D()).visits === before && !(await D()).started && owner.jar.wvme === '1')
  await owner.go('/api/stats', { mine: false }); await owner.visit(); ck('and is again if unmarked', (await D()).visits === before + 1) }

console.log('\n  When it fails, and what it costs')
{ const u = process.env.KV_REST_API_URL; delete process.env.KV_REST_API_URL; count.forget(); const g = await new Who().go('/api/count'); ck('before a database is connected it says so', g.code === 200 && g.ok === false && g.why === 'setup' && g.total === undefined && /no-store/.test(g.h.get('cache-control')), g)
  process.env.UPSTASH_REDIS_REST_URL = u; process.env.UPSTASH_REDIS_REST_TOKEN = 't'; ck('either set of names from Vercel works', (await new Who().go('/api/count')).ok); delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN
  Object.assign(process.env, { WOUND_KV_REST_API_URL: u, WOUND_KV_REST_API_TOKEN: 't' }); count.forget(); ck('and so does a prefix put on them', (await new Who().go('/api/count')).ok); delete process.env.WOUND_KV_REST_API_URL; delete process.env.WOUND_KV_REST_API_TOKEN
  count.forget(); process.env.KV_REST_API_TOKEN = ''; const no = await new Who().go('/api/count'); process.env.REDIS_URL = 'redis://user:secret@host'; const odd = await new Who().go('/api/count'); delete process.env.REDIS_URL; process.env.KV_REST_API_TOKEN = 't'
  ck('it tells a database of the wrong kind apart, without showing any value', /without the two/.test(odd.found) && !/secret|host/.test(JSON.stringify([no, odd])), [no, odd]); process.env.KV_REST_API_URL = u }
{ dbDown = true; count.forget(); const g = await new Who().go('/api/count'), p = await new Who().visit(); dbDown = false
  ck('a broken database gives an error, never a nought', g.code === 503 && g.total === undefined && p.code === 503 && /no-store/.test(g.h.get('cache-control')), g)
  await wipe(); const w = new Who(), x = id(); let c = commands; await w.visit(); const v = commands - c; c = commands; for (const n of [1, 2, 3, 4, 5]) await w.step(x, n); const a = commands - c
  await totals(); count.forget(); c = commands; await new Who().go('/api/count'); const r = commands - c
  ck('reading the first page again costs one command', r === 1, r)
  console.log(`        a visit ${v} commands, a full assessment ${a}, a repeat reading ${r}`)
  ck('a visit and a full assessment stay under 80 commands', v + a < 80, [v, a]) }

/* ── the app itself ── */
console.log('\n  The app')
browser = await chromium.launch()
const errs = [], open = async (o = {}) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA, locale: 'ms-MY', ...o })
  if (!o.robot) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e).slice(0, 200))); if (!o.models) await p.route('**/*.bin', r => r.abort()); return p }
const enter = async (p, arm = 'dfu') => { await p.goto(`${B}/dfu/?arm=${arm}`, { waitUntil: 'domcontentloaded' }); await gate(p) }
const gate = async p => { if (await p.isVisible('#enter')) { await p.check('#ack1'); await p.check('#ack2'); await p.click('#enter') } await sent(p) }
const sent = async p => { await p.waitForTimeout(60); await p.evaluate('cntQueue.then(() => new Promise(r => setTimeout(r, 30))).then(() => cntQueue)') }
const pick = async (p, f, v) => { if (await p.evaluate(`DISEASE === 'pi'`)) await p.selectOption(`#askFind select[data-f="${f}"]`, v); else await answer(p, f, v); await sent(p) }
const press = async (p, a) => { await p.evaluate(`document.querySelector('#tab-grading [data-c="${a}"], #darkNote [data-c="${a}"]')?.click()`); await sent(p) }
const photo = async (p, sel, name) => { await p.setInputFiles(sel, { name, mimeType: 'image/jpeg', buffer: await readFile(ROOT + 'dfu/samples/large_ankle_ulcer.jpg') }); await p.waitForFunction(`currentName === '${name}' || currentName === 'camera capture'`); await sent(p) }
{ await wipe(); const p = await open(); await enter(p); let d = await D()
  ck('opening the app is one visit, with the device and without the language', d.visits === 1 && d['dev.phone'] === 1 && d.first === 1 && !Object.keys(d).some(k => /lang/.test(k)) && !/"l"/.test(posts.filter(x => /visit/.test(x[1])).at(-1)[1]), d)
  await p.reload({ waitUntil: 'domcontentloaded' }); await gate(p); ck('and a reload is not another', (await D()).visits === 1)
  await totals(); await p.evaluate('cntLoad()'); await p.click('#tabHome'); const t = await p.innerText('#cntCard')
  ck('the first page shows running totals only, not today or this month', !/today|this month/i.test(t), t)
  ck('Home shows the seven totals, the line on privacy and the time, and no number of users', /1\s*Visits to the app/.test(t) && ['Findings used', 'Grading used', 'Referral used', 'Referral downloads', 'Healing used', 'Healing downloads'].every(x => new RegExp('0\\s*' + x).test(t)) && await p.locator('#cntGrid > div').count() === 7 && /No names, photos or findings/.test(t) && /Last update \d/.test(t) && !/user|visitor|Antibiotic|Active|Completed/i.test(t), t)
  ck('nothing runs off a phone', await p.evaluate('document.documentElement.scrollWidth <= innerWidth'))
  /* The tabs, each once in a visit. */
  const use = async () => { const d = await D(); return core.USES.map(k => d['use.' + k] || 0).join() }
  for (const t of ['Findings', 'Grading', 'Abx', 'Referral', 'Healing']) { await p.click('#tab' + t); await sent(p) } ck('looking at an empty tab is not use', await use() === '0,0,0,0,0,0', await use())
  /* Demonstration pictures. */
  await p.click('#tabFindings'); await p.click('[data-name="Sample B"]'); await p.waitForFunction(`currentName === 'Sample B'`); await p.click('#tabGrading'); await pick(p, 'gangrene', 'local'); await p.evaluate(`document.getElementById('refCopy').click()`); await sent(p)
  ck('a demonstration picture is never an assessment', !(await D()).started, await D())
  ck('but reading one, answering and copying the note are use of those tabs', await use() === '1,1,0,1,0,0', await use()); { const d = await D(); ck('and it is marked as a demo', d['use.find_demo'] === 1 && !d['use.find_own'], d) }
  await p.click('#tabAbx'); await p.click('#abxAsk [data-q]'); await p.click('#tabReferral'); await sent(p); await p.click('#tabFindings'); await p.click('#tabReferral'); await sent(p); ck('opening the note is use of Referral, once, and Antibiotic adds nothing', await use() === '1,1,1,1,0,0', await use())
  await p.click('#tabHealing'); ck('no PDF button before there is a result', !(await p.isVisible('#healPrint')))
  const sheet = await p.evaluate(() => { const s = (d, a) => ({ image: '', photo_date: d, captured: d, found: true, px_per_cm: 40, area_source: 'model', size_px: 900, diam_px: 40, area_cm2: a, diam_cm: 4, area_state: 'measured', tissue: { gran: .5, slough: .4, necro: .1 }, arm: 'dfu' })
    saveHealSlots({ a: s('2026-12-01', 10), b: s('2026-12-29', 4) }); renderHealing(); window.print = () => { window.said = document.getElementById('refSheet').textContent }; const on = document.getElementById('healPrint').offsetWidth > 0; document.getElementById('healPrint').click(); dispatchEvent(new Event('afterprint')); return [on, window.said] }); await sent(p)
  ck('the healing result prints in words, with the name left blank', sheet[0] && /RESULT: 60 % smaller over 28 days/.test(sheet[1]) && /1 December 2026: 10\.00 cm2/.test(sheet[1]) && /Patient: _{10}/.test(sheet[1]) && /does not replace examination/.test(sheet[1]) && !/<|undefined|NaN/.test(sheet[1]), sheet)
  ck('and is counted as saved', await use() === '1,1,1,1,0,1', await use()); await p.evaluate(`captureHealSlot('a')`); await sent(p); console.log('        printed result:\n' + sheet[1].replace(/^/gm, '          | '))
  await p.evaluate(`saveHealSlots({}); renderHealing()`)
  await p.evaluate(`document.getElementById('refNew').click(); caseFinish()`); await p.click('#tabGrading')
  /* Questions only, then a reload, then finish. */
  await press(p, 'nophoto'); await pick(p, 'site', 'Left|Heel'); ck('saying which foot is not an answer yet', !(await D()).started); await pick(p, 'abscess', 'no'); d = await D(); ck('answering a Grading question starts one', d.started === 1 && d.s3 === 1, d)
  await pick(p, 'gangrene', 'local'); ck('a grade reached is the next step', (await D()).s4 === 1, await D())
  await p.reload({ waitUntil: 'domcontentloaded' }); await gate(p); await p.click('#tabGrading'); await p.evaluate(`document.querySelector('#casePanel [data-c="open"]').click()`); await pick(p, 'ptb', 'neg'); d = await D()
  ck('a case reopened after a reload is the same assessment', d.started === 1 && d.s4 === 1, d)
  await press(p, 'finishask'); await press(p, 'finish'); d = await D(); ck('finishing the case completes it', d.completed === 1 && d.started === 1, d)
  ck('and leaves nothing of it on the device', await p.evaluate(`localStorage.getItem('wv_count_open_v1')`) === null)
  await press(p, 'nophoto'); await pick(p, 'abscess', 'no'); await press(p, 'finishask'); await press(p, 'finish'); d = await D()
  ck('finishing without a grade is a start and not a completion', d.started === 2 && d.completed === 1 && d.s3 === 1, d)
  /* Photographs. */
  await p.click('#tabFindings'); await photo(p, '#fileInput', 'one.jpg'); d = await D(); ck('opening a photo of one\'s own starts one', d.started === 3 && d.s1 === 1, d); ck('and is marked as their own', d['use.find_own'] === 1, d)
  await p.click('#tabGrading'); await pick(p, 'gangrene', 'local'); await p.evaluate('retake = true'); await photo(p, '#caseFile', 'two.jpg'); d = await D(); ck('a photo taken again for the same case does not', d.started === 3 && d.s4 === 1, d)
  await photo(p, '#fileInput', 'three.jpg'); ck('a new photo waits while the app asks whose it is', (await D()).started === 3 && await p.evaluate('referStale'))
  await p.evaluate(`document.getElementById('refSame').click()`); await sent(p); ck('the same patient is the same assessment', (await D()).started === 3, await D())
  await photo(p, '#fileInput', 'four.jpg'); await p.evaluate(`document.getElementById('refNew').click()`); await sent(p); d = await D(); ck('a new patient is a new one', d.started === 4 && d.s1 === 1 && d.s4 === 1, d)
  await pick(p, 'gangrene', 'local'); await p.evaluate(`window.print = () => {}; document.getElementById('refCopy').click(); document.getElementById('refPrint').click()`); await sent(p); d = await D()
  ck('copying and printing the note completes it, once', d.completed === 2, d)
  await p.evaluate(`cntStudy({ name: 'ward1.jpg', wtype: 'pi' }); cntStudy({ name: 'Sample B', wtype: 'dfu' })`); await sent(p); d = await D(); ck('a study team save completes one, but not of a demonstration picture', d.completed === 3 && d['completed.pi'] === 1, d)
  ck('all of it was one visitor', (await range()).unique === 1 && (await range()).active === 1, await range())
  ck('the foot side keeps no second tally on the device, and has no panel for one', await p.evaluate(`!Object.keys(loadUse().ev || {}).length && getComputedStyle(document.getElementById('useCard')).display === 'none' && getComputedStyle(document.getElementById('sheetUsage').parentElement).display === 'none'`), await p.evaluate('loadUse()'))
  const said = posts.filter(x => x[0] === '/api/count').map(x => x[1]).join('\n'); ck('no photo, file name, answer or case code was ever sent', !/jpg|local|gangrene|image|base64|code/.test(said) && posts.every(x => x[1].length < 200))
  await p.context().close() }
{ const s0 = await D(), p = await open(), e0 = errs.length; await enter(p, 'pi'); await photo(p, '#fileInput', 'pi.jpg'); await p.evaluate(`openTab('grading')`); await pick(p, 'obscured', 'yes'); const s = await D()
  ck('the pressure injury side starts without an error, and counts there', errs.length === e0 && (s['started.pi'] || 0) === (s0['started.pi'] || 0) + 1 && s.s4 === (s0.s4 || 0) + 1, [errs.slice(e0), s]); await p.context().close() }
{ const n = (await D()).visits, p = await open({ robot: true }); await enter(p); ck('a browser driven by a program does not count itself', (await D()).visits === n); await p.context().close() }
{ const p = await open({ models: true }), s1 = (await D()).s2 || 0; await enter(p); await p.waitForFunction(`!/Preparing/.test(document.getElementById('modelPill').textContent)`, null, { timeout: 120000 })
  await p.click('#tabFindings'); await photo(p, '#fileInput', 'read.jpg'); await p.waitForFunction('lastPred', null, { timeout: 90000 }); await p.waitForTimeout(3000); await sent(p); ck('findings shown is the step after the photo', (await D()).s2 === s1 + 1, await D())
  const h0 = (await D())['use.heal'] || 0, f0 = (await D())['use.find']; await p.click('#tabHealing'); await p.setInputFiles('[data-heal-input="a"]', { name: 'heal.jpg', mimeType: 'image/jpeg', buffer: await readFile(ROOT + 'dfu/samples/heal_dfu_day0.jpg') }); await p.waitForFunction('loadHealSlots().a', null, { timeout: 60000 }); await sent(p); const u = await D()
  ck('a photo added on Healing is use of Healing, and not of Findings', u['use.heal'] === h0 + 1 && u['use.find'] === f0, u); await p.context().close() }
{ const u = process.env.KV_REST_API_URL; delete process.env.KV_REST_API_URL; count.forget(); const p = await open(); await enter(p); await p.evaluate('cntLoad()'); await p.click('#tabHome'); ck('until then the first page shows no counter', !(await p.isVisible('#cntCard'))); process.env.KV_REST_API_URL = u; await p.context().close() }
{ apiDown = true; const p = await open(), e0 = errs.length; await enter(p); await p.evaluate('cntLoad()'); await p.click('#tabHome'); const t = await p.innerText('#cntCard')
  ck('with the counter broken the first page says "not available", not nought', (t.match(/not available/g) || []).length === 7 && !/\b0\b/.test(t), t)
  await p.click('#tabGrading'); await press(p, 'nophoto'); await pick(p, 'gangrene', 'local'); ck('and the app still works', /Wagner 4/.test((await show(p), await p.innerText('#gradeOut'))) && errs.length === e0)
  apiDown = false; await p.evaluate('cntLoad()'); await p.click('#tabHome'); ck('it recovers by itself', !/not available/.test(await p.innerText('#cntCard')))
  let g = gets.length; await p.evaluate('cntLast = 0; cntTick(); cntTick()'); await p.waitForTimeout(150); const one = gets.length - g
  await p.click('#tabFindings'); await p.waitForTimeout(100); g = gets.length; await p.evaluate('cntLast = 0; cntTick()'); await p.waitForTimeout(100); ck('it is read once a minute, and only while Home is on screen', one === 1 && gets.length === g, [one, gets.length - g]); await p.context().close() }

console.log('\n  The private page')
{ await wipe(); const today = day(), rows = 45; let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n
  for (let i = rows - 1; i >= 0; i--) { const d = core.addDays(today, -i), v = 4 + rnd(14), st = rnd(Math.ceil(v / 2) + 1), co = rnd(st + 1), ph = rnd(v + 1), ms = rnd(v - 1), nw = i < 20, K = 'wv1:d:' + d, left = st - co, q = [rnd(left + 1)]; q.push(left - q[0])
    await R('HSET', K, 'visits', v, 'dev.phone', ph, 'dev.computer', v - ph, ...(nw ? ['first', v - ms, 'again', ms, 'use.find_own', Math.floor(v * .3), 'use.find_demo', Math.floor(v * .5)] : []), 'started', st, 'started.dfu', st, 'completed', co, 'completed.dfu', co, 's5', co, 's1', q[0], 's3', q[1])
    const US = core.USES.map((k, n) => ['use.' + k, Math.floor(v * [.7, .6, .4, .2, .3, .1][n])]); await R('HSET', K, ...US.flat())
    for (let k = 0; k < v; k++) { const h = 'b' + rnd(120); await R('PFADD', 'wv1:u:' + d, h); if (k < st) await R('PFADD', 'wv1:a:' + d, h) }
    for (const [f, x] of [['visits', v], ...US]) await R('HINCRBY', 'wv1:t', f, x) }
  await R('SET', 'wv1:since', core.addDays(today, 1 - rows)); await R('SET', 'wv1:since.use', core.addDays(today, 2 - rows)); await R('SET', 'wv1:since.split', core.addDays(today, -19)); await totals(); count.forget()
  const p = await open({ viewport: { width: 1280, height: 900 } }); await p.goto(B + '/dfu/stats/'); await p.waitForSelector('#login:not(.hidden)')
  ck('it shows only a sign-in box to anyone else', !(await p.isVisible('#page')))
  await p.fill('#pw', 'wrong password!'); await p.click('#form button'); await p.waitForSelector('#err:not(.hidden)'); ck('and says when the password is wrong', /not right/.test(await p.innerText('#err')))
  await p.fill('#pw', PW); await p.click('#form button'); await p.waitForSelector('#page:not(.hidden)')
  const tile = async () => (await p.innerText('#tiles')).replace(/\n/g, ' '), S = async (n, k) => { let t = 0; for (let i = 0; i < n; i++) t += (await D(core.addDays(today, -i)))[k] || 0; return t }
  ck('30 days add up to what is stored', (await tile()).startsWith(String(await S(30, 'visits')) + ' Visits') && (await p.innerText('#stopSay')).startsWith(`${await S(30, 'completed')} of ${await S(30, 'started')} assessments`), [await tile(), await p.innerText('#stopSay')])
  ck('the seven totals, in the words Home uses and no others', await p.evaluate(`[...document.querySelectorAll('#tiles span')].map(x => x.textContent).join()`) === 'Visits to the app,Findings used,Grading used,Referral used,Referral downloads,Healing used,Healing downloads')
  { const t = await p.innerText('#page'); ck('what changes no decision is gone', !/language|active user|unique visitor|how they were/i.test(t), t.slice(0, 300)) }
  ck('what began later says from when', /Counted since/.test(await p.innerText('#backSay')) && new RegExp('Return visit\\s*' + await S(30, 'again')).test(await p.innerText('#back')), await p.innerText('#back'))
  await p.click('[data-q="7"]'); await p.waitForFunction('D.days.length === 7'); ck('so do 7 days', (await tile()).startsWith(String(await S(7, 'visits')) + ' Visits'), await tile())
  await p.evaluate(([a, b]) => { document.getElementById('from').value = a; document.getElementById('to').value = b; document.getElementById('to').onchange() }, [core.addDays(today, -9), core.addDays(today, -5)]); await p.waitForFunction('D.days.length === 5'); ck('and chosen dates', /Return visit/.test(await p.innerText('#back')) && (await tile()).startsWith(String(await S(10, 'visits') - await S(5, 'visits')) + ' Visits'), await tile())
  await p.click('[data-q="all"]'); await p.waitForFunction(`D.days.length === ${rows}`); await p.click('[data-by="month"]'); ck('the monthly chart has a bar for each month', await p.evaluate(`document.querySelectorAll('#chart path').length === monthRows().length && /by month/.test(document.getElementById('ctitle').textContent)`))
  ck('all dates give the same totals as Home', await tile() === await p.evaluate(`fetch('/api/count').then(r => r.json()).then(d => [[d.total.visits, 'Visits to the app'], ...[['find', 'Findings used'], ['grade', 'Grading used'], ['refer', 'Referral used'], ['refer_out', 'Referral downloads'], ['heal', 'Healing used'], ['heal_out', 'Healing downloads']].map(([k, n]) => [d.uses[k].times, n])].map(x => x[0].toLocaleString('en-GB') + ' ' + x[1]).join(' '))`), await tile())
  await p.selectOption('#metric', 'use.heal'); ck('each of them can be charted', /Healing used by month/.test(await p.innerText('#ctitle')) && await p.evaluate(`document.querySelectorAll('#chart path').length > 0`)); await p.selectOption('#metric', 'visits')
  { await p.click('#ttitle'); ck('the table opens, with the same columns', /Healing downloads/.test(await p.innerText('#table')) && /Assessments completed/.test(await p.innerText('#table'))); await p.click('#ttitle') }
  ck('own or demo, device and steps are shown', /Own photo/.test(await p.innerText('#own')) && /Phone or tablet/.test(await p.innerText('#dev')) && /Started Grading, no grade reached/.test(await p.innerText('#stops')))
  await p.click('[data-by="day"]'); const was = await tile(), g = gets.length; await p.evaluate('last = 0; tick()'); await p.waitForTimeout(400); ck('the minute\'s refresh reads three days and changes nothing else', /rows=/.test(await p.evaluate(`performance.getEntriesByType('resource').at(-1).name`)) && gets.length === g + 1 && await tile() === was && await p.evaluate(`D.days.length === ${rows}`))
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#xlsx')]); const path = (SHOTS || tmpdir()) + '/counter-check.xlsx'; await dl.saveAs(path); const z = await readFile(path); ck('the Excel file is made', /^wound-vision-use-.*\.xlsx$/.test(dl.suggestedFilename()) && z.readUInt32LE(0) === 0x04034b50 && z.includes('xl/worksheets/sheet5.xml'))
  if (SHOTS) { await stamp(p); await p.click('[data-q="30"]'); await p.waitForFunction('D.days.length === 30'); await p.screenshot({ path: SHOTS + '/private-computer.png', fullPage: true }) }
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); ck('it fits a phone', await p.evaluate('document.documentElement.scrollWidth <= innerWidth')); if (SHOTS) await p.screenshot({ path: SHOTS + '/private-phone.png', fullPage: true })
  await p.click('#mine'); await p.waitForFunction('D.mine'); const v = (await D()).visits; const q = await p.context().newPage(); await q.goto(B + '/dfu/?arm=dfu'); await sent(q); ck('marking "my device" stops the app on it from counting', (await D()).visits === v)
  if (SHOTS) for (const [n, w, h] of [['phone', 390, 844], ['computer', 1280, 900]]) { const c = await open({ viewport: { width: w, height: h }, robot: true, deviceScaleFactor: 2 }); await enter(c); await c.click('#tabHome'); await c.waitForFunction(`/Last update/.test(document.getElementById('cntAt').textContent)`); await stamp(c); await c.locator('#cntCard').scrollIntoViewIfNeeded(); await c.waitForTimeout(300); await c.screenshot({ path: `${SHOTS}/home-${n}.png` }); await c.locator('#cntCard').screenshot({ path: `${SHOTS}/card-${n}.png` }); await c.context().close() }
  /* The same page inside the app. */
  { const c = await open({ robot: true }), e0 = errs.length; await enter(c); const g0 = gets.filter(x => x[0] === '/api/stats').length, n = () => gets.filter(x => x[0] === '/api/stats').length
    await c.waitForTimeout(150); ck('the Usage tab asks for nothing until it is opened', g0 === n() && !(await c.$('#usageBox iframe')))
    await c.click('#tabUsage'); const f = await (await c.waitForSelector('#usageBox iframe')).contentFrame(); await f.waitForSelector('#login:not(.hidden)')
    ck('it opens without the study passcode, and shows only its own sign-in box', !(await c.isVisible('#passGate')) && !(await f.isVisible('#page')) && !/\d{2,}/.test(await f.innerText('#tiles')))
    await f.fill('#pw', '12345678'); await f.press('#pw', 'Enter'); await f.waitForSelector('#err:not(.hidden)'); ck('the study passcode does not open it', /not right/.test(await f.innerText('#err')) && !(await f.isVisible('#page')))
    await f.fill('#pw', PW); await f.press('#pw', 'Enter'); await f.waitForSelector('#page:not(.hidden)'); await c.waitForTimeout(300)
    ck('the real one shows the figures, in full and without a second scroll bar', /Visits/.test(await f.innerText('#tiles')) && await f.evaluate('document.documentElement.scrollHeight <= innerHeight + 1 && innerHeight > 1500'), await f.evaluate('[document.documentElement.scrollHeight, innerHeight]'))
    ck('it fits a phone inside the app too', await c.evaluate('document.documentElement.scrollWidth <= innerWidth') && await f.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    const [x] = await Promise.all([c.waitForEvent('download'), f.click('#xlsx')]); ck('Excel downloads from inside the app', /\.xlsx$/.test(x.suggestedFilename()))
    if (SHOTS) { await stamp(f); await c.waitForTimeout(200); await c.evaluate('scrollTo(0, 0)'); await c.screenshot({ path: SHOTS + '/usage-phone.png' }) }
    let a = n(); await f.evaluate('last = 0; tick()'); await c.waitForTimeout(250); const on = n() - a; await c.click('#tabFindings'); a = n(); await f.evaluate('last = 0; tick()'); await c.waitForTimeout(250); ck('it refreshes only while its tab is showing', on === 1 && n() === a, [on, n() - a])
    await c.click('#tabUsage'); ck('coming back keeps it signed in', await f.isVisible('#page'))
    ck('the app opens elsewhere next time', await c.reload({ waitUntil: 'domcontentloaded' }).then(() => gate(c)).then(() => c.isVisible('#tab-usage')) === false)
    await c.route('**/dfu/stats/', r => r.abort()); await c.click('#tabUsage'); await c.waitForSelector('#usageSay:not(.hidden)', { timeout: 5000 }).catch(() => {}); ck('without internet it says "Not available"', /Not available/.test(await c.innerText('#tab-usage')))
    await c.unroute('**/dfu/stats/'); await c.click('#tabUsage'); await c.waitForTimeout(500); ck('and works again when tapped later', !(await c.isVisible('#usageSay')) && await c.isVisible('#usageBox iframe'))
    ck('none of this raises an error', errs.length === e0, errs.slice(e0)); await c.context().close()
    const q = await open({ robot: true }); await enter(q, 'pi'); ck('the pressure injury side is as it was', !(await q.$('#tabUsage')) && !(await q.$('#tab-usage'))); await q.context().close()
    if (SHOTS) { const w = await open({ viewport: { width: 1280, height: 900 }, robot: true, deviceScaleFactor: 2 }); await enter(w); await w.click('#tabUsage'); const g = await (await w.waitForSelector('#usageBox iframe')).contentFrame(); await g.waitForSelector('#login:not(.hidden)'); await w.screenshot({ path: SHOTS + '/usage-signin.png' }); await g.fill('#pw', PW); await g.press('#pw', 'Enter'); await g.waitForSelector('#page:not(.hidden)'); await stamp(g); await w.waitForTimeout(400); await w.screenshot({ path: SHOTS + '/usage-computer.png' }); await w.context().close() } }
  dbDown = true; await p.evaluate('load(true)'); await p.waitForSelector('#err:not(.hidden)'); ck('with the database down it says "Not available" and shows no figures', /Not available/.test(await p.innerText('#err')) && !(await p.isVisible('#page'))); dbDown = false }
ck('no page raised an error', errs.length === 0, errs)
} catch (e) { bad.push('the check itself stopped'); console.log('  STOPPED ', e.stack.split('\n').slice(0, 4).join('\n')) }
finally { await browser?.close(); web.close(); db.close(); sock.destroy(); rs.kill() }
console.log(`\n  ${pass} of ${pass + bad.length} counter checks passed${bad.length ? '\n  FAILED: ' + bad.join('; ') : ''}\n`)
process.exit(bad.length ? 1 : 0)
