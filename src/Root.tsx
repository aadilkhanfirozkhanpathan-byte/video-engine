import React from 'react';
import { Composition } from 'remotion';
import { ShortVideo } from './compositions/ShortVideo';
import { sampleShortProps } from './sample-data';
import {
  SHORT_FPS,
  SHORT_HEIGHT,
  SHORT_WIDTH,
  getTotalDurationInFrames,
  shortVideoSchema,
} from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ShortVideo"
      component={ShortVideo}
      width={SHORT_WIDTH}
      height={SHORT_HEIGHT}
      fps={SHORT_FPS}
      durationInFrames={getTotalDurationInFrames(sampleShortProps, SHORT_FPS)}
      schema={shortVideoSchema}
      defaultProps={sampleShortProps}
      calculateMetadata={({ props }) => ({
        durationInFrames: getTotalDurationInFrames(props, SHORT_FPS),
        fps: SHORT_FPS,
        width: SHORT_WIDTH,
        height: SHORT_HEIGHT,
      })}
    />
  );
};
