import { AbsoluteFill } from 'remotion';
import { SeamMark } from './Cards';
import { C, FONT } from './theme';

// Devpost thumbnail, 3:2. Shown small in the gallery, so few words and large type.
export const Thumb = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(1200px 900px at 25% 30%, ${C.ink2}, ${C.ink})`,
      fontFamily: FONT,
      color: C.text,
      padding: '84px 96px',
    }}
  >
    <div style={{ color: C.amber, fontWeight: 700, fontSize: 30, letterSpacing: 4 }}>
      A FORGE APP FOR JIRA · SOFTWARE TEAMS
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 34, marginTop: 34 }}>
      <SeamMark size={120} />
      <div style={{ fontSize: 150, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>Seams</div>
    </div>
    <div style={{ fontSize: 54, color: C.sub, marginTop: 34, maxWidth: 1250, lineHeight: 1.2 }}>
      Which teams are stuck on each other's work, and who to ask.
    </div>
    <div style={{ position: 'absolute', left: 96, bottom: 70, fontSize: 30, color: C.sub }}>
      Seam map · Ask in one click · Rovo agent · Teamwork Graph · Runs on Atlassian
    </div>
  </AbsoluteFill>
);
