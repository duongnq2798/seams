import type { AskRecord, ItemFacts, TeamRef, WaitedItemState } from '@seams/core';
import type {
  CrossTeamLinks,
  CypherRow,
  Deps,
  GraphResult,
  Member,
  Profile,
  Settings,
} from '../src/ports';
import type { QueryName } from '../src/queries/cypher';

export const ME = 'acc-me';
export const PULSE: TeamRef = { id: 'c818b7e6-0000-4000-8000-000000000001', name: 'Team Pulse' };
export const ECHO: TeamRef = { id: '8c75f76a-0000-4000-8000-000000000002', name: 'Team Echo' };
export const NOW = '2026-12-14T10:00:00.000Z';

const okRows = <T>(rows: T[]): GraphResult<T> => ({ ok: true, rows, partial: false });

export const CLOUD = '0b0c0d0e-0000-4000-8000-000000000009';

/** A Q_ITEM_TEAMS row: the team that owns the item. */
export const ownerCells = (team: TeamRef): CypherRow => ({
  t: {
    ari: `ari:cloud:identity::team/${team.id}`,
    type: 'AtlassianTeam',
    data: { displayName: team.name },
  },
});

/** A blocked_by/blocking-shaped row. */
export function seamCells(mineKey: string, theirsKey: string, team: TeamRef = ECHO): CypherRow {
  return {
    mine: { ari: `ari:issue:${mineKey}`, type: 'JiraWorkItem', data: { key: mineKey } },
    theirs: { ari: `ari:issue:${theirsKey}`, type: 'JiraWorkItem', data: { key: theirsKey } },
    t2: {
      ari: `ari:cloud:identity::team/${team.id}`,
      type: 'AtlassianTeam',
      data: { displayName: team.name },
    },
  };
}

export function facts(key: string, over: Partial<ItemFacts> = {}): ItemFacts {
  return {
    key,
    done: false,
    assigneeAccountId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    linkEvents: [],
    ...over,
  };
}

export function makeFakes() {
  const logs: { level: string; message: string; data?: Record<string, unknown> }[] = [];
  const graph = {
    teams: okRows<TeamRef>([PULSE]) as GraphResult<TeamRef>,
    members: okRows<Member>([{ accountId: 'acc-alana', name: 'Alana' }]) as GraphResult<Member>,
    cypher: new Map<QueryName, GraphResult<CypherRow>>(),
    calls: [] as { name: QueryName; ari: string }[],
  };
  const items = {
    fieldId: 'customfield_10001' as string | null,
    facts: new Map<string, ItemFacts>(),
    factsError: null as Error | null,
    links: { pairs: new Set<string>(), truncated: false } as CrossTeamLinks,
    linksError: null as Error | null,
  };
  const comments = {
    posted: [] as { issueKey: string; body: unknown }[],
    postError: null as Error | null,
    waited: new Map<string, WaitedItemState>(),
  };
  const users = { profiles: new Map<string, Profile>() };
  const asks = {
    rows: [] as AskRecord[],
    insertError: null as Error | null,
    locks: new Map<string, string>(),
    unresolvedCalls: 0,
  };
  const state = {
    lastTeam: new Map<string, string>(),
    pages: new Map<string, unknown>(),
    saveError: null as Error | null,
    settings: { staleDays: 3 } as Settings,
  };
  let ids = 0;
  const deps: Deps = {
    log: {
      info: (message, data) => logs.push({ level: 'info', message, data }),
      warn: (message, data) => logs.push({ level: 'warn', message, data }),
    },
    clock: { now: () => NOW },
    newId: () => `ask-${++ids}`,
    graph: {
      cypher: async (name, ari) => {
        graph.calls.push({ name, ari });
        return graph.cypher.get(name) ?? okRows([]);
      },
      teamsOf: async () => graph.teams,
      membersOf: async () => graph.members,
    },
    items: {
      teamFieldId: async () => items.fieldId,
      facts: async (keys) => {
        if (items.factsError) throw items.factsError;
        return new Map(
          keys.flatMap((k) => (items.facts.has(k) ? [[k, items.facts.get(k) as ItemFacts]] : [])),
        );
      },
      crossTeamBlocks: async () => {
        if (items.linksError) throw items.linksError;
        return items.links;
      },
    },
    comments: {
      post: async (issueKey, body) => {
        if (comments.postError) throw comments.postError;
        comments.posted.push({ issueKey, body });
        return { id: `c-${comments.posted.length}` };
      },
      waitedState: async (issueKey) => {
        const found = comments.waited.get(issueKey);
        if (!found) throw new Error(`no waited state for ${issueKey}`);
        return found;
      },
    },
    users: {
      profiles: async (ids) =>
        new Map(
          ids.flatMap((id) =>
            users.profiles.has(id) ? [[id, users.profiles.get(id) as Profile]] : [],
          ),
        ),
    },
    asks: {
      insert: async (ask) => {
        if (asks.insertError) throw asks.insertError;
        asks.rows.push(ask);
      },
      forTeam: async (teamId, since) =>
        asks.rows.filter((a) => a.myTeamId === teamId && a.createdAt >= since),
      forPair: async (mine, theirs) =>
        asks.rows.filter((a) => a.myIssueKey === mine && a.theirIssueKey === theirs),
      unresolved: async (after, limit) => {
        asks.unresolvedCalls += 1;
        return asks.rows
          .filter((a) => a.status !== 'resolved')
          .sort((x, y) => x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id))
          .filter(
            (a) =>
              !after ||
              a.createdAt > after.createdAt ||
              (a.createdAt === after.createdAt && a.id > after.id),
          )
          .slice(0, limit);
      },
      update: async (id, change) => {
        const row = asks.rows.find((a) => a.id === id);
        if (row) Object.assign(row, change);
      },
      claim: async (pairKey, nowIso) => {
        const held = asks.locks.get(pairKey);
        if (held && Date.parse(nowIso) - Date.parse(held) < 86_400_000) return false;
        asks.locks.set(pairKey, nowIso);
        return true;
      },
      release: async (pairKey) => {
        asks.locks.delete(pairKey);
      },
      deleteOlderThan: async (iso) => {
        const before = asks.rows.length;
        asks.rows = asks.rows.filter((a) => a.createdAt >= iso);
        return before - asks.rows.length;
      },
    },
    state: {
      lastTeam: async (acc) => state.lastTeam.get(acc) ?? null,
      saveLastTeam: async (acc, team) => {
        state.lastTeam.set(acc, team);
      },
      cachedPage: async (key) => state.pages.get(key),
      saveCachedPage: async (key, value) => {
        if (state.saveError) throw state.saveError;
        state.pages.set(key, value);
      },
      dropCachedPage: async (key) => {
        state.pages.delete(key);
      },
      settings: async () => state.settings,
    },
  };
  return { deps, graph, items, comments, users, asks, state, logs };
}
