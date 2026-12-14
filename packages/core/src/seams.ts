import { medianResponseMs } from './responses.js';
import {
  type AskRecord,
  type GraphSeamRow,
  type ItemFacts,
  type PairSummary,
  type Seam,
  WE_WAIT_KINDS,
} from './types.js';

export const seamId = (row: Pick<GraphSeamRow, 'kind' | 'mineKey' | 'theirsKey'>): string =>
  `${row.kind}:${row.mineKey}:${row.theirsKey}`;

const later = (a: string, b: string) => (a > b ? a : b);

function sinceOf(row: GraphSeamRow, mine?: ItemFacts, theirs?: ItemFacts): string | null {
  if (!mine || !theirs) return null;
  const events = [
    ...mine.linkEvents.filter((e) => e.relatedKey === row.theirsKey),
    ...theirs.linkEvents.filter((e) => e.relatedKey === row.mineKey),
  ].map((e) => e.at);
  if (events.length > 0) return events.reduce(later);
  return later(mine.createdAt, theirs.createdAt);
}

const bySince = (a: Seam, b: Seam) => {
  if (a.since !== b.since) {
    if (a.since === null) return 1;
    if (b.since === null) return -1;
    return a.since.localeCompare(b.since);
  }
  return a.id.localeCompare(b.id);
};

/** Turns graph rows plus Jira facts into open seams (spec section 4). */
export function buildSeams(
  myTeamId: string,
  rows: readonly GraphSeamRow[],
  facts: ReadonlyMap<string, ItemFacts>,
): Seam[] {
  const out = new Map<string, Seam>();
  for (const row of rows) {
    if (row.otherTeam.id === myTeamId || row.mineKey === row.theirsKey) continue;
    const id = seamId(row);
    if (out.has(id)) continue;
    const mine = facts.get(row.mineKey);
    const theirs = facts.get(row.theirsKey);
    if (mine?.done || theirs?.done) continue;
    const weWait = WE_WAIT_KINDS.includes(row.kind);
    const waitingOn = weWait ? theirs : mine;
    const statusKnown = mine !== undefined && theirs !== undefined;
    out.set(id, {
      id,
      kind: row.kind,
      weWait,
      mineKey: row.mineKey,
      theirsKey: row.theirsKey,
      otherTeam: row.otherTeam,
      waitingOnKey: weWait ? row.theirsKey : row.mineKey,
      waitingOnAssignee: waitingOn?.assigneeAccountId ?? null,
      unowned: statusKnown && !waitingOn?.assigneeAccountId,
      since: sinceOf(row, mine, theirs),
      statusKnown,
    });
  }
  return [...out.values()].sort(bySince);
}

/** One summary per other team, oldest wait first (spec section 4). */
export function summarizePairs(
  seams: readonly Seam[],
  asks: readonly AskRecord[],
  nowIso: string,
): PairSummary[] {
  const byTeam = new Map<string, PairSummary>();
  for (const seam of seams) {
    const pair = byTeam.get(seam.otherTeam.id) ?? {
      team: seam.otherTeam,
      weWait: 0,
      theyWait: 0,
      oldestSince: null,
      unowned: 0,
      medianResponseMs: null,
    };
    if (seam.weWait) pair.weWait += 1;
    else pair.theyWait += 1;
    if (seam.unowned) pair.unowned += 1;
    if (seam.since && (pair.oldestSince === null || seam.since < pair.oldestSince)) {
      pair.oldestSince = seam.since;
    }
    byTeam.set(seam.otherTeam.id, pair);
  }
  for (const pair of byTeam.values()) {
    pair.medianResponseMs = medianResponseMs(
      asks.filter((a) => a.otherTeamId === pair.team.id),
      nowIso,
    );
  }
  return [...byTeam.values()].sort((a, b) => {
    if (a.oldestSince !== b.oldestSince) {
      if (a.oldestSince === null) return 1;
      if (b.oldestSince === null) return -1;
      return a.oldestSince.localeCompare(b.oldestSince);
    }
    return a.team.name.localeCompare(b.team.name);
  });
}
