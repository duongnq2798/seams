import { Composition } from 'remotion';
import { Thumb } from './Thumb';
import { FPS } from './theme';
import { SeamsDemo, totalFrames } from './Video';

export const RemotionRoot = () => (
  <>
    <Composition
      id="SeamsDemo"
      component={SeamsDemo}
      durationInFrames={totalFrames()}
      fps={FPS}
      width={1920}
      height={1080}
    />
    <Composition
      id="Thumb"
      component={Thumb}
      durationInFrames={60}
      fps={FPS}
      width={1500}
      height={1000}
    />
  </>
);
