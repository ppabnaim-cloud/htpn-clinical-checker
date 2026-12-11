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
import { readFileSync } from 'fs'

let pass = 0, fail = 0
const ck = (n, ok, d) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`) }

function makeSheet(name){
  const g = []                                    // g[r][c], 0-based
  return {
    name,
    getLastColumn: () => g.reduce((m, r) => Math.max(m, r.length), 0),
    getLastRow: () => g.length,
    setFrozenRows(){}, 
    getRange(r, c, nr, nc){
      return {
        getValues(){
          const out = []
          for (let i = 0; i < nr; i++){
            const row = []
            for (let j = 0; j < nc; j++) row.push((g[r - 1 + i] || [])[c - 1 + j] ?? '')
            out.push(row)
          }
          return out
        },
        setValues(v){
          v.forEach((row, i) => {
            const ri = r - 1 + i
            g[ri] = g[ri] || []
            row.forEach((val, j) => { g[ri][c - 1 + j] = val })
          })
        },
        setFontWeight(){ return this }
      }
    },
    grid: g
  }
}

function harness(){
  const sheets = { __case: makeSheet('cases') }
  const ss = {
    getSheets: () => [sheets.__case],
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = makeSheet(n))
  }
  const out = {}
  const sandbox = {
    SpreadsheetApp: { openById: () => ss },
    LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: t => ({ setMimeType: () => ({ body: t }) })
    },
    sheets, out
  }
  const src = readFileSync(new URL('./sheet-sync.gs', import.meta.url), 'utf8')
  const fn = new Function('SpreadsheetApp', 'LockService', 'ContentService',
                          src + '\nreturn { doPost: doPost, doGet: doGet };')
  return { api: fn(sandbox.SpreadsheetApp, sandbox.LockService, sandbox.ContentService), sheets }
}

const post = (api, body) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).body)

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
