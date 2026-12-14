import type { PairSummary, TeamRef } from '@seams/core';
import type { CSSProperties } from 'react';
import { layoutMap } from './map';

interface Props {
  team: TeamRef;
  pairs: PairSummary[];
  now: number;
  selected: string | null;
  onSelect: (teamId: string | null) => void;
}

const HUB_R = 54;

export function SeamMap({ team, pairs, now, selected, onSelect }: Props) {
  const map = layoutMap(pairs, now);
  const pin = (x: number, y: number): CSSProperties => ({
    left: `${(x / map.size) * 100}%`,
    top: `${(y / map.size) * 100}%`,
  });
  const edgeClass = (e: (typeof map.edges)[number]) =>
    [
      'edge',
      `edge-${e.tone}`,
      e.dashed ? 'edge-dashed' : '',
      selected === e.teamId ? 'edge-selected' : '',
    ]
      .filter(Boolean)
      .join(' ');
  return (
    <figure className="map">
      <div className="map-canvas">
        <svg viewBox={`0 0 ${map.size} ${map.size}`} aria-hidden="true">
          {map.edges.map((e) => (
            <line
              key={e.teamId}
              x1={map.center.x}
              y1={map.center.y}
              x2={e.x}
              y2={e.y}
              className={edgeClass(e)}
              strokeWidth={e.width}
            />
          ))}
          <circle className="hub" cx={map.center.x} cy={map.center.y} r={HUB_R} />
        </svg>
        <div className="map-pin hub-label" style={pin(map.center.x, map.center.y)}>
          {team.name}
        </div>
        {map.nodes.map((n) => (
          <button
            key={n.team.id}
            type="button"
            className="map-pin node"
            style={pin(n.x, n.y)}
            aria-pressed={selected === n.team.id}
            aria-label={`${n.team.name}: we wait on ${n.pair.weWait}, they wait on ${n.pair.theyWait}`}
            onClick={() => onSelect(selected === n.team.id ? null : n.team.id)}
          >
            <span className="node-name">{n.team.name}</span>
            <span className="node-counts">
              we wait {n.pair.weWait} · they wait {n.pair.theyWait}
            </span>
          </button>
        ))}
        {map.overflow && (
          <span
            className="map-pin overflow-chip"
            style={pin(map.overflow.x, map.overflow.y)}
            title={map.overflow.names.join(', ')}
          >
            +{map.overflow.count} teams
          </span>
        )}
      </div>
      <figcaption className="legend">
        <span>
          <i className="swatch" /> waiting under 2 days
        </span>
        <span>
          <i className="swatch swatch-amber" /> 2 to 5 days
        </span>
        <span>
          <i className="swatch swatch-red" /> over 5 days
        </span>
        <span>
          <i className="swatch swatch-dashed" /> someone unassigned
        </span>
        <span>Thicker line: more seams</span>
      </figcaption>
    </figure>
  );
}
