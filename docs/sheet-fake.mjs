/* docs/sheet-sync.gs loaded from its real file and run against a Sheet made of arrays. Used by the checks.
   harness({ like: true }) also turns text into dates, numbers and TRUE or FALSE, as Google Sheets does. */
import { readFileSync } from 'fs'
const turn = v => typeof v !== 'string' ? v : /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v) : /^(true|false)$/.test(v) ? v === 'true' : /^\d{1,15}$/.test(v) ? Number(v) : v.replace(/^'/, '')
function makeSheet(name, like){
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
            row.forEach((val, j) => { g[ri][c - 1 + j] = like ? turn(val) : val })
          })
        },
        setFontWeight(){ return this }
      }
    },
    grid: g
  }
}

export function harness({ like } = {}){
  const sheets = { __case: makeSheet('cases', like) }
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

export const post = (api, body) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(body) } }).body)

