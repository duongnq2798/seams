# Fresh-site test of the judges' path (Task 11, 14 Dec 2026)

Date: 14 Dec 2026, about 10:30 to 11:25 UTC. The site is "the fresh site": a Jira site created for this test on 14 Dec (approved in chat), where Seams had never been installed. The admin is the only person on it. Before step 1 the admin created two teams with themself as the only member: Platform and Mobile. Every step followed `JUDGES.md` as it stood, in Chrome, signed in as the admin. Screenshots show the Seams area only; no hostname, email or person's name appears in this file or in the images.

## Steps and results

| Step | Expected (JUDGES.md) | Observed |
|------|----------------------|----------|
| 1. Install | The installation link installs Seams; allow access | The link opened the Forge install page for Seams; the site picker listed the fresh site; Install finished with "Installation successful" in about 40 seconds. No separate consent screen came up. |
| 2. Load demo | Jira settings → Apps → Seams → Load demo; under a minute; a line on the demo links the graph shows | The menu entry is **Marketplace apps** (Jira settings, the gear), then **Seams** under Apps in the sidebar (finding 2). Load demo counted 57 steps and finished in under a minute: "Demo loaded in project SEAM, across Mobile and Platform." and "The Teamwork Graph shows all 4 demo links between teams." See `fresh-site/admin-demo-loaded.png`. |
| 3. Map, pair panel, Why | The teams you share work with; the pair panel; the graph path | Mobile in the middle, Platform around it: "we wait 4 · they wait 2", "Graph sees all 4 cross-team links · updated just now". The pair panel showed 4 and 2 and the oldest wait. Why on SEAM-11 showed `Mobile → SEAM-1 → parent of → SEAM-11 → Platform`. See `fresh-site/map-pair.png`, `fresh-site/why.png`. |
| 4. Ask | Pick yourself or a test account, Send; the row reads "Asked just now" | First try: the dialog said "Seams found no one in Platform to ask." and Send stayed off, because the admin is the only member of both teams (finding 1, `fresh-site/ask-before-fix.png`). After the fix and the production deploy: the dialog listed **You**, said "No one else is in Platform. Send the ask to yourself to try Seams out.", Send posted the comment, and the row read "Asked just now". See `fresh-site/ask-after-fix.png`, `fresh-site/asked.png`. |
| 5. Work item panel | SEAM-7 → Seams panel shows its seams | On this site SEAM-7 has no seam ("No cross-team dependencies."): with two teams, its blocking item belongs to the same team (finding 3). SEAM-11, from the list on the main page, showed "Owned by Platform." and its seam with Mobile. See `fresh-site/panel.png`. |
| 6. Rovo | The agent Seams answers | Not possible: the fresh site has no Rovo (the app switcher lists no Rovo; finding 4). The agent was checked on the development site in the Plan 3 live check. |
| 7. Check asks now, Remove demo | A "Last check" line; the project goes to the trash and the asks are deleted | "Last check 0m ago: 1 ask checked, 0 changed." Then Remove demo, confirm: "The demo is removed: project SEAM is in the Jira trash, 1 ask deleted." and "No demo loaded." |

## Findings, each fixed

1. **A judge alone on a site could not send an ask.** The dialog left out the viewer, so with no one else in the other team it had no recipient. The viewer is still never suggested (design, section 10), but is now listed last as "You", and the dialog says so when no one else can be asked. Tests first: `asks.test.ts` ("offers the viewer last, so a person alone in both teams can still try an ask", "posts and records an ask addressed to the viewer") and `format.test.ts` (`askNotice`). Production redeployed after approval in chat: app version 2.2.0, eligible for Runs on Atlassian. Step 4 then passed as above.
2. **The settings path.** `JUDGES.md` step 2 now reads "Jira settings (the gear) → Marketplace apps → Seams under Apps in the sidebar".
3. **The work item example.** `JUDGES.md` step 5 now opens a work item from the main page's list instead of SEAM-7.
4. **Rovo.** `JUDGES.md` now says step 6 needs Rovo on the site, and a new site may not have it yet.

## Measured

- Install from the link: about 40 seconds.
- Load demo: under a minute for 57 steps, with all 4 links between the two teams in the Teamwork Graph when it finished.

## Masking note

The site is "the fresh site" and the person "the admin". No hostname, cloud id, account id or email appears in this file or in the images. Item keys are demo keys.
