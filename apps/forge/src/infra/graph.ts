import type { TeamRef } from '@seams/core';
import { teamAri, teamIdOf, userAri } from '../domain/ari';
import type { CypherRow, GraphFailure, GraphPort, GraphResult, Member } from '../ports';
import type { QueryName } from '../queries/cypher';
import { isConsentRequest } from '../services/errors';
import { list, obj, str } from './json';

/** Curated queries ask for one page of this size; a full page may mean more exist. */
const CURATED_PAGE = 25;

export type GraphTransport = (
  query: string,
  variables: Record<string, unknown>,
) => Promise<unknown>;

const CELL =
  '__typename ... on CypherQueryResultNode { id data { __typename ' +
  '... on AtlassianTeam { displayName } ... on JiraWorkItem { key } ' +
  '... on AtlassianUser { accountId name } } }';

export const CYPHER_QUERY = `query seams_cypher($k: String!, $p: CypherRequestParams, $a: String) { customQuery(queryKey: $k, queryParams: $p, first: 25, after: $a) { edges { node { columns { key value { ${CELL} } } } } pageInfo { hasNextPage endCursor } } }`;

export const TEAMS_QUERY =
  'query seams_myteams($u: ID!) { atlassianUserInTeams(userId: $u, first: 25) { edges { node { __typename ... on AtlassianTeam { id displayName } } } } }';

export const MEMBERS_QUERY =
  'query seams_members($t: ID!) { atlassianTeamMembers(teamAri: $t, first: 25) { edges { node { __typename ... on AtlassianUser { accountId name } } } } }';

/** Sorts a graph error into a kind the page can explain. */
export function classify(detail: unknown): GraphFailure {
  const text = (typeof detail === 'string' ? detail : JSON.stringify(detail)).toLowerCase();
  if (/rate.?limit|throttl|too many requests|timed? ?out/.test(text)) return 'throttled';
  if (
    /validation error|invalid syntax|fieldsconflict|invalidfragmenttype|fieldundefined/.test(text)
  ) {
    return 'bad_query';
  }
  if (/query ?key|not found|does not exist|unknown query|propagat/.test(text)) return 'not_ready';
  return 'error';
}

/** One Cypher result row: RETURN variable -> node with ARI and selected fields. */
export function rowOf(node: unknown): CypherRow {
  const row: CypherRow = {};
  for (const column of list(obj(node).columns)) {
    const c = obj(column);
    const value = obj(c.value);
    const data = obj(value.data);
    const key = str(c.key);
    const ari = str(value.id);
    if (key && ari) row[key] = { ari, type: str(data.__typename), data };
  }
  return row;
}

/** `flawed`: the reply carried data and errors, so some rows may be missing. */
type Call =
  | { ok: true; data: Record<string, unknown>; flawed: boolean }
  | { ok: false; kind: GraphFailure; message: string };

const messageOf = (errors: unknown) =>
  str(obj(list(errors)[0]).message).slice(0, 200) || 'Teamwork Graph error';

export class GraphClient implements GraphPort {
  constructor(
    private readonly send: GraphTransport,
    private readonly keyOf: (name: QueryName) => string | null,
    private readonly maxPages = 4,
  ) {}

  private async call(query: string, variables: Record<string, unknown>): Promise<Call> {
    let raw: unknown;
    try {
      raw = await this.send(query, variables);
    } catch (error) {
      if (isConsentRequest(error)) throw error;
      return {
        ok: false,
        kind: classify(String(error)),
        message: error instanceof Error ? error.name : 'error',
      };
    }
    const body = obj(raw);
    const data = obj(body.data);
    const hasData = Object.values(data).some((v) => v !== null && v !== undefined);
    if (list(body.errors).length > 0 && !hasData) {
      return { ok: false, kind: classify(body.errors), message: messageOf(body.errors) };
    }
    return { ok: true, data, flawed: list(body.errors).length > 0 };
  }

  async cypher(name: QueryName, ari: string): Promise<GraphResult<CypherRow>> {
    const key = this.keyOf(name);
    if (!key) {
      return { ok: false, kind: 'not_registered', message: `${name} has no key for this app` };
    }
    const rows: CypherRow[] = [];
    let flawed = false;
    let after: string | undefined;
    for (let pageNo = 0; pageNo < this.maxPages; pageNo += 1) {
      const reply = await this.call(CYPHER_QUERY, {
        k: key,
        p: { id: ari },
        ...(after ? { a: after } : {}),
      });
      if (!reply.ok) {
        if (pageNo > 0 && reply.kind === 'throttled') {
          return { ok: true, rows, partial: true, pagedOut: true };
        }
        return reply;
      }
      if (reply.flawed) flawed = true;
      const conn = obj(reply.data.customQuery);
      rows.push(...list(conn.edges).map((edge) => rowOf(obj(edge).node)));
      const info = obj(conn.pageInfo);
      if (info.hasNextPage !== true || typeof info.endCursor !== 'string') {
        return { ok: true, rows, partial: flawed };
      }
      after = info.endCursor;
    }
    return { ok: true, rows, partial: true, pagedOut: true };
  }

  /** The viewer's teams. A reply with errors and no usable team is retried once, then failed. */
  async teamsOf(accountId: string): Promise<GraphResult<TeamRef>> {
    let last: GraphResult<TeamRef> = { ok: false, kind: 'error', message: 'no reply' };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const reply = await this.call(TEAMS_QUERY, { u: userAri(accountId) });
      if (!reply.ok) {
        last = reply;
        continue;
      }
      const rows: TeamRef[] = [];
      const edges = list(obj(reply.data.atlassianUserInTeams).edges);
      for (const edge of edges) {
        const node = obj(obj(edge).node);
        const id = teamIdOf(str(node.id));
        const name = str(node.displayName);
        if (id && name) rows.push({ id, name });
      }
      if (reply.flawed && rows.length === 0) {
        last = { ok: false, kind: 'error', message: 'team list came back with errors only' };
        continue;
      }
      return { ok: true, rows, partial: reply.flawed || edges.length >= CURATED_PAGE };
    }
    return last;
  }

  async membersOf(teamId: string): Promise<GraphResult<Member>> {
    const reply = await this.call(MEMBERS_QUERY, { t: teamAri(teamId) });
    if (!reply.ok) return reply;
    const rows: Member[] = [];
    const edges = list(obj(reply.data.atlassianTeamMembers).edges);
    for (const edge of edges) {
      const node = obj(obj(edge).node);
      const accountId = str(node.accountId);
      if (accountId) rows.push({ accountId, name: str(node.name) || 'Unknown user' });
    }
    return { ok: true, rows, partial: reply.flawed || edges.length >= CURATED_PAGE };
  }
}
