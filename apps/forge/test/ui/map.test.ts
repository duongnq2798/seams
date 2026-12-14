import type { PairSummary } from '@seams/core';
import { describe, expect, it } from 'vitest';
import { edgeWidth, layoutMap, MAX_AROUND } from '../../ui/shared/map';

const NOW = Date.parse('2026-12-14T10:00:00.000Z');

const pair = (
  name: string,
  weWait: number,
  theyWait = 0,
  over: Partial<PairSummary> = {},
): PairSummary => ({
  team: { id: `id-${name}`, name },
  weWait,
  theyWait,
  oldestSince: null,
  unowned: 0,
  medianResponseMs: null,
  ...over,
});

describe('layoutMap', () => {
  it('puts a single team straight above the center', () => {
    const map = layoutMap([pair('Echo', 1)], NOW, 400);
    expect(map.center).toEqual({ x: 200, y: 200 });
    expect(map.radius).toBe(136);
    expect(map.nodes.map((n) => [n.team.name, n.x, n.y])).toEqual([['Echo', 200, 64]]);
    expect(map.overflow).toBeNull();
  });

  it('groups teams past eight into an overflow chip', () => {
    const pairs = Array.from({ length: 10 }, (_, i) => pair(`T${i}`, 10 - i));
    const map = layoutMap(pairs, NOW, 400);
    expect(map.nodes).toHaveLength(MAX_AROUND);
    expect(map.overflow).toMatchObject({ count: 2, names: ['T8', 'T9'] });
    const spots = new Set([
      ...map.nodes.map((n) => `${n.x},${n.y}`),
      `${map.overflow?.x},${map.overflow?.y}`,
    ]);
    expect(spots.size).toBe(9);
  });

  it('places the busiest pairs first, then by name', () => {
    const map = layoutMap([pair('Zed', 1), pair('Amy', 1), pair('Big', 2, 2)], NOW);
    expect(map.nodes.map((n) => n.team.name)).toEqual(['Big', 'Amy', 'Zed']);
  });

  it('sizes, colors and dashes each line', () => {
    const map = layoutMap(
      [
        pair('A', 1, 0, { oldestSince: '2026-12-13T10:00:00.000Z' }),
        pair('B', 2, 1, { oldestSince: '2026-12-11T10:00:00.000Z', unowned: 1 }),
        pair('C', 1, 0, { oldestSince: '2026-12-01T00:00:00.000Z' }),
        pair('D', 1),
      ],
      NOW,
    );
    const by = Object.fromEntries(map.edges.map((e) => [e.teamId, e]));
    expect(by['id-A']).toMatchObject({ tone: 'neutral', dashed: false, width: 2 });
    expect(by['id-B']).toMatchObject({ tone: 'amber', dashed: true, width: 5 });
    expect(by['id-C']?.tone).toBe('red');
    expect(by['id-D']?.tone).toBe('neutral');
  });

  it('draws nothing for a team without seams', () => {
    expect(layoutMap([], NOW)).toMatchObject({ nodes: [], edges: [], overflow: null });
  });

  it('caps the line width', () => {
    expect([edgeWidth(1), edgeWidth(3), edgeWidth(20)]).toEqual([2, 5, 10]);
  });
});
