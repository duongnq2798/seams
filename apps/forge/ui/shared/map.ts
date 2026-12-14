import type { PairSummary, TeamRef } from '@seams/core';
import { type Tone, waitTone } from './format';

export const MAP_SIZE = 440;
/** Teams drawn around the center; the rest share one overflow chip (spec section 11). */
export const MAX_AROUND = 8;

export interface MapNode {
  team: TeamRef;
  pair: PairSummary;
  x: number;
  y: number;
}
export interface MapEdge {
  teamId: string;
  x: number;
  y: number;
  width: number;
  tone: Tone;
  /** At least one seam with this team has no assignee on the waited item. */
  dashed: boolean;
}
export interface MapOverflow {
  count: number;
  names: string[];
  x: number;
  y: number;
}
export interface MapLayout {
  size: number;
  center: { x: number; y: number };
  radius: number;
  nodes: MapNode[];
  edges: MapEdge[];
  overflow: MapOverflow | null;
}

/** Line width grows with the number of seams, from 2 to 10 pixels. */
export const edgeWidth = (seams: number): number =>
  Math.min(2 + (Math.max(seams, 1) - 1) * 1.5, 10);

export function layoutMap(
  pairs: readonly PairSummary[],
  nowMs: number,
  size = MAP_SIZE,
): MapLayout {
  const sorted = [...pairs].sort(
    (a, b) =>
      b.weWait + b.theyWait - (a.weWait + a.theyWait) || a.team.name.localeCompare(b.team.name),
  );
  const around = sorted.slice(0, MAX_AROUND);
  const rest = sorted.slice(MAX_AROUND);
  const slots = around.length + (rest.length > 0 ? 1 : 0);
  const c = size / 2;
  const radius = Math.round(size * 0.34);
  const at = (i: number) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(slots, 1);
    return {
      x: Math.round(c + radius * Math.cos(angle)),
      y: Math.round(c + radius * Math.sin(angle)),
    };
  };
  const nodes = around.map((pair, i) => ({ team: pair.team, pair, ...at(i) }));
  return {
    size,
    center: { x: c, y: c },
    radius,
    nodes,
    edges: nodes.map((n) => ({
      teamId: n.team.id,
      x: n.x,
      y: n.y,
      width: edgeWidth(n.pair.weWait + n.pair.theyWait),
      tone: waitTone(n.pair.oldestSince, nowMs),
      dashed: n.pair.unowned > 0,
    })),
    overflow:
      rest.length > 0
        ? { count: rest.length, names: rest.map((p) => p.team.name), ...at(around.length) }
        : null,
  };
}
