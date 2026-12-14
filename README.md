# Seams

Seams is a Forge app for Jira. It shows a team lead where their team's work is tied to other teams' work, how long each side has been waiting, and who to ask. From the same screen the lead can ask the other team on the work item they wait on, and Seams follows whether the ask was answered.

"Which teams are stuck on each other's work, and who owns the seam?"

Built for Atlassian Codegeist 2026 (Apps for Software Teams; Teamwork Graph). Status: <status line, Task 8>.

## Install

<installation link, Task 8>

Installing needs a Jira admin (an organization admin approves the scopes). Judges: follow [JUDGES.md](JUDGES.md), about 10 minutes.

## What it does

- **Seam map and lists** (Apps → Seams): your team in the middle, the teams you share work with around it, a line per team pair with how many items each side waits on. Two lists: what we wait on, what others wait on from us, oldest wait first, each with who to ask and why.
- **Why**: every seam shows the Teamwork Graph path it came from, for example `AWS Support → SEAM-1 → parent of → SEAM-15 → Legal`.
- **Ask**: one click opens a comment on the item you wait on, with a mention of the suggested person (assignee, else a member of that team), posted as you. Seams follows the ask: open, answered, resolved or no reply, checked every hour.
- **Work item panel**: the item's seams, with Ask, on the item itself.
- **Rovo agent "Seams"**: "What is my team waiting on from other teams?" and "Which teams are waiting on us?", answered from the same data, read-only.
- **Admin page**: Load demo and Remove demo, the no-reply threshold, Check asks now, and the last personal data report.

## How it works

Seams asks the Teamwork Graph with persisted Cypher queries, as the person using it, so each person sees only what they may see. One query walks team → work item → blocks → work item → other team in a single call; others read epics and children owned by different teams, shared members and an item's owning teams. Jira REST adds status, dates and comments. Nothing leaves Atlassian: no remote, no egress, no outside model (Runs on Atlassian).

| Part | Where |
|---|---|
| Seams, contacts, ask states (pure TypeScript) | `packages/core` |
| Forge app: resolvers, Rovo actions, hourly and weekly triggers, Custom UI | `apps/forge` |
| Queries (Cypher text, hashes, registered keys per app id) | `apps/forge/src/queries` |
| Design | `docs/superpowers/specs/2026-12-14-seams-design.md` |
| Live proof | `docs/proof/` |

## Privacy

Seams stores Atlassian account IDs only, reports them to Atlassian weekly and erases closed accounts. See [PRIVACY.md](PRIVACY.md).

## Measured

- Load demo: under a minute for 57 steps (24 work items, teams, assignees, 8 links), and all 6 links between teams in the Teamwork Graph within about a minute ([plan 2 live check](docs/proof/plan-2/live-check.md)).
- Personal data report after upgrade: 3 accounts reported, complete, about 4 minutes after the upgrade ([plan 3 live check](docs/proof/plan-3/live-check.md)).
- Tests: 220 (`npm run check`).

## Development

Node 24.22 or later.

    npm ci
    npm run check

`npm run check` runs Biome, the TypeScript build (core, Forge resolvers, Custom UI) and every test. To deploy your own copy: `forge register` in `apps/forge`, deploy, install, then register the queries for your app id with `node scripts/register-snippet.ts <app uuid>` (paste its output into a signed-in Jira tab) and add the printed entry to `apps/forge/src/queries/keys.json`.

## License

MIT, see [LICENSE](LICENSE).
