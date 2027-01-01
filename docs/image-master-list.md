# The image master list

On the foot Dashboard. One row for each image added in step A on this device, graded or not. It answers one
question: how many images still need a ground truth.

## Status

| Status | Meaning |
|---|---|
| Ground truth ready | Two graders chose the same Wagner grade, or a third person settled it |
| Second grader needed | One grade only |
| Both graded, not compared yet | Blind grading: both have read it, the round is not finished |
| Graders differ | A third person has to settle it |
| Not graded | Nobody has graded it |
| Cannot be graded | Both graders, or the third person, said so. It leaves the count |

Pending = all images, less those ready and those that cannot be graded.

The two-grader rule is a working rule for this study, not taken from a published source. Change it with the study team.

## What to know

- **Blind grading comes first.** While two graders are still working apart, every grade reads "Hidden", also in the
  Excel file. An image they differ on stays hidden until it is settled.
- "Two graders, not hidden from each other" means step B, where the second grader can see the first grade. It gives a
  ground truth, but must not be used to work out agreement.
- The list is this device's. Images from another device appear when its case log is imported, if they have a grade.
- Images added before v11 and never graded have no wound type, and are counted as foot images.
- Remove an image in step B and it leaves the list. Resetting the training data empties it.
- No photo is stored or exported. Image names are, so a name must not identify a patient.

`node docs/master-list-check.mjs` tests all of this with made-up data. `dfu/xlsx.js` makes the Excel file in the
browser, for this list and for the Usage page.
