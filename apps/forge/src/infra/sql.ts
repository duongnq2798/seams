import type { AskRecord, AskStatus, SeamKind } from '@seams/core';
import type { AskCursor, AskStore } from '../ports';

export interface SqlRunner {
  rows(statement: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  /** Returns the number of affected rows. */
  run(statement: string, params?: unknown[]): Promise<number>;
}

/** Append only: never edit a migration that has been deployed. Times are ISO text. */
export const MIGRATIONS: readonly (readonly [string, string])[] = [
  [
    'v001_create_ask',
    `CREATE TABLE IF NOT EXISTS ask (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      created_at VARCHAR(30) NOT NULL,
      asker_account_id VARCHAR(128) NOT NULL,
      my_team_id VARCHAR(64) NOT NULL,
      other_team_id VARCHAR(64) NOT NULL,
      kind VARCHAR(32) NOT NULL,
      my_issue_key VARCHAR(32) NOT NULL,
      their_issue_key VARCHAR(32) NOT NULL,
      recipient_account_id VARCHAR(128) NULL,
      comment_id VARCHAR(32) NOT NULL,
      status VARCHAR(16) NOT NULL,
      answered_at VARCHAR(30) NULL,
      resolved_at VARCHAR(30) NULL,
      is_demo BOOLEAN NOT NULL DEFAULT FALSE
    )`,
  ],
  ['v002_index_ask_team', 'CREATE INDEX idx_ask_team ON ask (my_team_id, created_at)'],
  ['v003_index_ask_pair', 'CREATE INDEX idx_ask_pair ON ask (my_issue_key, their_issue_key)'],
  ['v004_index_ask_status', 'CREATE INDEX idx_ask_status ON ask (status)'],
  [
    'v005_create_ask_lock',
    `CREATE TABLE IF NOT EXISTS ask_lock (
      pair_key VARCHAR(80) NOT NULL PRIMARY KEY,
      created_at VARCHAR(30) NOT NULL
    )`,
  ],
];

const CLAIM_MS = 86_400_000;

const COLUMNS = [
  'id',
  'created_at',
  'asker_account_id',
  'my_team_id',
  'other_team_id',
  'kind',
  'my_issue_key',
  'their_issue_key',
  'recipient_account_id',
  'comment_id',
  'status',
  'answered_at',
  'resolved_at',
  'is_demo',
] as const;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const maybe = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

export function askOf(row: Record<string, unknown>): AskRecord {
  return {
    id: text(row.id),
    createdAt: text(row.created_at),
    askerAccountId: text(row.asker_account_id),
    myTeamId: text(row.my_team_id),
    otherTeamId: text(row.other_team_id),
    kind: text(row.kind) as SeamKind,
    myIssueKey: text(row.my_issue_key),
    theirIssueKey: text(row.their_issue_key),
    recipientAccountId: maybe(row.recipient_account_id),
    commentId: text(row.comment_id),
    status: text(row.status) as AskStatus,
    answeredAt: maybe(row.answered_at),
    resolvedAt: maybe(row.resolved_at),
    isDemo: row.is_demo === true || Number(row.is_demo) === 1,
  };
}

export class SqlAskStore implements AskStore {
  constructor(
    private readonly sql: SqlRunner,
    private readonly ready: () => Promise<void>,
  ) {}

  async insert(ask: AskRecord): Promise<void> {
    await this.ready();
    await this.sql.run(
      `INSERT INTO ask (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`,
      [
        ask.id,
        ask.createdAt,
        ask.askerAccountId,
        ask.myTeamId,
        ask.otherTeamId,
        ask.kind,
        ask.myIssueKey,
        ask.theirIssueKey,
        ask.recipientAccountId,
        ask.commentId,
        ask.status,
        ask.answeredAt,
        ask.resolvedAt,
        ask.isDemo,
      ],
    );
  }

  async forTeam(myTeamId: string, sinceIso: string): Promise<AskRecord[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT * FROM ask WHERE my_team_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 500',
      [myTeamId, sinceIso],
    );
    return rows.map(askOf);
  }

  async forPair(myIssueKey: string, theirIssueKey: string): Promise<AskRecord[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT * FROM ask WHERE my_issue_key = ? AND their_issue_key = ? ORDER BY created_at DESC LIMIT 20',
      [myIssueKey, theirIssueKey],
    );
    return rows.map(askOf);
  }

  async unresolved(after: AskCursor | null, limit: number): Promise<AskRecord[]> {
    await this.ready();
    const open = "status IN ('open', 'answered', 'stale')";
    // Forge SQL refuses a bound LIMIT, so the page size goes into the text as a safe whole number.
    const size = Math.min(1000, Math.max(1, Math.trunc(limit) || 1));
    const rows = after
      ? await this.sql.rows(
          `SELECT * FROM ask WHERE ${open} AND (created_at > ? OR (created_at = ? AND id > ?)) ORDER BY created_at, id LIMIT ${size}`,
          [after.createdAt, after.createdAt, after.id],
        )
      : await this.sql.rows(
          `SELECT * FROM ask WHERE ${open} ORDER BY created_at, id LIMIT ${size}`,
          [],
        );
    return rows.map(askOf);
  }

  async update(
    id: string,
    change: { status: AskStatus; answeredAt: string | null; resolvedAt: string | null },
  ): Promise<void> {
    await this.ready();
    await this.sql.run('UPDATE ask SET status = ?, answered_at = ?, resolved_at = ? WHERE id = ?', [
      change.status,
      change.answeredAt,
      change.resolvedAt,
      id,
    ]);
  }

  async claim(pairKey: string, nowIso: string, holdMs = CLAIM_MS): Promise<boolean> {
    await this.ready();
    const expired = new Date(Date.parse(nowIso) - holdMs).toISOString();
    await this.sql.run('DELETE FROM ask_lock WHERE pair_key = ? AND created_at < ?', [
      pairKey,
      expired,
    ]);
    const inserted = await this.sql.run(
      'INSERT IGNORE INTO ask_lock (pair_key, created_at) VALUES (?, ?)',
      [pairKey, nowIso],
    );
    return inserted === 1;
  }

  async release(pairKey: string): Promise<void> {
    await this.ready();
    await this.sql.run('DELETE FROM ask_lock WHERE pair_key = ?', [pairKey]);
  }

  async deleteOlderThan(iso: string): Promise<number> {
    await this.ready();
    return this.sql.run('DELETE FROM ask WHERE created_at < ?', [iso]);
  }

  async deleteDemo(): Promise<number> {
    await this.ready();
    return this.sql.run('DELETE FROM ask WHERE is_demo = TRUE');
  }

  async accountRows(): Promise<{ accountId: string | null; updatedAt: string }[]> {
    await this.ready();
    const rows = await this.sql.rows(
      'SELECT asker_account_id, recipient_account_id, COALESCE(resolved_at, answered_at, created_at) AS updated_at FROM ask',
    );
    return rows.flatMap((row) => {
      const updatedAt = text(row.updated_at);
      return [
        { accountId: maybe(row.asker_account_id), updatedAt },
        { accountId: maybe(row.recipient_account_id), updatedAt },
      ];
    });
  }

  async eraseAccount(accountId: string): Promise<{ deleted: number; cleared: number }> {
    await this.ready();
    const deleted = await this.sql.run('DELETE FROM ask WHERE asker_account_id = ?', [accountId]);
    const cleared = await this.sql.run(
      'UPDATE ask SET recipient_account_id = NULL WHERE recipient_account_id = ?',
      [accountId],
    );
    return { deleted, cleared };
  }
}
