/* The bubbles that drift up while the disclaimer is read: for everyone, never in the way, and still when motion is off.
   node docs/bubbles-check.mjs [--url https://…/dfu/] [--shots dir] */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, statSync } from 'node:fs'
import { join, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'dfu'), arg = k => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1] }
const { chromium } = createRequire(import.meta.url)('playwright')
let ok = 0, all = 0; const ck = (n, c, m = '') => { all++; if (c) ok++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${n}${c || !m ? '' : '  — ' + (typeof m === 'string' ? m : JSON.stringify(m)).slice(0, 400)}`) }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' }
const srv = createServer(async (q, r) => { let f = join(root, decodeURIComponent(q.url.split('?')[0])); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html')
  try { const d = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] || 'application/octet-stream' }).end(d) } catch { r.writeHead(404).end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const U = `http://127.0.0.1:${srv.address().port}/`
const L = arg('--url') || U, shots = arg('--shots'), b = await chromium.launch(), errs = []
const one = async (tag, o) => { const ctx = await b.newContext({ deviceScaleFactor: 2, ...o }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(L, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#gate .drift i', { state: 'attached', timeout: 20000 })
  const at = () => p.evaluate(`[...document.querySelectorAll('#gate .drift')].map(d => [...d.children].map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top * 10) / 10, +getComputedStyle(x).opacity, r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth] }))`)
  await p.waitForTimeout(600); const c = await at(), n = c.flat().length
  const dy = await p.evaluate(async () => { const y = () => [...document.querySelectorAll('#gate .drift i')].map(x => new DOMMatrix(getComputedStyle(x).transform).m42), a = y(), t = performance.now(); while (performance.now() - t < 400) await new Promise(requestAnimationFrame); const z = y(); return a.map((v, i) => z[i] - v) })
  const moved = dy.filter(v => v !== 0).length, up = dy.filter(v => v < 0).length
  if (shots) await p.screenshot({ path: join(shots, `bubbles-${tag}.png`) })
  const seen = c[1].filter(x => x[3] && x[2] > .05).length, still = o.reducedMotion === 'reduce'
  ck(`${tag}: the disclaimer page has bubbles, at the normal address`, await p.isVisible('#gate') && n > 20 && seen >= 3, { n, seen })
  ck(still ? `${tag}: they stand still when the device asks for less motion` : `${tag}: they move, upwards`, still ? moved === 0 : moved === n && up >= n - 4, { moved, up, n })
  ck(`${tag}: nothing is pushed sideways`, await p.evaluate(`document.getElementById('gate').scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth`))
  ck(`${tag}: no bubble is in front of a word or takes a tap`, await p.evaluate(`[...document.querySelectorAll('#gate label, #gate h2, #gate input, #gate button, #gate summary')].filter(x => x.offsetWidth).every(x => { x.scrollIntoView({ block: 'center' }); const r = x.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && !e.closest('.drift') }) && getComputedStyle(document.querySelector('.gate-box .drift')).zIndex === '-1'`))
  await p.check('#ack1'); await p.check('#ack2'); await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter')
  ck(`${tag}: the tool opens as before, and the bubbles end`, !(await p.isVisible('#gate')) && await p.evaluate(`document.getAnimations().filter(x => x.animationName === 'drift').length`) === 0); await ctx.close() }
/* One at a time: three copies of the app opening together starve each other on a busy machine. */
for (const v of [['phone', { viewport: { width: 390, height: 844 } }], ['computer', { viewport: { width: 1280, height: 800 } }], ['less-motion', { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }]]) await one(...v)
ck('no page errors', !errs.length, errs); console.log(`\n${ok} of ${all} passed`); await b.close(); srv.close(); process.exit(ok === all ? 0 : 1)
