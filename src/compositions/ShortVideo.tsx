import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from 'remotion';
import { AnimatedCaptions } from '../components/AnimatedCaptions';
import { AudioTrackLayer } from '../components/AudioTrackLayer';
import { HookBanner } from '../components/HookBanner';
import { JitterAssetLayer } from '../components/JitterAssetLayer';
import { ProgressBar } from '../components/ProgressBar';
import { SafeZoneOverlay } from '../components/SafeZoneOverlay';
import { SceneCard } from '../components/SceneCard';
import type { ShortVideoProps } from '../types';

export const ShortVideo: React.FC<ShortVideoProps> = ({
  hook,
  brandHandle,
  accentColor,
  backgroundColor,
  textColor,
  audioFile,
  audioTracks,
  showProgressBar,
  showSafeZone,
  scenes,
  overlays,
  captions,
}) => {
  const { fps } = useVideoConfig();

  let cursorFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor }}>
      {scenes.map((scene, index) => {
        const durationInFrames = Math.max(1, Math.round(scene.durationSec * fps));
        const from = cursorFrame;
        cursorFrame += durationInFrames;

        return (
          <Sequence
            key={scene.id}
            from={from}
            durationInFrames={durationInFrames}
            name={`Scene-${index + 1}-${scene.id}`}
          >
            <SceneCard
              scene={scene}
              defaultAccent={accentColor}
              defaultBg={backgroundColor}
              textColor={textColor}
              sceneIndex={index}
              totalScenes={scenes.length}
            />
            {scene.sfx?.map((track, sfxIdx) => (
              <AudioTrackLayer key={`${scene.id}-sfx-${track.file}-${sfxIdx}`} track={track} />
            ))}
          </Sequence>
        );
      })}

      {overlays?.map((overlay, idx) => (
        <JitterAssetLayer
          key={`${overlay.file}-${idx}`}
          asset={overlay}
          defaultPlacement="foreground"
        />
      ))}

      {hook ? (
        <HookBanner
          text={hook}
          accentColor={accentColor}
          brandHandle={brandHandle}
        />
      ) : null}

      {captions.length > 0 ? (
        <AnimatedCaptions
          captions={captions}
          accentColor={accentColor}
          textColor={textColor}
        />
      ) : null}

      {showProgressBar ? <ProgressBar color={accentColor} /> : null}
      {showSafeZone ? <SafeZoneOverlay /> : null}

      {audioFile ? <Audio src={staticFile(audioFile)} /> : null}
      {audioTracks?.map((track, idx) => (
        <AudioTrackLayer key={`track-${track.file}-${idx}`} track={track} />
      ))}
    </AbsoluteFill>
  );
};
