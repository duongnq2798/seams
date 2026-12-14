import { describe, expect, it } from 'vitest';
import {
  type AskRecord,
  DAY_MS,
  medianResponseMs,
  minusDays,
  nextAskState,
  recentlyAsked,
  type WaitedItemState,
} from '../src/index';

const ask = (over: Partial<AskRecord> = {}): AskRecord => ({
  id: 'a1',
  createdAt: '2026-12-10T10:00:00.000Z',
  askerAccountId: 'lead',
  myTeamId: 'team-a',
  otherTeamId: 'team-b',
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-9',
  recipientAccountId: 'dev',
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
  ...over,
});

const item = (over: Partial<WaitedItemState> = {}): WaitedItemState => ({
  exists: true,
  done: false,
  stillLinked: true,
  comments: [],
  changes: [],
  ...over,
});

const NOW = '2026-12-11T10:00:00.000Z';
const STALE = 3 * DAY_MS;

describe('nextAskState', () => {
  it('stays open when nothing happened and the ask is young', () => {
    expect(nextAskState(ask(), item(), NOW, STALE)).toEqual({
      status: 'open',
      answeredAt: null,
      resolvedAt: null,
    });
  });

  it('turns stale after the threshold', () => {
    expect(nextAskState(ask(), item(), '2026-12-14T10:00:01.000Z', STALE).status).toBe('stale');
  });

  it('ignores comments by the asker and comments before the ask', () => {
    const comments = [
      { authorAccountId: 'lead', createdAt: '2026-12-10T11:00:00.000Z' },
      { authorAccountId: 'dev', createdAt: '2026-12-09T11:00:00.000Z' },
    ];
    expect(nextAskState(ask(), item({ comments }), NOW, STALE).status).toBe('open');
  });

  it('answers with the earliest qualifying comment or change', () => {
    const next = nextAskState(
      ask(),
      item({
        comments: [{ authorAccountId: 'dev', createdAt: '2026-12-10T15:00:00.000Z' }],
        changes: [{ field: 'assignee', at: '2026-12-10T12:00:00.000Z' }],
      }),
      NOW,
      STALE,
    );
    expect(next).toEqual({
      status: 'answered',
      answeredAt: '2026-12-10T12:00:00.000Z',
      resolvedAt: null,
    });
  });

  it('lets a stale ask become answered', () => {
    const next = nextAskState(
      ask({ status: 'stale' }),
      item({ comments: [{ authorAccountId: 'dev', createdAt: '2026-12-15T09:00:00.000Z' }] }),
      '2026-12-15T10:00:00.000Z',
      STALE,
    );
    expect(next.status).toBe('answered');
  });

  it('resolves when the item is done, gone or unlinked, keeping answeredAt', () => {
    const answered = ask({ status: 'answered', answeredAt: '2026-12-10T12:00:00.000Z' });
    expect(nextAskState(answered, item({ done: true }), NOW, STALE)).toEqual({
      status: 'resolved',
      answeredAt: '2026-12-10T12:00:00.000Z',
      resolvedAt: NOW,
    });
    expect(nextAskState(ask(), item({ exists: false }), NOW, STALE).status).toBe('resolved');
    expect(nextAskState(ask(), item({ stillLinked: false }), NOW, STALE).status).toBe('resolved');
  });
});

describe('medianResponseMs', () => {
  const answered = (hours: number, createdAt = '2026-12-01T00:00:00.000Z') =>
    ask({
      createdAt,
      status: 'answered',
      answeredAt: new Date(Date.parse(createdAt) + hours * 3_600_000).toISOString(),
    });

  it('needs at least two answered asks', () => {
    expect(medianResponseMs([answered(5), ask()], NOW)).toBeNull();
  });

  it('takes the middle value, or the mean of the two middle values', () => {
    expect(medianResponseMs([answered(1), answered(9), answered(4)], NOW)).toBe(4 * 3_600_000);
    expect(medianResponseMs([answered(2), answered(4)], NOW)).toBe(3 * 3_600_000);
  });

  it('ignores asks answered before the window', () => {
    const old = answered(1, '2026-08-01T00:00:00.000Z');
    expect(medianResponseMs([old, answered(4), answered(6)], NOW)).toBe(5 * 3_600_000);
  });
});

describe('recentlyAsked', () => {
  it('returns the newest ask for the pair within 24 hours', () => {
    const asks = [
      ask({ id: 'old', createdAt: '2026-12-11T01:00:00.000Z' }),
      ask({ id: 'new', createdAt: '2026-12-11T08:00:00.000Z' }),
      ask({ id: 'other', myIssueKey: 'APP-2', createdAt: '2026-12-11T09:00:00.000Z' }),
    ];
    expect(recentlyAsked(asks, 'APP-1', 'API-9', NOW)?.id).toBe('new');
  });

  it('returns null for asks older than 24 hours', () => {
    expect(
      recentlyAsked([ask({ createdAt: '2026-12-10T09:59:59.000Z' })], 'APP-1', 'API-9', NOW),
    ).toBeNull();
  });
});

describe('minusDays', () => {
  it('subtracts whole days', () => {
    expect(minusDays(NOW, 2)).toBe('2026-12-09T10:00:00.000Z');
  });
});
