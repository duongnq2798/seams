# Devpost submission draft: Seams (Codegeist 2026)

Working copy of the Devpost fields for the entrant's third Codegeist 2026 submission. Devpost allows edits until the deadline, 22 Dec 2026, 12:00 pm Pacific Time. Every figure links to its proof in the repository; nothing here is rounded up. Submitted on Devpost on 14 Dec 2026 (https://devpost.com/software/seams-shd7op); what was saved is in [devpost-state.md](devpost-state.md).

Proof links below are relative to https://github.com/duongnq2798/seams/blob/main/.

## Basics

- **Project name:** Seams
- **Category:** Apps for Software Teams
- **Bonus prize:** Best apps with Teamwork Graph integration. Check the exact name on the Devpost form; it takes one bonus prize.
- **Elevator pitch (under 200 characters):** Seams shows which teams are stuck on each other's Jira work, how long each side has waited and who to ask, from the Teamwork Graph, and asks in one click.
- **Built with:** forge, jira, rovo, teamwork-graph, cypher, forge-sql, forge-kvs, custom-ui, react, typescript, node.js
- **Try it out:** the GitHub repository (public, MIT), https://github.com/duongnq2798/seams, and https://github.com/duongnq2798/seams/blob/main/JUDGES.md, the judge guide with the Forge installation link (production, shared with anyone). Devpost limits a link to 255 characters, so the full installation link goes in the Additional info field for it.
- **Video:** https://youtu.be/k8OmdLX1e8M (YouTube, Public, 2:33).
- **Marketplace:** submitted 14 Dec 2026 as a free listing, Marketplace app 688828254, review ticket ECOHELP-197436, pending Atlassian approval ([docs/marketplace/listing.md](docs/marketplace/listing.md)).

## About the project

### Inspiration

On a software team the work that stalls is rarely stuck inside the team. It waits on another team: an API change from Platform, a review from Legal, a fix from Front End. In Jira that wait is a "blocks" link or an epic whose children belong to someone else, and it is invisible from each team's own board. Leads find out in a status meeting, days late, and then have to work out who on the other team to ask.

The Atlassian Teamwork Graph already knows which team owns each work item and how the items are linked. Seams asks it one question: where does my team's work touch another team's work, and who is waiting on whom?

### What it does

- **Seam map and lists** (Apps, then Seams): your team in the middle, the teams you share work with around it, one line per team pair with how many items each side waits on. Two lists: what we wait on, and what others wait on from us, oldest wait first, each with who to ask and why.
- **Why:** every seam shows the Teamwork Graph path it came from, for example `AWS Support → SEAM-1 → parent of → SEAM-15 → Legal`.
- **Ask:** one click opens a comment on the item you wait on, with a mention of the suggested person (the assignee, else a member of that team), posted as you. Seams follows the ask: open, answered, resolved or no reply, checked every hour.
- **Work item panel:** the item's own seams, with Ask, on the item itself.
- **Rovo agent "Seams":** "What is my team waiting on from other teams?" and "Which teams are waiting on us?", answered from the same data, read-only. When a team name is partial it asks back instead of guessing.
- **Admin page:** Load demo and Remove demo, the no-reply threshold, Check asks now, and the last personal data report.
- **A demo over your own teams:** an app cannot create teams in the Teamwork Graph, so Load demo creates a project with 24 work items and gives them to up to four of your real teams, with real blocks links and epics between them.

### How we built it

Seams asks the Teamwork Graph with persisted Cypher queries, as the person using it, so each person sees only what they may see. One query walks team → work item → blocks → work item → other team in a single call; others read epics and children owned by different teams, shared members, and an item's owning teams. Jira REST adds only status, dates and comments ([design](docs/superpowers/specs/2026-12-14-seams-design.md), sections 1 and 4).

A pure TypeScript core (`packages/core`) turns graph rows into seams, picks who to ask and follows ask states, with no Forge imports, so every rule is tested without Jira. The Forge app (`apps/forge`) holds the resolvers, two Rovo actions, an hourly trigger that checks asks, a weekly trigger that reports stored account IDs to Atlassian and erases closed accounts, and a Custom UI in React.

Everything stays on Atlassian: Forge SQL for asks, the key-value store for settings, no remote, no egress, no outside model. Every production deploy is reported eligible for Runs on Atlassian ([production proof](docs/proof/plan-3/production.md)). Every live step left a masked proof file in [docs/proof](docs/proof).

### Challenges we ran into

- **A graph in Preview.** A one-day spike came first ([spike notes](docs/spike/2026-12-14-teamwork-graph-spike.md)): persisted Cypher runs as the user and handles multi-hop paths, but `COUNT` and undirected relationships are not supported, a page holds at most 25 rows, the curated work item hierarchy was broken, and data created before the graph started syncing is missing. Seams counts in TypeScript, pages through results, reads the Jira Team field relationship directly, and says on screen how many of the expected links the graph already shows.
- **Queries belong to an app id.** Persisted queries are registered per app from a signed-in browser, so the Marketplace copy of Seams needed its own registered keys; a deploy script swaps the app id and its query keys ([listing app proof](docs/proof/plan-3/listing-app.md)).
- **Three live fixes, each test first** ([plan 2 live check](docs/proof/plan-2/live-check.md)): Forge SQL refused a bound `LIMIT`, so the page size is now written into the statement as a clamped whole number; after Remove demo the graph still answered rows for trashed items, with errors, which Seams now tells apart from a list cut at the page limit; and a trashed project keeps its name as well as its key, so a later demo project is named "Seams demo SEAMA".
- **A judge alone on a site.** On a brand-new site with only the judge in both teams, the Ask dialog had no one to offer. The viewer is still never suggested, but is now listed last as "You", found and fixed test first during the fresh-site test ([fresh-site test](docs/proof/plan-3/fresh-site.md)).
- **Honest empty states.** The page never shows a silent empty list: it says whether there are no seams, the graph has not caught up yet, or the app lacks access.

### Accomplishments that we're proud of

- One graph query covers team, work item, blocks link and the other team; the Teamwork Graph does the core work and Jira REST only adds status, dates and comments.
- Every seam explains itself with the graph path behind it.
- On a brand-new site with two teams: installed from the link in about 40 seconds, Load demo in under a minute, and all 4 demo links between the teams in the Teamwork Graph when it finished ([fresh-site test](docs/proof/plan-3/fresh-site.md)).
- Personal data reporting live: 3 accounts reported, complete, about 4 minutes after the upgrade ([plan 3 live check](docs/proof/plan-3/live-check.md)).
- Runs on Atlassian; 229 tests (`npm run check`); a fresh whole-branch review before each merge.

### What we learned

A graph answer is only trusted when it shows its path, so "Why" became part of every row rather than a debug view. Preview data needs an honest coverage line: saying "the graph sees 5 of 6 links" is better than a list that is quietly short. And an app that cannot create teams can still give judges a real demo by lending its work items to the teams they already have.

### What's next for Seams

- **Pages written by both teams** in Confluence, once a Confluence install is in scope.
- **Goals**, when the graph exposes a goal relationship.
- **Team-to-space links**, when sites have them.
- **A pilot with real teams** through the Marketplace listing, to tune the no-reply threshold and who Seams suggests.

## Testing instructions for judges

The full guide is [JUDGES.md](JUDGES.md) (about 10 minutes). It needs a Jira site where you are an admin, and you in at least two teams (Teams in the Jira sidebar: create two teams with you as a member if you have none); step 6 also needs Rovo. The demo gives its work to your own teams, because an app cannot create teams in the Teamwork Graph.

1. Install Seams from the installation link and allow access.
2. Open Jira settings (the gear), then **Marketplace apps**, then **Seams** under Apps, and press **Load demo**. It creates the project "Seams demo" (key SEAM) with 24 work items over up to four of your teams.
3. Open **Apps, then Seams**. Pick one of your teams, pick a team on the map to open the pair panel, and press **Why** on a row.
4. On a row under **We wait on**, press **Ask**, pick **You** or a test account, then **Send**: a Jira comment, posted as you.
5. Open a work item from that list, then its **Seams** panel.
6. Open **Rovo**, choose the agent **Seams**, and ask "What is my team waiting on from other teams?".
7. Back on the admin page, press **Check asks now**, then **Remove demo**.

## Additional info (for judges and organizers, not public)

- **Submitter type:** Individual. **Started:** December 14, 2026 (first commit). **New or existing:** New; no runtime code shared with the entrant's other submissions (Nightround, Earshot).
- **App ID:** `ari:cloud:ecosystem::app/e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`.
- **Installation link:** the full link from [JUDGES.md](JUDGES.md), step 1.
- **Needs (the builder's own answers):** country of residence, self-ratings, eligibility statements, the terms checkbox.

### How the project meets the main technology requirement

Seams is a Forge app (Node.js runtime, Custom UI) for Jira and Rovo. Nothing runs outside Atlassian: no egress, no remote.

- Jira: a global page (`jira:globalPage`) with the seam map and lists, a work item panel (`jira:issuePanel`), and an admin page (`jira:adminPage`) with the demo, settings and the privacy line.
- Teamwork Graph: persisted Cypher queries over teams, work items, blocks links, parent and child links and team members, run as the user.
- Rovo: the agent Seams (`rovo:agent`) with two read-only actions.
- Forge platform: Forge SQL, the key-value store, scheduled triggers (hourly ask check, weekly personal data report) and an app lifecycle trigger.

### Why this category

Seams is for software team leads: engineering managers, tech leads and scrum masters. Cross-team dependencies are where delivery stalls, and Seams makes them visible and actionable from the team's own point of view, inside Jira.

### Bonus prize: Best apps with Teamwork Graph integration

The Teamwork Graph does the core work. Seams reads which team owns each work item (the Jira Team field relationship), the blocks links between work items, epic and child links, and team membership, and joins them in one persisted Cypher query per seam kind: team → work item → blocks → work item → other team. Without the graph, finding the same seams would take one Jira search per team pair plus a members lookup per team; with it, one query answers "where does my team's work touch other teams' work". Jira REST is used only for status, dates and comments. Every seam on screen shows the graph path it came from, and the page shows how many of the expected links the graph already sees.

### Experience building with Forge

What worked well: persisted Cypher let one query walk four hops as the user, with the user's own permissions; Custom UI kept the map native-looking; the Rovo actions reused the same resolvers.

What we struggled with: the Teamwork Graph in Preview (no `COUNT`, 25-row pages, data that predates syncing missing, occasional "busy" answers); queries tied to one app id, so a second app needs its own registration from a browser; and the Jira trash keeping a project's key and name.

What we would improve: registering persisted queries from the Forge CLI, a documented list of graph relationship names, and a way for an app to purge a project it created from the trash.

### AI tools used

Claude Code (Anthropic) as the main pair programmer: design, plans, code, tests, reviews and the live checks on the development site, with every live step saved as proof. The app itself uses no outside model; the Rovo agent runs on Atlassian's own Rovo.
