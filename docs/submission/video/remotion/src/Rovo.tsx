import {
  AbsoluteFill,
  OffthreadVideo,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { type Cap, Captions } from './Captions';
import { LiveBadge, type Speed, SpeedChip } from './Live';
import { C, FONT } from './theme';

const Appear = ({
  at,
  children,
  style,
}: {
  at: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at * fps, fps, config: { damping: 200 } });
  return (
    <div style={{ opacity: s, transform: `translateY(${(1 - s) * 24}px)`, ...style }}>
      {children}
    </div>
  );
};

const Bubble = ({ text }: { text: string }) => (
  <div
    style={{
      alignSelf: 'flex-start',
      padding: '20px 28px',
      borderRadius: 22,
      background: C.text,
      color: C.ink,
      fontFamily: FONT,
      fontWeight: 600,
      fontSize: 40,
      lineHeight: 1.25,
      maxWidth: 1000,
    }}
  >
    {text}
  </div>
);

const Tool = ({ text }: { text: string }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      color: C.sub,
      fontFamily: FONT,
      fontSize: 30,
    }}
  >
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: 99,
        background: C.green,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: C.ink,
        fontSize: 18,
        fontWeight: 800,
      }}
    >
      ✓
    </span>
    Tool call: <span style={{ color: C.text, fontWeight: 600 }}>{text}</span>
  </div>
);

const Note = ({ text }: { text: string }) => (
  <div style={{ color: C.sub, fontFamily: FONT, fontSize: 32, lineHeight: 1.35 }}>{text}</div>
);

export const RovoScene = ({ caps, speeds }: { caps: Cap[]; speeds: Speed[] }) => (
  <AbsoluteFill
    style={{ background: `radial-gradient(1200px 800px at 20% 30%, ${C.ink2}, ${C.ink})` }}
  >
    <div
      style={{
        position: 'absolute',
        left: 120,
        top: 150,
        width: 1080,
        display: 'flex',
        flexDirection: 'column',
        gap: 26,
      }}
    >
      <Appear at={0.3}>
        <div
          style={{
            color: C.amber,
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: 30,
            letterSpacing: 3,
          }}
        >
          ROVO AGENT · SEAMS
        </div>
      </Appear>
      <Appear at={4.4}>
        <Bubble text="What is my team waiting on from other teams?" />
      </Appear>
      <Appear at={6.6}>
        <Note text="It asks which team I mean: I am in several." />
      </Appear>
      <Appear at={10.0}>
        <Bubble text="AWS Support" />
      </Appear>
      <Appear at={11.0}>
        <Tool text="Waiting on other teams" />
      </Appear>
      <Appear at={12.6}>
        <Note text="Five work items, each with who to ask, and the ask just sent." />
      </Appear>
      <Appear at={17.0}>
        <Note text="It only reads. Asks are sent from the page or the panel." />
      </Appear>
    </div>
    <div
      style={{
        position: 'absolute',
        right: 130,
        top: 20,
        width: 474,
        height: 1040,
        overflow: 'hidden',
        borderRadius: 18,
        boxShadow: '0 30px 80px rgba(0,0,0,0.5)',
        background: 'white',
      }}
    >
      <OffthreadVideo
        src={staticFile('clips/s06-rovo.mp4')}
        muted
        style={{ width: 474, height: 1040 }}
      />
    </div>
    <LiveBadge label="Rovo agent: Seams" />
    <SpeedChip speeds={speeds} style={{ top: 'auto', right: 'auto', left: 120, bottom: 170 }} />
    <Captions caps={caps} style={{ left: 60, right: 680, bottom: 40 }} />
  </AbsoluteFill>
);
