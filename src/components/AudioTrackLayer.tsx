import React from 'react';
import { Audio, Sequence, interpolate, staticFile, useVideoConfig } from 'remotion';
import type { AudioTrack } from '../types';

interface AudioTrackLayerProps {
  track: AudioTrack;
}

export const AudioTrackLayer: React.FC<AudioTrackLayerProps> = ({ track }) => {
  const { fps, durationInFrames: parentDuration } = useVideoConfig();

  const from = Math.max(0, Math.round((track.startSec ?? 0) * fps));
  const durationInFrames =
    track.durationSec !== undefined
      ? Math.max(1, Math.round(track.durationSec * fps))
      : undefined;
  const trimBefore =
    track.trimBeforeSec !== undefined
      ? Math.max(0, Math.round(track.trimBeforeSec * fps))
      : undefined;

  const baseVolume = track.volume ?? 1;
  const fadeInFrames = Math.max(0, Math.round((track.fadeInSec ?? 0) * fps));
  const fadeOutFrames = Math.max(0, Math.round((track.fadeOutSec ?? 0) * fps));
  const effectiveDuration = durationInFrames ?? Math.max(1, parentDuration - from);

  const volumeProp =
    fadeInFrames > 0 || fadeOutFrames > 0
      ? (frame: number) => {
          let gain = baseVolume;
          if (fadeInFrames > 0) {
            gain *= interpolate(frame, [0, fadeInFrames], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
          }
          if (fadeOutFrames > 0) {
            const fadeStart = Math.max(0, effectiveDuration - fadeOutFrames);
            gain *= interpolate(frame, [fadeStart, effectiveDuration], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
          }
          return gain;
        }
      : baseVolume;

  return (
    <Sequence from={from} durationInFrames={durationInFrames} layout="none">
      <Audio
        src={staticFile(track.file)}
        trimBefore={trimBefore}
        volume={volumeProp}
        playbackRate={track.playbackRate ?? 1}
        loop={track.loop ?? false}
      />
    </Sequence>
  );
};
