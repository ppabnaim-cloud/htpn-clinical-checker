/* The visitor counter: every counting rule lives here. docs/visitor-counter.md says what each
 * figure means; docs/counter-check.mjs tests the rules against a real Redis.
 *
 * Only totals are kept. Distinct browsers are counted with a HyperLogLog, which can say about
 * how many different browsers there were and cannot say which, so the database holds no list
 * of them. No name, photograph, finding, IP address or location is read into any key.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const P = 'wv1:'
export const VISIT_WINDOW = 30 * 60          // seconds: one visit per browser
const ASSESS_KEEP = 2 * 86400                // an open assessment is forgotten after two days
const PER_MINUTE = 300                       // a flood stops being counted before it eats the free allowance
export const DONE = 5                        // the last step
export const STEPS = [1, 2, 3, 4, 5]
/* What can be used: a photo read on Findings, a Grading question answered, the referral note opened, a photo added
   on Healing, and each of the two results copied, printed or saved. Not the Antibiotic tab: it follows from Grading. */
export const USES = ['find', 'grade', 'refer', 'refer_out', 'heal', 'heal_out']
export const LANGS = ['en', 'ms', 'zh', 'ta', 'other']
const VIAS = ['note', 'finish', 'study']
const HEX32 = /^[0-9a-f]{32}$/

/* Malaysian days: a UTC day would put everything before 8 a.m. under yesterday. */
export const dayOf = t => new Date(t + 8 * 3600e3).toISOString().slice(0, 10)
export const isDay = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d
export const addDays = (d, n) => new Date(Date.parse(d) + n * 86400e3).toISOString().slice(0, 10)
export function daysBetween(a, b) { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out }

/* ── storage: Upstash over HTTPS, so there is nothing to install ── */
const env = (...names) => { for (const n of names) if (process.env[n]) return process.env[n]; return '' }
/* Vercel lets whoever connects the database put a prefix on these names, so the endings are looked for. */
function store() {
  for (const [u, t] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']])
    for (const n of Object.keys(process.env).filter(n => n.endsWith(u)).sort((a, b) => a.length - b.length)) {
      const url = process.env[n], token = process.env[n.slice(0, -u.length) + t]
      if (/^https?:/.test(url) && token) return { url, token }
    }
  /* What is wrong, never a name or a value: no settings at all, or a database of another kind. */
  const other = Object.keys(process.env).some(n => /(REDIS_URL|KV_URL|KV_REST_API_|UPSTASH_REDIS_REST_)/.test(n))
  throw Object.assign(new Error('no database connected'), { why: 'setup', found: other ? 'a database without the two Upstash web settings' : 'no database settings' })
}
export async function redis(cmds) {
  const { url, token } = store()
  const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', body: JSON.stringify(cmds.map(c => c.map(String))),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000) })
  const j = await r.json().catch(() => null)
  if (!r.ok || !Array.isArray(j)) throw new Error('database answered ' + r.status)
  const bad = j.find(x => x.error); if (bad) throw new Error('database: ' + bad.error)
  return j.map(x => x.result)
}

/* ── who is left out ── */
/* Cubot is a make of phone. Links opened inside a chat app are people, so chat apps are not listed. */
const ROBOT = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|uptime|curl|wget|python|node|axios|scrapy|phantom|selenium|playwright|puppeteer|facebookexternalhit/i
export const isRobot = ua => !ua || ua.length < 20 || ROBOT.test(ua)

/* ── what a browser may send. Anything else is refused, so nothing unexpected can be stored. ── */
export function readEvent(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null
  if (b.e === 'visit') return { e: 'visit', dev: b.d === 'phone' ? 'phone' : 'computer', lang: LANGS.includes(b.l) ? b.l : 'other' }
  if (b.e === 'step' && HEX32.test(b.a) && ['dfu', 'pi'].includes(b.s) && STEPS.includes(b.n))
    return { e: 'step', a: b.a, s: b.s, n: b.n, via: b.n === DONE && VIAS.includes(b.via) ? b.via : '' }
  if (b.e === 'use' && USES.includes(b.t)) return { e: 'use', t: b.t }
  return null
}

/* ── counting ── */
const minute = now => P + 'rl:' + Math.floor(now / 60e3)
export async function record(ev, who, now = Date.now()) {
  const day = dayOf(now), rl = minute(now), guard = [['INCR', rl], ['EXPIRE', rl, 120]]
  const h = createHash('sha256').update('wv-count:' + who).digest('hex').slice(0, 24)
  const seen = [['PFADD', P + 'u:' + day, h], ['PFADD', P + 'u:all', h], ['SET', P + 'since', day, 'NX']]
  if (ev.e === 'visit') {
    const [n, , first] = await redis([...guard, ['SET', P + 'v:' + h, 1, 'NX', 'EX', VISIT_WINDOW]])
    if (n > PER_MINUTE) return 'busy'
    if (first !== 'OK') return 'same visit'
    const d = P + 'd:' + day
    await redis([['HINCRBY', d, 'visits', 1], ['HINCRBY', d, 'dev.' + ev.dev, 1], ['HINCRBY', d, 'lang.' + ev.lang, 1],
      ['HINCRBY', P + 'm:' + day.slice(0, 7), 'visits', 1], ['HINCRBY', P + 't', 'visits', 1], ...seen, ['DEL', P + 'sum2:' + day]])
    return 'counted'
  }
  /* Each is counted like a visit: once per browser in 30 minutes. */
  if (ev.e === 'use') {
    const f = 'use.' + ev.t, [n, , first] = await redis([...guard, ['SET', P + 'x:' + ev.t + ':' + h, 1, 'NX', 'EX', VISIT_WINDOW]])
    if (n > PER_MINUTE) return 'busy'
    if (first !== 'OK') return 'same visit'
    await redis([['HINCRBY', P + 'd:' + day, f, 1], ['HINCRBY', P + 't', f, 1], ['PFADD', P + 'ux:' + ev.t, h], ['SET', P + 'since.use', day, 'NX'], ...seen, ['DEL', P + 'sum2:' + day]])
    return 'counted'
  }
  /* An assessment belongs to the day and the side it was started on, whenever it is finished.
     Completed can then never exceed started, for any day or any side. */
  const k = P + 'as:' + ev.a
  const [n, , made, home, was0] = await redis([...guard, ['HSETNX', k, 'home', day + '|' + ev.s], ['HGET', k, 'home'], ['HGET', k, 'n'], ['EXPIRE', k, ASSESS_KEEP]])
  if (n > PER_MINUTE) return 'busy'
  const was = +(was0 || 0), [d0, side] = home.split('|')
  if (ev.n <= was) return 'same step'
  const d = P + 'd:' + d0, m = P + 'm:' + d0.slice(0, 7), t = P + 't', c = [['HSET', k, 'n', ev.n]]
  if (made || !was) c.push(['HINCRBY', d, 'started', 1], ['HINCRBY', d, 'started.' + side, 1], ['HINCRBY', m, 'started', 1], ['HINCRBY', t, 'started', 1],
    ['PFADD', P + 'a:' + day, h], ['PFADD', P + 'a:all', h], ...seen)
  else c.push(['HINCRBY', d, 's' + was, -1])
  c.push(['HINCRBY', d, 's' + ev.n, 1])
  if (ev.n === DONE) c.push(['HINCRBY', d, 'completed', 1], ['HINCRBY', d, 'completed.' + side, 1], ['HINCRBY', d, 'via.' + (ev.via || 'finish'), 1],
    ['HINCRBY', m, 'completed', 1], ['HINCRBY', t, 'completed', 1])
  if (made || !was || ev.n === DONE) c.push(['DEL', P + 'sum2:' + day])     // a step between changes nothing on the first page
  await redis(c)
  return 'counted'
}

/* ── the figures on the first page. One command a minute when nothing has changed. ── */
export async function summary(now = Date.now()) {
  const day = dayOf(now), mon = day.slice(0, 7), key = P + 'sum2:' + day
  const [kept] = await redis([['GET', key]])
  if (kept) return JSON.parse(kept)
  const F = ['visits', 'started', 'completed'], mdays = daysBetween(mon + '-01', day)
  const [t, m, d, ua, um, ud, aa, am, ad, since, sinceUse, uses, ...by] = await redis([['HMGET', P + 't', ...F], ['HMGET', P + 'm:' + mon, ...F], ['HMGET', P + 'd:' + day, ...F],
    ['PFCOUNT', P + 'u:all'], ['PFCOUNT', ...mdays.map(x => P + 'u:' + x)], ['PFCOUNT', P + 'u:' + day],
    ['PFCOUNT', P + 'a:all'], ['PFCOUNT', ...mdays.map(x => P + 'a:' + x)], ['PFCOUNT', P + 'a:' + day], ['GET', P + 'since'],
    ['GET', P + 'since.use'], ['HMGET', P + 't', ...USES.map(x => 'use.' + x)], ...USES.map(x => ['PFCOUNT', P + 'ux:' + x])])
  const one = (h, u, a) => ({ visits: +(h[0] || 0), unique: +u, active: +a, started: +(h[1] || 0), completed: +(h[2] || 0) })
  const out = { since: since || null, sinceUse: sinceUse || null, uses: Object.fromEntries(USES.map((x, i) => [x, { times: +(uses[i] || 0), users: +by[i] }])), total: one(t, ua, aa), month: one(m, um, am), today: one(d, ud, ad) }
  await redis([['SET', key, JSON.stringify(out), 'EX', 600]])
  return out
}

/* ── the private page ── */
export const MAX_DAYS = 366
export async function report(from, to, rowsFrom, now = Date.now()) {
  const today = dayOf(now), [since] = await redis([['GET', P + 'since']])
  if (!since) return { since: null, today, from: today, to: today, days: [], months: [], range: { unique: 0, active: 0 } }
  to = isDay(to) && to < today ? to : today; if (to < since) to = since
  from = isDay(from) && from > since ? from : since; if (from > to) from = to
  if (daysBetween(from, to).length > MAX_DAYS) from = addDays(to, 1 - MAX_DAYS)
  const all = daysBetween(from, to), rows = isDay(rowsFrom) ? all.filter(d => d >= rowsFrom) : all
  const months = [...new Set(all.map(d => d.slice(0, 7)))], pf = (k, ds) => ['PFCOUNT', ...ds.map(d => P + k + ':' + d)]
  const r = await redis([...rows.flatMap(d => [['HGETALL', P + 'd:' + d], pf('u', [d]), pf('a', [d])]),
    ...months.flatMap(m => { const ds = all.filter(d => d.startsWith(m)); return [pf('u', ds), pf('a', ds)] }), pf('u', all), pf('a', all)])
  const obj = h => { const o = {}; if (Array.isArray(h)) for (let i = 0; i < h.length; i += 2) o[h[i]] = +h[i + 1]; else for (const k in h || {}) o[k] = +h[k]; return o }
  let i = 0
  return { since, today, from, to,
    days: rows.map(day => ({ day, ...obj(r[i++]), unique: +r[i++], active: +r[i++] })),
    months: months.map(month => ({ month, unique: +r[i++], active: +r[i++] })),
    range: { unique: +r[i++], active: +r[i++] } }
}

/* ── the password for the private page ── */
const sha = s => createHash('sha256').update(String(s)).digest()
export const passwordState = () => { const p = env('STATS_PASSWORD'); return !p ? 'password-missing' : p.length < 12 ? 'password-short' : 'ok' }
export const passwordSet = () => passwordState() === 'ok'
export const passwordOk = given => passwordSet() && timingSafeEqual(sha(given), sha(env('STATS_PASSWORD')))
const sign = exp => createHmac('sha256', sha('wv-stats:' + env('STATS_PASSWORD'))).update(String(exp)).digest('hex')
export const SESSION = 12 * 3600
export const newSession = now => { const exp = now + SESSION * 1000; return exp + '.' + sign(exp) }
export function sessionOk(s, now) {
  const [exp, mac] = String(s || '').split('.')
  return passwordSet() && +exp > now && !!mac && mac.length === 64 && timingSafeEqual(Buffer.from(mac), Buffer.from(sign(exp)))
}
export async function tooManyTries(now) {
  const k = P + 'pf:' + Math.floor(now / 600e3), [n] = await redis([['INCR', k], ['EXPIRE', k, 700]])
  return n > 20
}

/* ── small web helpers ── */
export const newId = () => randomBytes(16).toString('hex')
export const isId = s => HEX32.test(s || '')
export const cookies = req => Object.fromEntries(String(req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)] }))
export const cookie = (req, name, value, path, age) => `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; SameSite=Strict`
  + (String(req.headers['x-forwarded-proto'] || '').startsWith('https') ? '; Secure' : '')
/* Only this site's own pages may post here. */
export function sameSite(req) {
  const s = req.headers['sec-fetch-site']; if (s) return s === 'same-origin'
  try { return new URL(req.headers.origin).host === (req.headers['x-forwarded-host'] || req.headers.host) } catch { return false }
}
export const body = req => { try { const b = req.body; return typeof b === 'string' ? JSON.parse(b) : b } catch { return null } }
