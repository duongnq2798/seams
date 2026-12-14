import { kvs, WhereConditions } from '@forge/kvs';
import { type DemoState, readDemoState } from '../domain/demo-state';
import { accountIdsIn, type LastReport, readLastReport } from '../domain/personal-data';
import type { Settings, StatePort, SweepRecord } from '../ports';

/** A key-value store with the calls Seams uses; @forge/kvs in production. */
export interface KeyValue {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  /** Every entry whose key starts with the prefix. */
  list(prefix: string): Promise<{ key: string; value: unknown }[]>;
}

export const forgeKeyValue: KeyValue = {
  get: (key) => kvs.get(key),
  set: async (key, value) => {
    await kvs.set(key, value as never);
  },
  delete: async (key) => {
    await kvs.delete(key);
  },
  list: async (prefix) => {
    const out: { key: string; value: unknown }[] = [];
    let cursor: string | undefined;
    do {
      let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) query = query.cursor(cursor);
      const page = await query.getMany<unknown>();
      for (const r of page.results) out.push({ key: r.key, value: r.value });
      cursor = page.nextCursor;
    } while (cursor);
    return out;
  },
};

export const DEFAULT_SETTINGS: Settings = { staleDays: 3 };

export function readSettings(value: unknown): Settings {
  const days = (value as { staleDays?: unknown } | undefined)?.staleDays;
  return typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= 30
    ? { staleDays: days }
    : DEFAULT_SETTINGS;
}

export function readSweepRecord(value: unknown): SweepRecord | null {
  const r = value as Partial<SweepRecord> | undefined;
  const counts = [r?.checked, r?.changed, r?.failed, r?.deleted];
  if (!r || !counts.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0)) {
    return null;
  }
  if (typeof r.complete !== 'boolean' || typeof r.finishedAt !== 'string') return null;
  return {
    checked: r.checked as number,
    changed: r.changed as number,
    failed: r.failed as number,
    deleted: r.deleted as number,
    complete: r.complete,
    finishedAt: r.finishedAt,
  };
}

/**
 * `page:<accountId>:<teamId>` -> the account that owns the cached page. Account IDs can hold a
 * colon ("712020:<uuid>"); team IDs are UUIDs, so the owner is everything before the last colon.
 */
const pageOwner = (key: string) => key.slice('page:'.length, key.lastIndexOf(':'));

export class KvsState implements StatePort {
  constructor(private readonly store: KeyValue) {}

  async lastTeam(accountId: string): Promise<string | null> {
    const value = await this.store.get(`team:${accountId}`);
    return typeof value === 'string' ? value : null;
  }

  async saveLastTeam(accountId: string, teamId: string): Promise<void> {
    await this.store.set(`team:${accountId}`, teamId);
  }

  cachedPage(key: string): Promise<unknown> {
    return this.store.get(`page:${key}`);
  }

  async saveCachedPage(key: string, value: unknown): Promise<void> {
    await this.store.set(`page:${key}`, value);
  }

  async dropCachedPage(key: string): Promise<void> {
    await this.store.delete(`page:${key}`);
  }

  async settings(): Promise<Settings> {
    return readSettings(await this.store.get('settings'));
  }

  async demo(): Promise<DemoState | null> {
    return readDemoState(await this.store.get('demo'));
  }

  async saveDemo(state: DemoState): Promise<void> {
    await this.store.set('demo', state);
  }

  async clearDemo(): Promise<void> {
    await this.store.delete('demo');
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.store.set('settings', settings);
  }

  async lastSweep(): Promise<SweepRecord | null> {
    return readSweepRecord(await this.store.get('sweep:last'));
  }

  async saveLastSweep(record: SweepRecord): Promise<void> {
    await this.store.set('sweep:last', record);
  }

  async personalEntries(): Promise<{ accountId: string; updatedAt: string }[]> {
    const out: { accountId: string; updatedAt: string }[] = [];
    for (const { key } of await this.store.list('team:')) {
      out.push({ accountId: key.slice('team:'.length), updatedAt: '' });
    }
    for (const { key, value } of await this.store.list('page:')) {
      const builtAt = (value as { builtAt?: unknown } | undefined)?.builtAt;
      const updatedAt = typeof builtAt === 'string' ? builtAt : '';
      out.push({ accountId: pageOwner(key), updatedAt });
      for (const accountId of accountIdsIn(value)) out.push({ accountId, updatedAt });
    }
    const demo = await this.demo();
    if (demo) out.push({ accountId: demo.leadAccountId, updatedAt: demo.startedAt });
    return out;
  }

  async dropPagesNaming(accountId: string): Promise<number> {
    let dropped = 0;
    for (const { key, value } of await this.store.list('page:')) {
      if (pageOwner(key) === accountId || accountIdsIn(value).has(accountId)) {
        await this.store.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  async eraseAccount(accountId: string): Promise<void> {
    await this.store.delete(`team:${accountId}`);
    await this.dropPagesNaming(accountId);
  }

  async lastReport(): Promise<LastReport | null> {
    return readLastReport(await this.store.get('privacy:last'));
  }

  async saveLastReport(report: LastReport): Promise<void> {
    await this.store.set('privacy:last', report);
  }
}
