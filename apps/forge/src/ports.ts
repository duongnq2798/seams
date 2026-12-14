import type { AskRecord, AskStatus, ItemFacts, TeamRef, WaitedItemState } from '@seams/core';
import type { DemoState } from './domain/demo-state';
import type { LastReport, ReportedAccount } from './domain/personal-data';
import type { QueryName } from './queries/cypher';

/** Background work runs as the app; a person's request runs as that person. */
export type Identity = 'app' | 'user';

export interface Logger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
}

export interface Clock {
  /** ISO 8601, UTC. */
  now(): string;
}

export type GraphFailure = 'not_registered' | 'not_ready' | 'bad_query' | 'throttled' | 'error';

export type GraphResult<T> =
  | {
      ok: true;
      rows: T[];
      /** Some rows may be missing. */
      partial: boolean;
      /** Partial because more pages exist than were read (not because rows came with errors). */
      pagedOut?: boolean;
    }
  | { ok: false; kind: GraphFailure; message: string };

/** One returned graph node: its ARI, type name and selected fields. */
export interface Cell {
  ari: string;
  type: string;
  data: Record<string, unknown>;
}

/** A Cypher row: column name (the RETURN variable) to node. */
export type CypherRow = Record<string, Cell>;

export interface Member {
  accountId: string;
  name: string;
  /** The viewer, offered last so a person alone in both teams can try an ask. */
  self?: true;
}

export interface GraphPort {
  cypher(name: QueryName, ari: string): Promise<GraphResult<CypherRow>>;
  teamsOf(accountId: string): Promise<GraphResult<TeamRef>>;
  membersOf(teamId: string): Promise<GraphResult<Member>>;
}

export interface CrossTeamLinks {
  /** Unordered issue key pairs `A|B`, sorted inside. */
  pairs: Set<string>;
  truncated: boolean;
}

export interface WorkItemsPort {
  /** The Jira Team field id, for example customfield_10001; null if the site has none. */
  teamFieldId(): Promise<string | null>;
  facts(keys: readonly string[]): Promise<Map<string, ItemFacts>>;
  crossTeamBlocks(teamId: string, fieldId: string): Promise<CrossTeamLinks>;
}

export interface CommentsPort {
  /** As the viewer. */
  post(issueKey: string, body: unknown): Promise<{ id: string }>;
  /** As the app. */
  waitedState(issueKey: string, otherKey: string): Promise<WaitedItemState>;
}

export interface Profile {
  accountId: string;
  name: string;
  human: boolean;
}

export interface UsersPort {
  profiles(accountIds: readonly string[]): Promise<Map<string, Profile>>;
}

/** Where a page of unresolved asks ends: the last ask's creation time and id. */
export interface AskCursor {
  createdAt: string;
  id: string;
}

export interface AskStore {
  insert(ask: AskRecord): Promise<void>;
  forTeam(myTeamId: string, sinceIso: string): Promise<AskRecord[]>;
  forPair(myIssueKey: string, theirIssueKey: string): Promise<AskRecord[]>;
  /** Open, stale and answered asks after the cursor, oldest first, at most `limit`. */
  unresolved(after: AskCursor | null, limit: number): Promise<AskRecord[]>;
  update(
    id: string,
    change: { status: AskStatus; answeredAt: string | null; resolvedAt: string | null },
  ): Promise<void>;
  deleteOlderThan(iso: string): Promise<number>;
  /** Deletes the asks made on demo items; returns how many. */
  deleteDemo(): Promise<number>;
  /** Every account ID in the asks table (asker and recipient of each row) with the row's newest time. */
  accountRows(): Promise<{ accountId: string | null; updatedAt: string }[]>;
  /** A closed account: deletes the asks it made and clears it where it was the recipient. */
  eraseAccount(accountId: string): Promise<{ deleted: number; cleared: number }>;
  /** Takes a short-lived lock; `holdMs` is how long a lock left behind blocks others (default a day). */
  claim(pairKey: string, nowIso: string, holdMs?: number): Promise<boolean>;
  release(pairKey: string): Promise<void>;
}

export interface Settings {
  staleDays: number;
}

export interface DemoIssueInput {
  summary: string;
  typeId: string;
  parentKey?: string;
}

/** Jira writes for the demo project (spec section 13). */
export interface DemoPort {
  /** True when a project, live or in the trash, holds the key. As the app. */
  keyTaken(key: string): Promise<boolean>;
  /** A company-managed software project; returns its id. As the app. */
  createProject(input: { key: string; name: string; leadAccountId: string }): Promise<string>;
  /** The live project with this key, or null (none, or in the trash). As the app. */
  project(key: string): Promise<{ id: string; name: string } | null>;
  /** The items already in a project (up to 100). As the app. */
  issuesIn(projectKey: string): Promise<{ key: string; summary: string }[]>;
  /** Issue type name to id. As the app. */
  issueTypes(projectKey: string): Promise<Map<string, string>>;
  /** One request; the keys come back in order. As the viewer. */
  createIssues(projectKey: string, issues: readonly DemoIssueInput[]): Promise<string[]>;
  /** Sets the Team field even when it is not on the edit screen. As the app. */
  setTeam(issueKey: string, fieldId: string, teamId: string): Promise<void>;
  /** False when Jira refuses that assignee. As the app. */
  assign(issueKey: string, accountId: string): Promise<boolean>;
  /** `blockerKey` blocks `blockedKey`. As the viewer. */
  link(blockerKey: string, blockedKey: string): Promise<void>;
  /** Moves the project to the Jira trash; a missing project is fine. As the app. */
  deleteProject(idOrKey: string): Promise<void>;
  /** True when the viewer has the Administer Jira permission. As the viewer. */
  isAdmin(): Promise<boolean>;
}

/** The last ask check (KVS `sweep:last`). */
export interface SweepRecord {
  checked: number;
  changed: number;
  failed: number;
  deleted: number;
  /** False when time ran out before every unresolved ask was read. */
  complete: boolean;
  finishedAt: string;
}

export interface StatePort {
  lastTeam(accountId: string): Promise<string | null>;
  saveLastTeam(accountId: string, teamId: string): Promise<void>;
  cachedPage(key: string): Promise<unknown>;
  saveCachedPage(key: string, value: unknown): Promise<void>;
  dropCachedPage(key: string): Promise<void>;
  settings(): Promise<Settings>;
  demo(): Promise<DemoState | null>;
  saveDemo(state: DemoState): Promise<void>;
  clearDemo(): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
  lastSweep(): Promise<SweepRecord | null>;
  saveLastSweep(record: SweepRecord): Promise<void>;
  /** Every person the key-value store names: last teams, cached pages (owner and contents), demo lead. */
  personalEntries(): Promise<{ accountId: string; updatedAt: string }[]>;
  /** Drops every cached page the account owns or that names it; returns how many. */
  dropPagesNaming(accountId: string): Promise<number>;
  /** A closed account: its last team and every cached page it owns or that names it. */
  eraseAccount(accountId: string): Promise<void>;
  lastReport(): Promise<LastReport | null>;
  saveLastReport(report: LastReport): Promise<void>;
}

/** Atlassian's personal data reporting API, as the app. Rejects with the Response when refused. */
export interface PrivacyPort {
  report(
    accounts: ReportedAccount[],
  ): Promise<{ accountId: string; status: 'closed' | 'updated' }[]>;
}

export interface Deps {
  log: Logger;
  clock: Clock;
  newId(): string;
  graph: GraphPort;
  items: WorkItemsPort;
  comments: CommentsPort;
  users: UsersPort;
  asks: AskStore;
  state: StatePort;
  demo: DemoPort;
  privacy: PrivacyPort;
}
