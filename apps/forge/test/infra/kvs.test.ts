import { describe, expect, it } from 'vitest';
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
  };
}

describe('KvsState', () => {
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
