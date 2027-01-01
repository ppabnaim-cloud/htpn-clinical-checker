# The visitor counter

Counts how many people open Wound Vision and how many assess a wound with it. From v11.75.
Counting starts from zero on the day the database is connected. No earlier figures exist.

## What each figure means

| Figure | Rule |
|---|---|
| Visit | The app is opened. One per browser in 30 minutes, so a refresh adds nothing |
| First or return visit | A return is the same browser coming back after 30 minutes or more, known by the number it was given before. From v12.0 |
| Different browsers | An estimate: one person may use two devices, and a shared ward device counts as one |
| Findings used | A photo is read there, the user's own or a demo |
| Own photo or demo | Which of the two was read on Findings. A visit can do both. From v12.0 |
| Grading used | A question is answered |
| Referral used | The note is opened. Beside it: copied, printed or saved as PDF |
| Healing used | A photo is added. Beside it: the result printed or saved as PDF |
| Started | The user's own photo is opened on Findings, or a Grading question is answered |
| Completed | A grade is reached **and** the referral note is copied or printed, "Finish this case" is confirmed, or the study team saves the grade. Once per assessment |
| Completion rate | Completed divided by started, always shown with both numbers |

Home shows seven numbers: visits, the four tabs, and the downloads of Referral and Healing. It never shows a
number of users, and the public address does not give one. All are
totals since counting began, so they only rise. A tab counts once per browser in 30 minutes, like a visit. Tabs
have been counted since v11.96, so they start later than visits. The Antibiotic tab is not counted: it follows
from Grading.

The private page shows the same seven, in the same words, for any dates, and five things that can change a decision:
the trend, where people stop, own or demo photo, first or return visit, and phone or computer. Since v12.0 the
browser's language, how an assessment was completed and the users of each tab are no longer collected, because
nobody would act on them. The older figures stay in the database, unread.

The Dashboard's "Use of the app" panel, which counted taps on one device, left the foot side in v12.0. It could not
agree with these figures. What a device had tallied stays in its browser. The pressure injury side keeps its panel.

Details that matter when reading them:

- An assessment is counted on the day it was started, even if it is finished after midnight. Completed
  can therefore never exceed started. Days are Malaysian days.
- Another photo opened on Findings is another assessment, unless it is taken with the case's own photo
  button, or the user says it is the same patient.
- The pressure injury side has no referral note and no finish button. Only a study team save completes
  an assessment there, so its completion rate will look low.
- Demonstration pictures and photos on Healing are not assessments.
- They are on Home, which only the diabetic foot side has. Both sides are counted in them. The
  card stays hidden until a database is connected; after that, a failure reads "not available".

## Left out

Robots, pages driven by test programs, test copies of the site, and any device marked "This is my device"
on the private page. Marking a device does not remove what it has already added. The patient's own wound
record (`/dfu/patient/`) is not counted at all.

## What is stored

Totals only, in a small Redis database that only the server functions can reach. Different browsers are held
in a HyperLogLog, a form that gives the number of different browsers (within about 1 %) and cannot list
them. Each browser holds a random number in a private cookie, linked to nothing else and never to the
device code in the case log. Never read or stored: names, IC numbers, photos, file names, answers, grades,
IP addresses, locations. An open assessment is a random number and a step from 1 to 5, deleted after two
days. The hosting companies keep their own short-lived technical logs, as for any website; the counter
adds nothing personal to them.

## Known limits

- A browser that clears its cookies, or is in private mode, is counted as a new visitor.
- What is done without internet is not counted.
- The counting address is public. Someone determined could add false visits. Other websites are refused,
  and more than 300 messages a minute are ignored.
- If the counter fails, the app is not affected and the figures read "not available".

## Setting it up, once

There are two Vercel projects with similar names. The settings belong in `htpn-clinical-checker`, the one
whose domain is `htpn-clinical-checker.vercel.app`, and not in `htpn-clinical-checker-5uq7`.

1. Vercel, this project, **Storage**, create **Upstash for Redis** on the free plan, region Singapore.
   Connect it to this project, Production only, and leave the variable prefix as it is.
   If the database already exists, open it under the team's Storage and use **Connect Project**. Connect it
   to one project only: visits to a second copy of the site would be added to the same totals.
2. **Settings, Environment Variables**: add `STATS_PASSWORD`, 12 characters or more, Production.
   Choose the type Secret. The list should then show `KV_REST_API_URL`, `KV_REST_API_TOKEN` and
   `STATS_PASSWORD`, all for Production. The red round mark beside the first two is the Upstash logo.
3. **Deployments**, the latest one, **Redeploy**. Vercel gives new settings only to a new deployment.

To see where it stands, open `/api/count`:

| It says | Meaning |
|---|---|
| `"why":"setup"`, `no database settings` | Redeploy; if it still says so, the database is connected to another project or not to Production |
| `"why":"setup"`, `a database without the two Upstash web settings` | Another kind of Redis was connected. Use Upstash for Redis |
| `"ok":false` alone | The database is connected but cannot be reached, or the month's free limit is used up |
| `"ok":true` | Working |

The private page, and `/api/stats`, say separately whether its password is missing or shorter than 12
characters. A prefix on the database names is accepted.

The private page is the **Usage** tab in the app, and also `/dfu/stats/` on its own; they are one page. The tab
is on the diabetic foot side only and covers both. It asks for `STATS_PASSWORD`, which is checked on the server.
The study passcode does not open it. To change the password, change the variable and redeploy; everyone
signed in is signed out.

## Free limits

| | Limit | Use |
|---|---|---|
| Upstash commands | 500,000 a month | about 11 a visit, about 50 more for a full assessment; reading Home costs at most about 90,000 a month |
| Upstash storage | about 250 MB | a few kilobytes a day |
| Vercel function calls | 1,000,000 a month | 1 a visit, up to 5 an assessment, and the minute's refresh of open pages |

That leaves room for roughly 5,000 visits a month if every one completed an assessment, and far more if
not. Past the limit the figures read "not available" until the next month. Upstash may delete a free
database that is idle, so Vercel reads it once a day. Vercel's free plan is for non-commercial personal use.

## Checks

`node docs/counter-check.mjs` runs the real functions against a real, empty Redis and drives the app in a
browser. It never touches the live counter.
