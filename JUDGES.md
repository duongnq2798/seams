# Seams: judge guide (about 10 minutes)

Seams shows a team lead which teams are stuck on each other's work, how long each side has waited, and who to ask, from the Atlassian Teamwork Graph.

You need: a Jira site where you are an admin, and you in at least two teams (Teams in the Jira top bar: create two teams with you as a member if you have none). The demo gives its work to your own teams, because an app cannot create teams in the Teamwork Graph.

1. **Install** Seams from the installation link: <installation link, Task 8>. Allow access when Jira asks.
2. Open **Jira settings → Apps → Seams** and press **Load demo**. It creates the project "Seams demo" (key SEAM) with 24 work items spread over up to four of your teams, with real blocks links and epics between them. Measured on the development site: under a minute; the page then says how many of the 6 demo links between teams the Teamwork Graph already shows.
3. Open **Apps → Seams**. Pick one of your teams. The map shows the teams you share work with; pick one to open the pair panel (who waits on whom, the oldest wait). Press **Why** on a row: the graph path the seam came from.
4. On a row under **We wait on**, press **Ask**. The dialog suggests who to ask and why. Pick yourself or a test account if you do not want to mention a colleague, then **Send**: a Jira comment, posted as you. The row now reads "Asked just now".
5. Open a demo work item (for example SEAM-7) → **Seams** panel: the same seams on the item itself.
6. Open **Rovo**, choose the agent **Seams**, and ask "What is my team waiting on from other teams?". It asks which team when you have several, then lists the items, oldest first, with who to ask.
7. Back on the admin page, press **Check asks now**, then **Remove demo**: the project goes to the Jira trash and the demo asks are deleted. Your teams are not touched.

What Seams stores and why: [PRIVACY.md](PRIVACY.md).
