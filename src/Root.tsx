import React from 'react';
import { Composition } from 'remotion';
import { CaptionedVideo } from './compositions/CaptionedVideo';
import { ShortVideo } from './compositions/ShortVideo';
import { sampleShortProps } from './sample-data';
import {
  SHORT_FPS,
  SHORT_HEIGHT,
  SHORT_WIDTH,
  captionedVideoSchema,
  getTotalDurationInFrames,
  shortVideoSchema,
} from './types';

export const RemotionRoot: React.FC = () => {
  return (
    <>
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
      <Composition
        id="CaptionedVideo"
        component={CaptionedVideo}
        width={SHORT_WIDTH}
        height={SHORT_HEIGHT}
        fps={SHORT_FPS}
        durationInFrames={Math.round(10 * SHORT_FPS)}
        schema={captionedVideoSchema}
        defaultProps={{
          videoFile: 'aadyyy.mp4.mp4',
          durationSec: 28.74,
          accentColor: '#f5c542',
          textColor: '#ffffff',
          wordsPerPage: 4,
          bottomOffset: 310,
          fontSize: 54,
          showProgressBar: true,
          showSafeZone: false,
          captions: [],
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(SHORT_FPS, Math.round(props.durationSec * SHORT_FPS)),
          fps: SHORT_FPS,
          width: SHORT_WIDTH,
          height: SHORT_HEIGHT,
        })}
      />
    </>
  );
};
