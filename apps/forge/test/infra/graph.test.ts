import { describe, expect, it } from 'vitest';
import { classify, GraphClient, type GraphTransport, rowOf } from '../../src/infra/graph';

const TEAM = 'c818b7e6-0000-4000-8000-000000000001';
const TEAM2 = '8c75f76a-0000-4000-8000-000000000002';

const cell = (id: string, data: Record<string, unknown>) => ({
  __typename: 'CypherQueryResultNode',
  id,
  data,
});

const page = (rows: unknown[], next?: string) => ({
  data: {
    customQuery: {
      edges: rows.map((columns) => ({ node: { columns } })),
      pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null },
    },
  },
});

const seamRow = (n: number) => [
  { key: 'mine', value: cell(`ari:mine:${n}`, { __typename: 'JiraWorkItem', key: `APP-${n}` }) },
  {
    key: 'theirs',
    value: cell(`ari:theirs:${n}`, { __typename: 'JiraWorkItem', key: `API-${n}` }),
  },
  {
    key: 't2',
    value: cell(`ari:cloud:identity::team/${TEAM2}`, {
      __typename: 'AtlassianTeam',
      displayName: 'Team Echo',
    }),
  },
];

function transport(replies: unknown[]) {
  const calls: { query: string; variables: Record<string, unknown> }[] = [];
  const send: GraphTransport = async (query, variables) => {
    calls.push({ query, variables });
    const next = replies.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return { send, calls };
}

const keyOf = () => 'key-1';

describe('rowOf', () => {
  it('maps columns to cells and skips values without an id', () => {
    const row = rowOf({
      columns: [...seamRow(1), { key: 'n', value: { __typename: 'IntObject' } }],
    });
    expect(Object.keys(row)).toEqual(['mine', 'theirs', 't2']);
    expect(row.mine).toEqual({
      ari: 'ari:mine:1',
      type: 'JiraWorkItem',
      data: { __typename: 'JiraWorkItem', key: 'APP-1' },
    });
  });
});

describe('classify', () => {
  it('sorts graph errors into kinds', () => {
    expect(classify([{ message: 'Validation error (FieldsConflict)' }])).toBe('bad_query');
    expect(classify([{ message: 'Rate limit exceeded' }])).toBe('throttled');
    expect(classify('HTTP 429 too many requests')).toBe('throttled');
    expect(classify([{ message: 'Query key not found' }])).toBe('not_ready');
    expect(classify([{ message: 'Something odd' }])).toBe('error');
  });
});

describe('GraphClient.cypher', () => {
  it('pages with the end cursor and returns every row', async () => {
    const t = transport([page([seamRow(1)], 'c1'), page([seamRow(2)])]);
    const result = await new GraphClient(t.send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result.ok && result.rows.length).toBe(2);
    expect(result.ok && result.partial).toBe(false);
    expect(t.calls[0]?.variables).toEqual({ k: 'key-1', p: { id: 'ari:team' } });
    expect(t.calls[1]?.variables).toEqual({ k: 'key-1', p: { id: 'ari:team' }, a: 'c1' });
    expect(t.calls[0]?.query).toMatch(/^query seams_cypher/);
  });

  it('stops at the page limit and marks the result partial', async () => {
    const t = transport([page([seamRow(1)], 'c1'), page([seamRow(2)], 'c2')]);
    const result = await new GraphClient(t.send, keyOf, 2).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: true, partial: true, pagedOut: true });
    expect(t.calls.length).toBe(2);
  });

  it('keeps earlier pages when a later page is throttled', async () => {
    const t = transport([page([seamRow(1)], 'c1'), { errors: [{ message: 'rate limited' }] }]);
    const result = await new GraphClient(t.send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: true, partial: true, pagedOut: true });
  });

  // Live, after Remove demo: the graph still answered rows for the trashed items, with errors.
  it('marks rows that came with errors as partial, not as paged out', async () => {
    const flawedPage = { ...page([seamRow(1)]), errors: [{ message: 'Entity not found' }] };
    const t = transport([flawedPage]);
    const result = await new GraphClient(t.send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: true, partial: true });
    expect(result.ok && result.pagedOut).toBeFalsy();
  });

  it('reports not_registered without calling the graph', async () => {
    const t = transport([]);
    const result = await new GraphClient(t.send, () => null).cypher('Q_BLOCKED_BY', 'ari:team');
    expect(result).toMatchObject({ ok: false, kind: 'not_registered' });
    expect(t.calls.length).toBe(0);
  });

  it('turns a thrown error into a failure but lets a consent request through', async () => {
    const failed = await new GraphClient(transport([new Error('boom')]).send, keyOf).cypher(
      'Q_BLOCKED_BY',
      'ari:team',
    );
    expect(failed).toMatchObject({ ok: false, kind: 'error' });
    const consent = Object.assign(new Error('allow'), { name: 'NEEDS_AUTHENTICATION_ERR' });
    await expect(
      new GraphClient(transport([consent]).send, keyOf).cypher('Q_BLOCKED_BY', 'ari:team'),
    ).rejects.toThrow('allow');
  });
});

describe('GraphClient curated queries', () => {
  it('reads the viewer teams as team ids and names', async () => {
    const t = transport([
      {
        data: {
          atlassianUserInTeams: {
            edges: [
              {
                node: {
                  __typename: 'AtlassianTeam',
                  id: `ari:cloud:identity::team/${TEAM}`,
                  displayName: 'Team Pulse',
                },
              },
              { node: { __typename: 'AtlassianTeam', id: 'bad', displayName: 'Broken' } },
            ],
          },
        },
      },
    ]);
    const result = await new GraphClient(t.send, keyOf).teamsOf('acc-1');
    expect(result).toEqual({ ok: true, rows: [{ id: TEAM, name: 'Team Pulse' }], partial: false });
    expect(t.calls[0]?.variables).toEqual({ u: 'ari:cloud:identity::user/acc-1' });
  });

  it('marks a full page of 25 teams or members as cut', async () => {
    const teams = Array.from({ length: 25 }, (_, i) => ({
      node: {
        id: `ari:cloud:identity::team/c818b7e6-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`,
        displayName: `T${i}`,
      },
    }));
    const members = Array.from({ length: 25 }, (_, i) => ({
      node: { accountId: `acc-${i}`, name: `U${i}` },
    }));
    const t = transport([
      { data: { atlassianUserInTeams: { edges: teams } } },
      { data: { atlassianTeamMembers: { edges: members } } },
    ]);
    const client = new GraphClient(t.send, keyOf);
    expect(await client.teamsOf('acc-1')).toMatchObject({ ok: true, partial: true });
    expect(await client.membersOf(TEAM)).toMatchObject({ ok: true, partial: true });
  });

  it('keeps curated data that comes with field errors, marked as cut', async () => {
    const t = transport([
      {
        data: {
          atlassianUserInTeams: {
            edges: [
              { node: { id: `ari:cloud:identity::team/${TEAM}`, displayName: 'Team Pulse' } },
              null,
            ],
          },
        },
        errors: [{ message: 'Value annotated with @ARI did not contain valid ARI: 1234' }],
      },
    ]);
    expect(await new GraphClient(t.send, keyOf).teamsOf('acc-1')).toEqual({
      ok: true,
      rows: [{ id: TEAM, name: 'Team Pulse' }],
      partial: true,
    });
  });

  it('retries a team list that came back empty with errors, and never calls it no teams', async () => {
    const broken = {
      data: { atlassianUserInTeams: { edges: [null, null] } },
      errors: [{ message: 'Value annotated with @ARI did not contain valid ARI: 1234' }],
    };
    const good = {
      data: {
        atlassianUserInTeams: {
          edges: [{ node: { id: `ari:cloud:identity::team/${TEAM}`, displayName: 'Team Pulse' } }],
        },
      },
    };
    const retried = transport([broken, good]);
    expect(await new GraphClient(retried.send, keyOf).teamsOf('acc-1')).toEqual({
      ok: true,
      rows: [{ id: TEAM, name: 'Team Pulse' }],
      partial: false,
    });
    const twice = transport([broken, broken]);
    expect(await new GraphClient(twice.send, keyOf).teamsOf('acc-1')).toMatchObject({
      ok: false,
      kind: 'error',
    });
  });

  it('reads team members', async () => {
    const t = transport([
      {
        data: {
          atlassianTeamMembers: {
            edges: [{ node: { __typename: 'AtlassianUser', accountId: 'acc-2', name: 'Alana' } }],
          },
        },
      },
    ]);
    const result = await new GraphClient(t.send, keyOf).membersOf(TEAM);
    expect(result).toEqual({
      ok: true,
      rows: [{ accountId: 'acc-2', name: 'Alana' }],
      partial: false,
    });
    expect(t.calls[0]?.variables).toEqual({ t: `ari:cloud:identity::team/${TEAM}` });
  });
});
