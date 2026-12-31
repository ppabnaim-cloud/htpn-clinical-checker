/* Voice notes to text by Groq, for signed-in staff using the Clinical Document Checker. The form
 * is rebuilt here: one sound file and our own settings, whatever else was sent. */
import { allowed, withinDay } from './_staff.js'

export const config = { api: { bodyParser: false } }
export const MODEL = 'whisper-large-v3-turbo'
const MAX_BYTES = 25 * 1024 * 1024                     // Vercel itself stops a request at about 4.5 MB

async function sound(req) {
  try {
    const chunks = []; let size = 0
    for await (const c of req) { size += c.length; if (size > MAX_BYTES) return null; chunks.push(c) }
    const form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': req.headers['content-type'] || '' } }).formData()
    const f = form.get('file')
    return f && typeof f !== 'string' && f.size && /\.(mp3|m4a|wav|ogg|webm)$/i.test(f.name) ? f : null
  } catch { return null }
}

export default async function handler(req, res) {
  if (!allowed(req, res)) return
  const file = await sound(req)
  if (!file) return res.status(400).json({ ok: false, why: 'shape', error: 'Not a sound file this page accepts' })
  if (!await withinDay('groq', res)) return
  try {
    const form = new FormData()
    form.append('file', file, file.name); form.append('model', MODEL); form.append('response_format', 'json')
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: form,
    })
    const data = await response.json()
    if (!response.ok) return res.status(502).json({ ok: false, why: 'provider', error: data.error?.message || 'Groq error' })
    return res.status(200).json(data)
  } catch (err) {
    console.error('groq:', err.message)
    return res.status(502).json({ ok: false, why: 'provider', error: 'Groq could not be reached' })
  }
}
