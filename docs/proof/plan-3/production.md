# Task 8: production, installation link and public repository

## Step 1: scan what would be published (14 Dec 2026)

- `git grep` for site hostnames, personal email domains, Windows user paths and the admin's name: no matches outside the scan command itself in the plan.
- Commit author on every commit: the admin's GitHub noreply address. Shown to the admin in chat before the repository step.

## Step 2: production deploy of the entry app (14 Dec 2026, approved in chat)

```
$ forge deploy -e production --non-interactive
✔ Deployed
Deployed Seams to the production environment.
The version of your app [2.0.0] that was just deployed to [production] is eligible for the Runs on Atlassian program.
```

Exit 0. The development environment is at 4.1.0; Forge numbers each environment's major versions on its own, so production shows 2.0.0.

## Step 3: sharing and the installation link (14 Dec 2026, approved in chat)

Developer console → Seams → Distribution → Edit:

- Distribution status: Sharing with anyone.
- Company/Department: Seams. Customer support contact: the repository's issues page. Privacy policy: `PRIVACY.md` in the repository.
- Stores personal data: Yes (account IDs, see `PRIVACY.md`).
- Install this app onto: Jira.

Console answers: "Distribution controls updated", then "Congratulations, you are ready to share". The installation link (signed, Jira) is in `README.md` and `JUDGES.md`. Opened in a new tab, it shows Atlassian's install screen for Seams by the admin (Seams), with Get app; not installed on the development site.

## Step 4: public repository (14 Dec 2026, approved in chat)

```
$ gh repo create seams --public --source . --remote origin --push --description "..."
https://github.com/duongnq2798/seams
 * [new branch]      HEAD -> main
$ gh run list --limit 1
ci  completed  success  (run 49243558366)
```

Before the push, the whole history (50 commits) was scanned for site hostnames, personal email domains, Windows user paths, the admin's name and API key shapes: no matches. The repository is public with issues on; `PRIVACY.md` on `main` answers 200, so the support and privacy links given in the Distribution form now resolve. `docs/marketplace/listing.md` carries the repository URL.

## Step 5: production deploy of the listing app (14 Dec 2026, approved in chat)

```
$ FORGE_BIN=<forge> bash apps/forge/scripts/deploy-listing.sh deploy -e production --non-interactive
Entry app:   e5166bc4-8bd1-45c8-9ab9-5618ae8f761b (untouched)
Listing app: 27114371-d174-45e1-9ddd-9f866b2f70af -> forge deploy -e production --non-interactive
✔ Deployed
Deployed Seams to the production environment.
The version of your app [2.0.0] that was just deployed to [production] is eligible for the Runs on Atlassian program.
manifest restored
```

The listing app is not shared and has no Marketplace listing yet (Task 10).
