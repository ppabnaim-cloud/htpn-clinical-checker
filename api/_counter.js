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
/* For the private page only: was the photo on Findings the user's own, or a demonstration? */
export const PHOTOS = ['find_own', 'find_demo']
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
  if (b.e === 'visit') return { e: 'visit', dev: b.d === 'phone' ? 'phone' : 'computer' }
  if (b.e === 'step' && HEX32.test(b.a) && ['dfu', 'pi'].includes(b.s) && STEPS.includes(b.n))
    return { e: 'step', a: b.a, s: b.s, n: b.n }
  if (b.e === 'use' && (USES.includes(b.t) || PHOTOS.includes(b.t))) return { e: 'use', t: b.t }
  return null
}

/* ── counting ── */
const minute = now => P + 'rl:' + Math.floor(now / 60e3)
/* known: the browser came with the number it was given on an earlier visit, so this one is a return. */
export async function record(ev, who, now = Date.now(), known = false) {
  const day = dayOf(now), rl = minute(now), guard = [['INCR', rl], ['EXPIRE', rl, 120]]
  const h = createHash('sha256').update('wv-count:' + who).digest('hex').slice(0, 24)
  const seen = [['PFADD', P + 'u:' + day, h], ['SET', P + 'since', day, 'NX']], fresh = ['DEL', P + 'sum3:' + day]
  if (ev.e === 'visit') {
    const [n, , first] = await redis([...guard, ['SET', P + 'v:' + h, 1, 'NX', 'EX', VISIT_WINDOW]])
    if (n > PER_MINUTE) return 'busy'
    if (first !== 'OK') return 'same visit'
    const d = P + 'd:' + day
    await redis([['HINCRBY', d, 'visits', 1], ['HINCRBY', d, 'dev.' + ev.dev, 1], ['HINCRBY', d, known ? 'again' : 'first', 1],
      ['HINCRBY', P + 't', 'visits', 1], ['SET', P + 'since.split', day, 'NX'], ...seen, fresh])
    return 'counted'
  }
  /* Each is counted like a visit: once per browser in 30 minutes. */
  if (ev.e === 'use') {
    const f = 'use.' + ev.t, [n, , first] = await redis([...guard, ['SET', P + 'x:' + ev.t + ':' + h, 1, 'NX', 'EX', VISIT_WINDOW]])
    if (n > PER_MINUTE) return 'busy'
    if (first !== 'OK') return 'same visit'
    await redis([['HINCRBY', P + 'd:' + day, f, 1], ['HINCRBY', P + 't', f, 1], ['SET', P + 'since.use', day, 'NX'], ...seen, fresh])
    return 'counted'
  }
  /* An assessment belongs to the day and the side it was started on, whenever it is finished.
     Completed can then never exceed started, for any day or any side. */
  const k = P + 'as:' + ev.a
  const [n, , made, home, was0] = await redis([...guard, ['HSETNX', k, 'home', day + '|' + ev.s], ['HGET', k, 'home'], ['HGET', k, 'n'], ['EXPIRE', k, ASSESS_KEEP]])
  if (n > PER_MINUTE) return 'busy'
  const was = +(was0 || 0), [d0, side] = home.split('|')
  if (ev.n <= was) return 'same step'
  const d = P + 'd:' + d0, c = [['HSET', k, 'n', ev.n]]
  if (made || !was) c.push(['HINCRBY', d, 'started', 1], ['HINCRBY', d, 'started.' + side, 1],
    ['PFADD', P + 'a:' + day, h], ...seen)
  else c.push(['HINCRBY', d, 's' + was, -1])
  c.push(['HINCRBY', d, 's' + ev.n, 1])
  if (ev.n === DONE) c.push(['HINCRBY', d, 'completed', 1], ['HINCRBY', d, 'completed.' + side, 1])
  await redis(c)
  return 'counted'
}

/* ── the figures on the first page. One command a minute when nothing has changed. ── */
export async function summary(now = Date.now()) {
  const key = P + 'sum3:' + dayOf(now)
  const [kept] = await redis([['GET', key]])
  if (kept) return JSON.parse(kept)
  const [since, sinceUse, [visits, ...uses]] = await redis([['GET', P + 'since'], ['GET', P + 'since.use'], ['HMGET', P + 't', 'visits', ...USES.map(x => 'use.' + x)]])
  const out = { since: since || null, sinceUse: sinceUse || null, total: { visits: +(visits || 0) }, uses: Object.fromEntries(USES.map((x, i) => [x, { times: +(uses[i] || 0) }])) }
  await redis([['SET', key, JSON.stringify(out), 'EX', 600]])
  return out
}

/* ── the private page ── */
export const MAX_DAYS = 366
export async function report(from, to, rowsFrom, now = Date.now()) {
  const today = dayOf(now), [since, sinceUse, sinceSplit] = await redis([['GET', P + 'since'], ['GET', P + 'since.use'], ['GET', P + 'since.split']])
  if (!since) return { since: null, today, from: today, to: today, days: [], range: { unique: 0, active: 0 } }
  to = isDay(to) && to < today ? to : today; if (to < since) to = since
  from = isDay(from) && from > since ? from : since; if (from > to) from = to
  if (daysBetween(from, to).length > MAX_DAYS) from = addDays(to, 1 - MAX_DAYS)
  const all = daysBetween(from, to), rows = isDay(rowsFrom) ? all.filter(d => d >= rowsFrom) : all
  const r = await redis([...rows.map(d => ['HGETALL', P + 'd:' + d]), ...['u', 'a'].map(k => ['PFCOUNT', ...all.map(d => P + k + ':' + d)])])
  const obj = h => { const o = {}; if (Array.isArray(h)) for (let i = 0; i < h.length; i += 2) o[h[i]] = +h[i + 1]; else for (const k in h || {}) o[k] = +h[k]; return o }
  const [unique, active] = r.slice(rows.length).map(Number)
  return { since, sinceUse, sinceSplit, today, from, to, days: rows.map((day, i) => ({ day, ...obj(r[i]) })), range: { unique, active } }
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
