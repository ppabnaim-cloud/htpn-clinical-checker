# Who may use the AI in the Clinical Document Checker

The Clinical Document Checker (the site's first page) uses Claude and Groq on the hospital account. Until
31 December 2026 both addresses answered anyone. They now answer signed-in staff only. Wound Vision uses
neither.

| Address | Now |
|---|---|
| `/api/claude`, `/api/groq` | Staff sign-in, this site's own page only, with the limits below |
| `/api/staff` | Signs in and out |
| `/api/whisper`, `/api/assemblyai` | Removed; nothing used them |

## The staff password

`STAFF_PASSWORD` in Vercel, project `htpn-clinical-checker`, type Secret, Production, 12 characters or more.
Then redeploy. It is separate from `STATS_PASSWORD`, which opens the private Usage page. Without it, or with a
shorter one, the AI stays off. Changing it signs everyone out. A sign-in lasts 12 hours on that device.

To see where it stands, open `/api/staff`: `setup` means this deployment has no usable
password, and says whether it is missing or shorter than 12 characters; `out` means it is set and you are not signed in; `in` means you are.

It is one shared password, so it cannot say who used the AI. Change it when someone leaves.

## Limits

| | Limit |
|---|---|
| Claude | 300 requests a day, everyone together; one model; 3,000 tokens an answer; 40,000 characters and 5 pictures a request |
| Groq | 100 voice notes a day, everyone together |
| Wrong passwords | 50 in ten minutes, everyone together |
| File size | about 4 MB a voice note and 3 MB a picture, set by Vercel |

The daily limits are in `api/_staff.js`. Days are Malaysian days. If the database cannot be reached the
limits still apply, more loosely. They are a safety net; the spending limit in the Anthropic and Groq accounts
is the real one.

## Old copies of the site

Vercel can keep earlier deployments online with the old code and the old keys. Only new keys close those:
make new keys at Anthropic and Groq, put them in Vercel, redeploy, then delete the old ones there. Delete the
AssemblyAI key as well.

## When the AI does not run

The page used to show a stand-in result under the heading "AI-generated SOAP note", with the same two diagnosis
codes for every patient. It now says that the AI did not run, shows no result, and marks the document
"Written without AI analysis".

## What this does not solve

Text, voice notes and pictures still go to Anthropic and Groq. Whether patient documents may be sent there is a
decision for the hospital, not for a password.

`node docs/ai-access-check.mjs` tests all of this without sending or spending anything.
