# Plan 2 live check

Date: 14 Dec 2026, about 04:05 to 04:35 UTC. Environment: development, installed on the development site. The first deploy of Plan 2 was app version 3.0.0 (a major version, because the new `manage:jira-configuration` scope needed `forge install --upgrade`); three fix deploys followed in the same session. Every screenshot is the page area only: the browser address bar is not in any image, and the work item screenshot is cut to the Seams panel so no person's name shows.

## Steps and results

| Step | Expected | Observed |
|------|----------|----------|
| 1. Deploy and upgrade | Deploy succeeds; upgrade adds the new scope | `forge deploy` needed `--approve MAJOR_VERSION_RULE` (scope change). `forge install --upgrade` listed `manage:jira-configuration` and completed. |
| 2. Load demo | Progress bar to the end; teams named; sync reaches all links | "Loading the demo into SEAM: 16 of 57 steps" with a moving bar, then "Demo loaded in project SEAM, across AWS Support, Front End Wizards, Legal and Marketing." and "The Teamwork Graph shows all 6 demo links between teams." in under a minute. See `admin-demo-loaded.png`. |
| 3a. Main page and map | Other demo teams around the viewer's team; a dashed line; picking a team opens the pair panel and narrows the lists; Why shows the path; coverage line has no trailing period | The page first showed the last team viewed (Team Pulse, from Plan 1, no demo work); after picking AWS Support the map showed Front End Wizards, Legal and Marketing around it with dashed lines for the unassigned seams. Picking Legal opened its pair panel (we wait 2, they wait 1, oldest wait, "Not enough asks yet") and narrowed both lists to Legal. Why showed "AWS Support → SEAM-1 → parent of → SEAM-15 → Legal". Coverage: "Graph sees all 5 cross-team links · updated just now". See `map-pair.png`. |
| 3b. Issue panel | The item's seam listed; Ask only for the owning team | On SEAM-7 (owned by AWS Support) the Seams panel said "Owned by AWS Support." and listed SEAM-17 (Blocks, Legal, unowned) with Ask, Why and Open. See `issue-panel.png`. |
| 4a. One ask to the bot | Bot as recipient; today's date in the admin's zone; row shows the ask | On the SEAM-15 seam the dialog preselected the bot account (the item's assignee) and the preview read "... AWS Support is waiting on since 14 Dec ...". After Send the row showed "Asked 0m ago" and the pair panel history listed the ask as "Waiting for a reply". No person was mentioned. |
| 4b. Check asks now | "Last check 0m ago: 1 asks checked, ..." | First try failed: "Seams could not finish this." (fix 1 below). After the fix: "Last check 0m ago: 1 asks checked, 0 changed." See `admin-check-now.png`. |
| 5. Rovo agent | Asks which team when the admin has several; then lists demo items oldest first, says they are demo data, keys without links | Asked "Which team are you asking about?" and listed the admin's teams. After "AWS Support": "The items are demo data. AWS Support is waiting on 5 items from other teams" with SEAM-11, SEAM-15 (noting the ask sent on 2026-12-14, status open), SEAM-9, SEAM-10 and SEAM-17, keys as plain text. "Which teams are waiting on us?" kept the team and listed SEAM-8, SEAM-6 and SEAM-5. See `rovo-agent.png` and `rovo-agent-waiting-on-us.png`. |
| 6a. Remove demo | "No demo loaded."; project in the trash; no demo seams after Refresh; the ask gone | Confirm step "Move project SEAM to the trash and delete its asks?", then "No demo loaded." A REST read listed SEAM as deleted (in the trash). The log said "demo removed", asks 1. The main page showed no seams, but with a wrong note (fix 2 below); after the fix it reads "The Teamwork Graph sent some rows with errors, so this list may be incomplete." See `after-remove-note.png`. |
| 6b. Load demo again, keep it | Next free key; loads fully | First try stopped at step 0 with a Jira 400 (fix 3 below). After the fix, Continue loading finished: "Demo loaded in project SEAMA, across AWS Support, Front End Wizards, Legal and Marketing." and all 6 demo links synced within a minute. Left loaded for the Plan 3 video. See `admin-demo-reloaded.png`. |

## Problems found live, each fixed test-first and redeployed

1. Check asks now failed with `ForgeSQLError code=SQL_EXECUTION_ERROR` before any ask was checked. The new paged query bound its `LIMIT` as a parameter, which Forge SQL refused; every query proven live before used a literal limit. The page size is now written into the statement as a clamped whole number (`sql.test.ts`, "writes the page size into the statement as a safe whole number").
2. After Remove demo the graph still answered rows for the trashed items, with errors, and the page said "Seams reads the first 100 rows per dependency type; more exist." with 0 links. Rows that come with errors are now told apart from a list that was cut at the page limit (`graph.test.ts`, `page.test.ts`).
3. Load demo after Remove demo failed: the trashed project keeps its name "Seams demo" as well as its key. A later demo project is now named "Seams demo SEAMA" and so on (`demo.test.ts`).

## Seen live, left for the final fix pass

"1 asks checked" (plural); "Asked 0m ago" where "Asked just now" reads better; the preview "Hi @…, This issue …" has a capital after the comma; the Ask dialog subtitle adds the contact reason ("posted as you. Assigned to SEAM-15"); the map label for a short team name wraps; Why shows the internal query name; the agent says "Waiting for 0 days" for waits of minutes; the admin page body text is small and grey.

## Screenshots

`admin-demo-loaded.png`, `map-pair.png`, `issue-panel.png`, `admin-check-now.png`, `rovo-agent.png`, `rovo-agent-waiting-on-us.png`, `after-remove-note.png`, `admin-demo-reloaded.png`.

## Masking note

The site is called "the development site" and the person "the admin". No hostname, cloud id, account id or email appears in this file or in the images. Item keys are demo keys.
