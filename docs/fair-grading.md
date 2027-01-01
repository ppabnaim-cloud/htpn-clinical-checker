# Fair grading

Study team tab, foot wounds only, folded under the line **Two graders check each other**. Tap it to open. Two graders give a Wagner grade to the same photographs without seeing
the AI answer, each other's answers or the file name. A third person settles the ones they differ on.

## Order of work
1. Reset the old training data on every grading device, with a backup.
2. Have the definitions signed off. Until then the screen says they are not. Put the name and date in `FAIR_SIGNED`.
   Print the sheet with `node docs/make-wagner-signoff.mjs out.pdf`.
3. Grade about 20 photographs together, to agree on what the words mean. Leave these out of the study set.
4. Each grader adds the same original files and grades alone.
5. Each saves a grades file. Add both on one device.
6. A third person settles the differences. Then press *Use final grades for training*.

## Working limits (ours, not from a published source)
| Limit | Value |
|---|---|
| Shortest look before saving | 4 s |
| Pause after quick answers | 5 in a row under 8 s |
| Break reminder | 25 photographs or 20 minutes |
| Stop for the day | 100 photographs (a reminder, not a block) |
| Photographs shown twice | about 1 in 10, at least 20 apart |

They are in `FAIR` in `dfu/index.html`.

## What it reports
Quadratic-weighted kappa on photographs that both could grade. The 95 % interval resamples patients
(1,000 times), using the case number read from the file name. Nothing is shown until both have finished.
"Cannot be graded" is counted separately and never turned into a grade.

## What it does not do
- It does not make a photo grade a bedside grade. Grades 1 to 3 depend on probing.
- It is not tamper-proof. The answers sit in the browser and a name is chosen, not signed in with.

Checks: `node docs/fair-grading-check.mjs`

## File names

The file name is stored, exported and sent to the Google Sheet, because it is what matches one grader's answer
to another's. From v11.89 a photo is not added if its name looks like an IC number, or like a person's name
("bin", "binti", "bt", "a/l", "Encik", "Puan", "Mr" and similar). The same rule applies to an imported case log
and an added grader's file. **An ordinary name ("Ahmad.jpg") or a hospital number is not recognised**, so rename
every photo with a study code, such as `P014_1.jpg`, before it reaches the graders. Rename once and give every
grader the same files. Rows and grades saved before v11.89 are not changed. Checked by `docs/file-name-check.mjs`.
