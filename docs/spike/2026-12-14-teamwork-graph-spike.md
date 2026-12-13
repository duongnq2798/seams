# Teamwork Graph spike (14 Dec 2026)

A throwaway Forge app ran these checks on the development site before the design was written.
The spike code is not kept. Site names, cloud ids, team ids and account ids are left out on purpose.

## How the calls work

- `api.asUser().requestTeamworkGraph(query, variables)` from a resolver works. Installing with the CLI
  needed no extra step.
- Every GraphQL operation needs a name shaped `company_operation`, for example `query seams_items`
  (company part at least 3 characters, operation part at least 4).
- Connection nodes are union types. Select fields with fragments such as `... on AtlassianTeam { id displayName }`.
  Two fragments that read a field of the same name with different nullability conflict: alias one (`skey: key`).
- ARI formats:
  - team `ari:cloud:identity::team/<uuid>`
  - user `ari:cloud:identity::user/<accountId>`
  - Jira space `ari:cloud:jira:<cloudId>:project/<projectId>`
  - work item `ari:cloud:jira:<cloudId>:issue/<issueId>`

## Curated queries

| Query | Result on the dev site |
|---|---|
| `atlassianUserInTeams`, `atlassianTeamMembers` | Work. 20+ seeded teams with members. Several teams share the same 10 people. |
| `spacesByAtlassianTeam`, `atlassianTeamsBySpace` | Empty everywhere. No team is linked to a space. |
| `jiraSpaceWorkItems` | Works. |
| `jiraWorkItemHierarchy` | Broken in Preview: "In evaluation not implemented yet" for most kinds, empty for the rest. |

## Persisted Cypher queries

- Registered with a same-origin `POST /gateway/api/twg/cypher-queries` from a signed-in Jira tab
  (body: `appId`, `name`, `cypher`, `paramsSchema`). Returns 201 and a `queryKey`.
- Run with `customQuery(queryKey, queryParams, first)`; `first` is at most 25.
- Registration validates relationship names and direction (`SEMANTIC_ERROR` names the problem).
- Not supported: `COUNT`, undirected relationships. Return rows and count in code.
- Relationships confirmed at registration:
  - `atlassian_team_assigned_jira_work_item` (team -> work item; this is the Jira Team field)
  - `jira_work_item_blocks_jira_work_item`
  - `jira_work_item_has_child_jira_work_item`
  - `atlassian_user_is_in_atlassian_team`
  - `atlassian_user_assigned_jira_work_item`
  - `atlassian_user_contributed_to_confluence_page`
- Relationship names that do not exist: `jira_work_item_has_atlassian_team`, `jira_work_item_links_atlassian_goal`,
  `jira_work_item_has_parent_jira_work_item`, `jira_work_item_parent_of_jira_work_item`.

## The core query, run end to end

```
MATCH (t:AtlassianTeam {ari: $id})-[:atlassian_team_assigned_jira_work_item]->(mine:JiraWorkItem)
      <-[:jira_work_item_blocks_jira_work_item]-(theirs:JiraWorkItem)
      <-[:atlassian_team_assigned_jira_work_item]-(t2:AtlassianTeam)
RETURN mine, theirs, t2
```

Two test issues were given different teams and one blocks link. One call returned the right row:
"ISSUE-38 (Team A) is blocked by ISSUE-39 (Team B)". The outbound version returned the mirror row.

## Freshness

- A new blocks link and new Team field values appeared in the graph about 70 to 100 seconds after the REST writes.
- Data that was seeded on the site before (53 issues with a Team value, 54 blocks links) is NOT in the graph.
  A preloaded judge site will look empty to the graph, so the app must create its own demo data.

## Not checked in the spike

- What a second user sees.
- Whether an app can create teams.
- Rows from the epic-child and shared-member queries (registered, not run).
- A Rovo action calling the graph as the user.
- A site made with `forge site provision`.

The test link and Team values were removed after the run.
