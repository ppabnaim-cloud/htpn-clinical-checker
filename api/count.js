/* POST  a visit, a tab used, or a step of an assessment, from the app
 * GET   the totals on the first page; also called once a day by Vercel so that the free
 *       database is never idle long enough to be removed */
import { body, cookie, cookies, isId, isRobot, newId, readEvent, record, sameSite, summary } from './_counter.js'

let held = null                                     // spares the database when the web cache is bypassed
export const forget = () => { held = null }

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const now = Date.now()
      if (!held || now - held.at > 20e3 || now < held.at) held = { at: now, s: await summary(now) }
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30')
      return res.status(200).json({ ok: true, at: new Date(held.at).toISOString(), ...held.s })
    } catch (e) {
      console.error('counter:', e.message)
      res.setHeader('Cache-Control', 'no-store')
      /* Not connected yet is a state, not a failure, so it is not reported to the browser as an error. */
      return res.status(e.why === 'setup' ? 200 : 503).json({ ok: false, why: e.why, found: e.found })
    }
  }
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ ok: false })
  if (!sameSite(req)) return res.status(403).json({ ok: false })
  const ev = readEvent(body(req)), c = cookies(req)
  if (!ev) return res.status(400).json({ ok: false })
  if (process.env.VERCEL_ENV !== 'production') return res.status(200).json({ ok: true, result: 'test site' })
  if (isRobot(req.headers['user-agent'])) return res.status(200).json({ ok: true, result: 'robot' })
  if (c.wvme === '1') return res.status(200).json({ ok: true, result: 'own device' })
  const who = isId(c.wvid) ? c.wvid : newId()
  try {
    const result = await record(ev, who, Date.now(), isId(c.wvid))
    if (ev.e === 'visit' || !isId(c.wvid)) res.setHeader('Set-Cookie', cookie(req, 'wvid', who, '/api/count', 400 * 86400))
    return res.status(200).json({ ok: true, result })
  } catch (e) {
    console.error('counter:', e.message)
    return res.status(503).json({ ok: false })
  }
}
