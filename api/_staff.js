/* Who may spend the hospital's AI credit. The Clinical Document Checker's two AI addresses,
 * api/claude.js and api/groq.js, both start with allowed(). docs/ai-access.md explains it;
 * docs/ai-access-check.mjs tests it.
 *
 * One staff password, STAFF_PASSWORD in Vercel, checked here on the server. Without it the
 * addresses are shut: a missing setting must never mean an open door. */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, dayOf, redis, sameSite } from './_counter.js'

export const SESSION = 12 * 3600
export const DAILY = { claude: 300, groq: 100 }        // requests a day from everyone together
const WRONG_TRIES = 50                                 // wrong passwords in ten minutes, everyone together

const sha = s => createHash('sha256').update(String(s)).digest()
const pw = () => process.env.STAFF_PASSWORD || ''
export const ready = () => pw().length >= 12
export const missing = () => pw() ? 'password too short' : 'no password'      // never the password, nor its length
export const passwordOk = given => ready() && timingSafeEqual(sha(given), sha(pw()))
const sign = exp => createHmac('sha256', sha('hcdc-staff:' + pw())).update(String(exp)).digest('hex')
export const newSession = now => { const exp = now + SESSION * 1000; return exp + '.' + sign(exp) }
export function signedIn(req, now = Date.now()) {
  const [exp, mac] = String(cookies(req).hcdc || '').split('.')
  return ready() && +exp > now && !!mac && mac.length === 64 && timingSafeEqual(Buffer.from(mac), Buffer.from(sign(exp)))
}

/* Counted in the shared database. If that cannot be reached, each server counts for itself:
 * a looser limit, but the ward can still work and a limit still exists. */
const local = new Map()
async function count(key, add, keep) {
  try { const [n] = await redis([[add ? 'INCR' : 'GET', key], ['EXPIRE', key, keep]]); return +n || 0 }
  catch { if (local.size > 200) local.clear(); const n = (local.get(key) || 0) + (add ? 1 : 0); local.set(key, n); return n }
}
const triesKey = now => 'ai1:pf:' + Math.floor(now / 600e3)
export const tooManyTries = async (now = Date.now()) => await count(triesKey(now), false, 700) >= WRONG_TRIES
export const wrongTry = (now = Date.now()) => count(triesKey(now), true, 700)

/* True if the request may go on; otherwise it has been answered. */
export function allowed(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const no = (code, why, error) => { res.status(code).json({ ok: false, why, error }); return false }
  if (req.method !== 'POST') return no(405, 'method', 'Method not allowed')
  if (!sameSite(req)) return no(403, 'site', 'Not allowed')
  if (!ready()) return no(503, 'setup', 'The staff password is not set')
  if (!signedIn(req)) return no(401, 'signin', 'Staff sign-in needed')
  return true
}
/* Called last, when the request is known to be a proper one. */
export async function withinDay(kind, res, now = Date.now()) {
  if (await count(`ai1:${kind}:${dayOf(now)}`, true, 2 * 86400) <= DAILY[kind]) return true
  res.status(429).json({ ok: false, why: 'limit', error: 'Daily limit reached' }); return false
}
