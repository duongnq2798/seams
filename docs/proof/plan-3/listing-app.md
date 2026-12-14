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
