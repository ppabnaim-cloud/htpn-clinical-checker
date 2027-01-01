# The help bubble

A round button at the bottom right of the disclaimer page and of Home, on the foot side only. It rises gently
until it has been opened once, and keeps still for anyone whose device asks for less motion. Shown to everyone
since v11.95: the project lead decided on 1 January 2027 that the guide does not need a signature.

The bubbles that drift up behind and inside the disclaimer card are separate, and only decoration. They follow
the opening page of the BLS platform. Tests: `node docs/bubbles-check.mjs`.

## What it does

- Four ready questions and a box to type one, in English and Malay.
- It is not an AI. A question is matched on the device against the user guide, and the guide's own words are
  shown with their page. It writes no sentence of its own, so it cannot invent an answer.
- Not in the guide: it says so and offers the ready questions.
- A question about a diagnosis, a grade, a medicine or treatment is refused.
- Something that looks like an IC number, or a name with "bin", "binti", "a/l", "Puan" and so on, is removed.
  **An ordinary name cannot be recognised**, which is why the warning never leaves the screen.
- Nothing typed is sent, saved or counted.

## Changing the guide

1. Edit the words in `dfu/help/guide.js`, both languages, and raise `VERSION`.
2. `node docs/make-user-guide.mjs` rebuilds the two PDFs in `dfu/help`, which the window links to.
3. `node docs/help-check.mjs`, then publish.

## How well it finds the answer

Measured on made-up questions in both languages (`docs/help-questions.mjs`). On 34 questions it had never been
adjusted for, 26 were right the first time. Most misses said "not in the guide" when the answer was there. No
clinical question was answered. The questions were written by the author of the search, so real users will
do worse. Collect theirs on paper, add them to that file, and adjust the search words in `help.js`.
