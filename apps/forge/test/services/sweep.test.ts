import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { sweepAsks } from '../../src/services/sweep';
import { ECHO, ME, makeFakes, NOW, PULSE } from '../fakes';

const ask = (over: Partial<AskRecord>): AskRecord => ({
  id: 'a1',
  createdAt: '2026-12-13T10:00:00.000Z',
  askerAccountId: ME,
  myTeamId: PULSE.id,
  otherTeamId: ECHO.id,
  kind: 'blocked_by',
  myIssueKey: 'APP-38',
  theirIssueKey: 'API-39',
  recipientAccountId: 'acc-alana',
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
  ...over,
});

const quiet = { exists: true, done: false, stillLinked: true, comments: [], changes: [] };

describe('sweepAsks', () => {
  it('moves asks to their next state, keeps going after a failure, and deletes old asks', async () => {
    const f = makeFakes();
    f.asks.rows.push(
      ask({ id: 'answered', theirIssueKey: 'API-1' }),
      ask({ id: 'broken', theirIssueKey: 'API-2' }),
      ask({ id: 'stale', theirIssueKey: 'API-3', createdAt: '2026-12-01T10:00:00.000Z' }),
      ask({
        id: 'old',
        theirIssueKey: 'API-4',
        createdAt: '2026-01-01T10:00:00.000Z',
        status: 'resolved',
      }),
    );
    f.comments.waited.set('API-1', {
      ...quiet,
      comments: [{ authorAccountId: 'acc-alana', createdAt: '2026-12-13T12:00:00.000Z' }],
    });
    f.comments.waited.set('API-3', quiet);
    const result = await sweepAsks(f.deps);
    expect(result).toEqual({ checked: 3, changed: 2, failed: 1, deleted: 1, complete: true });
    expect(f.asks.rows.find((a) => a.id === 'answered')).toMatchObject({
      status: 'answered',
      answeredAt: '2026-12-13T12:00:00.000Z',
    });
    expect(f.asks.rows.find((a) => a.id === 'stale')?.status).toBe('stale');
    expect(f.logs.some((l) => l.level === 'warn' && l.data?.askId === 'broken')).toBe(true);
  });
  it('checks every unresolved ask, a page at a time', async () => {
    const f = makeFakes();
    for (let i = 0; i < 250; i += 1) {
      const key = `API-${i + 1}`;
      f.asks.rows.push(ask({ id: `a${String(i).padStart(3, '0')}`, theirIssueKey: key }));
      f.comments.waited.set(key, quiet);
    }
    const result = await sweepAsks(f.deps);
    expect(result.checked).toBe(250);
    expect(f.asks.unresolvedCalls).toBe(3);
  });
  it('stops when its time is up, says so, and keeps the record', async () => {
    const f = makeFakes();
    for (let i = 0; i < 5; i += 1) {
      const key = `API-${i + 1}`;
      f.asks.rows.push(ask({ id: `a${i}`, theirIssueKey: key }));
      f.comments.waited.set(key, quiet);
    }
    const result = await sweepAsks(f.deps, 0);
    expect(result).toMatchObject({ checked: 1, complete: false });
    expect(f.state.lastSweep).toMatchObject({ checked: 1, complete: false, finishedAt: NOW });
  });

  it('still answers when the record cannot be saved', async () => {
    const f = makeFakes();
    f.state.saveError = new Error('kvs down');
    await expect(sweepAsks(f.deps)).resolves.toMatchObject({ checked: 0, complete: true });
  });
});
