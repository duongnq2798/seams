import type { AskRecord, ItemFacts, TeamRef, WaitedItemState } from '@seams/core';
import type { DemoState } from '../src/domain/demo-state';
import type {
  CrossTeamLinks,
  CypherRow,
  DemoIssueInput,
  Deps,
  GraphResult,
  Member,
  Profile,
  Settings,
  SweepRecord,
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
    demo: null as DemoState | null,
    lastSweep: null as SweepRecord | null,
  };
  let ids = 0;
  const demo = {
    taken: new Set<string>(),
    /** Live projects by key. */
    projects: new Map<string, { id: string; name: string }>(),
    /** Items in each project, in creation order. */
    items: new Map<string, { key: string; summary: string }[]>(),
    /** The next call of this operation creates its items, then fails, once. */
    partialOn: null as string | null,
    types: new Map([
      ['Epic', '10000'],
      ['Story', '10001'],
      ['Task', '10002'],
      ['Bug', '10003'],
    ]),
    calls: [] as { op: string; args: unknown[] }[],
    issues: 0,
    /** Account ids Jira refuses as assignees. */
    assignRefused: new Set<string>(),
    /** The next call of this operation throws once. */
    failOn: null as string | null,
    admin: true,
  };
  const failOnce = (op: string) => {
    if (demo.failOn === op) {
      demo.failOn = null;
      throw new Error(`${op} failed`);
    }
  };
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
      claim: async (pairKey, nowIso, holdMs = 86_400_000) => {
        const held = asks.locks.get(pairKey);
        if (held && Date.parse(nowIso) - Date.parse(held) < holdMs) return false;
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
      deleteDemo: async () => {
        const before = asks.rows.length;
        asks.rows = asks.rows.filter((a) => !a.isDemo);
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
      saveSettings: async (value) => {
        if (state.saveError) throw state.saveError;
        state.settings = { ...value };
      },
      lastSweep: async () => state.lastSweep,
      saveLastSweep: async (value) => {
        if (state.saveError) throw state.saveError;
        state.lastSweep = { ...value };
      },
      demo: async () => (state.demo ? structuredClone(state.demo) : null),
      saveDemo: async (value) => {
        state.demo = structuredClone(value);
      },
      clearDemo: async () => {
        state.demo = null;
      },
    },
    demo: {
      isAdmin: async () => demo.admin,
      keyTaken: async (key) => {
        demo.calls.push({ op: 'keyTaken', args: [key] });
        return demo.taken.has(key);
      },
      createProject: async (input) => {
        failOnce('createProject');
        demo.calls.push({ op: 'createProject', args: [input] });
        demo.taken.add(input.key);
        const id = `p-${input.key}`;
        demo.projects.set(input.key, { id, name: input.name });
        return id;
      },
      project: async (key) => demo.projects.get(key) ?? null,
      issuesIn: async (projectKey) => [...(demo.items.get(projectKey) ?? [])],
      issueTypes: async () => demo.types,
      createIssues: async (projectKey, issues: readonly DemoIssueInput[]) => {
        failOnce('createIssues');
        demo.calls.push({ op: 'createIssues', args: [projectKey, issues] });
        const made = issues.map((i) => ({
          key: `${projectKey}-${++demo.issues}`,
          summary: i.summary,
        }));
        demo.items.set(projectKey, [...(demo.items.get(projectKey) ?? []), ...made]);
        if (demo.partialOn === 'createIssues') {
          demo.partialOn = null;
          throw new Error('createIssues partly failed');
        }
        return made.map((m) => m.key);
      },
      setTeam: async (issueKey, fieldId, teamId) => {
        failOnce('setTeam');
        demo.calls.push({ op: 'setTeam', args: [issueKey, fieldId, teamId] });
      },
      assign: async (issueKey, accountId) => {
        demo.calls.push({ op: 'assign', args: [issueKey, accountId] });
        return !demo.assignRefused.has(accountId);
      },
      link: async (blockerKey, blockedKey) => {
        failOnce('link');
        demo.calls.push({ op: 'link', args: [blockerKey, blockedKey] });
      },
      deleteProject: async (idOrKey) => {
        demo.calls.push({ op: 'deleteProject', args: [idOrKey] });
      },
    },
  };
  return { deps, graph, items, comments, users, asks, state, logs, demo };
}
