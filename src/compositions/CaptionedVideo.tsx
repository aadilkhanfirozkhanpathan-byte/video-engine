import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { TemplateCaptions } from '../captions/TemplateCaptions';
import { isTemplateId } from '../captions/templates';
import { AudioTrackLayer } from '../components/AudioTrackLayer';
import { JitterAssetLayer } from '../components/JitterAssetLayer';
import { ProgressBar } from '../components/ProgressBar';
import { SafeZoneOverlay } from '../components/SafeZoneOverlay';
import type { CaptionWord, CaptionedVideoProps } from '../types';

interface CaptionPage {
  words: CaptionWord[];
  startMs: number;
  endMs: number;
}

const isRtlText = (text: string): boolean => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);

export const CaptionedVideo: React.FC<CaptionedVideoProps> = ({
  videoFile,
  accentColor,
  textColor,
  direction,
  wordsPerPage = 4,
  bottomOffset = 310,
  fontSize = 54,
  showProgressBar,
  showSafeZone,
  template,
  transition,
  style,
  muteVideo,
  videoVolume,
  audioTracks,
  overlays,
  captions,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  const autoRtl = useMemo(() => {
    if (direction) return direction === 'rtl';
    return captions.some((w) => isRtlText(w.text));
  }, [direction, captions]);

  // Group words into natural caption phrases (split on pauses > 650ms or wordsPerPage)
  const pages = useMemo<CaptionPage[]>(() => {
    if (captions.length === 0) return [];
    const grouped: CaptionPage[] = [];
    let current: CaptionWord[] = [];

    for (let i = 0; i < captions.length; i++) {
      const word = captions[i];
      const prev = current[current.length - 1];
      const pauseGap = prev ? word.startMs - prev.endMs : 0;

      if (current.length > 0 && (current.length >= wordsPerPage || pauseGap >= 450)) {
        grouped.push({
          words: current,
          startMs: current[0].startMs,
          endMs: current[current.length - 1].endMs,
        });
        current = [];
      }
      current.push(word);
    }

    if (current.length > 0) {
      grouped.push({
        words: current,
        startMs: current[0].startMs,
        endMs: current[current.length - 1].endMs,
      });
    }
    return grouped;
  }, [captions, wordsPerPage]);

  const activePage = pages.find((p, idx) => {
    const nextStart = idx < pages.length - 1 ? pages[idx + 1].startMs : Infinity;
    const holdUntil = Math.min(p.endMs + 420, nextStart - 20);
    return currentMs >= p.startMs - 80 && currentMs <= holdUntil;
  });

  const pageStartFrame = activePage
    ? Math.max(0, Math.floor((activePage.startMs / 1000) * fps))
    : 0;

  const pop = spring({
    frame: Math.max(0, frame - pageStartFrame),
    fps,
    config: { damping: 16, stiffness: 210, mass: 0.7 },
  });

  const translateY = interpolate(pop, [0, 1], [18, 0]);
  const scale = interpolate(pop, [0, 1], [0.95, 1]);

  const useStudioTemplate = isTemplateId(template);

  return (
    <AbsoluteFill style={{ backgroundColor: '#000000' }}>
      <OffthreadVideo
        src={staticFile(videoFile)}
        muted={muteVideo}
        volume={videoVolume}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
        }}
      />

      {/* Subtle bottom vignette so captions stay legible over bright floors */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 620,
          background:
            'linear-gradient(to top, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0.28) 55%, rgba(0, 0, 0, 0) 100%)',
          pointerEvents: 'none',
        }}
      />

      {useStudioTemplate ? (
        <TemplateCaptions
          captions={captions}
          template={template}
          transition={transition}
          style={style}
          bottomOffset={bottomOffset}
          autoRtl={autoRtl}
        />
      ) : activePage ? (
        <div
          style={{
            position: 'absolute',
            left: 44,
            right: 44,
            bottom: bottomOffset,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 30,
            pointerEvents: 'none',
          }}
        >
          <div
            dir={autoRtl ? 'rtl' : 'ltr'}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: autoRtl ? '10px 14px' : '8px 10px',
              padding: '18px 28px',
              borderRadius: 28,
              backgroundColor: 'rgba(8, 22, 17, 0.78)',
              border: `2px solid ${accentColor}66`,
              backdropFilter: 'blur(10px)',
              boxShadow: '0 20px 55px rgba(0, 0, 0, 0.5)',
              transform: `translateY(${translateY}px) scale(${scale})`,
              maxWidth: '100%',
            }}
          >
            {activePage.words.map((word, idx) => {
              const isActive = currentMs >= word.startMs - 40 && currentMs <= word.endMs + 60;
              const isPast = currentMs > word.endMs + 60;
              const wordStartFrame = Math.max(0, Math.floor((word.startMs / 1000) * fps));
              const wordPop = isActive
                ? spring({
                    frame: Math.max(0, frame - wordStartFrame),
                    fps,
                    config: { damping: 14, stiffness: 250, mass: 0.5 },
                  })
                : 0;
              const wordScale = isActive ? interpolate(wordPop, [0, 1], [1, 1.1]) : 1;

              return (
                <span
                  key={`${word.text}-${word.startMs}-${idx}`}
                  style={{
                    fontFamily:
                      '"Noto Sans Arabic", "Noto Naskh Arabic", "Noto Sans Devanagari", "DejaVu Sans", "Inter", system-ui, sans-serif',
                    fontSize,
                    fontWeight: 800,
                    lineHeight: autoRtl ? 1.45 : 1.2,
                    textTransform: autoRtl ? 'none' : 'none',
                    color: isActive ? '#0a1612' : isPast ? textColor : 'rgba(255,255,255,0.82)',
                    backgroundColor: isActive ? accentColor : 'transparent',
                    padding: isActive ? '2px 16px' : '2px 6px',
                    borderRadius: 16,
                    transform: `scale(${wordScale})`,
                    display: 'inline-block',
                    textShadow: isActive ? 'none' : '0 4px 14px rgba(0,0,0,0.65)',
                  }}
                >
                  {word.text}
                </span>
              );
            })}
          </div>
        </div>
      ) : null}

      {overlays?.map((overlay, idx) => (
        <JitterAssetLayer
          key={`${overlay.file}-${idx}`}
          asset={overlay}
          defaultPlacement="foreground"
        />
      ))}

      {audioTracks?.map((track, idx) => (
        <AudioTrackLayer key={`track-${track.file}-${idx}`} track={track} />
      ))}

      {showProgressBar ? <ProgressBar color={accentColor} /> : null}
      {showSafeZone ? <SafeZoneOverlay /> : null}
    </AbsoluteFill>
  );
};
