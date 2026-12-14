/**
 * Personal data reporting (https://developer.atlassian.com/platform/forge/user-privacy-guidelines/).
 * Seams stores Atlassian account IDs only. Once a 7-day cycle it reports them to Atlassian, at most
 * 90 per request, and erases the ones Atlassian says are closed.
 */

/** Accounts per request to POST /app/report-accounts (the API's limit). */
export const REPORT_BATCH = 90;
/** An account is reported at most once in this many days. */
export const REPORT_CYCLE_DAYS = 7;
/** What replaces a closed account's ID where a value must stay; never reported. */
export const ERASED_ACCOUNT = 'erased-account';

const DAY_MS = 86_400_000;

export interface ReportedAccount {
  accountId: string;
  /** RFC 3339: the newest time Seams wrote this account ID. */
  updatedAt: string;
}

/** A cycle sends its requests in account ID order, across runs if it must. */
export interface ReportCycle {
  startedAt: string;
  /** The last account ID of the last request handled; the cycle goes on after it. */
  after: string | null;
}

/** KVS `privacy:last`. */
export interface LastReport {
  /** When the last cycle finished; null before the first. */
  finishedAt: string | null;
  /** The last run that started. */
  attemptedAt: string | null;
  /** Accounts Atlassian answered for in the open cycle, or in the last finished one. */
  reported: number;
  /** Closed accounts erased in that cycle. */
  closed: number;
  /** The status of the last refused request in that cycle; null when none was refused. */
  failedStatus: number | null;
  /** The open cycle; null when none is open. */
  cycle: ReportCycle | null;
}

export function isReportable(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value !== ERASED_ACCOUNT;
}

/**
 * Every reportable string stored under a key ending in "accountId" or "assignee" (any case), at
 * any depth. Cached seams keep `waitingOnAssignee` as well as contacts.
 */
export function accountIdsIn(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) accountIdsIn(item, out);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (/(accountid|assignee)$/i.test(key) && typeof item === 'string') {
        if (isReportable(item)) out.add(item);
      } else {
        accountIdsIn(item, out);
      }
    }
  }
  return out;
}

/**
 * Every reportable account once, with the newest time it was written, sorted by ID. A time that is
 * missing, unreadable or in the future reads as now.
 */
export function collectAccounts(
  found: readonly { accountId: unknown; updatedAt: unknown }[],
  nowIso: string,
): ReportedAccount[] {
  const now = Date.parse(nowIso);
  const newest = new Map<string, number>();
  for (const { accountId, updatedAt } of found) {
    if (!isReportable(accountId)) continue;
    const parsed = typeof updatedAt === 'string' ? Date.parse(updatedAt) : Number.NaN;
    const at = Number.isFinite(parsed) ? Math.min(parsed, now) : now;
    const seen = newest.get(accountId);
    if (seen === undefined || at > seen) newest.set(accountId, at);
  }
  return [...newest]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([accountId, at]) => ({ accountId, updatedAt: new Date(at).toISOString() }));
}

export function batches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) out.push(items.slice(at, at + size));
  return out;
}

/** Due before the first report, while a cycle is open, and 7 days after the last one finished. */
export function reportDue(last: LastReport | null, nowIso: string): boolean {
  if (!last || last.cycle || !last.finishedAt) return true;
  const at = Date.parse(last.finishedAt);
  return !Number.isFinite(at) || Date.parse(nowIso) - at >= REPORT_CYCLE_DAYS * DAY_MS;
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isOptText = (v: unknown): v is string | null => v === null || typeof v === 'string';

/** A stored report, or null when none is stored or it does not fit (the next run reports). */
export function readLastReport(value: unknown): LastReport | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!isOptText(v.finishedAt) || !isOptText(v.attemptedAt)) return null;
  if (!isCount(v.reported) || !isCount(v.closed)) return null;
  if (!(v.failedStatus === null || typeof v.failedStatus === 'number')) return null;
  let cycle: ReportCycle | null = null;
  if (v.cycle !== null) {
    const c = v.cycle as Record<string, unknown> | undefined;
    if (!c || typeof c.startedAt !== 'string' || !isOptText(c.after)) return null;
    cycle = { startedAt: c.startedAt, after: c.after };
  }
  return {
    finishedAt: v.finishedAt,
    attemptedAt: v.attemptedAt,
    reported: v.reported,
    closed: v.closed,
    failedStatus: v.failedStatus,
    cycle,
  };
}

/** The HTTP status of the Response that privacy.reportPersonalData rejects with; null otherwise. */
export function rejectionStatus(error: unknown): number | null {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' ? status : null;
}
