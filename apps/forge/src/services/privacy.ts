import {
  batches,
  collectAccounts,
  ERASED_ACCOUNT,
  type LastReport,
  REPORT_BATCH,
  rejectionStatus,
  reportDue,
} from '../domain/personal-data';
import type { Deps } from '../ports';

/** The weekly run gets 240 of its 300 seconds; the run after install or upgrade gets less. */
export const PRIVACY_BUDGET_MS = 240_000;
/** After install or upgrade the report shares a 25-second function with the table setup. */
export const LIFECYCLE_REPORT_MS = 15_000;

/** A refusal that skips its request (any 4xx but 429); the others stop the run. */
const skipped = (status: number | null): boolean =>
  status !== null && status >= 400 && status < 500 && status !== 429;

/** A closed account: every trace Seams keeps of it. Jira erases its own comments. */
export async function eraseAccount(accountId: string, d: Deps): Promise<void> {
  const asks = await d.asks.eraseAccount(accountId);
  await d.state.eraseAccount(accountId);
  const demo = await d.state.demo();
  if (demo?.leadAccountId === accountId) {
    await d.state.saveDemo({ ...demo, leadAccountId: ERASED_ACCOUNT });
  }
  d.log.info('account erased', { asks: asks.deleted, recipient: asks.cleared });
}

/**
 * Reports every account Seams stores, once a 7-day cycle, in requests of 90 in account ID order.
 * A 429, a 5xx or no answer stops the run and the next run resumes after the last request handled;
 * another 4xx skips that request. Returns null when no report is due.
 */
export async function reportPersonalData(
  d: Deps,
  budgetMs = PRIVACY_BUDGET_MS,
): Promise<LastReport | null> {
  const now = d.clock.now();
  const last = await d.state.lastReport();
  if (!reportDue(last, now)) return null;
  const started = Date.now();
  const open = last?.cycle ?? null;
  const startedAt = open?.startedAt ?? now;
  let after = open?.after ?? null;
  const found = [...(await d.asks.accountRows()), ...(await d.state.personalEntries())];
  const accounts = collectAccounts(found, now).filter((a) => after === null || a.accountId > after);
  let record: LastReport = {
    finishedAt: last?.finishedAt ?? null,
    attemptedAt: now,
    reported: open ? (last?.reported ?? 0) : 0,
    closed: open ? (last?.closed ?? 0) : 0,
    // A request refused for its content stays noted; a 429 or 5xx was sent again by this run.
    failedStatus: open && skipped(last?.failedStatus ?? null) ? (last?.failedStatus ?? null) : null,
    cycle: { startedAt, after },
  };
  let stopped = false;
  for (const batch of batches(accounts, REPORT_BATCH)) {
    if (Date.now() - started >= budgetMs) {
      stopped = true;
      break;
    }
    try {
      const updates = await d.privacy.report(batch);
      for (const u of updates) {
        if (u.status === 'closed') {
          await eraseAccount(u.accountId, d);
          record.closed += 1;
        } else {
          await d.state.dropPagesNaming(u.accountId);
        }
      }
      record.reported += batch.length;
    } catch (error) {
      const status = rejectionStatus(error);
      record.failedStatus = status;
      d.log.warn('personal data report refused', { status });
      if (!skipped(status)) {
        stopped = true;
        break;
      }
    }
    after = batch[batch.length - 1]?.accountId ?? after;
    record = { ...record, cycle: { startedAt, after } };
    await d.state.saveLastReport(record);
  }
  if (!stopped) record = { ...record, finishedAt: now, cycle: null };
  await d.state.saveLastReport(record);
  d.log.info('personal data reported', {
    reported: record.reported,
    closed: record.closed,
    complete: !stopped,
  });
  return record;
}
