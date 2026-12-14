import { kvs } from '@forge/kvs';
import { type DemoState, readDemoState } from '../domain/demo-state';
import type { Settings, StatePort } from '../ports';

/** A key-value store with the calls Seams uses; @forge/kvs in production. */
export interface KeyValue {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export const forgeKeyValue: KeyValue = {
  get: (key) => kvs.get(key),
  set: async (key, value) => {
    await kvs.set(key, value as never);
  },
  delete: async (key) => {
    await kvs.delete(key);
  },
};

export const DEFAULT_SETTINGS: Settings = { staleDays: 3 };

export function readSettings(value: unknown): Settings {
  const days = (value as { staleDays?: unknown } | undefined)?.staleDays;
  return typeof days === 'number' && Number.isInteger(days) && days >= 1 && days <= 30
    ? { staleDays: days }
    : DEFAULT_SETTINGS;
}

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
}
