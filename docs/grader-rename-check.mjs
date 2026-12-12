/* The grader rename, run against seeded data.
 *
 *   node docs/grader-rename-check.mjs      (with the app served at 127.0.0.1:8777)
 *
 * A grader's name is part of the identity of this data: it is in the tick store, in every case
 * row, and in the row id. Renaming it is therefore a data migration, and the thing that would
 * go wrong is silent — one grader appearing as two on the readiness table, with the inter-rater
 * statistic computed between a person and a copy of themselves. So the migration is driven over
 * seeded rows and the result is read back out of the app's own store.
 */
import { createRequire } from 'module'
const { chromium } = createRequire(import.meta.url)('playwright')

let pass = 0, fail = 0
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`) }
const OLD = 'Dr Naim Bin Abdul Malek', NEW = 'Dr Naim'

const b = await chromium.launch()
const pg = await b.newPage({ viewport: { width: 900, height: 1200 } })
const errs = []
pg.on('pageerror', e => errs.push(e.message))
await pg.goto('http://127.0.0.1:8777/?arm=dfu'); await pg.waitForTimeout(2000)
if (await pg.isVisible('#ack1')) { await pg.check('#ack1'); await pg.check('#ack2') }
await pg.waitForSelector('#enter:not([disabled])', { timeout: 20000 }); await pg.click('#enter')
await pg.waitForTimeout(1200)

const seed = async rows => pg.evaluate(`(() => {
  localStorage.setItem('dfu_vision_cases_v1', ${JSON.stringify(JSON.stringify([]))})
  localStorage.removeItem('wv_grader_renamed_v1')
  const log = ${JSON.stringify(JSON.stringify(''))} // placeholder
})()`)

// Seed directly, then run the migration in the page.
const run = async (log, labels, extra) => pg.evaluate(`(() => {
  localStorage.setItem('dfu_vision_cases_v1', ${JSON.stringify(JSON.stringify(''))})
  localStorage.setItem('dfu_vision_cases_v1', JSON.stringify(${JSON.stringify(log)}))
  localStorage.setItem('wv_labels_v1', JSON.stringify(${JSON.stringify(labels)}))
  localStorage.removeItem('wv_grader_renamed_v1')
  ${extra || ''}
  const r = migrateGraderNames()
  return { r, log: JSON.parse(localStorage.getItem('dfu_vision_cases_v1') || '[]'),
           labels: JSON.parse(localStorage.getItem('wv_labels_v1') || '{}'),
           flag: JSON.parse(localStorage.getItem('wv_grader_renamed_v1') || 'null') }
})()`)

// ── the ordinary case ───────────────────────────────────────────────────────
{
  const log = [
    { id: `B|a.jpg|120|${OLD}`, image: 'a.jpg', grader: OLD, gt_wagner: '2', culture_positive: true },
    { id: `B|b.jpg|120|${OLD}`, image: 'b.jpg', grader: OLD, gt_wagner: '3' },
    { id: 'B|c.jpg|120|Dr Farah Hana Binti Hasan', image: 'c.jpg', grader: 'Dr Farah Hana Binti Hasan', gt_wagner: '1' }
  ]
  const labels = { 'a.jpg|120': { w: '2', r: { grader: OLD } }, 'c.jpg|120': { w: '1', r: { grader: 'Dr Farah Hana Binti Hasan' } } }
  const out = await run(log, labels)
  ck('the rename reports the rows it moved', out.r.ids === 2, JSON.stringify(out.r))
  ck('no row keeps the old name', !JSON.stringify(out.log).includes(OLD), JSON.stringify(out.log).slice(0, 90))
  ck('the row id carries the new name', out.log[0].id === `B|a.jpg|120|${NEW}`, out.log[0].id)
  ck('the grader field carries the new name', out.log[0].grader === NEW, out.log[0].grader)
  ck('data on the row survives the rename', out.log[0].culture_positive === true && out.log[0].gt_wagner === '2',
     JSON.stringify(out.log[0]))
  ck('another grader is untouched',
     out.log[2].id === 'B|c.jpg|120|Dr Farah Hana Binti Hasan' && out.log[2].grader === 'Dr Farah Hana Binti Hasan',
     out.log[2].id)
  ck('the tick store is renamed too', out.labels['a.jpg|120'].r.grader === NEW, JSON.stringify(out.labels))
  ck('one grader does not become two',
     new Set(out.log.map(r => r.grader)).size === 2, JSON.stringify([...new Set(out.log.map(r => r.grader))]))
  ck('the rename is recorded for the sheet warning', out.flag && out.flag.ids === 2, JSON.stringify(out.flag))
}

// ── running it twice must change nothing the second time ───────────────────
{
  const log = [{ id: `B|a.jpg|120|${OLD}`, image: 'a.jpg', grader: OLD, gt_wagner: '2' }]
  await run(log, {})
  const again = await pg.evaluate(`(() => {
    const before = localStorage.getItem('dfu_vision_cases_v1')
    const r = migrateGraderNames()
    return { r, same: before === localStorage.getItem('dfu_vision_cases_v1') }
  })()`)
  ck('a second pass finds nothing to do', again.r.ids === 0 && again.r.fields === 0, JSON.stringify(again.r))
  ck('and changes no row', again.same === true)
}

// ── a collision keeps the fuller row, not a fixed one ──────────────────────
{
  const log = [
    { id: `B|a.jpg|120|${OLD}`, image: 'a.jpg', grader: OLD, gt_wagner: '2', culture_positive: true, outcome: 'healed' },
    { id: `B|a.jpg|120|${NEW}`, image: 'a.jpg', grader: NEW, gt_wagner: '2' }
  ]
  const out = await run(log, {})
  ck('a collision leaves one row', out.log.length === 1, String(out.log.length))
  ck('and keeps the one carrying more data',
     out.log[0].culture_positive === true && out.log[0].outcome === 'healed', JSON.stringify(out.log[0]))
  ck('the surviving row has the new id', out.log[0].id === `B|a.jpg|120|${NEW}`, out.log[0].id)
}
{
  const log = [
    { id: `B|a.jpg|120|${OLD}`, image: 'a.jpg', grader: OLD },
    { id: `B|a.jpg|120|${NEW}`, image: 'a.jpg', grader: NEW, gt_wagner: '2', culture_positive: false, outcome: 'healed' }
  ]
  const out = await run(log, {})
  ck('the fuller row wins whichever side it is on',
     out.log.length === 1 && out.log[0].outcome === 'healed', JSON.stringify(out.log))
}

// ── the chosen grader in step B, and the formulary attribution ─────────────
{
  const out = await run([], {}, `localStorage.setItem('wound_vision_grader', ${JSON.stringify(OLD)}); labGrader = ${JSON.stringify(OLD)};
    localStorage.setItem('wound_vision_formulary_v1', JSON.stringify({ by: ${JSON.stringify(OLD)}, source: 'NAG' }))`)
  const after = await pg.evaluate(`({
    picked: labGrader,
    formulary: JSON.parse(localStorage.getItem('wound_vision_formulary_v1') || '{}').by
  })`)
  ck('the grader chosen in step B is renamed', after.picked === NEW, after.picked)
  ck('the formulary attribution is renamed', after.formulary === NEW, after.formulary)
}

/* ── the misspelling is corrected the same way, and on the same pass ──────────────────────
   A name that is only fixed in the dropdown leaves every row that person already graded under
   the old spelling, and the readiness table then shows one grader as two. */
{
  const log = [
    { id: 'B|a.jpg|120|Dr Azfar', image: 'a.jpg', grader: 'Dr Azfar', gt_wagner: '2' },
    { id: `B|b.jpg|120|${OLD}`, image: 'b.jpg', grader: OLD, gt_wagner: '3' }
  ]
  const out = await run(log, { 'a.jpg|120': { w: '2', r: { grader: 'Dr Azfar' } } })
  ck('the misspelled grader is corrected', out.log.every(r => r.grader !== 'Dr Azfar'),
     JSON.stringify(out.log.map(r => r.grader)))
  ck('to the full correct name',
     out.log.some(r => r.grader === 'Dr Arfa Zhafran bin Arshad'), JSON.stringify(out.log.map(r => r.grader)))
  ck('and their row ids follow',
     out.log.some(r => r.id === 'B|a.jpg|120|Dr Arfa Zhafran bin Arshad'), JSON.stringify(out.log.map(r => r.id)))
  ck('their ticks follow too',
     out.labels['a.jpg|120'].r.grader === 'Dr Arfa Zhafran bin Arshad', JSON.stringify(out.labels))
  ck('both corrections happen on one pass', out.r.ids === 2, JSON.stringify(out.r))
}

/* ── the new grader ───────────────────────────────────────────────────────────────────── */
ck('the orthopaedic grader is on the list',
   await pg.evaluate(`GRADERS.includes('Dr Arajeendra Prasad')`))
ck('the corrected name is on the list',
   await pg.evaluate(`GRADERS.includes('Dr Arfa Zhafran bin Arshad')`))
ck('the misspelling is not on the list', await pg.evaluate(`!GRADERS.includes('Dr Azfar')`))
ck('every grader gets a usable column heading',
   await pg.evaluate(`GRADERS.map(shortName).join('|')`) === 'Naim|Farah|Arfa|Arajeendra',
   await pg.evaluate(`GRADERS.map(shortName).join('|')`))
ck('no two graders share a column heading',
   await pg.evaluate(`new Set(GRADERS.map(shortName)).size === GRADERS.length`))

// ── the dropdown no longer offers the long name ────────────────────────────
ck('the grader list offers the short name', await pg.evaluate(`GRADERS.includes(${JSON.stringify(NEW)})`))
ck('the grader list no longer offers the long name', await pg.evaluate(`!GRADERS.includes(${JSON.stringify(OLD)})`))
ck('no page errors', errs.length === 0, errs[0])

console.log(`\n${pass} of ${pass + fail} grader-rename assertions passed`)
await b.close()
process.exit(fail ? 1 : 0)
