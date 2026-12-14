import type { SeamKind } from '@seams/core';

const OWNS = 'atlassian_team_assigned_jira_work_item';
const BLOCKS = 'jira_work_item_blocks_jira_work_item';
const CHILD = 'jira_work_item_has_child_jira_work_item';
const MEMBER = 'atlassian_user_is_in_atlassian_team';

/** Persisted Cypher queries (spec section 6). Changing a text needs a new registration. */
export const QUERIES = {
  Q_BLOCKED_BY: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)<-[:${BLOCKS}]-(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_BLOCKING: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)-[:${BLOCKS}]->(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_OUR_EPIC_THEIR_CHILD: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)-[:${CHILD}]->(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_THEIR_EPIC_OUR_CHILD: `MATCH (t:AtlassianTeam {ari: $id})-[:${OWNS}]->(mine:JiraWorkItem)<-[:${CHILD}]-(theirs:JiraWorkItem)<-[:${OWNS}]-(t2:AtlassianTeam) RETURN mine, theirs, t2`,
  Q_SHARED_MEMBERS: `MATCH (t:AtlassianTeam {ari: $id})<-[:${MEMBER}]-(u:AtlassianUser)-[:${MEMBER}]->(t2:AtlassianTeam) RETURN u, t2`,
  Q_ITEM_TEAMS: `MATCH (t:AtlassianTeam)-[:${OWNS}]->(i:JiraWorkItem {ari: $id}) RETURN t`,
} as const;

export type QueryName = keyof typeof QUERIES;

export const QUERY_NAMES = Object.keys(QUERIES) as QueryName[];

export const SEAM_QUERIES: Record<SeamKind, QueryName> = {
  blocked_by: 'Q_BLOCKED_BY',
  blocking: 'Q_BLOCKING',
  our_epic_their_child: 'Q_OUR_EPIC_THEIR_CHILD',
  their_epic_our_child: 'Q_THEIR_EPIC_OUR_CHILD',
};
