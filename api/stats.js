/* The private page. POST signs in, signs out, or marks this device as the owner's own.
 * GET returns the figures for a range of days, to a signed-in browser only. */
import { SESSION, body, cookie, cookies, newSession, passwordOk, passwordSet, passwordState, report, sameSite, sessionOk, tooManyTries } from './_counter.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const now = Date.now(), c = cookies(req), signedIn = sessionOk(c.wvs, now)
  try {
    if (!passwordSet()) return res.status(503).json({ ok: false, why: passwordState() })
    if (req.method === 'POST') {
      if (!sameSite(req)) return res.status(403).json({ ok: false })
      const b = body(req) || {}
      if (typeof b.password === 'string') {
        if (await tooManyTries(now)) return res.status(429).json({ ok: false, why: 'tries' })
        if (!passwordOk(b.password)) return res.status(401).json({ ok: false, why: 'wrong' })
        res.setHeader('Set-Cookie', cookie(req, 'wvs', newSession(now), '/api/stats', SESSION))
        return res.status(200).json({ ok: true })
      }
      if (!signedIn) return res.status(401).json({ ok: false, why: 'signin' })
      if (b.out) { res.setHeader('Set-Cookie', cookie(req, 'wvs', '', '/api/stats', 0)); return res.status(200).json({ ok: true }) }
      if (typeof b.mine === 'boolean') {
        res.setHeader('Set-Cookie', cookie(req, 'wvme', b.mine ? '1' : '', '/api', b.mine ? 400 * 86400 : 0))
        return res.status(200).json({ ok: true, mine: b.mine })
      }
      return res.status(400).json({ ok: false })
    }
    if (req.method !== 'GET') return res.status(405).json({ ok: false })
    if (!signedIn) return res.status(401).json({ ok: false, why: 'signin' })
    const q = new URL(req.url, 'http://x').searchParams
    return res.status(200).json({ ok: true, at: new Date(now).toISOString(), mine: c.wvme === '1', ...await report(q.get('from'), q.get('to'), q.get('rows'), now) })
  } catch (e) {
    console.error('counter:', e.message)
    return res.status(503).json({ ok: false, why: e.why || 'database' })
  }
}
