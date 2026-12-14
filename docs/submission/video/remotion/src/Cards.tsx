import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { type Cap, Captions } from './Captions';
import { C, FONT, MONO } from './theme';

const BG = ({ children }: { children: React.ReactNode }) => {
  const frame = useCurrentFrame();
  const drift = interpolate(frame, [0, 900], [0, 60]);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1400px 900px at ${30 + drift / 10}% 35%, ${C.ink2}, ${C.ink})`,
        fontFamily: FONT,
        color: C.text,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Up = ({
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
    <div style={{ opacity: s, transform: `translateY(${(1 - s) * 30}px)`, ...style }}>
      {children}
    </div>
  );
};

// Two teams' blocks with a stitched seam between them.
export const SeamMark = ({ size = 150 }: { size?: number }) => {
  const frame = useCurrentFrame();
  const st = (k: number) => 0.35 + 0.65 * Math.max(0, Math.sin(frame / 10 - k * 0.8));
  return (
    <svg width={size * 1.3} height={size} viewBox="0 0 130 100" role="img" aria-label="Seams">
      <rect x="4" y="10" width="52" height="80" rx="12" fill={C.blue} />
      <rect x="74" y="10" width="52" height="80" rx="12" fill={C.violet} />
      {[0, 1, 2, 3].map((k) => (
        <line
          key={k}
          x1="48"
          y1={24 + k * 17}
          x2="82"
          y2={30 + k * 17}
          stroke={C.amber}
          strokeWidth="6"
          strokeLinecap="round"
          opacity={st(k)}
        />
      ))}
    </svg>
  );
};

const at = (caps: Cap[], word: string, fallback: number) =>
  caps.find((c) => c.text.includes(word))?.start ?? fallback;

export const TitleCard = ({ caps }: { caps: Cap[] }) => (
  <BG>
    <AbsoluteFill
      style={{ alignItems: 'center', justifyContent: 'center', gap: 28, paddingBottom: 60 }}
    >
      <Up at={0.2}>
        <div style={{ color: C.amber, fontWeight: 700, fontSize: 30, letterSpacing: 4 }}>
          A FORGE APP FOR JIRA · SOFTWARE TEAMS
        </div>
      </Up>
      <Up at={0.5} style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
        <SeamMark size={140} />
        <div style={{ fontSize: 170, fontWeight: 700, letterSpacing: -3 }}>Seams</div>
      </Up>
      <Up at={1.2}>
        <div style={{ fontSize: 52, color: C.sub, textAlign: 'center', maxWidth: 1500 }}>
          Which teams are stuck on each other's work, and who to ask.
        </div>
      </Up>
      <Up at={at(caps, 'Everything', 10)}>
        <div
          style={{
            marginTop: 30,
            fontSize: 34,
            color: C.text,
            padding: '14px 30px',
            border: `2px solid ${C.amber}`,
            borderRadius: 999,
          }}
        >
          Everything after the next card is the app running live in Jira.
        </div>
      </Up>
    </AbsoluteFill>
    <Captions caps={caps} />
  </BG>
);

const Item = ({
  team,
  kind,
  title,
  color,
}: {
  team: string;
  kind: string;
  title: string;
  color: string;
}) => (
  <div
    style={{
      width: 560,
      background: '#FFFFFF',
      color: '#172B4D',
      borderRadius: 20,
      padding: '26px 32px',
      boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
      borderTop: `10px solid ${color}`,
    }}
  >
    <div style={{ fontSize: 26, fontWeight: 700, color: '#44546F', letterSpacing: 1 }}>
      {team.toUpperCase()} · {kind}
    </div>
    <div style={{ marginTop: 12, fontSize: 42, fontWeight: 600, lineHeight: 1.2 }}>{title}</div>
  </div>
);

export const WhyCard = ({ caps }: { caps: Cap[] }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tStory = at(caps, 'One team', 2.5);
  const tNobody = at(caps, 'nobody', 5);
  const tDays = at(caps, 'Eight days', 8.5);
  const tSeams = at(caps, 'Seams makes', 12);
  const day = Math.round(
    interpolate(frame / fps, [tDays, tDays + 1.6], [1, 8], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );
  const dash = -frame * 1.5;
  return (
    <BG>
      <div
        style={{
          position: 'absolute',
          left: 140,
          top: 100,
          color: C.amber,
          fontWeight: 700,
          fontSize: 30,
          letterSpacing: 4,
        }}
      >
        THE PROBLEM
      </div>
      <Up at={tStory - 0.4} style={{ position: 'absolute', left: 140, top: 190 }}>
        <Item team="Payments" kind="Story" title="Refund flow for the iOS app" color={C.blue} />
      </Up>
      <Up at={tStory + 1.2} style={{ position: 'absolute', right: 140, top: 190 }}>
        <Item team="Legal" kind="Task" title="Approve the refund terms" color={C.violet} />
      </Up>
      <Up
        at={tStory + 0.6}
        style={{
          position: 'absolute',
          left: 700,
          top: 250,
          width: 520,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <div style={{ fontSize: 30, color: C.sub }}>is blocked by</div>
        <svg width="520" height="40" role="img" aria-label="is blocked by">
          <line
            x1="20"
            y1="20"
            x2="500"
            y2="20"
            stroke={C.sub}
            strokeWidth="5"
            strokeDasharray="16 12"
            strokeDashoffset={dash}
          />
          <path d="M488 8 L506 20 L488 32" fill="none" stroke={C.sub} strokeWidth="5" />
        </svg>
      </Up>
      <Up
        at={tNobody}
        style={{ position: 'absolute', left: 0, right: 0, top: 470, textAlign: 'center' }}
      >
        <div style={{ fontSize: 58, fontWeight: 700 }}>
          Nobody on either side is watching this link.
        </div>
      </Up>
      <Up
        at={tDays}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 590,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 40,
        }}
      >
        <div
          style={{
            fontSize: 120,
            fontWeight: 700,
            color: C.amber,
            fontVariantNumeric: 'tabular-nums',
            width: 380,
            textAlign: 'right',
          }}
        >
          Day {day}
        </div>
        <div
          style={{
            fontSize: 42,
            background: C.text,
            color: C.ink,
            padding: '18px 30px',
            borderRadius: 24,
            fontWeight: 600,
          }}
        >
          “Any update on this?”
        </div>
      </Up>
      <Up
        at={tSeams}
        style={{ position: 'absolute', left: 0, right: 0, top: 790, textAlign: 'center' }}
      >
        <div style={{ fontSize: 44, color: C.text }}>
          Seams shows every seam between teams, from the{' '}
          <span style={{ color: C.amber, fontWeight: 700 }}>Teamwork Graph</span>.
        </div>
      </Up>
      <Captions caps={caps} />
    </BG>
  );
};

const Stat = ({
  big,
  small,
  color,
  t,
}: {
  big: string;
  small: string;
  color: string;
  t: number;
}) => (
  <Up at={t} style={{ flex: 1 }}>
    <div style={{ borderTop: `4px solid ${color}`, paddingTop: 18 }}>
      <div style={{ fontSize: 52, fontWeight: 700, lineHeight: 1.05, whiteSpace: 'nowrap' }}>
        {big}
      </div>
      <div style={{ marginTop: 10, fontSize: 30, color: C.sub, lineHeight: 1.3 }}>{small}</div>
    </div>
  </Up>
);

const QUERY = [
  ['MATCH ', '(t:AtlassianTeam {ari: $id})'],
  ['  -[:', 'atlassian_team_assigned_jira_work_item', ']->(mine:JiraWorkItem)'],
  ['  <-[:', 'jira_work_item_blocks_jira_work_item', ']-(theirs:JiraWorkItem)'],
  ['  <-[:', 'atlassian_team_assigned_jira_work_item', ']-(t2:AtlassianTeam)'],
  ['RETURN ', 'mine, theirs, t2'],
];

export const CloseCard = ({ caps }: { caps: Cap[] }) => {
  const tQ = at(caps, 'One persisted', 0.5);
  const tB = at(caps, 'runs on Atlassian', 7);
  const tC = at(caps, 'code and every', 10);
  return (
    <BG>
      <div
        style={{
          position: 'absolute',
          left: 140,
          top: 90,
          color: C.amber,
          fontWeight: 700,
          fontSize: 30,
          letterSpacing: 4,
        }}
      >
        ONE QUERY · NO SERVER
      </div>
      <Up at={tQ} style={{ position: 'absolute', left: 140, right: 140, top: 150 }}>
        <div
          style={{
            background: 'rgba(0,0,0,0.35)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 18,
            padding: '26px 34px',
            fontFamily: MONO,
            fontSize: 31,
            lineHeight: 1.5,
          }}
        >
          {QUERY.map((l, i) => (
            <div key={l.join('')}>
              <span style={{ color: C.violet }}>{l[0]}</span>
              <span style={{ color: i === 2 ? C.amber : C.blue }}>{l[1]}</span>
              <span style={{ color: C.text }}>{l[2] ?? ''}</span>
            </div>
          ))}
          <div style={{ marginTop: 10, fontFamily: FONT, fontSize: 24, color: C.sub }}>
            Q_BLOCKED_BY, one of four persisted seam queries · runs as the person using Seams
          </div>
        </div>
      </Up>
      <div
        style={{ position: 'absolute', left: 140, right: 140, top: 560, display: 'flex', gap: 50 }}
      >
        <Stat
          t={tQ + 3}
          big="1 call"
          color={C.blue}
          small="team → work item → blocks → work item → other team"
        />
        <Stat
          t={tB}
          big="Runs on Atlassian"
          color={C.green}
          small="Forge only, no egress, no outside server"
        />
        <Stat t={tC} big="Public" color={C.amber} small="the code and every live proof" />
      </div>
      <Up
        at={tC + 0.4}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 830,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 26,
        }}
      >
        <SeamMark size={70} />
        <div style={{ fontSize: 64, fontWeight: 700 }}>Seams</div>
        <div style={{ fontSize: 34, color: C.sub, marginLeft: 20 }}>
          github.com/duongnq2798/seams
        </div>
      </Up>
      <Captions caps={caps} />
    </BG>
  );
};
