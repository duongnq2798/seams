import type { TeamRef } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { DEMO_KEYS } from '../../src/domain/demo-data';
import {
  DEMO_TOTAL,
  type DemoStatus,
  demoSync,
  removeDemo,
  startDemo,
  stepDemo,
} from '../../src/services/demo';
import {
  DEMO_LOADED,
  DEMO_NOT_STARTED,
  KEYS_TAKEN,
  NEED_TEAMS,
  NO_DEMO,
  NO_TEAM_FIELD,
} from '../../src/services/errors';
import { ECHO, ME, makeFakes, PULSE, seamCells } from '../fakes';

const ORBIT: TeamRef = { id: '33242ffb-0000-4000-8000-000000000003', name: 'Team Orbit' };
const NOVA: TeamRef = { id: '4a1b2c3d-0000-4000-8000-000000000004', name: 'Team Nova' };

function fourTeams() {
  const f = makeFakes();
  f.graph.teams = { ok: true, rows: [PULSE, ECHO, ORBIT, NOVA], partial: false };
  f.graph.members = {
    ok: true,
    rows: [
      { accountId: 'acc-alana', name: 'Alana' },
      { accountId: 'bot-1', name: 'config bot' },
    ],
    partial: false,
  };
  f.users.profiles.set('acc-alana', { accountId: 'acc-alana', name: 'Alana', human: true });
  f.users.profiles.set('bot-1', { accountId: 'bot-1', name: 'config bot', human: false });
  return f;
}

type Fakes = ReturnType<typeof makeFakes>;

async function finish(f: Fakes): Promise<DemoStatus> {
  let status = await stepDemo(f.deps);
  while (status.phase === 'loading') status = await stepDemo(f.deps);
  return status;
}

const ops = (f: Fakes, op: string) => f.demo.calls.filter((c) => c.op === op);

describe('Load demo', () => {
  it('creates one project, 24 items with teams and assignees, and 8 links', async () => {
    const f = fourTeams();
    f.demo.taken.add('SEAM');
    expect(await startDemo({ accountId: ME }, f.deps)).toMatchObject({
      phase: 'loading',
      projectKey: 'SEAMA',
      done: 0,
    });
    const status = await finish(f);
    expect(status).toMatchObject({ phase: 'ready', projectKey: 'SEAMA', done: DEMO_TOTAL });
    // Live: a project in the Jira trash keeps its name too, so a second demo needs its own name.
    expect(ops(f, 'createProject')[0]?.args[0]).toMatchObject({
      key: 'SEAMA',
      name: 'Seams demo SEAMA',
    });
    expect(status.teams).toEqual(['Team Echo', 'Team Nova', 'Team Orbit', 'Team Pulse']);
    expect(ops(f, 'createProject')).toHaveLength(1);
    expect(ops(f, 'createIssues').map((c) => (c.args[1] as unknown[]).length)).toEqual([2, 22]);
    const rest = ops(f, 'createIssues')[1]?.args[1] as { parentKey?: string }[];
    expect(rest.flatMap((i) => (i.parentKey ? [i.parentKey] : [])).sort()).toEqual([
      'SEAMA-1',
      'SEAMA-1',
      'SEAMA-2',
      'SEAMA-2',
    ]);
    expect(ops(f, 'setTeam')).toHaveLength(24);
    expect(ops(f, 'setTeam').find((c) => c.args[0] === 'SEAMA-3')?.args[2]).toBe(ECHO.id);
    expect(ops(f, 'assign')).toHaveLength(22);
    expect(ops(f, 'assign').some((c) => c.args[1] === 'bot-1')).toBe(false);
    expect(ops(f, 'link')).toHaveLength(8);
    expect(ops(f, 'link')[0]?.args).toEqual(['SEAMA-9', 'SEAMA-3']);
  });

  it('resumes a half-loaded demo and refuses a second one', async () => {
    const f = fourTeams();
    await startDemo({ accountId: ME }, f.deps);
    await stepDemo(f.deps);
    f.demo.failOn = 'setTeam';
    await expect(stepDemo(f.deps)).rejects.toThrow('setTeam failed');
    expect(await startDemo({ accountId: ME }, f.deps)).toMatchObject({ phase: 'loading' });
    await finish(f);
    expect(ops(f, 'createProject')).toHaveLength(1);
    expect(ops(f, 'createIssues')).toHaveLength(2);
    expect(ops(f, 'setTeam')).toHaveLength(24);
    await expect(startDemo({ accountId: ME }, f.deps)).rejects.toThrow(DEMO_LOADED('SEAM'));
  });

  it('adopts the project when its create answered too late', async () => {
    const f = fourTeams();
    await startDemo({ accountId: ME }, f.deps);
    f.demo.taken.add('SEAM');
    await stepDemo(f.deps);
    expect(ops(f, 'createProject')).toHaveLength(0);
    expect(ops(f, 'createIssues').length).toBeGreaterThan(0);
  });

  it('creates nothing when the admin has too few teams or the site has no Team field', async () => {
    const one = makeFakes();
    await expect(startDemo({ accountId: ME }, one.deps)).rejects.toThrow(NEED_TEAMS);
    const noField = fourTeams();
    noField.items.fieldId = null;
    await expect(startDemo({ accountId: ME }, noField.deps)).rejects.toThrow(NO_TEAM_FIELD);
    const full = fourTeams();
    for (const key of DEMO_KEYS) full.demo.taken.add(key);
    await expect(startDemo({ accountId: ME }, full.deps)).rejects.toThrow(KEYS_TAKEN);
    for (const f of [one, noField, full]) {
      expect(f.state.demo).toBeNull();
      expect(f.demo.calls.filter((c) => c.op !== 'keyTaken')).toEqual([]);
    }
    await expect(stepDemo(one.deps)).rejects.toThrow(DEMO_NOT_STARTED);
  });

  it('assigns the admin when Jira refuses a team member', async () => {
    const f = fourTeams();
    f.demo.assignRefused.add('acc-alana');
    await startDemo({ accountId: ME }, f.deps);
    await finish(f);
    const toAdmin = ops(f, 'assign').filter((c) => c.args[1] === ME);
    expect(toAdmin).toHaveLength(22);
  });

  it('wraps team slots when the admin has two teams', async () => {
    const f = fourTeams();
    f.graph.teams = { ok: true, rows: [PULSE, ECHO], partial: false };
    await startDemo({ accountId: ME }, f.deps);
    await finish(f);
    expect(new Set(ops(f, 'setTeam').map((c) => c.args[2]))).toEqual(new Set([ECHO.id, PULSE.id]));
  });
});

describe('Remove demo', () => {
  it('moves the project to the trash and deletes only demo asks', async () => {
    const f = fourTeams();
    await startDemo({ accountId: ME }, f.deps);
    await finish(f);
    const ask = {
      createdAt: '2026-12-14T09:00:00.000Z',
      askerAccountId: ME,
      myTeamId: ECHO.id,
      otherTeamId: PULSE.id,
      kind: 'blocked_by' as const,
      myIssueKey: 'SEAM-3',
      theirIssueKey: 'SEAM-9',
      recipientAccountId: 'acc-alana',
      commentId: 'c1',
      status: 'open' as const,
      answeredAt: null,
      resolvedAt: null,
    };
    f.asks.rows.push({ ...ask, id: 'demo', isDemo: true }, { ...ask, id: 'real', isDemo: false });
    expect(await removeDemo(f.deps)).toEqual({ projectKey: 'SEAM', asks: 1 });
    expect(ops(f, 'deleteProject')[0]?.args).toEqual(['SEAM']);
    expect(f.asks.rows.map((a) => a.id)).toEqual(['real']);
    expect(f.state.demo).toBeNull();
    await expect(removeDemo(f.deps)).rejects.toThrow(NO_DEMO);
  });
});

describe('demoSync', () => {
  it('counts the demo links the graph already returns', async () => {
    const f = fourTeams();
    expect(await demoSync(f.deps)).toBeNull();
    await startDemo({ accountId: ME }, f.deps);
    await finish(f);
    f.graph.cypher.set('Q_BLOCKED_BY', {
      ok: true,
      rows: [seamCells('SEAM-3', 'SEAM-9', PULSE), seamCells('OTHER-1', 'OTHER-2', PULSE)],
      partial: false,
    });
    expect(await demoSync(f.deps)).toEqual({ seen: 1, total: 6 });
  });
});
