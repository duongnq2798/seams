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
