# Seams privacy

Seams is a Forge app for Jira. It runs on Atlassian's infrastructure only (Runs on Atlassian): no remote server, no outside service, no outside model.

## What Seams stores

| Where | What | How long |
|---|---|---|
| Forge SQL, table `ask` | For each ask sent from Seams: the account ID of the person who asked and of the person asked, the two teams, the two work item keys, the Jira comment ID, the ask's state and its times. | 180 days, then deleted by the hourly check. |
| Forge key-value store `team:<account ID>` | The team a person last opened in Seams. | Until the person's account is closed. |
| Forge key-value store `page:<account ID>:<team ID>` | A copy of the last Seams page built for that person and team, which names the people Seams suggests asking (account ID and display name). | Replaced on the next visit; dropped when Atlassian reports a named account as closed or changed. |
| Forge key-value store `demo` | The admin who pressed Load demo (account ID). | Until Remove demo. |

The ask itself is a normal Jira comment, posted as the person who pressed Ask. It belongs to Jira, not to Seams.

Seams reads, as the person using it, the Teamwork Graph (teams, members, work items) and Jira work items. It does not store work item text.

## Personal data reporting

Once a week Seams reports every account ID it stores to Atlassian's personal data reporting API, 90 per request, as Atlassian's guidelines require. When Atlassian answers that an account is closed, Seams erases it: it deletes the asks that person made, removes them as the person asked, deletes their last team and every cached page they own or that names them, and replaces them as the demo's admin with `erased-account`. When Atlassian answers that an account changed, Seams drops the cached pages that name it. The admin page shows the last report.

## Removing Seams

Uninstalling Seams removes its Forge SQL tables and key-value store with the app. Remove demo moves the demo project to the Jira trash and deletes the asks made on it.

## Contact

Open an issue in this repository.
