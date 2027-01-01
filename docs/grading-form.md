# The foot form on Grading (v12.2)

Design prompts 2 ("a form that prevents mistakes") and 4 ("the two-minute assessment"), foot side only.
Findings and the pressure injury side are unchanged.

## What it does

- **One run of ten questions**, instead of lists spread over Wagner, Texas and Antibiotic: site and side (foot map),
  depth, probe-to-bone, abscess or osteomyelitis, gangrene, infection, redness, sepsis signs, blood supply, penicillin allergy.
- **Phone (under 700 px):** one question fills the screen and one tap answers it. A check page lists every answer before the result.
- **Tablet and computer:** all questions on one page. From 1100 px the results stay beside them.
- **Break in the skin is part of the depth question.** "No break in the skin" removes probing.

## Four states, never mixed

| State | Stored as | Read by the rules as |
|---|---|---|
| Present, or a measured option | its own value | that finding |
| Not present | its own value | absent |
| Unable to check | `nc` (`nd` for the probe, `unk` for blood supply, as before) | not known |
| Not checked | nothing | not known |

The reason for "unable" is kept as `why:<question>`. It is printed in the note and no rule reads it.

## What changed in the results

- **Wagner 0, 1 and 2 are "Not settled"** until abscess or osteomyelitis and probe-to-bone are known (probe-to-bone is not asked when the skin
  is intact). Before this, "Not done" for the probe left a firm Wagner 1.
  The label underneath is unchanged and is shown as "your answers so far fit Wagner 1, but a higher grade is not ruled out".
- **No antibiotic result** when infection, redness, sepsis signs, abscess, depth or gangrene could not be checked.
- For every combination of the old answers (103,680) the Wagner, Texas, infection and urgency labels are identical to v12.1.

## Answers that do not fit

The form asks once and never blocks: superficial depth with a positive probe; depth to bone with a negative probe;
"not infected" with an abscess, a positive probe or redness beyond 2 cm. For the two probe pairs the note says "PLEASE CHECK",
or "Confirmed by the examiner". The three "not infected" pairs stay a conflict, and give no antibiotic result, even when confirmed.

These follow from the definitions already in the app. No new clinical limit was added. A further limit needs an approved source.

## Times

Counted on a made-up patient at phone size: the old flow took 46 taps, 12.6 screens of scrolling and 84 typed letters.
The same case on the built form took 26 taps, 4.9 screens and no typing (the drawing had estimated 23 taps). **Times are estimates until real staff test them** (prompt 6).

## Tests

`node docs/form-check.mjs` (add `--url` for the live page). Other checks answer the form through `docs/form-helper.mjs`.
