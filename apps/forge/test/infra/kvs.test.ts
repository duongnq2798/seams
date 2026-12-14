import { describe, expect, it } from 'vitest';
import { ERASED_ACCOUNT } from '../../src/domain/personal-data';
import { type KeyValue, KvsState, readSettings } from '../../src/infra/kvs';

function memory(): KeyValue & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => data.get(key),
    set: async (key, value) => {
      data.set(key, value);
    },
    delete: async (key) => {
      data.delete(key);
    },
    list: async (prefix) =>
      [...data].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value })),
  };
}

describe('KvsState', () => {
  it('lists the people it stores: last teams, cached pages and their contents, the demo lead', async () => {
    const store = memory();
    const state = new KvsState(store);
    await state.saveLastTeam('acc-a', 'team-1');
    await state.saveCachedPage('acc-b:team-1', {
      builtAt: '2026-12-13T00:00:00.000Z',
      seams: [{ contact: { accountId: 'acc-c', name: 'Cy' } }],
    });
    store.data.set('demo', {
      projectKey: 'SEAM',
      stage: 'done',
      progress: 0,
      teams: [
        { id: 't1', name: 'A' },
        { id: 't2', name: 'B' },
      ],
      fieldId: 'customfield_10001',
      leadAccountId: 'acc-d',
      keys: {},
      startedAt: '2026-12-10T00:00:00.000Z',
      finishedAt: '2026-12-10T00:01:00.000Z',
    });
    expect(await state.personalEntries()).toEqual([
      { accountId: 'acc-a', updatedAt: '' },
      { accountId: 'acc-b', updatedAt: '2026-12-13T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: '2026-12-13T00:00:00.000Z' },
      { accountId: 'acc-d', updatedAt: '2026-12-10T00:00:00.000Z' },
    ]);
  });

  it('erases an account: its last team and every cached page it owns or that names it', async () => {
    const store = memory();
    const state = new KvsState(store);
    await state.saveLastTeam('acc-gone', 'team-1');
    await state.saveLastTeam('acc-a', 'team-1');
    await state.saveCachedPage('acc-gone:team-1', { builtAt: 'x' });
    await state.saveCachedPage('acc-a:team-1', { seams: [{ contact: { accountId: 'acc-gone' } }] });
    await state.saveCachedPage('acc-a:team-2', { seams: [{ contact: { accountId: 'acc-b' } }] });
    await state.eraseAccount('acc-gone');
    expect([...store.data.keys()].sort()).toEqual(['page:acc-a:team-2', 'team:acc-a']);
    expect(ERASED_ACCOUNT).toBe('erased-account');
  });

  // Final review: Atlassian account IDs can hold a colon ("712020:<uuid>").
  it('reads and erases the owner of a cached page whose account ID holds a colon', async () => {
    const store = memory();
    const state = new KvsState(store);
    const gone = '712020:0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
    const team = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d';
    await state.saveCachedPage(`${gone}:${team}`, { builtAt: '2026-12-13T00:00:00.000Z' });
    expect(await state.personalEntries()).toEqual([
      { accountId: gone, updatedAt: '2026-12-13T00:00:00.000Z' },
    ]);
    await state.eraseAccount(gone);
    expect([...store.data.keys()]).toEqual([]);
  });

  it('keeps the last personal data report', async () => {
    const state = new KvsState(memory());
    expect(await state.lastReport()).toBeNull();
    const r = {
      finishedAt: '2026-12-14T10:00:00.000Z',
      attemptedAt: '2026-12-14T10:00:00.000Z',
      reported: 2,
      closed: 0,
      failedStatus: null,
      cycle: null,
    };
    await state.saveLastReport(r);
    expect(await state.lastReport()).toEqual(r);
  });

  it('remembers the last team per person', async () => {
    const store = memory();
    const state = new KvsState(store);
    expect(await state.lastTeam('acc-1')).toBeNull();
    await state.saveLastTeam('acc-1', 'team-1');
    expect(await state.lastTeam('acc-1')).toBe('team-1');
    expect([...store.data.keys()]).toEqual(['team:acc-1']);
  });

  it('stores, reads and drops a cached page', async () => {
    const state = new KvsState(memory());
    await state.saveCachedPage('acc-1:team-1', { builtAt: 'x' });
    expect(await state.cachedPage('acc-1:team-1')).toEqual({ builtAt: 'x' });
    await state.dropCachedPage('acc-1:team-1');
    expect(await state.cachedPage('acc-1:team-1')).toBeUndefined();
  });

  it('defaults the stale threshold to 3 days and rejects odd values', async () => {
    expect(readSettings(undefined)).toEqual({ staleDays: 3 });
    expect(readSettings({ staleDays: 7 })).toEqual({ staleDays: 7 });
    expect(readSettings({ staleDays: 0 })).toEqual({ staleDays: 3 });
    expect(readSettings({ staleDays: 'x' })).toEqual({ staleDays: 3 });
  });
  it('keeps the demo progress and forgets a value that does not fit', async () => {
    const store = memory();
    const state = new KvsState(store);
    expect(await state.demo()).toBeNull();
    const demo = {
      projectKey: 'SEAM',
      stage: 'project' as const,
      progress: 0,
      teams: [
        { id: 't1', name: 'Team Echo' },
        { id: 't2', name: 'Team Pulse' },
      ],
      fieldId: 'customfield_10001',
      leadAccountId: 'acc-me',
      keys: {},
      startedAt: '2026-12-14T10:00:00.000Z',
      finishedAt: null,
    };
    await state.saveDemo(demo);
    expect(await state.demo()).toEqual(demo);
    store.data.set('demo', { projectKey: 7 });
    expect(await state.demo()).toBeNull();
    await state.clearDemo();
    expect(store.data.has('demo')).toBe(false);
  });
  it('saves settings and the last ask check, and forgets a record that does not fit', async () => {
    const store = memory();
    const state = new KvsState(store);
    await state.saveSettings({ staleDays: 5 });
    expect(await state.settings()).toEqual({ staleDays: 5 });
    expect(await state.lastSweep()).toBeNull();
    const record = {
      checked: 3,
      changed: 1,
      failed: 0,
      deleted: 0,
      complete: true,
      finishedAt: '2026-12-14T10:00:00.000Z',
    };
    await state.saveLastSweep(record);
    expect(await state.lastSweep()).toEqual(record);
    expect(store.data.has('sweep:last')).toBe(true);
    store.data.set('sweep:last', { checked: 'x' });
    expect(await state.lastSweep()).toBeNull();
  });
});
