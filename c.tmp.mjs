import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch()
const pg = await b.newPage({ viewport: { width: 900, height: 900 } })
await pg.goto('http://127.0.0.1:8777/?arm=dfu'); await pg.waitForTimeout(1800)
if (await pg.isVisible('#ack1')) { await pg.check('#ack1'); await pg.check('#ack2') }
await pg.waitForSelector('#enter:not([disabled])', { timeout: 20000 }); await pg.click('#enter')
await pg.waitForTimeout(800)
await pg.evaluate(`(() => {
  const log = [{ id: 'B|g.jpg|120|Dr Naim', image: 'g.jpg', grader: 'Dr Naim', gt_wagner: '2',
                 disease: 'diabetic foot ulcer', when: new Date().toISOString() },
                { id: 'B|u.jpg|120|Dr Naim', image: 'u.jpg', grader: 'Dr Naim', gt_wagner: '',
                 disease: 'diabetic foot ulcer', when: new Date().toISOString() }]
  localStorage.setItem('dfu_vision_cases_v1', JSON.stringify(log))
})()`)
await pg.click('#tabData'); await pg.waitForTimeout(300)
const pin = await pg.$('#passInput'); if (pin) { await pin.fill('12345678'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(1000) }
await pg.click('#tabData'); await pg.waitForTimeout(900)
console.log(JSON.stringify(await pg.evaluate(`(() => {
  const t = document.querySelector('.rmx')
  const rows = [...t.querySelectorAll('tr')]
  const head = [...rows[0].querySelectorAll('th')].map(h => h.innerText.trim())
  const cells = r => [...r.querySelectorAll('td')].length
  const out = { headers: head.length, head: head.join(',') }
  rows.forEach(r => { const n = cells(r); if (n) {
    const lab = (r.querySelector('td.lab') || {}).innerText || '?'
    out[lab.split('\\n')[0]] = n } })
  return out
})()`), null, 1))
await b.close()
