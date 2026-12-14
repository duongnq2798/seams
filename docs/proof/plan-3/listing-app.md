# Task 7: the listing app (14 Dec 2026)

Listing app `27114371-d174-45e1-9ddd-9f866b2f70af` registered with `forge register -s <Vestiarion space> --accept-terms Seams` (the admin approved the terms in chat). The console offers no Forge create button; the register ran on a scratch copy of the manifest.

```
$ bash apps/forge/scripts/deploy-listing.sh deploy -e development --non-interactive
Entry app:   e5166bc4-8bd1-45c8-9ab9-5618ae8f761b (untouched)
Listing app: 27114371-d174-45e1-9ddd-9f866b2f70af -> forge deploy -e development --non-interactive
✔ Deployed
Deployed Seams to the development environment.

$ bash apps/forge/scripts/deploy-listing.sh install -e development --product jira --site <site> ...
Entry app:   e5166bc4-8bd1-45c8-9ab9-5618ae8f761b (untouched)
Listing app: 27114371-d174-45e1-9ddd-9f866b2f70af -> forge install -e development --product jira --site <site> --non-interactive --confirm-scopes
Your app will be installed with the following scopes:
Your app in the development environment is now installed in Jira on <site>. You can install the app into other Atlassian apps by running the forge install command again.

Query registration (signed-in Jira tab, scripts/register-snippet.ts): 6 of 6 queries returned 201; keys merged into apps/forge/src/queries/keys.json.

$ bash apps/forge/scripts/deploy-listing.sh uninstall -e development --product jira --site <site>
✔ Uninstalled from the development environment in Jira on <site>.
manifest restored (git diff --quiet after every command)
```

## Graph check before the listing (Task 10, 14 Dec)

The listing app's production version was installed on the development site with `deploy-listing.sh install -e production`, its Seams page opened, and then it was uninstalled. The first load said "The Teamwork Graph is busy. Try again in a minute."; after a minute, Refresh showed the map: "Graph sees all 5 cross-team links" for AWS Support (`listing-app-map.png`). No "queries are not registered" message. Uninstall: "Uninstalled from the production environment in Jira".

## Redeploy with the Ask fix (14 Dec 2026, approved in chat)

The listing app was still on 2.0.0, from before the Ask fix (`d6ad684`, merged in `51ee206`). It was redeployed from `main` after `npm run check` passed (lint, build, 27 files and 229 tests). The Forge CLI needs Node 24.22.1 or newer, so this one command ran with Node 24.22.2 on the PATH.

```
$ FORGE_BIN=<forge> bash apps/forge/scripts/deploy-listing.sh deploy -e production --non-interactive
Entry app:   e5166bc4-8bd1-45c8-9ab9-5618ae8f761b (untouched)
Listing app: 27114371-d174-45e1-9ddd-9f866b2f70af -> forge deploy -e production --non-interactive
Running forge lint...
No issues found.
✔ Deployed
Deployed Seams to the production environment.
The version of your app [2.1.0] that was just deployed to [production] is eligible for the Runs on Atlassian program.
manifest restored

$ FORGE_BIN=<forge> bash apps/forge/scripts/deploy-listing.sh version list -e production
Details of a total of [2 major versions] in [production]:
  2  scopes 9, functions 8, modules jira:globalPage, jira:issuePanel, jira:adminPage, action x2, rovo:agent, scheduledTrigger x2, trigger, sql
  1  (registration only)
manifest restored
```

2.1.0 is a minor version of major 2 with the same 9 scopes, so sites that already have the app get it without a new consent. The Marketplace review (ECOHELP-197436) reviews the app, not a pinned version.
