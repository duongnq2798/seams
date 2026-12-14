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
});
