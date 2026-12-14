import {
  AbsoluteFill,
  interpolate,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { type Cap, Captions } from './Captions';
import { C, FONT } from './theme';

export const LiveBadge = ({ label }: { label: string }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - 6, fps, config: { damping: 200 } });
  const pulse = 0.55 + 0.45 * Math.abs(Math.sin(frame / 14));
  return (
    <div
      style={{
        position: 'absolute',
        top: 30,
        left: 34,
        display: 'flex',
        gap: 12,
        opacity: s,
        transform: `translateY(${(1 - s) * -16}px)`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '9px 18px',
          borderRadius: 999,
          background: 'rgba(11,18,32,0.88)',
          color: C.text,
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: 24,
          letterSpacing: 1.5,
        }}
      >
        <span
          style={{ width: 13, height: 13, borderRadius: 99, background: C.red, opacity: pulse }}
        />
        LIVE IN JIRA
      </div>
      {label ? (
        <div
          style={{
            padding: '9px 18px',
            borderRadius: 999,
            background: 'rgba(11,18,32,0.72)',
            color: C.text,
            fontFamily: FONT,
            fontWeight: 600,
            fontSize: 24,
          }}
        >
          {label}
        </div>
      ) : null}
    </div>
  );
};

export const Chip = ({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) => (
  <div
    style={{
      padding: '10px 20px',
      borderRadius: 12,
      background: 'rgba(11,18,32,0.88)',
      color: C.text,
      fontFamily: FONT,
      fontWeight: 600,
      fontSize: 28,
      ...style,
    }}
  >
    {children}
  </div>
);

export type Speed = { from: number; to: number; speed: number };

// Marks every sped-up span of a live clip on screen.
export const SpeedChip = ({ speeds, style }: { speeds: Speed[]; style?: React.CSSProperties }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cur = speeds.find((m) => t >= m.from - 0.05 && t < m.to + 0.25);
  if (!cur) return null;
  const o = interpolate(t, [cur.from - 0.05, cur.from + 0.1], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div style={{ position: 'absolute', top: 30, right: 34, opacity: o, ...style }}>
      <Chip
        style={{ background: 'rgba(160,90,0,0.92)', fontVariantNumeric: 'tabular-nums' }}
      >{`\u25B6\u25B6 Sped up ${cur.speed}\u00D7`}</Chip>
    </div>
  );
};

export const LiveScene = ({
  id,
  label,
  caps,
  speeds,
  children,
}: {
  id: string;
  label: string;
  caps: Cap[];
  speeds: Speed[];
  children?: React.ReactNode;
}) => (
  <AbsoluteFill style={{ background: C.ink }}>
    <OffthreadVideo src={staticFile(`clips/${id}.mp4`)} muted />
    <LiveBadge label={label} />
    <SpeedChip speeds={speeds} />
    {children}
    <Captions caps={caps} />
  </AbsoluteFill>
);
