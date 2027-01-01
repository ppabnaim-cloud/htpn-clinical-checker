/* Answers the foot form (Grading, v12.2) the way a finger does, for the other checks.
   answer(page, 'depth', 'tendon')   opens that question if the screen shows one at a time, and taps the answer.
   show(page)                        goes to the result.                                                       */
const free = p => p.waitForFunction('Date.now() > gLock + 20')
export const answer = async (p, id, v) => {
  await free(p); if (!(await p.evaluate('gRoom.matches'))) await p.evaluate(id => formGo(id), id)
  await p.click(`#gForm [data-q="${id}"][data-v="${v}"]`); await p.waitForTimeout(190); await free(p)
}
export const show = async p => { await free(p); if (!(await p.evaluate('gRoom.matches'))) await p.evaluate(`formGo('result')`) }
