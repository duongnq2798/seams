# Atlassian Marketplace listing: Seams

The text for the listing form, kept here so it is reviewed like code.

## Which app is listed

- **Listed app:** "Seams", Forge app `27114371-d174-45e1-9ddd-9f866b2f70af`, in the developer space of the partner Vestiarion. Built from the same `main` branch as the Codegeist entry.
- **Codegeist entry:** Forge app `e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`, distributed by installation link. It is not listed, so the judges' link keeps working through judging.
- Both apps run the same code; only `app.id` differs at deploy time (`apps/forge/scripts/deploy-listing.sh`).

## Listing fields

**App name:** Seams

**Tagline (max 80 characters):** See which teams are stuck on each other's work, and who to ask.

**Category:** Project management; also Workflow, Team collaboration.

**Supported product:** Jira Cloud.

**Pricing:** Free.

**Summary (max 250 characters):**
Seams reads the Teamwork Graph to show where your team's Jira work is blocked by other teams' work, how long each side has waited and who to ask, then asks in one click and follows the answer.

**Highlights (3, each with a screenshot):**

1. **Every team boundary on one map.** Your team in the middle, the teams you share work with around it, and per pair how many items each side waits on and the oldest wait. Screenshot: the seam map with the pair panel.
2. **Ask the right person, in one click.** Seams suggests who to ask on the item you wait on, with the reason (assignee, or a member of the other team), posts the comment as you and follows it: open, answered, resolved or no reply. Screenshot: the work item panel.
3. **Ask Rovo.** The Seams agent answers "What are we waiting on?" and "Who is waiting on us?" from the same data, read-only. Screenshot: the Rovo agent's answer.

**More details (long description):**

Cross-team blockers hide in links nobody looks at. Seams walks the Atlassian Teamwork Graph from your team to every work item another team's work blocks or depends on, in one query, and shows each one with how long it has waited and who to ask.

- **Seam map and lists**, oldest wait first, for each of your teams.
- **Why** on every seam: the graph path it came from.
- **Ask** in one click, a normal Jira comment posted as you, followed every hour.
- **Work item panel** with the item's own seams.
- **Rovo agent "Seams"** with two read-only actions.
- **Load demo** for a first look: one project, 24 items over your own teams, removed in one click.

**Runs on Atlassian.** No egress, no remote server, no outside model: the Teamwork Graph, Jira, Forge SQL and the Forge key-value store only. Seams stores account IDs only, reports them to Atlassian weekly and erases closed accounts.

## Links

- Documentation: https://github.com/duongnq2798/seams#readme
- Support: https://github.com/duongnq2798/seams/issues
- Privacy policy: https://github.com/duongnq2798/seams/blob/main/PRIVACY.md
- End user terms: Atlassian's standard Marketplace end user terms.
- Demo video: https://youtu.be/k8OmdLX1e8M

## Review

Submitted 14 Dec 2026 for Atlassian approval; review ticket ECOHELP-197436 (https://ecosystem.atlassian.net/browse/ECOHELP-197436).

- Marketplace app 688828254 "Seams", key `com.vestiarion.seams`, partner Vestiarion, Forge app `27114371-d174-45e1-9ddd-9f866b2f70af`.
- Make App Public wizard, as filled:
  - Get started: Free.
  - About app: `assets/logo-144.png`, the tagline (without the final period, which the form does not allow), summary and a shortened long description from this file; categories Project management and Software development; keywords Dependency Management, Work item Tracking, Agile Methodology, Artificial Intelligence; "App stores personal data" No (the form says to answer No when only account IDs are stored).
  - Page design: Hero and highlights. Hero: the YouTube demo video (k8OmdLX1e8M). Highlights, each 1840 x 900: `highlight-1-map.png` "Every team boundary on one map", `highlight-2-panel.png` "Ask the right person, in one click", `highlight-3-rovo.png` "Ask Rovo what you are waiting on".
  - Version 2.0.0 (build 2000000), Jira Cloud. Release summary "First public release: seam map, asks, work item panel and Rovo agent". License "Commercial - no charge" (the source is MIT; the source code licence link points to LICENSE). App version supported: No. Standard end user agreement (Bonterms). Documentation, privacy statement, source licence and work item tracker links point to the public repo.
- The account owner ticked the Atlassian Marketplace Publisher Agreement and pressed Confirm.
- Read back from the manage page afterwards: banner "This app is pending approval by Atlassian and cannot be edited" linking to ECOHELP-197436; version 2.0.0 PUBLIC with that release summary; version 2.1.0 (build 2001000) PRIVATE, released by Marketplace Hub; no pending or rejected versions.

How the images were made: the entry app on the development site with the demo loaded, captured through DevTools at device scale 2 (map and panel at 1440 and 1920 CSS pixels wide, Rovo at 1920), cropped to 1840:900 and scaled down; the panel screenshot sits on a white canvas, and its "DEV" environment badge is painted out. No names other than demo users and the test bot, no email and no site address appear.

The judges' installation link uses the separate entry app (`e5166bc4-8bd1-45c8-9ab9-5618ae8f761b`) and does not depend on this review.
