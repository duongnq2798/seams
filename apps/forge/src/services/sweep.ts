import { DAY_MS, minusDays, nextAskState } from '@seams/core';
import type { Deps } from '../ports';
import { errorName } from './errors';

export const RETENTION_DAYS = 180;

/** The hourly check: each unresolved ask moves to its next state; old asks are deleted. */
export async function sweepAsks(
  d: Deps,
): Promise<{ checked: number; changed: number; failed: number; deleted: number }> {
  const now = d.clock.now();
  const { staleDays } = await d.state.settings();
  const asks = await d.asks.unresolved();
  let changed = 0;
  let failed = 0;
  for (const ask of asks) {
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
  }
  const deleted = await d.asks.deleteOlderThan(minusDays(now, RETENTION_DAYS));
  const result = { checked: asks.length, changed, failed, deleted };
  d.log.info('ask check done', result);
  return result;
}
