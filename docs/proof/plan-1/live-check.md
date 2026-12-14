# Plan 1 live check

Date: 14 Dec 2026, about 02:45 to 03:15 UTC. Environment: development, installed on the Codegeist dev site (`<site>`). App registered as "Seams" in the team's developer space; queries registered for this app id (keys in `apps/forge/src/queries/keys.json`).

## Steps and results

| Step | Result |
|------|--------|
| `forge register`, `deploy -e development`, `install` | Done. Deploy is eligible for Runs on Atlassian. |
| Register the 6 persisted Cypher queries (browser snippet) | 6 of 6 returned 201 with a query key; hashes match (`registry.test.ts`). |
| First page load, before any test data | Team picker filled from the graph; "Graph sees all 0 cross-team links."; "No seams for this team." |
| Seed: `<issue-a>` Team = Team Pulse, `<issue-b>` Team = Team Echo, one Blocks link | Done at 02:53 UTC. The link reads "`<issue-a>` blocks `<issue-b>`". |
| Graph sync delay | The seam was on the page at the first look, about 5 minutes after seeding (not timed closer). |
| Team Echo view | "Waiting on other teams": `<issue-a>`, Blocks, Team Pulse, "waiting 10m", "Asked 2m ago", reason "Assigned to you. Pick someone from Team Pulse." Why shows "Team Pulse → `<issue-a>` → blocks → `<issue-b>` → Team Echo". Coverage: "Graph sees all 1 cross-team links." See `team-echo-waiting.png`. |
| Team Pulse view | "Other teams waiting on us": "Our `<issue-a>` holds up `<issue-b>`", Team Echo, "waiting 13m". See `team-pulse-waited-on.png`. |
| Ask dialog | Prefilled "`<issue-b>` (Team Echo) has been blocked by this issue since 14 Dec. Could you share an ETA, or what you need from us?" |
| Send | One comment on `<issue-a>`, posted as the admin: "Hi @`<bot account>`, … (sent with Seams)". The page then showed "Asked 0m ago". A bot account was chosen on purpose so no person was notified. |
| Send again in the same dialog | Refused: "This was already asked in the last 24 hours." Jira still had exactly one Seams comment. |
| Epic-child seam | Skipped: the scratch project is a service project without epics. Epic seams move to Plan 2's demo project. |
| Hourly ask check | Not observed in this session (the trigger runs hourly). The ask's link was removed in cleanup, so the next run should resolve it. |
| Cleanup | Link deleted, Team values cleared on both issues, the test comment deleted; a REST read shows 0 links, no Team, 0 Seams comments. |

## Problems found live, each fixed test-first and redeployed

1. The graph can answer the viewer's team list with data plus a field error ("Value annotated with @ARI did not contain valid ARI: `<team uuid>`"). Seams treated the whole list as failed ("Seams could not read the Teamwork Graph"). Now data that comes with errors is kept and marked partial ("Some of your teams may be missing from this list.").
2. The same graph error sometimes came back with no usable team, and the page said "You are not in any team yet". Now the team list is retried once, then reported as a graph error, never as "no team".
3. Bot accounts were offered as recipients, one preselected. Now non-human accounts are left out.
4. The reason said "No assignee" when the waited item was assigned to the viewer. Now it says "Assigned to you. Pick someone from <team>."

## Site data note

Older Team field values on the dev site (for example ids that start with `og-`) belong to teams that are not the graph's teams of the same name, so they never match a graph team. Seams' own seeding uses teams whose ids match.

## Logs (kinds and counts only)

- `migrations applied`: v001 to v004 on install, v005 on the first call after the fix deploy (three function instances applied it at the same moment without error).
- `graph failed` with kind `error`: 5 warnings between 02:56 and 02:59 UTC, all from the team-list error above, before the fixes.
