import { DAY_MS, minusDays, nextAskState } from '@seams/core';
import type { AskCursor, Deps, SweepRecord } from '../ports';
import { errorName } from './errors';

export const RETENTION_DAYS = 180;
/** Asks read per database query. */
export const SWEEP_PAGE = 100;
/** No new page is read after this long; the function may run 300 seconds. */
export const SWEEP_BUDGET_MS = 240_000;

export type SweepResult = Omit<SweepRecord, 'finishedAt'>;

/**
 * The ask check: each unresolved ask moves to its next state; old asks are deleted. The hourly run
 * gets 240 seconds; Check asks now gets less, and says when the hourly run must do the rest.
 */
export async function sweepAsks(d: Deps, budgetMs = SWEEP_BUDGET_MS): Promise<SweepResult> {
  const now = d.clock.now();
  const started = Date.now();
  const { staleDays } = await d.state.settings();
  let after: AskCursor | null = null;
  let checked = 0;
  let changed = 0;
  let failed = 0;
  let complete = true;
  pages: for (;;) {
    const asks = await d.asks.unresolved(after, SWEEP_PAGE);
    for (const [i, ask] of asks.entries()) {
      checked += 1;
      try {
        const item = await d.comments.waitedState(ask.theirIssueKey, ask.myIssueKey);
        const next = nextAskState(ask, item, now, staleDays * DAY_MS);
        if (
          next.status !== ask.status ||
          next.answeredAt !== ask.answeredAt ||
          next.resolvedAt !== ask.resolvedAt
        ) {
          await d.asks.update(ask.id, next);
          changed += 1;
        }
      } catch (error) {
        failed += 1;
        d.log.warn('ask check failed', { askId: ask.id, error: errorName(error) });
      }
      const more = i < asks.length - 1 || asks.length === SWEEP_PAGE;
      if (more && Date.now() - started >= budgetMs) {
        complete = false;
        break pages;
      }
    }
    const last = asks[asks.length - 1];
    if (!last || asks.length < SWEEP_PAGE) break;
    after = { createdAt: last.createdAt, id: last.id };
  }
  const deleted = await d.asks.deleteOlderThan(minusDays(now, RETENTION_DAYS));
  const result: SweepResult = { checked, changed, failed, deleted, complete };
  d.log.info('ask check done', { ...result });
  await d.state
    .saveLastSweep({ ...result, finishedAt: d.clock.now() })
    .catch((error) => d.log.warn('ask check record failed', { error: errorName(error) }));
  return result;
}
