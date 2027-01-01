# The help bubble

A round button at the bottom right of the disclaimer page and of Home, on the foot side only. It rises gently
until it has been opened once, and keeps still for anyone whose device asks for less motion. From v11.87, **hidden** until the user
guide is signed. To look at it before then: `/dfu/?arm=dfu&help=draft`. It is marked as a draft there.

## What it does

- Four ready questions and a box to type one, in English and Malay.
- It is not an AI. A question is matched on the device against the user guide, and the guide's own words are
  shown with their page. It writes no sentence of its own, so it cannot invent an answer.
- Not in the guide: it says so and offers the ready questions.
- A question about a diagnosis, a grade, a medicine or treatment is refused.
- Something that looks like an IC number, or a name with "bin", "binti", "a/l", "Puan" and so on, is removed.
  **An ordinary name cannot be recognised**, which is why the warning never leaves the screen.
- Nothing typed is sent, saved or counted.

## Switching it on

1. The approver signs page 5 of the PDF and ticks the pages. Page 6 (the window's own words) must be among them. Malay also needs a language check.
2. In `dfu/help/guide.js`, fill in `APPROVED` for that language: name, post and date; the pages ticked; and the
   code printed at the foot of the signed PDF.
3. `node docs/make-user-guide.mjs dfu/help` puts the final PDF beside the app, for the "Open the guide" link.
4. `node docs/help-check.mjs`, then publish.

Each language is switched on by itself, and only the ticked pages are quoted. If any word changes afterwards
the code no longer matches, and that language goes back into hiding until it is signed again.

## How well it finds the answer

Measured on made-up questions in both languages (`docs/help-questions.mjs`). On 34 questions it had never been
adjusted for, 26 were right the first time. Most misses said "not in the guide" when the answer was there. No
clinical question was answered. The questions were written by the author of the search, so real users will
do worse. Collect theirs on paper, add them to that file, and adjust the search words in `help.js`.
