/* Claude, for signed-in staff using the Clinical Document Checker (index.html). Only what that
 * page sends is passed on: its model, its answer length, text and pictures. */
import { body } from './_counter.js'
import { allowed, withinDay } from './_staff.js'

export const MODELS = ['claude-sonnet-4-6']            // the same name as MODEL in index.html
export const MAX = { tokens: 3000, messages: 4, text: 40000, images: 5 }
const PICTURES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/* The request rebuilt from the parts we know, or null. Anything extra is left out. */
export function clean(b) {
  if (!b || !MODELS.includes(b.model) || !Number.isInteger(b.max_tokens) || b.max_tokens < 1 || b.max_tokens > MAX.tokens) return null
  if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > MAX.messages) return null
  let text = 0, images = 0; const messages = []
  for (const m of b.messages) {
    if (!m || !['user', 'assistant'].includes(m.role)) return null
    const parts = typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content, content = []
    if (!Array.isArray(parts) || !parts.length) return null
    for (const p of parts) {
      if (p?.type === 'text' && typeof p.text === 'string') { text += p.text.length; content.push({ type: 'text', text: p.text }) }
      else if (p?.type === 'image' && p.source?.type === 'base64' && PICTURES.includes(p.source.media_type) && typeof p.source.data === 'string') {
        images++; content.push({ type: 'image', source: { type: 'base64', media_type: p.source.media_type, data: p.source.data } }) }
      else return null
    }
    messages.push({ role: m.role, content })
  }
  return text > MAX.text || images > MAX.images ? null : { model: b.model, max_tokens: b.max_tokens, messages }
}

export default async function handler(req, res) {
  if (!allowed(req, res)) return
  const ask = clean(body(req))
  if (!ask) return res.status(400).json({ ok: false, why: 'shape', error: 'Not a request this page makes' })
  if (!await withinDay('claude', res)) return
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.CLAUDE_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(ask),
    })
    const data = await response.json()
    if (!response.ok) return res.status(502).json({ ok: false, why: 'provider', error: data.error?.message || 'Claude API error' })
    return res.status(200).json(data)
  } catch (err) {
    console.error('claude:', err.message)
    return res.status(502).json({ ok: false, why: 'provider', error: 'Claude could not be reached' })
  }
}
