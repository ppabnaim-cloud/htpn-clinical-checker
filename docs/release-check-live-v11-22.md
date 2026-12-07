# Live release check — v11.22

Run against the deployed Wound Vision app on 2026-12-07.

- **Target:** https://htpn-clinical-checker.vercel.app/dfu/
- **Commit under test:** `fc33dd0` — "v11.22: healing progress - two dated photographs, percentage area reduction"
- **Build stamp served:** `2026-12-07 · v11.22`
- **Command:** `node docs/release-check.mjs --expect v11.22 https://htpn-clinical-checker.vercel.app/dfu/`
- **Result:** 80 of 80 checks passed, exit code 0.

No application code was changed. Console output verbatim below.

```

Wound Vision release check
  target : https://htpn-clinical-checker.vercel.app/dfu/
  expect : v11.22

  build stamp served: build 2026-12-07 · v11.22
  tf backend: webgl
  samples found: 7
    sample 1: abstained (confidence below the threshold)
    sample 2: Image-pattern estimate: 84 %
    sample 3: Image-pattern estimate: 76 %
    sample 4: abstained (confidence below the threshold)
    sample 5: Image-pattern estimate: 8 %
    sample 6: Image-pattern estimate: 79 %
    sample 7: Image-pattern estimate: 74 %
  grading sub-tabs: Wagner0/5 | Texas0/4 | Antibiotic0/8

  states visited: 18

  seeded log: 6 rows rendered, 1 agreement chip(s)
    | clinician W3 RC_101.JPG · 12/6/2026, 12:23:50 PM · still needs culture, outcome, skin type
    | clinician W3 RC_102.JPG · 12/5/2026, 12:23:50 PM · Staph aureus
    | model suspected · clinician W3 RC_103.JPG · 12/4/2026, 12:23:50 PM · E. coli agrees with C&S
    | model none · clinician W3 RC_104.JPG · 12/3/2026, 12:23:50 PM · still needs culture, outcome
    | clinician W3 RC_140.JPG · 10/28/2026, 12:23:50 PM · still needs culture, outcome, skin type
    | clinician ? RC_105.JPG · 12/2/2026, 12:23:50 PM · still needs culture, outcome

  source scan (comments stripped) — advisory, never fails the run:
    ok    "likelihood of infection" appears only in comments
    ok    "0 of 5 criteria seen here" appears only in comments
    ok    "The model declined to classify this image" appears only in comments
    nothing reachable found outside comments

  ────────────────────────────────────────────────────────────────────────
  PASS  build stamp is v11.22
  PASS  build stamp is visible to a tester
  PASS  segmentation model loads
  PASS  at least one sample present
  PASS  sample 1 finishes inference
  PASS  sample 2 finishes inference
  PASS  sample 3 finishes inference
  PASS  sample 4 finishes inference
  PASS  sample 5 finishes inference
  PASS  sample 6 finishes inference
  PASS  sample 7 finishes inference
  PASS  examiner-confirmed severe sign still escalates
  PASS  three grading sub-tabs render
  PASS  wagner tab asks 5 questions
  PASS  texas tab asks 4 questions
  PASS  abx tab asks 8 questions
  PASS  visible: "Image-pattern estimate"
  PASS  visible: "no IWGDF criterion assessed yet"
  PASS  visible: "require clinical examination and are not in any photograph"
  PASS  visible: "not independent evidence of infection"
  PASS  visible: "What is this estimate, and what was it trained on?"
  PASS  visible: "slough fraction > 0.10 OR necrosis fraction > 0.15"
  PASS  visible: "LIKELY INFECTION"
  PASS  visible: "AWAITING YOUR EXAMINATION"
  PASS  visible: "This screen can reach two of"
  PASS  visible: "Peri-wound erythema beyond 0.5 cm"
  PASS  visible: "no detector is trained yet"
  PASS  visible: "clinical examination"
  PASS  visible: "either is severe"
  PASS  visible: "1,000 everyday object classes"
  PASS  visible: "not whether the wound is infected"
  PASS  never visible: "likelihood of infection"
  PASS  never visible: "0 of 5 criteria seen here"
  PASS  never visible: "flagged by the model"
  PASS  never visible: "no signs of infection"
  PASS  never visible: "The model declined to classify this image"
  PASS  no page errors
  PASS  no console errors
  PASS  no failed requests
  PASS  no HTTP >= 400
  PASS  the case-log storage key is readable
  PASS  seeded log renders its rows
  PASS  no "model ?" placeholder
  PASS  an incomplete row says what it needs
  PASS  exactly one agreement chip, on the row with culture AND prediction
  PASS  storage note leads with the risk
  PASS  storage note reports Sheet coverage
  PASS  storage note separates export from send
  PASS  no page or console errors with a populated log
  PASS  the readiness table fits its card on a desktop
  PASS  the readiness table has a line for ungraded images
  PASS  the case-log tile names its unit as rows
  PASS  the case-log tile also gives the image count
  PASS  the tissue tile says cases, not class ticks
  PASS  the bare Graders tile is gone
  PASS  targets differ by class rather than one blanket number
  PASS  signs that can escalate care are held to a higher target than ordinary classes
  PASS  every target states its basis
  PASS  the table says the target does not size a training set
  PASS  no sideways page scroll at 390px · findings
  PASS  no sideways page scroll at 390px · grading
  PASS  no sideways page scroll at 390px · healing
  PASS  no sideways page scroll at 390px · study team
  PASS  no sideways page scroll at 390px · dashboard
  PASS  the readiness table scrolls inside its card on a phone
  PASS  a grader is asked which side the wound is on
  PASS  the side question offers left and right
  PASS  side sits with the site it qualifies
  PASS  side is a case-log column
  PASS  the healing tab is reachable without the study-team passcode
  PASS  no ruler scale on a photograph means no healing measurement
  PASS  an outline too small to measure means no healing measurement
  PASS  the later photograph must be dated after the earlier one
  PASS  half the area gone in four weeks reads as on track
  PASS  a change below the noise floor is not reported as progress
  PASS  a wound that grew reports a negative reduction
  PASS  a short interval is not read against the four-week benchmark
  PASS  a missing ruler is reported on the first capture, not the second
  PASS  the healing screen says a photograph cannot be given a scale afterwards
  PASS  the healing screen does not headline a tissue percentage
  ────────────────────────────────────────────────────────────────────────
  80 of 80 checks passed

```

Exit code: `0`
