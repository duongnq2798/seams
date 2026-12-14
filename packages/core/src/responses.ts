import type { AskRecord, AskUpdate, WaitedItemState } from './types.js';

export const DAY_MS = 86_400_000;

export const minusDays = (iso: string, days: number): string =>
  new Date(Date.parse(iso) - days * DAY_MS).toISOString();

function firstAnswer(ask: AskRecord, item: WaitedItemState): string | null {
  const times = [
    ...item.comments
      .filter((c) => c.authorAccountId !== ask.askerAccountId && c.createdAt > ask.createdAt)
      .map((c) => c.createdAt),
    ...item.changes.filter((c) => c.at > ask.createdAt).map((c) => c.at),
  ].sort();
  return times[0] ?? null;
}

/** The next state of an ask from what its waited-on item shows now (spec section 8). */
export function nextAskState(
  ask: AskRecord,
  item: WaitedItemState,
  nowIso: string,
  staleAfterMs: number,
): AskUpdate {
  const answeredAt = ask.answeredAt ?? firstAnswer(ask, item);
  if (!item.exists || item.done || !item.stillLinked) {
    return { status: 'resolved', answeredAt, resolvedAt: ask.resolvedAt ?? nowIso };
  }
  if (answeredAt) return { status: 'answered', answeredAt, resolvedAt: null };
  const age = Date.parse(nowIso) - Date.parse(ask.createdAt);
  return { status: age > staleAfterMs ? 'stale' : 'open', answeredAt: null, resolvedAt: null };
}

/** Median of answeredAt - createdAt over asks answered in the window; null below two. */
export function medianResponseMs(
  asks: readonly AskRecord[],
  nowIso: string,
  windowDays = 90,
): number | null {
  const from = minusDays(nowIso, windowDays);
  const spans = asks
    .filter((a): a is AskRecord & { answeredAt: string } => !!a.answeredAt && a.answeredAt >= from)
    .map((a) => Date.parse(a.answeredAt) - Date.parse(a.createdAt))
    .sort((x, y) => x - y);
  if (spans.length < 2) return null;
  const mid = Math.floor(spans.length / 2);
  return spans.length % 2 === 1
    ? (spans[mid] as number)
    : Math.round(((spans[mid - 1] as number) + (spans[mid] as number)) / 2);
}

/** The newest ask for this pair of items made within `withinMs`, or null. */
export function recentlyAsked(
  asks: readonly AskRecord[],
  myIssueKey: string,
  theirIssueKey: string,
  nowIso: string,
  withinMs = DAY_MS,
): AskRecord | null {
  const from = new Date(Date.parse(nowIso) - withinMs).toISOString();
  const hits = asks
    .filter((a) => a.myIssueKey === myIssueKey && a.theirIssueKey === theirIssueKey)
    .filter((a) => a.createdAt >= from)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return hits[0] ?? null;
}
