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

## Tissue culture

Tap **Culture** in a row: status (not sent, sent, result pending, result received), the two dates, what grew, and what it
is sensitive and resistant to. These are the same fields as step B and the case log, so there is one answer, not three.

- **Awaited** counts images with a specimen sent and no result. Tapping it lists them, longest wait first.
- "Result received" cannot be saved without a result. "No growth" is a negative result. "Not sent" is not.
- **One specimen, several photos.** Tick the photos it belongs to. They share a specimen ID. Count specimen IDs, not
  images, when you work out how many cultures were positive.
- **A late culture updates its row in the Google Sheet**, if the Sheet runs the script of January 2027 or later
  (`docs/sheet-sync.gs`). Only the culture columns change, and only when the app's copy is newer (`culture_at`). Grades,
  second grades and outcomes already in the Sheet are not changed. If automatic sending is off, the list says how many rows
  are behind and offers "Update the Sheet". An image nobody has graded has no row yet.

## MRN

The MRN identifies a patient. It is kept in a store of its own in this browser (`wv_mrn_v1`) and is hidden until "Show MRNs".

- It is **not** in the Excel file, the copy for Sheets, the Google Sheet, the case log file or the training backup.
- **Download MRN list** is the only way out. Keep that file on a hospital computer. "Bring back an MRN list" reads it again.
- Clearing the browser or resetting the training data deletes every MRN.
- An I.C. number or a name is refused.
- The study-team passcode is not a security control. Anyone who can open this browser can see the MRNs, so lock the device.

## What to know

- **Blind grading comes first.** While two graders are still working apart, every grade reads "Hidden", also in the
  Excel file. An image they differ on stays hidden until it is settled.
- "Two graders, not hidden from each other" means step B, where the second grader can see the first grade. It gives a
  ground truth, but must not be used to work out agreement.
- The list is this device's. Images from another device appear when its case log is imported, if they have a grade.
- Images added before v11 and never graded have no wound type, and are counted as foot images.
- Remove an image in step B and it leaves the list. Resetting the training data empties it.
- No photo is stored or exported. Image names are, so a name must not identify a patient.

`node docs/master-list-check.mjs` and `node docs/culture-check.mjs` test all of this with made-up data. `dfu/xlsx.js` makes the Excel file in the
browser, for this list and for the Usage page.
