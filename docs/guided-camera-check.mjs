/* The guided camera, driven by a made-up camera whose scene the test can change.
     node docs/guided-camera-check.mjs [--shots dir]        (serves dfu/ itself; the app's own samples only) */
import { createRequire } from 'module'
import { createServer } from 'http'
import { readFile } from 'fs/promises'
import { dirname, join, extname } from 'path'
import { fileURLToPath } from 'url'
const { chromium } = createRequire(import.meta.url)('playwright')
const root = join(dirname(fileURLToPath(import.meta.url)), '../dfu'), si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : ''
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }
const srv = createServer(async (q, r) => { try { let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'
  const b = await readFile(join(root, f)); r.writeHead(200, { 'Content-Type': TYPE[extname(f)] || 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() } })
await new Promise(r => srv.listen(0, '127.0.0.1', r))
const URL_ = `http://127.0.0.1:${srv.address().port}/index.html`
let n = 0, ok = 0; const ck = (name, pass, got) => { n++; if (pass) ok++; console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name}${pass || got === undefined ? '' : '  — ' + String(typeof got === 'string' ? got : JSON.stringify(got)).slice(0, 320)}`) }
const errs = [], b = await chromium.launch()
/* A canvas stands in for the lens. window.__scene sets what it sees; every track is counted, so a camera left on is caught. */
const FAKE = mode => { window.__tracks = []; window.__asked = 0; window.__scene = { src: 'samples/sloughy_heel_ulcer.jpg', dim: 1, blur: 0, zoom: 1 }
  const md = navigator.mediaDevices, c = document.createElement('canvas'); c.width = 1080; c.height = 1440; const im = {}
  const draw = () => { const s = window.__scene, x = c.getContext('2d'); const i = im[s.src] || (im[s.src] = Object.assign(new Image(), { src: s.src })); x.filter = 'none'; x.fillStyle = `rgb(${185*s.dim},${190*s.dim},${195*s.dim})`; x.fillRect(0, 0, 1080, 1440)
    if (!i.naturalWidth) return; const w = 1080 * s.zoom, h = w * i.naturalHeight / i.naturalWidth; x.filter = `brightness(${s.dim}) blur(${s.blur}px)`; x.drawImage(i, (1080 - w) / 2 + (s.dx || 0), (1440 - h) / 2, w, h); x.filter = 'none'; if (s.hot){ x.fillStyle = '#fff'; x.beginPath(); x.arc(540, 720, 200, 0, 7); x.fill() } }
  setInterval(draw, 60)
  md.enumerateDevices = async () => mode === 'none' ? [] : [{ kind: 'videoinput', label: '' }]
  md.getUserMedia = async want => { window.__asked++; window.__want = want; if (window.__refuse) throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); if (window.__slow) await new Promise(r => setTimeout(r, window.__slow))
    draw(); const s = c.captureStream(15); s.getTracks().forEach(t => { window.__tracks.push(t); t.getCapabilities = () => ({ torch: true }); t.applyConstraints = async k => { window.__torch = k.advanced[0].torch } }); return s } }
const open = async (mode = 'cam', arm = 'dfu', view = { width: 390, height: 844 }) => { const p = await (await b.newContext({ viewport: view, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(String(e.stack).slice(0, 260)))
  p.__up = []; p.on('request', q => { if (q.method() !== 'GET') p.__up.push(q.url() + ' ' + (q.postData() || '').length) })
  await p.addInitScript(FAKE, mode); await p.goto(URL_ + '?arm=' + arm, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500)
  if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
  if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter') }
  await p.waitForFunction('modelsDone', null, { timeout: 60000 }); return p }
const T = (p, s) => p.innerText(s), scene = (p, s) => p.evaluate(s => Object.assign(window.__scene, s), s), tip = (p, re, ms = 15000) => p.waitForFunction(re => { const t = document.getElementById('camTip'); return t && new RegExp(re).test(t.textContent) }, re, { timeout: ms }).then(() => true, () => false)
const live = p => p.evaluate(`window.__tracks.filter(t => t.readyState === 'live').length`), shot = (p, f) => SHOTS ? p.screenshot({ path: join(SHOTS, f) }) : null
const tab = (p, t) => p.evaluate(`openTab('${t}')`)
const signs = async p => (await T(p, '#camSig')).replace(/\s+/g, ' ')

async function phone() {
  const p = await open(); await tab(p, 'findings'); await p.click('#camBtn')
  ck('Take photo opens the guided camera, using the back camera and no sound', await p.isVisible('#camRun') && await p.evaluate(`__want.audio === false && __want.video.facingMode.ideal === 'environment'`))
  ck('a clear view says so, with one tip', await tip(p, 'Ruler in the box', 45000), await T(p, '#camLow')); await p.waitForFunction(`cam.size`, null, { timeout: 20000 }).catch(() => {})
  const s = await signs(p); ck('light, focus and distance are good; angle is never ticked', /Light ✓ good Focus ✓ good Distance ✓ good Angle by eye/.test(s), s)
  const fit = await p.evaluate(`(() => { const r = s => document.querySelector(s).getBoundingClientRect(), f = r('#camFrame'); return { low: r('#camLow').bottom, shoot: r('#camShoot').width, h: f.height, inside: f.left >= -1 && f.right <= innerWidth + 1, small: Math.min(...[...document.querySelectorAll('#camRun button')].filter(b => b.offsetHeight).map(b => b.offsetHeight)), ar: f.width / f.height } })()`)
  ck('everything fits on a phone, in the camera’s own shape', fit.low <= 845 && fit.inside && fit.h > 380 && fit.small >= 44 && Math.abs(fit.ar - .75) < .01, fit); await shot(p, 'cam-phone.png')
  await scene(p, { dim: .12 }); ck('a dark room: turn on a light', await tip(p, 'Turn on a light') && /too dark/.test(await signs(p)), await signs(p)); await shot(p, 'cam-dark.png')
  await scene(p, { dim: 1, blur: 14 }); ck('a moving hand: hold still', await tip(p, 'Hold still') && /blurred/.test(await signs(p)), await signs(p))
  await scene(p, { dim: .12, blur: 14 }); ck('when both are wrong, only the light is mentioned', await tip(p, 'Turn on a light'))
  await scene(p, { dim: 1, blur: 0, hot: true }); ck('a shiny spot is noticed', await tip(p, 'Move the light'), await signs(p))
  await scene(p, { hot: false, zoom: .12 }); ck('too far is never called good', await p.waitForFunction(`/check|by eye/.test(document.querySelectorAll('#camSig div')[2].innerText)`, null, { timeout: 15000 }).then(() => true, () => false), await signs(p))
  await scene(p, { zoom: 1, src: 'samples/large_ankle_ulcer.jpg' }); ck('a wound outside the oval: fit it in', await tip(p, 'Fit the whole wound') && /Distance ! check/.test(await signs(p)), await signs(p)); await shot(p, 'cam-fit.png')
  await p.click('#camShoot'); ck('that is a question, not a refusal', /Is the whole wound in view/.test(await T(p, '#camLow')) && await p.isVisible('#camUse')); await p.click('#camRe'); await scene(p, { src: 'samples/sloughy_heel_ulcer.jpg' }); await p.waitForSelector('#camTorch:not(.hidden)')
  await p.click('#camTorch'); ck('the phone light can be switched on', await p.evaluate('__torch') === true)
  await scene(p, { zoom: 1, blur: 14 }); await tip(p, 'Hold still'); await p.click('#camShoot')
  ck('a blurred photo is stopped, and says what to do', /Not clear enough: blurred/.test(await T(p, '#camLow')) && await p.isVisible('#camRe') && !(await p.isVisible('#camUse')), await T(p, '#camLow')); await shot(p, 'cam-blurred.png')
  ck('the camera is off while the photo is looked at', await live(p) === 0)
  await p.click('#camCant'); ck('if it cannot be better, one reason is asked', await p.locator('[data-why]').count() === 5); await shot(p, 'cam-reason.png')
  await p.click('[data-why="Patient cannot keep still"]'); await p.waitForFunction(`!!lastPred`, null, { timeout: 60000 })
  ck('then it is used, with a warning beside it', !(await p.isVisible('#camRun')) && /blurred.*patient cannot keep still.*by eye/i.test(await T(p, '#poorNote')), await T(p, '#poorNote'))
  const note = await p.evaluate(`(() => { try { return referText() } catch(e){ return 'ERR ' + e } })()`).catch(String); ck('and in the referral note', /CAUTION: the photo was blurred and could not be improved \(patient cannot keep still\)/.test(note), note)
  await scene(p, { blur: 0 }); await p.click('#camBtn'); await tip(p, 'Ruler in the box'); await p.click('#camShoot')
  ck('a clear photo needs one look and one tap', /The photo is clear/.test(await T(p, '#camLow')) && /whole wound in the photo, ruler/.test(await T(p, '#camLow'))); await shot(p, 'cam-clear.png')
  await p.click('#camRe'); ck('take again brings the camera back', await tip(p, 'Ruler in the box') && await live(p) === 1); await p.click('#camShoot'); await p.click('#camUse'); await p.waitForFunction(`!photoPoor && !!lastPred`, null, { timeout: 180000 })     // the AI reading takes over a minute when several suites share the machine
  ck('the warning does not follow to the next photo', !(await p.isVisible('#poorNote')) && await p.evaluate(`fit.srcW === 1080 && fit.srcH === 1440`))
  await scene(p, { dim: .12 }); await p.click('#camBtn'); await tip(p, 'Turn on a light'); await p.click('#camShoot'); await p.click('#camCant'); const said = await T(p, '#camLow'); await p.click('[data-why="Room light is poor"]'); await p.waitForTimeout(1200)
  await p.waitForFunction(`document.getElementById('darkNote').textContent.trim()`, null, { timeout: 15000 }).catch(() => {}); ck('a dark photo keeps deep learning off, and is not asked about twice', /Deep learning stays off/.test(said) && await p.evaluate('aiOff() && darkKept') && /Deep learning is off/.test(await T(p, '#darkNote')) && !/cannot get a better/.test(await T(p, '#darkNote')), await T(p, '#darkNote'))
  await p.click('#camBtn'); await p.waitForFunction('__tracks.some(t => t.readyState === "live")'); await p.keyboard.press('Escape'); ck('closing turns the camera off', await live(p) === 0 && !(await p.isVisible('#camRun')))
  await p.evaluate('window.__slow = 700'); await p.click('#camBtn'); await p.waitForTimeout(100); await p.click('#camClose'); await p.waitForTimeout(1000); ck('even when closed while it was starting', await live(p) === 0); await p.evaluate('window.__slow = 0')
  const kept = await p.evaluate(`Object.entries(localStorage).filter(([k, v]) => /data:image|camera capture/.test(v)).map(x => x[0])`); ck('no picture is kept on the device or sent', kept.length === 0 && p.__up.every(u => +u.split(' ').pop() < 2000), [kept, p.__up])
  await p.context().close() }
async function rest() {
  const p = await open(); await tab(p, 'healing')
  await p.setInputFiles('[data-heal-input="a"]', join(root, 'samples/heal_dfu_day0.jpg')); await p.waitForFunction('!!healViews.a', null, { timeout: 60000 })
  await scene(p, { src: 'samples/heal_dfu_day21.jpg', zoom: 1.1 }); await p.click('[data-heal-cam="b"]'); await p.waitForFunction(`cam && cam.size`, null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(600)
  ck('on Healing the first photo is the faint copy', await p.isVisible('#camGhost') && /same patient and the same foot/.test(await T(p, '#camSame')) && /Angle match photo/.test(await signs(p)), await signs(p)); await shot(p, 'cam-ghost.png')
  const g = await p.evaluate(`(() => { const t = cam.ghostImg; return t.width / t.height })()`); ck('without the black bars', Math.abs(g - 1600 / 1030) < .03, g)
  await p.click('#camLast'); ck('it can be hidden', !(await p.isVisible('#camGhost')) && /Angle by eye/.test(await signs(p) + (await p.waitForTimeout(700), await signs(p)))); await p.click('#camShoot')
  if (await p.isVisible('#camUse')) await p.click('#camUse'); await p.waitForFunction('!!loadHealSlots().b', null, { timeout: 60000 }); ck('the photo goes into its own box', await p.evaluate(`/^camera \\d\\d:/.test(healNames.b) && !loadHealSlots().b.image && !!healViews.b`))
  await tab(p, 'findings'); await scene(p, { src: 'samples/sloughy_heel_ulcer.jpg', zoom: 1 }); await p.click('#camBtn'); await tip(p, 'Ruler in the box'); ck('elsewhere no old photo is shown unasked', !(await p.isVisible('#camGhost')))
  await p.setInputFiles('#camLastFile', join(root, 'samples/large_ankle_ulcer.jpg')); await p.waitForSelector('#camGhost:not(.hidden)'); ck('but the last one can be chosen', await tip(p, 'Match the faint')); await p.click('#camClose')
  ck('and is gone when the camera closes', await p.evaluate(`document.getElementById('camGhost').width`) === 0)
  await tab(p, 'grading'); await p.evaluate(`closePhoto(); caseRedraw()`); const cb = p.locator('[data-c="cam"]:visible').first()
  if (await cb.count()) { await cb.click(); await tip(p, 'Ruler in the box'); await p.click('#camShoot'); await p.click('#camUse'); await p.waitForFunction('!!currentImg'); ck('Grading uses it too, and stays on Grading', await p.isVisible('#tab-grading')) } else ck('Grading offers the camera', false)
  await tab(p, 'findings'); await p.evaluate('window.__refuse = true'); await p.click('#camBtn'); await p.waitForSelector('.camsay')
  ck('a blocked camera is explained', /The camera is blocked/.test(await T(p, '#camLow')) && await p.isVisible('#camOwn'))
  const fc = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null); await p.click('#camOwn'); ck('and the phone’s own camera is one tap away', !!(await fc) && !(await p.isVisible('#camRun')))
  await p.evaluate(`document.querySelector('#diseaseToggle [data-v="pi"]').click()`); const fp = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null); await p.click('#camBtn'); ck('pressure injury is as it was', !!(await fp) && !(await p.isVisible('#camRun')) && await p.evaluate(`(renderDecide(), [...document.getElementById('gradeBody').children].map(x => x.id).filter(x => /abxBox|ruleOut|askFind/.test(x)).join())`) === 'abxBox,ruleOut,askFind')
  await p.context().close()
  const q = await open('none', 'dfu', { width: 1280, height: 800 }); await tab(q, 'findings'); const fq = q.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null); await q.click('#camBtn'); ck('a computer without a camera is as it was', !!(await fq) && await q.evaluate('__asked') === 0); await q.context().close()
  const w = await open('cam', 'dfu', { width: 1280, height: 800 }); await tab(w, 'findings'); await w.click('#camBtn'); await tip(w, 'Ruler in the box'); await w.waitForFunction('cam.size', null, { timeout: 15000 }).catch(() => {}); await shot(w, 'cam-computer.png')
  ck('on a computer it fits without scrolling', await w.evaluate(`document.getElementById('camShoot').getBoundingClientRect().bottom <= innerHeight && document.getElementById('camFrame').getBoundingClientRect().height > 600`)); await w.context().close() }
/* A real iPhone had zoomed the page 1.14 times when a 14px field was tapped: the sides and the shutter were cut off. */
const cut = p => p.evaluate(() => { const v = visualViewport; return [...document.querySelectorAll('#camRun button, .camsig div, #camTip')].filter(x => x.offsetWidth).filter(x => { const r = x.getBoundingClientRect()
  return r.left < v.offsetLeft - 1 || r.top < v.offsetTop - 1 || r.right > v.offsetLeft + v.width + 1 || r.bottom > v.offsetTop + v.height + 1 }).map(x => x.id || x.textContent).join() })
async function real() {
  const c = await b.newContext({ viewport: { width: 393, height: 697 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await c.newPage(); p.on('pageerror', e => errs.push(String(e)))
  await p.addInitScript(FAKE, 'cam'); await p.goto(URL_ + '?arm=dfu', { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(500)
  if (await p.isVisible('#ack1')) { await p.check('#ack1'); await p.check('#ack2') }
  if (await p.isVisible('#enter')) { await p.waitForSelector('#enter:not([disabled])', { timeout: 60000 }); await p.click('#enter') }
  await p.waitForFunction('modelsDone', null, { timeout: 60000 }); await tab(p, 'grading'); await p.evaluate(`noPhoto = true; caseRedraw()`)
  const small = await p.evaluate(`[...document.querySelectorAll('input,select,textarea')].filter(x => !/checkbox|radio|range|file|hidden/.test(x.type) && parseFloat(getComputedStyle(x).fontSize) < 16).map(x => x.id || x.className || x.type)`)
  ck('no field is small enough to make an iPhone zoom', small.length === 0, small); await tab(p, 'findings')
  const cdp = await c.newCDPSession(p), zoom = async z => { await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: z }); await p.waitForTimeout(400) }
  /* A slow phone: the first outline takes long, and the signals must not wait for it. */
  await p.evaluate(`window.__size = camSize; camSize = () => new Promise(r => { window.__go = () => r('ok') }); document.getElementById('camBtn').click()`)
  ck('light and focus show before the first outline is ready', await tip(p, 'Hold the phone over the wound') && await p.waitForFunction(`/Light\\s*✓ good\\s*Focus\\s*✓ good\\s*Distance\\s*checking/.test(document.getElementById('camSig').innerText)`, null, { timeout: 8000 }).then(() => true, () => false) && await p.evaluate(`!document.getElementById('camShoot').disabled && !document.getElementById('camShoot').classList.contains('ready')`), await T(p, '#camLow'))
  await p.evaluate(`__go()`); ck('and distance follows', await tip(p, 'Ruler in the box')); await p.evaluate(`camSize = __size; document.getElementById('camClose').click()`)
  await zoom(1.143); await p.evaluate(`document.getElementById('camBtn').click()`); await tip(p, 'Ruler in the box')
  ck('on a zoomed page every button and signal is in view', await p.evaluate('visualViewport.scale > 1.1') && await cut(p) === '', await cut(p)); await shot(p, 'cam-zoomed.png')
  const settle = async () => { let t = await cut(p); for (let i = 0; i < 40 && t !== ''; i++) { await p.waitForTimeout(150); t = await cut(p) } return t }     // a busy machine redraws late
  await zoom(1.6); const z16 = await settle(); ck('and when it is zoomed further while open', z16 === '' && await p.evaluate('visualViewport.scale > 1.5'), z16); await zoom(1); ck('and back at normal size', await settle() === '' && await p.evaluate(`!document.getElementById('camRun').style.transform`), await cut(p))
  const speck = await p.evaluate(`(() => { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); x.fillStyle = '#a09a94'; x.fillRect(0, 0, 600, 600); x.fillStyle = '#5a5550'; for (let i = 0; i < 40; i++) x.fillRect((i * 137) % 590, (i * 211) % 590, 5, 5); return c.toDataURL() })()`)
  await scene(p, { src: speck, zoom: 1.4 }); const none = await tip(p, 'No wound found', 20000)
  ck('a wall is not called ready, and the photo can still be taken', none && /Distance no wound yet/.test(await signs(p)) && await p.evaluate(`!document.getElementById('camShoot').disabled && !document.getElementById('camShoot').classList.contains('ready')`), await T(p, '#camLow')); await shot(p, 'cam-wall.png')
  await scene(p, { src: 'samples/sloughy_heel_ulcer.jpg', zoom: 1 }); await p.setViewportSize({ width: 734, height: 331 }); await p.waitForTimeout(500)
  ck('held sideways, the picture is large and nothing is cut off', await cut(p) === '' && await p.evaluate(`document.getElementById('camFrame').offsetHeight > 300`), await cut(p)); await shot(p, 'cam-sideways.png')
  await p.click('#camShoot'); await p.waitForTimeout(300); ck('and after the photo too', await cut(p) === '', await cut(p)); await c.close() }
await Promise.all([async () => { await phone(); await real() }, rest].map(f => f().catch(e => { console.log('  STOPPED  ' + String(e.stack).slice(0, 500)); n++ })))
ck('no page error', errs.length === 0, errs)
await b.close(); srv.close(); console.log(`  ${ok} of ${n} guided camera checks passed`); process.exit(ok === n ? 0 : 1)
