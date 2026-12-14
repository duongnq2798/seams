import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import {
  AbsoluteFill,
  Audio,
  getInputProps,
  interpolate,
  Sequence,
  staticFile,
  useVideoConfig,
} from 'remotion';
import type { Cap } from './Captions';
import { CloseCard, TitleCard, WhyCard } from './Cards';
import data from './data.json';
import { Chip, LiveScene, type Speed } from './Live';
import { RovoScene } from './Rovo';
import { FADE, FPS } from './theme';

type Scene = {
  id: string;
  kind: string;
  seconds: number;
  vo: number;
  label: string;
  speeds: Speed[];
  captions: Cap[];
};
// Stills for the Devpost gallery are rendered with --props='{"nocaps":true}'.
const NOCAPS = Boolean((getInputProps() as { nocaps?: boolean }).nocaps);
const scenes = (data.scenes as Scene[]).map((s) => (NOCAPS ? { ...s, captions: [] } : s));
const frames = (s: Scene) => Math.round(s.seconds * FPS);
export const totalFrames = () =>
  scenes.reduce((a, s) => a + frames(s), 0) - FADE * (scenes.length - 1);

const Body = ({ s }: { s: Scene }) => {
  if (s.id === 's01-title') return <TitleCard caps={s.captions} />;
  if (s.id === 's02-why') return <WhyCard caps={s.captions} />;
  if (s.id === 's08-close') return <CloseCard caps={s.captions} />;
  if (s.id === 's06-rovo') return <RovoScene caps={s.captions} speeds={s.speeds} />;
  return (
    <LiveScene id={s.id} label={s.label} caps={s.captions} speeds={s.speeds}>
      {s.id === 's03-demo' ? (
        <div style={{ position: 'absolute', top: 30, right: 34 }}>
          <Chip>Demo loaded before recording · it takes under a minute</Chip>
        </div>
      ) : null}
    </LiveScene>
  );
};

const Music = () => {
  const { durationInFrames } = useVideoConfig();
  return (
    <Audio
      src={staticFile('music.mp3')}
      volume={(f) =>
        0.13 *
        interpolate(f, [0, 2 * FPS, durationInFrames - 4 * FPS, durationInFrames], [0, 1, 1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      }
    />
  );
};

export const SeamsDemo = () => (
  <AbsoluteFill style={{ background: '#0B1220' }}>
    <TransitionSeries>
      {scenes.flatMap((s, i) => {
        const seq = (
          <TransitionSeries.Sequence key={s.id} name={s.id} durationInFrames={frames(s)}>
            <Body s={s} />
            <Sequence from={Math.round(data.lead * FPS)} layout="none" name={`vo ${s.id}`}>
              <Audio src={staticFile(`vo/${s.id}.mp3`)} />
            </Sequence>
          </TransitionSeries.Sequence>
        );
        return i === 0
          ? [seq]
          : [
              <TransitionSeries.Transition
                key={`t-${s.id}`}
                presentation={fade()}
                timing={linearTiming({ durationInFrames: FADE })}
              />,
              seq,
            ];
      })}
    </TransitionSeries>
    <Music />
  </AbsoluteFill>
);
