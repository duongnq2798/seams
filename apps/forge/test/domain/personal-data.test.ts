import { describe, expect, it } from 'vitest';
import {
  accountIdsIn,
  batches,
  collectAccounts,
  ERASED_ACCOUNT,
  type LastReport,
  readLastReport,
  rejectionStatus,
  reportDue,
} from '../../src/domain/personal-data';

const NOW = '2026-12-14T10:00:00.000Z';

describe('accountIdsIn', () => {
  it('finds account IDs at any depth and ignores everything else', () => {
    const page = {
      version: 3,
      builtAt: NOW,
      seams: [
        { contact: { accountId: 'acc-a', name: 'Alana' }, assigneeAccountId: 'acc-b' },
        { contact: { accountId: null, name: 'Nobody' } },
      ],
      history: [{ askerAccountId: 'acc-c', recipientAccountId: ERASED_ACCOUNT, note: 'acc-x' }],
      viewerAccountId: '  ',
    };
    expect([...accountIdsIn(page)].sort()).toEqual(['acc-a', 'acc-b', 'acc-c']);
    expect(accountIdsIn('acc-a').size).toBe(0);
    expect(accountIdsIn(null).size).toBe(0);
    expect([...accountIdsIn([{ accountId: 'acc-d' }])]).toEqual(['acc-d']);
  });
});

describe('accountIdsIn, assignees', () => {
  // Final review: cached seams keep the assignee of the item another team waits on.
  it('finds the account ID a cached seam keeps as the assignee waited on', () => {
    const page = {
      seams: [{ waitingOnAssignee: '712020:aaaa-bbbb', contact: { accountId: null } }],
    };
    expect([...accountIdsIn(page)]).toEqual(['712020:aaaa-bbbb']);
  });
});

describe('collectAccounts', () => {
  it('keeps each account once with its newest time, sorted, and reads bad times as now', () => {
    expect(
      collectAccounts(
        [
          { accountId: 'acc-b', updatedAt: '2026-12-01T00:00:00.000Z' },
          { accountId: 'acc-a', updatedAt: '2026-12-02T00:00:00.000Z' },
          { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
          { accountId: 'acc-c', updatedAt: '' },
          { accountId: 'acc-d', updatedAt: '2099-01-01T00:00:00.000Z' },
          { accountId: ERASED_ACCOUNT, updatedAt: NOW },
          { accountId: null, updatedAt: NOW },
          { accountId: '', updatedAt: NOW },
        ],
        NOW,
      ),
    ).toEqual([
      { accountId: 'acc-a', updatedAt: '2026-12-02T00:00:00.000Z' },
      { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: NOW },
      { accountId: 'acc-d', updatedAt: NOW },
    ]);
  });
});

describe('batches', () => {
  it('splits into requests of at most the given size', () => {
    const items = Array.from({ length: 95 }, (_, i) => i);
    expect(batches(items, 90).map((b) => b.length)).toEqual([90, 5]);
    expect(batches([], 90)).toEqual([]);
  });
});

const report = (over: Partial<LastReport>): LastReport => ({
  finishedAt: NOW,
  attemptedAt: NOW,
  reported: 3,
  closed: 1,
  failedStatus: null,
  cycle: null,
  ...over,
});

describe('reportDue', () => {
  it('is due before the first report, during an open cycle, and 7 days after the last', () => {
    expect(reportDue(null, NOW)).toBe(true);
    expect(reportDue(report({}), NOW)).toBe(false);
    expect(reportDue(report({}), '2026-12-21T09:59:59.000Z')).toBe(false);
    expect(reportDue(report({}), '2026-12-21T10:00:00.000Z')).toBe(true);
    expect(reportDue(report({ cycle: { startedAt: NOW, after: 'acc-b' } }), NOW)).toBe(true);
    expect(reportDue(report({ finishedAt: null }), NOW)).toBe(true);
  });
});

describe('readLastReport', () => {
  it('reads a stored report, or none when it does not fit', () => {
    const r = report({ failedStatus: 400, cycle: { startedAt: NOW, after: null } });
    expect(readLastReport(structuredClone(r))).toEqual(r);
    expect(readLastReport(undefined)).toBeNull();
    expect(readLastReport('x')).toBeNull();
    expect(readLastReport({ ...r, reported: -1 })).toBeNull();
    expect(readLastReport({ ...r, cycle: { after: 'x' } })).toBeNull();
    expect(readLastReport({ ...r, failedStatus: '429' })).toBeNull();
  });
});

describe('rejectionStatus', () => {
  it('reads the status of a refused request', () => {
    expect(rejectionStatus({ status: 429 })).toBe(429);
    expect(rejectionStatus(new Error('network'))).toBeNull();
    expect(rejectionStatus(undefined)).toBeNull();
  });
});
