/* The Apps Script, run against a fake Sheet.
 *
 *   node docs/sheet-sync-check.mjs
 *
 * docs/sheet-sync.gs runs on Google's servers, where nothing in this repository can reach it,
 * so its logic was the one part of the Sheet route that had never been executed by a check at
 * all — it was reviewed by reading. This loads the real file, gives it a SpreadsheetApp made of
 * arrays, and drives doPost the way the app does. It tests the script's arithmetic, not
 * Google: authorisation, deployment and quota are still only provable against the real thing.
 */
import { harness, post } from './sheet-fake.mjs'

let pass = 0, fail = 0
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`) }

const COLS = ['device', 'arm', 'sittings', 'tab.findings']
const line = (device, sittings, findings, arm) =>
  ({ kind: 'usage', columns: COLS, row: { device, arm: arm || 'dfu', sittings, 'tab.findings': findings } })

// ── a usage line goes to its own tab, not the case log ──────────────────────
{
  const { api, sheets } = harness()
  const r = post(api, line('DAAA111', 3, 7))
  ck('a usage line is accepted', r.usage === true && !r.error, JSON.stringify(r))
  ck('it goes to a tab named usage', !!sheets.usage, Object.keys(sheets).join(','))
  ck('it does not touch the case log', sheets.__case.grid.length === 0, JSON.stringify(sheets.__case.grid))
  ck('the header row is written', (sheets.usage.grid[0] || []).join(',') === COLS.join(','),
     JSON.stringify(sheets.usage.grid[0]))
  ck('the values land under their own headings',
     sheets.usage.grid[1].join(',') === 'DAAA111,dfu,3,7', JSON.stringify(sheets.usage.grid[1]))
}

// ── one row per device, updated in place ────────────────────────────────────
{
  const { api, sheets } = harness()
  post(api, line('DAAA111', 1, 1))
  post(api, line('DBBB222', 1, 2))
  const r = post(api, line('DAAA111', 9, 9))
  ck('sending the same device twice updates rather than appends',
     sheets.usage.grid.length === 3, `${sheets.usage.grid.length - 1} data rows`)
  ck('the reply says it updated', r.updated === true && r.added === 0, JSON.stringify(r))
  ck('the updated row holds the new numbers',
     sheets.usage.grid[1].join(',') === 'DAAA111,dfu,9,9', JSON.stringify(sheets.usage.grid[1]))
  ck('the other device is untouched',
     sheets.usage.grid[2].join(',') === 'DBBB222,dfu,1,2', JSON.stringify(sheets.usage.grid[2]))
  ck('a second device is reported as added', post(api, line('DCCC333', 1, 1)).added === 1)
}

// ── a counter added later extends the headers, it does not shift the data ───
{
  const { api, sheets } = harness()
  post(api, line('DAAA111', 1, 1))
  const grown = COLS.concat(['heal.compare'])
  const r = post(api, { kind: 'usage', columns: grown,
                        row: { device: 'DAAA111', arm: 'dfu', sittings: 2, 'tab.findings': 2, 'heal.compare': 5 } })
  ck('a new counter is added as a new column', r.newColumns.join(',') === 'heal.compare', JSON.stringify(r.newColumns))
  ck('the existing columns keep their order',
     sheets.usage.grid[0].join(',') === grown.join(','), JSON.stringify(sheets.usage.grid[0]))
  ck('the new value lands in the new column',
     sheets.usage.grid[1].join(',') === 'DAAA111,dfu,2,2,5', JSON.stringify(sheets.usage.grid[1]))
}

// ── refusals ────────────────────────────────────────────────────────────────
{
  const { api } = harness()
  const r = post(api, { kind: 'usage', columns: COLS, row: { arm: 'dfu', sittings: 1 } })
  ck('a line with no device id is refused', r.usage === true && /device/.test(r.error || ''), JSON.stringify(r))
}

// ── cases still work, and are still deduplicated by id ──────────────────────
{
  const { api, sheets } = harness()
  const cols = ['id', 'image', 'gt_wagner']
  const r1 = post(api, { columns: cols, rows: [{ id: 'B|x|naim', image: 'a.jpg', gt_wagner: '2' }] })
  const r2 = post(api, { columns: cols, rows: [{ id: 'B|x|naim', image: 'a.jpg', gt_wagner: '2' }] })
  ck('a case is still written to the first sheet', r1.added === 1 && sheets.__case.grid.length === 2, JSON.stringify(r1))
  ck('the same case is not written twice', r2.added === 0, JSON.stringify(r2))
  ck('a case push creates no usage tab', !sheets.usage, Object.keys(sheets).join(','))
}

// ── a culture that arrives later ────────────────────────────────────────────
{
  const { api, sheets } = harness({ like: true }), g = sheets.__case.grid
  const cols = ['id', 'image', 'gt_wagner', 'specimen_date', 'organisms', 'culture_positive', 'grader', 'culture_status', 'culture_at']
  const row = (id, o, at, x) => ({ id, image: 'a.jpg', gt_wagner: '2', specimen_date: '2026-12-20', organisms: o, culture_positive: o ? 'true' : '', grader: 'Grader A', culture_status: o ? 'Result received' : 'Sent', culture_at: at, ...x })
  post(api, { columns: cols, rows: [row('B|a|A', '', 20261220010101), row('B|b|A', '', '')] })
  g[0].push('my note'); g[1].push('KEEP'); g[2].push('KEEP 2'); g[1][1] = 'typed by hand'
  const before = JSON.stringify(g[2]), r = post(api, { columns: cols, rows: [row('B|a|A', 'Proteus', 20270102030405, { gt_wagner: '4', grader: 'Somebody else' })] })
  ck('a later culture updates the row it belongs to', r.updated === 1 && r.added === 0 && g.length === 3 && g[1][4] === 'Proteus' && g[1][7] === 'Result received' && g[1][5] === true, JSON.stringify([r, g[1]]))
  ck('and changes no grade, no grader, no hand-typed cell and no added column', g[1][2] === 2 && g[1][6] === 'Grader A' && g[1][1] === 'typed by hand' && g[1][9] === 'KEEP', JSON.stringify(g[1]))
  ck('the other rows are untouched', JSON.stringify(g[2]) === before)
  ck('the same again changes nothing', post(api, { columns: cols, rows: [row('B|a|A', 'Proteus', 20270102030405)] }).updated === 0)
  ck('an older copy from another device cannot undo it', post(api, { columns: cols, rows: [row('B|a|A', '', 20261220010101), row('B|a|A', '', '')] }).updated === 0 && g[1][4] === 'Proteus')
  ck('a row sent before this was kept can still be updated', post(api, { columns: cols, rows: [row('B|b|A', 'No growth', 1)] }).updated === 1 && g[2][4] === 'No growth')
  ck('a result taken back is taken back', post(api, { columns: cols, rows: [row('B|a|A', '', 20270103000000)] }).updated === 1 && g[1][4] === '')
  const m = post(api, { columns: cols, rows: [row('B|b|A', 'Serratia', 20270104000000), row('B|c|A', 'Candida', 20270104000000), row('B|c|A', 'Candida', 20270104000001)] })
  ck('new and later rows in one sending', m.updated === 1 && m.added === 1 && g.length === 4, JSON.stringify(m))
  const f = post(api, { columns: cols, rows: [row('B|a|A', '=IMPORTXML("x")', 20270105000000)] }); ck('text that looks like a formula is kept as text', f.updated === 1 && g[1][4] === '=IMPORTXML("x")', JSON.stringify(g[1][4]))
}
{
  const { api, sheets } = harness({ like: true }), g = sheets.__case.grid, old = ['id', 'organisms', 'gt_wagner'], now = old.concat(['culture_status', 'culture_at'])
  post(api, { columns: old, rows: [{ id: '1', organisms: '', gt_wagner: '3' }] })
  const r = post(api, { columns: now, rows: [{ id: '1', organisms: 'Proteus', gt_wagner: '1', culture_status: 'Result received', culture_at: 20270102030405 }] })
  ck('a sheet made before these columns gains them, and the row is updated', r.newColumns.join() === 'culture_status,culture_at' && r.updated === 1 && g[1].join() === '1,Proteus,3,Result received,20270102030405', JSON.stringify(g))
  ck('an app from before this changes nothing', post(api, { columns: old, rows: [{ id: '1', organisms: '', gt_wagner: '3' }] }).updated === 0 && g[1][1] === 'Proteus')
}

// ── the reply the app uses to spot an old deployment ────────────────────────
{
  const { api } = harness()
  ck('every usage reply is marked so the app can tell a new script from an old one',
     post(api, line('DAAA111', 1, 1)).usage === true)
  ck('a case reply is not marked as a usage reply',
     post(api, { columns: ['id'], rows: [{ id: '1' }] }).usage === undefined)
}

console.log(`\n${pass} of ${pass + fail} sheet-script assertions passed`)
process.exit(fail ? 1 : 0)
