# Seams design

Date: 14 Dec 2026. Status: written for review.

## 1. Summary

Seams is a Forge app for Jira. It shows a team lead where their team's work is tied to other teams'
work, how long each side has been waiting, and who to ask. From the same screen the lead can ask the
other team on the blocking issue, and Seams tracks whether the ask was answered.

The data comes from the Atlassian Teamwork Graph. One persisted Cypher query walks
team -> work item <- blocks <- work item <- other team in a single call.

Pitch: "Which teams are stuck on each other's work, and who owns the seam?"

### Competition and product goals

- Codegeist 2026, category Apps for Software Teams, bonus prize Best apps with Teamwork Graph integration.
- Also submitted for a free Atlassian Marketplace listing, so real teams can install it after the contest.
- Deadline: 23 Dec 2026, 03:00 ICT. Work goes milestone by milestone, as fast as possible, with no fixed day plan.

### Success criteria

1. A judge installs the app, presses Load demo, and within about two minutes sees seams between real teams
   on their own site.
2. Every seam on screen can explain itself: the graph path it came from.
3. The lead can ask the other team in two clicks, and the ask's state (open, answered, resolved, stale)
   updates by itself.
4. The page never shows a silent empty state: it says whether there are no seams, the graph has not caught
   up, or the app lacks access.
5. The Teamwork Graph does the core work. Jira REST adds status, dates and comments only.

### Non-goals for this version

- Confluence data (pages written by both teams). The relationship exists, but it would need a Confluence
  install too.
- Goals. No goal relationship name was found.
- Team-to-space links. No site in the spike had any.
- Writing to the graph, creating teams, or changing team membership.
- Any data leaving Atlassian. The app must qualify for Runs on Atlassian.

## 2. Background from the spike

See `docs/spike/2026-12-14-teamwork-graph-spike.md`. The facts the design depends on:

- Persisted Cypher works as the user and supports multi-hop paths. `COUNT` and undirected relationships
  are not supported. Pages hold at most 25 rows.
- The team -> work item relationship is the Jira Team field (`atlassian_team_assigned_jira_work_item`).
- Curated `jiraWorkItemHierarchy` is broken in Preview, so Seams does not use it.
- Data created before the graph started syncing is missing. New data arrives in about 1 to 2 minutes.
- Persisted queries belong to an app id and are registered from a signed-in browser.

## 3. Users and jobs

Primary user: a team lead (engineering manager, tech lead, scrum master) on a software team.

Jobs:
1. "Who are we waiting on, and since when?"
2. "Who is waiting on us?" (so the lead can unblock others first)
3. "Who should I ask, and did they answer?"
4. "Which seams have nobody owning the blocking work?"

## 4. What a seam is

A seam is one pair of open work items, one owned by the viewer's team and one by another team, joined by
a relationship. Ownership means the item's Jira Team field.

| Kind | Graph path | Who waits |
|---|---|---|
| `blocked_by` | their item -> blocks -> our item | We wait on them |
| `blocking` | our item -> blocks -> their item | They wait on us |
| `our_epic_their_child` | our epic -> has child -> their item | We wait on them |
| `their_epic_our_child` | their epic -> has child -> our item | They wait on us |

Rules:
- A seam counts only if both items are not done (status category not Done, read from Jira REST).
- Rows where the other team equals our team are dropped.
- A seam is unowned when the item we are waiting on has no assignee.
- A seam's `since` time is when the link was created, read from the Jira changelog of the waiting item.
  For epic-child seams it is when the child got its parent. If the changelog has no entry, the later of the
  two items' created dates is used.

A team pair summary groups seams by other team: count per direction, oldest wait, unowned count, and the
median response time of past asks (section 8).

## 5. Architecture

Forge app installed in Jira only. New public repository (created only at release, after asking the owner).
Layout follows Earshot:

- `packages/core` — pure TypeScript, no Forge imports, tested with vitest.
- `apps/forge` — manifest, resolvers, Custom UI, Rovo actions, scheduled trigger.

### Forge modules

| Module | Purpose |
|---|---|
| `jira:globalPage` "Seams" | Main page for the lead. Custom UI (React), because the seam map is custom drawing. |
| `jira:issuePanel` | Seams for one issue, with Ask buttons. Shows a short "No cross-team dependencies" line otherwise. |
| `jira:adminPage` | Load demo, Remove demo, stale threshold, last scan status. |
| `rovo:agent` "Seams" + 2 actions | Read-only questions about the viewer's team. |
| `scheduledTrigger` (hourly) | Updates the state of open asks. |
| `scheduledTrigger` (weekly) | Personal data reporting. |
| Forge SQL | The asks table. |
| Forge storage (KV) | Per-user last team, admin settings, demo bookkeeping. |

### Units

| Unit | Location | Does | Depends on |
|---|---|---|---|
| `twg` | apps/forge | Calls `requestTeamworkGraph` as the user, names the operation, pages up to a limit, and returns `{ ok, rows }`, `{ ok: false, kind }` with kind in `not_ready`, `bad_query`, `throttled`, `error`. | `@forge/api` |
| `queries` | apps/forge | Cypher texts, their hashes, and the query keys for each app id. | none |
| `seams` | packages/core | Turns graph rows plus REST facts into seams and team pair summaries. Pure. | none |
| `contacts` | packages/core | Picks who to ask, with a reason. Pure. | none |
| `responses` | packages/core | Ask state transitions and median response time. Pure. | none |
| `coverage` | apps/forge | Counts cross-team blocks links through REST and compares with the graph. | Jira REST |
| `asks` | apps/forge | Posts the ask comment, stores the ask, runs the hourly check. | Jira REST, SQL, `responses` |
| `demo` | apps/forge | Creates and removes the demo project and its data. | Jira REST |
| `agent` | apps/forge | The two Rovo actions. | `twg`, `queries`, `seams` |

### Access rules

- Every graph read runs as the viewer, so each person sees only what they may see.
- The ask comment is posted as the viewer, so the other team sees who is asking.
- The hourly check runs as the app and uses Jira REST only. It never calls the graph.
- No write happens without a click. The agent never writes.

## 6. Queries

All take one parameter `id` of type ARI. Each runs with `first: 25` and at most 4 pages (100 rows).

```
Q_BLOCKED_BY
MATCH (t:AtlassianTeam {ari: $id})-[:atlassian_team_assigned_jira_work_item]->(mine:JiraWorkItem)
      <-[:jira_work_item_blocks_jira_work_item]-(theirs:JiraWorkItem)
      <-[:atlassian_team_assigned_jira_work_item]-(t2:AtlassianTeam)
RETURN mine, theirs, t2

Q_BLOCKING
MATCH (t:AtlassianTeam {ari: $id})-[:atlassian_team_assigned_jira_work_item]->(mine:JiraWorkItem)
      -[:jira_work_item_blocks_jira_work_item]->(theirs:JiraWorkItem)
      <-[:atlassian_team_assigned_jira_work_item]-(t2:AtlassianTeam)
RETURN mine, theirs, t2

Q_OUR_EPIC_THEIR_CHILD
MATCH (t:AtlassianTeam {ari: $id})-[:atlassian_team_assigned_jira_work_item]->(mine:JiraWorkItem)
      -[:jira_work_item_has_child_jira_work_item]->(theirs:JiraWorkItem)
      <-[:atlassian_team_assigned_jira_work_item]-(t2:AtlassianTeam)
RETURN mine, theirs, t2

Q_THEIR_EPIC_OUR_CHILD
MATCH (t:AtlassianTeam {ari: $id})-[:atlassian_team_assigned_jira_work_item]->(mine:JiraWorkItem)
      <-[:jira_work_item_has_child_jira_work_item]-(theirs:JiraWorkItem)
      <-[:atlassian_team_assigned_jira_work_item]-(t2:AtlassianTeam)
RETURN mine, theirs, t2

Q_SHARED_MEMBERS
MATCH (t:AtlassianTeam {ari: $id})<-[:atlassian_user_is_in_atlassian_team]-(u:AtlassianUser)
      -[:atlassian_user_is_in_atlassian_team]->(t2:AtlassianTeam)
RETURN u, t2

Q_ITEM_TEAMS   (issue panel)
MATCH (t:AtlassianTeam)-[:atlassian_team_assigned_jira_work_item]->(i:JiraWorkItem {ari: $id})
RETURN t
```

The issue panel finds the item's team with `Q_ITEM_TEAMS`, runs the four seam queries for that team, and
keeps rows where `mine` is this issue.

Curated queries used: `atlassianUserInTeams` (teams of the viewer) and `atlassianTeamMembers`
(recipient list).

Query keys live in `apps/forge/src/queries/keys.json`, one entry per app id:
`{ "<appId>": { "Q_BLOCKED_BY": { "key": "...", "sha256": "..." }, ... } }`.
A unit test fails if a Cypher text's hash differs from the stored hash, so a changed query cannot ship
without being registered again.

`scripts/register-queries.js` is pasted into the browser console of a signed-in Jira tab. It registers
every query for one app id and prints the JSON to store. It never handles a password or token.

## 7. Data flow for the main page

1. Load the viewer's teams (`atlassianUserInTeams`). Preselect the team stored for this user, else the first.
2. Run `Q_BLOCKED_BY`, `Q_BLOCKING`, `Q_OUR_EPIC_THEIR_CHILD`, `Q_THEIR_EPIC_OUR_CHILD` and
   `Q_SHARED_MEMBERS` in parallel.
3. Enrich with Jira REST in one search by issue id: status category, assignee, created, and the changelog
   entries for links and parents.
4. Coverage check (section 9).
5. Access check (section 9).
6. `seams` builds seams and team pair summaries. Asks from SQL are joined in.
7. `contacts` adds a suggested recipient and reason to each seam.
8. The result is cached in KV for 5 minutes per user and team. The agent reads the same cache.

Field ids are discovered, not hard-coded: the Team field is the custom field whose schema custom type is
`com.atlassian.jira.plugin.system.customfieldtypes:atlassian-team`.

## 8. Asks

### Table

```
asks(
  id               VARCHAR(36) PRIMARY KEY,
  created_at       VARCHAR(30) NOT NULL,   -- ISO 8601 UTC, as in Earshot
  asker_account_id VARCHAR(128) NOT NULL,
  my_team_id       VARCHAR(64) NOT NULL,
  other_team_id    VARCHAR(64) NOT NULL,
  kind             VARCHAR(32) NOT NULL,
  my_issue_key     VARCHAR(32) NOT NULL,
  their_issue_key  VARCHAR(32) NOT NULL,
  recipient_account_id VARCHAR(128),
  comment_id       VARCHAR(32) NOT NULL,
  status           VARCHAR(16) NOT NULL,   -- open | answered | resolved | stale
  answered_at      VARCHAR(30),
  resolved_at      VARCHAR(30),
  is_demo          BOOLEAN NOT NULL DEFAULT FALSE
)
```

Rows older than 180 days are deleted by the hourly job. The table holds account ids, so the app reports
personal data weekly and ships a `PRIVACY.md`.

### Ask flow

1. The lead presses Ask on a seam. A dialog opens with:
   - the suggested recipient, changeable to any member of the other team;
   - an editable message, for example: "Hi @Alana, ISSUE-38 (Team Pulse) has been blocked by this issue
     since 9 Dec. Could you share an ETA, or what you need from us? (sent with Seams)";
   - a preview.
2. Send posts the comment on the item we wait on (ADF with a mention), as the viewer.
3. Only after the comment succeeds is the ask stored. On failure nothing is stored and the dialog shows the
   error with Retry.
4. The same item pair cannot be asked again within 24 hours; the button reads "Asked 3h ago".

For `blocking` and `their_epic_our_child` seams (they wait on us) the action is Open, not Ask.

### Hourly check (as the app, Jira REST only)

For each ask that is not resolved (open, stale or answered, so an answered ask can still become resolved):
- `resolved` when the item we waited on is done, or the link or parent is gone;
- else `answered` when, after the ask, someone other than the asker commented on that item, or its status
  or assignee changed;
- else `stale` when older than the stale threshold (admin setting, default 3 days).

`answered_at` is the time of the first qualifying event. These rules live in `responses` as a pure function
of the ask and the item's comments and changelog.

### Response time

Per other team: the median of `answered_at - created_at` over asks answered in the last 90 days. Fewer than
two answered asks shows "Not enough asks yet".

## 9. Trust layer

- Why: each seam has a Why control that shows its graph path, for example
  Team Echo -> ISSUE-39 -> blocks -> ISSUE-38 -> Team Pulse, and the query name.
- Coverage: through REST, find the selected team's open issues with blocks links (JQL on the Team field,
  first 100), read the linked issues' Team field, and count cross-team blocks links. Compare with the graph's
  count of distinct blocks pairs. If they differ, the header says, for example,
  "Graph sees 7 of 9 cross-team links. New links take about a minute; older links may not be synced."
  Epic-child seams are not part of the coverage count.
- Access: if the REST coverage check finds cross-team blocks links for this team but every graph query returns
  zero rows, the page says "The graph has no data for this team yet. It may still be syncing, or the app may
  lack access." Otherwise an empty result says "No seams for this team." (A team with issues but no cross-team
  links is not a graph problem, so the check uses links, not issues.)

## 10. Choosing who to ask

`contacts` returns `{ accountId | null, reason }`:
1. The assignee of the item we wait on. Reason: "Assigned to ISSUE-39".
2. Else a shared member: a person in both teams, not the viewer, and only when the two teams share between
   1 and 3 people. Reason: "In both Team Pulse and Team Echo".
3. Else no single person. Reason: "No assignee. Pick someone from Team Echo." The dialog lists the team.

The viewer and non-human accounts (Jira `accountType` other than `atlassian`) are never suggested.

## 11. Interface

All app text is English. Visual work follows the premium-product-ui skill.

Main page, top to bottom:
1. Header: team picker, coverage line ("Graph sees 7 of 9 links · updated about a minute ago"), which
   opens an explanation.
2. Seam map: the selected team in the middle, up to 8 other teams around it, the rest grouped as "+3 teams".
   Each connection shows both directions. Width grows with the number of seams. Color follows the oldest wait:
   under 2 days neutral, 2 to 5 days amber, over 5 days red. A dashed line means at least one unowned seam.
   Selecting a connection opens the pair panel: counts, median response time, ask history.
3. "Waiting on other teams": one row per seam with their item, our item, kind label (Blocks, Epic child),
   wait time, ask state (Not asked, Asked 2d ago, Answered, Stale), suggested contact with reason,
   and Ask, Why, Open.
4. "Other teams waiting on us": same rows, with Open in place of Ask.

States with their own wording: viewer in no team; team with no seams; graph not caught up or no access;
empty site (asks an admin to use Load demo).

## 12. Rovo agent

Agent "Seams", read-only. Answers always cite issue keys and never claim an ask was sent.

Actions:
- `waiting-on-others(team?)` — seams where we wait, oldest first.
- `others-waiting-on-us(team?)` — seams where they wait on us.

If the user is in several teams and names none, the action uses the stored team or asks which one.
Both actions reuse `twg`, `queries`, `seams` and the 5-minute cache.

First thing to verify in the build: whether a Rovo action can call the graph as the user. If it cannot,
the actions read only the cache that the page wrote and say when it was built.

## 13. Demo data

Admin page, Load demo:
1. Uses 4 existing teams on the site. If fewer than 2 teams exist, it explains how to create teams.
2. Creates a software project with the first free key from `SEAM`, `SEAMA`, `SEAMB`, ...
3. Creates about 24 issues, sets the Team field across the 4 teams, creates 8 blocks links (6 cross-team),
   2 epics with children owned by other teams, and leaves 2 blocking items unassigned.
4. Shows real sync progress by polling the graph: "Graph sees 3 of 8 links ... 8 of 8".

Remove demo moves the demo project to the trash and deletes asks marked `is_demo`. Teams are not touched.

Times are never faked. On a fresh judge site waits are minutes and response times show "Not enough asks
yet". The dev site gets its demo data as soon as the seeder works, so the video can show waits that grew
naturally. Asks in the video are answered by real actions (a status change or a comment).

To verify early: the Team field can be set by REST on the demo project's issues. If the field is not on the
project's screens, fall back to `overrideScreenSecurity=true` as the app, which needs an admin scope.

## 14. Errors

- `not_ready` (query key just registered): "Try again in a minute."
- `bad_query`: logged, shown as an app error.
- `throttled` or timeout: show what was loaded and say it is partial.
- REST enrichment fails: still show seams, mark status as unknown.
- Ask comment fails: nothing stored, error and Retry.
- Hourly check fails for one ask: log it, keep its state, continue with the rest.

## 15. Testing

- `packages/core` units (`seams`, `contacts`, `responses`) are written test first. Fixtures use the row shape
  captured in the spike.
- Forge units are tested with a fake graph and a fake REST client: paging stop, error kinds, coverage math,
  ask posting order (comment before row), 24-hour duplicate guard.
- Query hash test (section 6).
- Live checks on the dev site, saved as masked proof files in the repo: query rows, sync delay, coverage line,
  hourly check transitions, demo load and removal.
- Before submitting: install from the installation link on a fresh site and follow the judge guide.
  Creating that site is asked first.

## 16. Release and Marketplace

- App ids:
  1. "Seams" in the Vestiarion developer space: development for building, production shared by installation
     link for Devpost.
  2. A separate copy app id for the Marketplace listing, so the judges' installation link keeps working.
     `scripts/use-app-id.mjs` switches the manifest's app id before a deploy.
- Persisted queries are registered once per app id (both environments of one app id share them).
- Scopes: `read:jira-work`, `write:jira-work`, `read:jira-user`, `storage:app`, `read:graph:user:atlassian`,
  `read:graph:team:atlassian`, `read:graph:issue:jira`, and `manage:jira-configuration` for the demo project
  (Earshot found that project create and delete as the app need it; `manage:jira-project` answered 401).
  No query reads Jira spaces, so `read:graph:project:jira` is not requested.
- Installing needs an organization admin. Judges are admins of their sites.
- No egress and no external model, so the app qualifies for Runs on Atlassian.
- Devpost: category Apps for Software Teams, bonus Teamwork Graph, Marketplace field gets the listing link or
  the review ticket.
- Public or irreversible steps are asked first: production deploy, public repository, Marketplace submission,
  Devpost submission.

## 17. Milestones (in order, no fixed dates)

1. Spec and plan.
2. Scaffold, `twg`, queries, registration script, `seams`, `contacts`, `responses`.
3. Backend: page data, coverage, access check, asks, hourly check. Verify the Team field on a new project and
   the Rovo-as-user question.
4. Interface: map, lists, Ask dialog, issue panel, admin page, demo seeder. Seed the dev site right away.
5. Rovo agent, personal data reporting, live proof, whole-branch review.
6. Production deploy, installation link, public repository, Marketplace submission (early, since review takes
   about a week).
7. Video and Devpost draft.
8. Fresh-site install test, fixes, Devpost submission.

## 18. Risks

| Risk | Mitigation |
|---|---|
| Teamwork Graph Preview changes or breaks a query | Errors are classified and shown; coverage line exposes gaps; queries are few and tested live. |
| Judge site has no synced data | Load demo creates fresh data that syncs in about a minute. |
| Team field not settable on the demo project | Screen fallback as the app (section 13). |
| Rovo actions cannot call the graph as the user | Actions read the page cache. |
| Seeded teams share members, so shared-member suggestions are noise | Suggest only when 1 to 3 people are shared. |
| Name clash | No Marketplace app named Seams was found. An unrelated hackathon project uses the name; Devpost entries do not block it. |
