import type { AskRecord } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { askOf, MIGRATIONS, SqlAskStore, type SqlRunner } from '../../src/infra/sql';

const ASK: AskRecord = {
  id: 'a1',
  createdAt: '2026-12-10T10:00:00.000Z',
  askerAccountId: 'lead',
  myTeamId: 'team-a',
  otherTeamId: 'team-b',
  kind: 'blocked_by',
  myIssueKey: 'APP-1',
  theirIssueKey: 'API-9',
  recipientAccountId: null,
  commentId: 'c1',
  status: 'open',
  answeredAt: null,
  resolvedAt: null,
  isDemo: false,
};

const dbRow = {
  id: 'a1',
  created_at: '2026-12-10T10:00:00.000Z',
  asker_account_id: 'lead',
  my_team_id: 'team-a',
  other_team_id: 'team-b',
  kind: 'blocked_by',
  my_issue_key: 'APP-1',
  their_issue_key: 'API-9',
  recipient_account_id: null,
  comment_id: 'c1',
  status: 'open',
  answered_at: null,
  resolved_at: null,
  is_demo: 0,
};

function runner(rows: Record<string, unknown>[] = []) {
  const seen: { statement: string; params: unknown[] }[] = [];
  const sql: SqlRunner = {
    rows: async (statement, params = []) => {
      seen.push({ statement, params });
      return rows;
    },
    run: async (statement, params = []) => {
      seen.push({ statement, params });
      return 1;
    },
  };
  return { sql, seen };
}

const ready = async () => {};

describe('ask storage', () => {
  it('keeps migrations append-only and named in order', () => {
    expect(MIGRATIONS.map(([name]) => name)).toEqual([
      'v001_create_ask',
      'v002_index_ask_team',
      'v003_index_ask_pair',
      'v004_index_ask_status',
      'v005_create_ask_lock',
    ]);
  });

  it('maps a database row, including a numeric boolean', () => {
    expect(askOf(dbRow)).toEqual(ASK);
    expect(askOf({ ...dbRow, is_demo: 1 }).isDemo).toBe(true);
  });

  it('inserts every column with parameters', async () => {
    const { sql, seen } = runner();
    await new SqlAskStore(sql, ready).insert(ASK);
    expect(seen[0]?.statement).toMatch(/^INSERT INTO ask \(/);
    expect(seen[0]?.params).toEqual([
      'a1',
      '2026-12-10T10:00:00.000Z',
      'lead',
      'team-a',
      'team-b',
      'blocked_by',
      'APP-1',
      'API-9',
      null,
      'c1',
      'open',
      null,
      null,
      false,
    ]);
  });

  it('claims a pair with INSERT IGNORE after clearing an expired claim', async () => {
    const { sql, seen } = runner();
    const store = new SqlAskStore(sql, ready);
    expect(await store.claim('APP-1|API-9', '2026-12-11T10:00:00.000Z')).toBe(true);
    expect(seen[0]).toEqual({
      statement: 'DELETE FROM ask_lock WHERE pair_key = ? AND created_at < ?',
      params: ['APP-1|API-9', '2026-12-10T10:00:00.000Z'],
    });
    expect(seen[1]?.statement).toBe(
      'INSERT IGNORE INTO ask_lock (pair_key, created_at) VALUES (?, ?)',
    );
  });

  it('lets a caller hold a short claim, such as the one-minute demo lease', async () => {
    const { sql, seen } = runner();
    const store = new SqlAskStore(sql, ready);
    await store.claim('demo', '2026-12-11T10:00:00.000Z', 60_000);
    expect(seen[0]?.params).toEqual(['demo', '2026-12-11T09:59:00.000Z']);
  });

  it('reports a held claim when nothing was inserted, and releases one', async () => {
    const seen: string[] = [];
    const sql: SqlRunner = {
      rows: async () => [],
      run: async (statement) => {
        seen.push(statement);
        return 0;
      },
    };
    const store = new SqlAskStore(sql, ready);
    expect(await store.claim('APP-1|API-9', '2026-12-11T10:00:00.000Z')).toBe(false);
    await store.release('APP-1|API-9');
    expect(seen[2]).toBe('DELETE FROM ask_lock WHERE pair_key = ?');
  });

  it('lists the account IDs in the asks table with the newest time of each row', async () => {
    const { sql, seen } = runner([
      {
        asker_account_id: 'acc-a',
        recipient_account_id: 'acc-b',
        updated_at: '2026-12-05T00:00:00.000Z',
      },
      {
        asker_account_id: 'acc-c',
        recipient_account_id: null,
        updated_at: '2026-12-06T00:00:00.000Z',
      },
    ]);
    const store = new SqlAskStore(sql, ready);
    expect(await store.accountRows()).toEqual([
      { accountId: 'acc-a', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-b', updatedAt: '2026-12-05T00:00:00.000Z' },
      { accountId: 'acc-c', updatedAt: '2026-12-06T00:00:00.000Z' },
      { accountId: null, updatedAt: '2026-12-06T00:00:00.000Z' },
    ]);
    expect(seen[0]?.statement).toBe(
      'SELECT asker_account_id, recipient_account_id, COALESCE(resolved_at, answered_at, created_at) AS updated_at FROM ask',
    );
  });

  it('erases an account: deletes its asks and clears it as recipient', async () => {
    const { sql, seen } = runner();
    const store = new SqlAskStore(sql, ready);
    expect(await store.eraseAccount('acc-gone')).toEqual({ deleted: 1, cleared: 1 });
    expect(seen).toEqual([
      { statement: 'DELETE FROM ask WHERE asker_account_id = ?', params: ['acc-gone'] },
      {
        statement: 'UPDATE ask SET recipient_account_id = NULL WHERE recipient_account_id = ?',
        params: ['acc-gone'],
      },
    ]);
  });

  it('reads unresolved asks and updates one', async () => {
    const { sql, seen } = runner([dbRow]);
    const store = new SqlAskStore(sql, ready);
    expect(await store.unresolved(null, 100)).toEqual([ASK]);
    expect(seen[0]?.statement).toContain("status IN ('open', 'answered', 'stale')");
    await store.update('a1', {
      status: 'answered',
      answeredAt: '2026-12-10T12:00:00.000Z',
      resolvedAt: null,
    });
    expect(seen[1]?.params).toEqual(['answered', '2026-12-10T12:00:00.000Z', null, 'a1']);
  });

  it('pages unresolved asks by creation time, then id', async () => {
    const { sql, seen } = runner([dbRow]);
    const store = new SqlAskStore(sql, ready);
    await store.unresolved(null, 100);
    expect(seen[0]?.statement).toContain('ORDER BY created_at, id LIMIT 100');
    expect(seen[0]?.params).toEqual([]);
    await store.unresolved({ createdAt: ASK.createdAt, id: 'a1' }, 100);
    expect(seen[1]?.statement).toContain('(created_at > ? OR (created_at = ? AND id > ?))');
    expect(seen[1]?.params).toEqual([ASK.createdAt, ASK.createdAt, 'a1']);
  });

  // Forge SQL refused a bound LIMIT live (SQL_EXECUTION_ERROR on Check asks now), so the limit is
  // written into the statement, as a whole number in range so nothing else can get in.
  it('writes the page size into the statement as a safe whole number', async () => {
    const { sql, seen } = runner([]);
    const store = new SqlAskStore(sql, ready);
    await store.unresolved(null, 2.7);
    await store.unresolved(null, -5);
    await store.unresolved(null, 1e9);
    expect(seen.map((s) => s.statement.match(/LIMIT (\S+)$/)?.[1])).toEqual(['2', '1', '1000']);
  });
  it('deletes demo asks only', async () => {
    const { sql, seen } = runner();
    expect(await new SqlAskStore(sql, ready).deleteDemo()).toBe(1);
    expect(seen[0]?.statement).toBe('DELETE FROM ask WHERE is_demo = TRUE');
  });
});
