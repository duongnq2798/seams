const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export const TEAM_ID_RE = new RegExp(`^${UUID}$`, 'i');

export const teamAri = (teamId: string) => `ari:cloud:identity::team/${teamId}`;
export const userAri = (accountId: string) => `ari:cloud:identity::user/${accountId}`;

export function teamIdOf(ari: string): string | null {
  const m = new RegExp(`^ari:cloud:identity::team/(${UUID})$`, 'i').exec(ari);
  return m?.[1] ?? null;
}

export function appIdOf(ari: string): string | null {
  const m = new RegExp(`app/(${UUID})`, 'i').exec(ari);
  return m?.[1] ?? null;
}

export const UUID_RE = TEAM_ID_RE;
export const ISSUE_ID_RE = /^\d{1,18}$/;
export const ISSUE_KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

/** A Jira work item's ARI, which the graph uses as its node id. */
export const issueAri = (cloudId: string, issueId: string) =>
  `ari:cloud:jira:${cloudId}:issue/${issueId}`;
