/* Staff sign-in for the Clinical Document Checker's AI features.
 * GET   says whether this browser is signed in
 * POST  { password } signs in for 12 hours, { out: true } signs out */
import { body, cookie, sameSite } from './_counter.js'
import { SESSION, missing, newSession, passwordOk, ready, signedIn, tooManyTries, wrongTry } from './_staff.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET') return res.status(200).json(ready() ? { ok: true, state: signedIn(req) ? 'in' : 'out' } : { ok: true, state: 'setup', found: missing() })
  if (req.method !== 'POST') return res.status(405).json({ ok: false })
  if (!sameSite(req)) return res.status(403).json({ ok: false })
  const b = body(req) || {}
  if (b.out) { res.setHeader('Set-Cookie', cookie(req, 'hcdc', '', '/api', 0)); return res.status(200).json({ ok: true }) }
  if (!ready()) return res.status(503).json({ ok: false, why: 'setup' })
  if (typeof b.password !== 'string') return res.status(400).json({ ok: false })
  if (await tooManyTries()) return res.status(429).json({ ok: false, why: 'tries' })
  if (!passwordOk(b.password)) { await wrongTry(); return res.status(401).json({ ok: false, why: 'wrong' }) }
  res.setHeader('Set-Cookie', cookie(req, 'hcdc', newSession(Date.now()), '/api', SESSION))
  return res.status(200).json({ ok: true })
}
