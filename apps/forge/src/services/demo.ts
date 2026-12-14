import type { TeamRef } from '@seams/core';
import { teamAri } from '../domain/ari';
import {
  crossTeamLinks,
  DEMO_ISSUES,
  DEMO_KEYS,
  DEMO_LINKS,
  DEMO_SLOTS,
  type DemoIssue,
  type DemoLink,
  demoProjectName,
  slotTeam,
} from '../domain/demo-data';
import { DEMO_STAGES, type DemoStage, type DemoState } from '../domain/demo-state';
import type { Deps, Member } from '../ports';
import {
  DEMO_BUSY,
  DEMO_LOADED,
  DEMO_NOT_STARTED,
  errorName,
  GRAPH_FAILED,
  isConsentRequest,
  KEY_REUSED,
  KEYS_TAKEN,
  NEED_TEAMS,
  NO_DEMO,
  NO_TEAM_FIELD,
  UserError,
} from './errors';
import { seamRowOf, sortTeams } from './page';

/** Jira writes per step: one resolver call stays well inside Forge's 25-second limit. */
export const DEMO_STEP = 8;

const EPICS = DEMO_ISSUES.filter((i) => i.type === 'Epic');
const REST = DEMO_ISSUES.filter((i) => i.type !== 'Epic');
const ASSIGNED = DEMO_ISSUES.filter((i) => !i.unassigned);

/** Writes per stage: the project, two issue batches, then one write per item or link. */
const STAGE_SIZE: Record<DemoStage, number> = {
  project: 1,
  issues: 2,
  teams: DEMO_ISSUES.length,
  assignees: ASSIGNED.length,
  links: DEMO_LINKS.length,
  done: 0,
};
export const DEMO_TOTAL = Object.values(STAGE_SIZE).reduce((a, b) => a + b, 0);

export type DemoPhase = 'none' | 'loading' | 'ready';
export interface DemoStatus {
  phase: DemoPhase;
  projectKey: string | null;
  done: number;
  total: number;
  teams: string[];
}
export interface DemoSync {
  seen: number;
  total: number;
}

export function statusOf(state: DemoState | null): DemoStatus {
  if (!state) return { phase: 'none', projectKey: null, done: 0, total: DEMO_TOTAL, teams: [] };
  const before = DEMO_STAGES.slice(0, DEMO_STAGES.indexOf(state.stage)).reduce(
    (sum, stage) => sum + STAGE_SIZE[stage],
    0,
  );
  return {
    phase: state.finishedAt ? 'ready' : 'loading',
    projectKey: state.projectKey,
    done: Math.min(before + state.progress, DEMO_TOTAL),
    total: DEMO_TOTAL,
    teams: state.teams.map((t) => t.name),
  };
}

export async function demoStatus(d: Deps): Promise<DemoStatus> {
  return statusOf(await d.state.demo());
}

/** Load demo, first press: picks the teams and a free key. `stepDemo` does the writes. */
export async function startDemo(input: { accountId: string }, d: Deps): Promise<DemoStatus> {
  return withDemoLease(d, () => start(input, d));
}

async function start(input: { accountId: string }, d: Deps): Promise<DemoStatus> {
  const existing = await d.state.demo();
  if (existing) {
    if (existing.finishedAt) throw new UserError(DEMO_LOADED(existing.projectKey));
    return statusOf(existing);
  }
  const mine = await d.graph.teamsOf(input.accountId);
  if (!mine.ok) throw new UserError(GRAPH_FAILED);
  const teams = sortTeams(mine.rows).slice(0, DEMO_SLOTS);
  if (teams.length < 2) throw new UserError(NEED_TEAMS);
  const fieldId = await d.items.teamFieldId();
  if (!fieldId) throw new UserError(NO_TEAM_FIELD);
  let projectKey: string | null = null;
  for (const key of DEMO_KEYS) {
    if (!(await d.demo.keyTaken(key))) {
      projectKey = key;
      break;
    }
  }
  if (!projectKey) throw new UserError(KEYS_TAKEN);
  const state: DemoState = {
    projectKey,
    stage: 'project',
    progress: 0,
    teams,
    fieldId,
    leadAccountId: input.accountId,
    keys: {},
    startedAt: d.clock.now(),
    finishedAt: null,
  };
  await d.state.saveDemo(state);
  d.log.info('demo started', { teams: teams.length });
  return statusOf(state);
}

function typeIdOf(types: Map<string, string>, issue: DemoIssue): string {
  const id = types.get(issue.type) ?? types.get('Task') ?? [...types.values()][0];
  if (!id) throw new Error('The demo project has no issue types.');
  return id;
}

/** A team's human members, read once per step. */
async function humansOf(team: TeamRef, cache: Map<string, Member[]>, d: Deps): Promise<Member[]> {
  const known = cache.get(team.id);
  if (known) return known;
  const result = await d.graph.membersOf(team.id);
  let humans = result.ok ? result.rows : [];
  if (humans.length > 0) {
    try {
      const profiles = await d.users.profiles(humans.map((m) => m.accountId));
      humans = humans.filter((m) => profiles.get(m.accountId)?.human === true);
    } catch (error) {
      if (isConsentRequest(error)) throw error;
      d.log.warn('demo member profiles failed', { error: errorName(error) });
      humans = [];
    }
  }
  cache.set(team.id, humans);
  return humans;
}

/** One write (one request), then the state moves on. */
async function advance(state: DemoState, d: Deps, members: Map<string, Member[]>): Promise<void> {
  const moveTo = (stage: DemoStage) => {
    state.stage = stage;
    state.progress = 0;
  };
  switch (state.stage) {
    case 'project': {
      const name = demoProjectName(state.projectKey);
      if (await d.demo.keyTaken(state.projectKey)) {
        // Taken now: this demo's project if its create answered too late last time, and only if
        // the live project with the key is named as the demo (and is the one made, when known).
        const found = await d.demo.project(state.projectKey);
        const ours =
          found !== null &&
          found.name === name &&
          (!state.projectId || found.id === state.projectId);
        if (!ours) throw new UserError(KEY_REUSED(state.projectKey));
        state.projectId = found.id;
      } else {
        state.projectId = await d.demo.createProject({
          key: state.projectKey,
          name,
          leadAccountId: state.leadAccountId,
        });
      }
      moveTo('issues');
      return;
    }
    case 'issues': {
      const batch = state.progress === 0 ? EPICS : REST;
      // Items Jira already made (a step that timed out, or a batch that partly failed) are reused,
      // so a retried batch creates only what is missing. The demo project holds only demo items.
      const made = new Map(
        (await d.demo.issuesIn(state.projectKey)).map((i) => [i.summary, i.key] as const),
      );
      const missing = batch.filter((issue) => {
        const key = state.keys[issue.ref] ?? made.get(issue.summary);
        if (key) state.keys[issue.ref] = key;
        return !key;
      });
      if (missing.length > 0) {
        const types = await d.demo.issueTypes(state.projectKey);
        const keys = await d.demo.createIssues(
          state.projectKey,
          missing.map((issue) => {
            const parentKey = issue.parent ? state.keys[issue.parent] : undefined;
            return {
              summary: issue.summary,
              typeId: typeIdOf(types, issue),
              ...(parentKey ? { parentKey } : {}),
            };
          }),
        );
        missing.forEach((issue, i) => {
          const key = keys[i];
          if (key) state.keys[issue.ref] = key;
        });
      }
      if (state.progress === 0) state.progress = 1;
      else moveTo('teams');
      return;
    }
    case 'teams': {
      const issue = DEMO_ISSUES[state.progress] as DemoIssue;
      const key = state.keys[issue.ref];
      if (key) await d.demo.setTeam(key, state.fieldId, slotTeam(state.teams, issue.slot).id);
      state.progress += 1;
      if (state.progress >= DEMO_ISSUES.length) moveTo('assignees');
      return;
    }
    case 'assignees': {
      const issue = ASSIGNED[state.progress] as DemoIssue;
      const key = state.keys[issue.ref];
      if (key) {
        const humans = await humansOf(slotTeam(state.teams, issue.slot), members, d);
        const turn = ASSIGNED.filter((i) => i.slot === issue.slot).indexOf(issue);
        const pick = humans.length > 0 ? humans[turn % humans.length] : undefined;
        const done = pick ? await d.demo.assign(key, pick.accountId) : false;
        if (!done && !(await d.demo.assign(key, state.leadAccountId))) {
          d.log.warn('demo assign failed', { ref: issue.ref });
        }
      }
      state.progress += 1;
      if (state.progress >= ASSIGNED.length) moveTo('links');
      return;
    }
    case 'links': {
      const link = DEMO_LINKS[state.progress] as DemoLink;
      const blocker = state.keys[link.blocker];
      const blocked = state.keys[link.blocked];
      if (blocker && blocked) await d.demo.link(blocker, blocked);
      state.progress += 1;
      if (state.progress >= DEMO_LINKS.length) moveTo('done');
      return;
    }
    case 'done':
      return;
  }
}

/** One Load demo or Remove demo at a time; a lease left by a lost call runs out after a minute. */
export const DEMO_LEASE = 'demo';
export const DEMO_LEASE_MS = 60_000;
/** A step stops starting writes after this, well inside Forge's 25 seconds. */
export const DEMO_BUDGET_MS = 12_000;

async function withDemoLease<T>(d: Deps, work: () => Promise<T>): Promise<T> {
  if (!(await d.asks.claim(DEMO_LEASE, d.clock.now(), DEMO_LEASE_MS))) {
    throw new UserError(DEMO_BUSY);
  }
  try {
    return await work();
  } finally {
    await d.asks.release(DEMO_LEASE).catch(() => undefined);
  }
}

/** Up to DEMO_STEP writes within the time budget; the state is saved after each write. */
export async function stepDemo(d: Deps, budgetMs = DEMO_BUDGET_MS): Promise<DemoStatus> {
  return withDemoLease(d, () => step(d, budgetMs));
}

async function step(d: Deps, budgetMs: number): Promise<DemoStatus> {
  const started = Date.now();
  const state = await d.state.demo();
  if (!state) throw new UserError(DEMO_NOT_STARTED);
  const members = new Map<string, Member[]>();
  for (let writes = 0; writes < DEMO_STEP && state.stage !== 'done'; writes += 1) {
    await advance(state, d, members);
    await d.state.saveDemo(state);
    if (Date.now() - started >= budgetMs) break;
  }
  if (state.stage === 'done' && !state.finishedAt) {
    state.finishedAt = d.clock.now();
    await d.state.saveDemo(state);
    d.log.info('demo loaded', { items: Object.keys(state.keys).length });
  }
  return statusOf(state);
}

/** Moves the demo project to the trash and deletes demo asks. Teams are not touched. */
export interface RemoveResult {
  projectKey: string;
  asks: number;
  /** False when the key's project was not the demo's, so it was left alone. */
  trashed: boolean;
}

export async function removeDemo(d: Deps): Promise<RemoveResult> {
  return withDemoLease(d, async () => {
    const state = await d.state.demo();
    if (!state) throw new UserError(NO_DEMO);
    // Only the project this demo made: by id, or by the demo name for a demo saved before ids.
    const found = await d.demo.project(state.projectKey);
    const ours =
      found !== null &&
      (state.projectId
        ? found.id === state.projectId
        : found.name === demoProjectName(state.projectKey));
    if (ours) await d.demo.deleteProject(found.id);
    else d.log.warn('demo project left alone', { found: found !== null });
    const asks = await d.asks.deleteDemo();
    await d.state.clearDemo();
    d.log.info('demo removed', { asks, trashed: ours });
    return { projectKey: state.projectKey, asks, trashed: ours };
  });
}

/** How many of the demo's cross-team links the graph returns yet (spec section 13, step 4). */
export async function demoSync(d: Deps): Promise<DemoSync | null> {
  const state = await d.state.demo();
  if (!state?.finishedAt) return null;
  const want = new Set(
    crossTeamLinks(state.teams.length).flatMap((l) => {
      const a = state.keys[l.blocker];
      const b = state.keys[l.blocked];
      return a && b ? [[a, b].sort().join('|')] : [];
    }),
  );
  const results = await Promise.all(
    state.teams.map((t) => d.graph.cypher('Q_BLOCKED_BY', teamAri(t.id))),
  );
  const seen = new Set<string>();
  for (const result of results) {
    if (!result.ok) continue;
    for (const row of result.rows) {
      const seam = seamRowOf('blocked_by', row);
      if (!seam) continue;
      const pair = [seam.mineKey, seam.theirsKey].sort().join('|');
      if (want.has(pair)) seen.add(pair);
    }
  }
  return { seen: seen.size, total: want.size };
}
