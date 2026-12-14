# Plan 3 live check

Date: 14 Dec 2026, about 05:05 to 05:25 UTC. Environment: development, installed on the development site, with the Plan 2 demo still loaded in project SEAMA. Every screenshot is the page area only: the browser address bar is not in any image. The map, the work item panel and the Rovo answer are cut to the Seams area so no person's name shows.

## Steps and results

| Step | Expected | Observed |
|------|----------|----------|
| 1. Deploy and upgrade | Deploy succeeds; upgrade adds `report:personal-data` | `forge deploy` stopped on the major version rule (scope change) and passed with `--approve MAJOR_VERSION_RULE`: app version 4.0.0, eligible for Runs on Atlassian. `forge install --upgrade` listed `report:personal-data` and completed. |
| 2. Report after upgrade | `personal data reported`, at least 1 account, complete; the admin Privacy line shows it | About 4 minutes after the upgrade the log read `personal data reported`, `reported: 3`, `closed: 0`, `complete: true`. Before it ran, the admin page said "The first report has not run yet."; after it: "Personal data last reported to Atlassian 0m ago: 3 accounts, 0 closed and erased." See `admin-privacy.png`. |
| 3a. Main page | Map and lists as in Plan 2 | AWS Support in the middle with Front End Wizards (we wait 3, they wait 1), Legal (2, 1) and Marketing (0, 1); "Graph sees all 5 cross-team links · updated just now". See `map.png`. |
| 3b. Work item panel | "Owned by AWS Support." and the item's seam | On SEAMA-7: "Owned by AWS Support." and SEAMA-17 (Blocks, Legal, unowned, waiting 46m) with Ask, Why and Open. See `panel.png`. |
| 3c. Rovo, partial team name | Asks back instead of guessing | "What is Front waiting on?" got "Did you mean Front End Wizards?" with the admin's teams listed. Answering "Front End Wizards" listed SEAMA-6 (AWS Support), "Waiting for: 47 minutes", with the suggested contact and the relation, and said the items are demo data. See `rovo-did-you-mean.png`. |
| 3d. Check asks now | A "Last check" line | "Last check 0m ago: 0 asks checked, 0 changed." (the Plan 2 ask was deleted with the first demo). See `admin-check.png`. |
| 3e. Load demo time | Not timed again | Removing SEAMA would lose the data the video uses. The time comes from Plan 2: under a minute (`docs/proof/plan-2/live-check.md`, step 2). The fresh-site test (Task 11) times it again. |

## Seen live, not changed in this task

- The lifecycle trigger ran about 4 minutes after `forge install --upgrade` finished, so the Privacy line reads "has not run yet" for those minutes.
- While the first demo project (SEAM) is in the Jira trash, the main page and the panel show "The Teamwork Graph sent some rows with errors, so this list may be incomplete." (the Plan 2 fix 2 wording). A first Load demo on a fresh site has no trashed project, so judges following `JUDGES.md` do not see it; emptying the trash on the development site removes it for the video.

## Screenshots

`admin-privacy.png`, `map.png`, `panel.png`, `rovo-did-you-mean.png`, `admin-check.png`.

## Masking note

The site is called "the development site" and the person "the admin". No hostname, cloud id, account id or email appears in this file or in the images. Item keys are demo keys.

## Old demo project removed from the trash (14 Dec 2026, approved in chat)

Jira admin settings → Spaces → Trash held "Seams demo" (SEAM, marked for deletion by Seams on 14 Dec) beside two other apps' spaces. Only SEAM was deleted (Delete now → Delete); Jira answered "We're deleting your space" and the trash then listed only the other two. The Seams page for AWS Support afterwards shows the map with no "rows with errors" note (`map-after-trash.png`). The note came from the graph still returning the trashed project's items; a fresh site never has one.
