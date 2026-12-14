import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { ERASED_ACCOUNT } from '../../src/domain/personal-data';
import { reportPersonalData } from '../../src/services/privacy';
import { ECHO, ME, makeFakes, NOW, PULSE } from '../fakes';

const ask = (
  id: string,
  asker: string,
  recipient: string | null,
  createdAt: string,
): AskRecord => ({
  id,
  createdAt,
  askerAccountId: asker,
  myTeamId: PULSE.id,
  otherTeamId: ECHO.id,
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-2',
  recipientAccountId: recipient,
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
});

const DAY = 86_400_000;
const later = (days: number) => new Date(Date.parse(NOW) + days * DAY).toISOString();
const manyAccounts = (f: ReturnType<typeof makeFakes>, n: number) => {
  for (let i = 0; i < n; i += 1)
    f.state.lastTeam.set(`acc-${String(i).padStart(3, '0')}`, PULSE.id);
};

describe('reportPersonalData', () => {
  it('reports every stored account once, with the newest time it was written', async () => {
    const f = makeFakes();
    f.asks.rows.push(
      ask('a1', ME, 'acc-alana', '2026-12-01T00:00:00.000Z'),
      ask('a2', 'acc-alana', null, '2026-12-05T00:00:00.000Z'),
    );
    f.state.lastTeam.set('acc-bo', PULSE.id);
    f.state.pages.set(`${ME}:${PULSE.id}`, {
      builtAt: '2026-12-13T00:00:00.000Z',
      seams: [{ contact: { accountId: 'acc-cy', name: 'Cy' } }],
    });
    const r = await reportPersonalData(f.deps);
    expect(f.privacy.sent).toEqual([['acc-alana', 'acc-bo', 'acc-cy', ME]]);
    expect(f.privacy.times.get('acc-alana')).toBe('2026-12-05T00:00:00.000Z');
    expect(f.privacy.times.get(ME)).toBe('2026-12-13T00:00:00.000Z');
    expect(r).toEqual({
      finishedAt: NOW,
      attemptedAt: NOW,
      reported: 4,
      closed: 0,
      failedStatus: null,
      cycle: null,
    });
    expect(await reportPersonalData(f.deps)).toBeNull();
    expect(f.privacy.sent).toHaveLength(1);
  });

  it('erases a closed account everywhere Seams keeps it', async () => {
    const f = makeFakes();
    const gone = 'acc-gone';
    f.asks.rows.push(ask('a1', gone, 'acc-alana', NOW), ask('a2', ME, gone, NOW));
    f.state.lastTeam.set(gone, PULSE.id);
    f.state.pages.set(`${gone}:${PULSE.id}`, { builtAt: NOW });
    f.state.pages.set(`${ME}:${PULSE.id}`, {
      builtAt: NOW,
      seams: [{ contact: { accountId: gone } }],
    });
    f.state.pages.set(`${ME}:${ECHO.id}`, { builtAt: NOW, seams: [] });
    f.state.demo = {
      projectKey: 'SEAM',
      projectId: 'p-SEAM',
      stage: 'done',
      progress: 0,
      teams: [PULSE, ECHO],
      fieldId: 'customfield_10001',
      leadAccountId: gone,
      keys: {},
      startedAt: NOW,
      finishedAt: NOW,
    };
    f.privacy.closed.add(gone);
    const r = await reportPersonalData(f.deps);
    expect(r).toMatchObject({ closed: 1, cycle: null });
    expect(f.asks.rows.map((a) => [a.id, a.askerAccountId, a.recipientAccountId])).toEqual([
      ['a2', ME, null],
    ]);
    expect(f.state.lastTeam.has(gone)).toBe(false);
    expect([...f.state.pages.keys()]).toEqual([`${ME}:${ECHO.id}`]);
    expect(f.state.demo?.leadAccountId).toBe(ERASED_ACCOUNT);
    f.deps.clock = { now: () => later(7) };
    await reportPersonalData(f.deps);
    // acc-alana was stored only as the recipient of the erased person's ask, so it is gone too.
    expect(f.privacy.sent[1]).toEqual([ME]);
  });

  it('drops the cached pages that name an updated account', async () => {
    const f = makeFakes();
    f.state.pages.set(`${ME}:${PULSE.id}`, {
      builtAt: NOW,
      seams: [{ contact: { accountId: 'acc-cy' } }],
    });
    f.privacy.updated.add('acc-cy');
    await reportPersonalData(f.deps);
    expect(f.state.pages.size).toBe(0);
  });

  it('stops on a 429 and resumes after the last answered batch', async () => {
    const f = makeFakes();
    manyAccounts(f, 95);
    f.privacy.failures.push(undefined, 429);
    const first = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5]);
    expect(first).toMatchObject({
      finishedAt: null,
      reported: 90,
      failedStatus: 429,
      cycle: { startedAt: NOW, after: 'acc-089' },
    });
    const second = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5, 5]);
    expect(f.privacy.sent[2]?.[0]).toBe('acc-090');
    expect(second).toMatchObject({
      finishedAt: NOW,
      reported: 95,
      failedStatus: null,
      cycle: null,
    });
  });

  it('skips a batch Atlassian refuses with another 4xx and goes on', async () => {
    const f = makeFakes();
    manyAccounts(f, 95);
    f.privacy.failures.push(400);
    const r = await reportPersonalData(f.deps);
    expect(f.privacy.sent.map((s) => s.length)).toEqual([90, 5]);
    expect(r).toMatchObject({ finishedAt: NOW, reported: 5, failedStatus: 400, cycle: null });
  });

  it('stops when its time is up and leaves the cycle open', async () => {
    const f = makeFakes();
    manyAccounts(f, 3);
    const r = await reportPersonalData(f.deps, 0);
    expect(f.privacy.sent).toEqual([]);
    expect(r).toMatchObject({
      finishedAt: null,
      reported: 0,
      cycle: { startedAt: NOW, after: null },
    });
  });

  it('reports again 7 days after the last report finished', async () => {
    const f = makeFakes();
    manyAccounts(f, 1);
    await reportPersonalData(f.deps);
    f.deps.clock = { now: () => later(6) };
    expect(await reportPersonalData(f.deps)).toBeNull();
    f.deps.clock = { now: () => later(7) };
    expect(await reportPersonalData(f.deps)).toMatchObject({ reported: 1 });
    expect(f.privacy.sent).toHaveLength(2);
  });
});
