import React, { useMemo } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CaptionWord } from '../types';

interface AnimatedCaptionsProps {
  captions: CaptionWord[];
  accentColor: string;
  textColor: string;
  wordsPerPage?: number;
}

interface CaptionPage {
  words: CaptionWord[];
  startMs: number;
  endMs: number;
}

export const AnimatedCaptions: React.FC<AnimatedCaptionsProps> = ({
  captions,
  accentColor,
  textColor,
  wordsPerPage = 4,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  const pages = useMemo<CaptionPage[]>(() => {
    if (captions.length === 0) return [];
    const grouped: CaptionPage[] = [];
    for (let i = 0; i < captions.length; i += wordsPerPage) {
      const slice = captions.slice(i, i + wordsPerPage);
      grouped.push({
        words: slice,
        startMs: slice[0].startMs,
        endMs: slice[slice.length - 1].endMs,
      });
    }
    return grouped;
  }, [captions, wordsPerPage]);

  const activePage = pages.find(
    (p, idx) =>
      currentMs >= p.startMs &&
      (currentMs <= p.endMs + 250 ||
        (idx < pages.length - 1 && currentMs < pages[idx + 1].startMs && currentMs - p.endMs < 500)),
  );

  if (!activePage) return null;

  const pageStartFrame = Math.floor((activePage.startMs / 1000) * fps);
  const pop = spring({
    frame: Math.max(0, frame - pageStartFrame),
    fps,
    config: { damping: 14, stiffness: 220, mass: 0.7 },
  });

  const translateY = interpolate(pop, [0, 1], [24, 0]);
  const scale = interpolate(pop, [0, 1], [0.92, 1]);

  return (
    <div
      style={{
        position: 'absolute',
        left: 72,
        right: 72,
        bottom: 430,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 30,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '12px 18px',
          padding: '22px 32px',
          borderRadius: 28,
          backgroundColor: 'rgba(10, 12, 20, 0.72)',
          border: '2px solid rgba(255, 255, 255, 0.14)',
          backdropFilter: 'blur(10px)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          transform: `translateY(${translateY}px) scale(${scale})`,
          maxWidth: '100%',
        }}
      >
        {activePage.words.map((word, idx) => {
          const isActive = currentMs >= word.startMs && currentMs <= word.endMs;
          const isPast = currentMs > word.endMs;
          const wordStartFrame = Math.floor((word.startMs / 1000) * fps);
          const wordPop = isActive
            ? spring({
                frame: Math.max(0, frame - wordStartFrame),
                fps,
                config: { damping: 12, stiffness: 260, mass: 0.5 },
              })
            : 0;
          const wordScale = isActive ? interpolate(wordPop, [0, 1], [1, 1.12]) : 1;

          return (
            <span
              key={`${word.text}-${word.startMs}-${idx}`}
              style={{
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontSize: 56,
                fontWeight: 900,
                lineHeight: 1.15,
                letterSpacing: '-0.02em',
                textTransform: 'uppercase',
                color: isActive ? '#090b10' : isPast ? textColor : 'rgba(255,255,255,0.68)',
                backgroundColor: isActive ? accentColor : 'transparent',
                padding: isActive ? '4px 16px' : '4px 4px',
                borderRadius: 16,
                transform: `scale(${wordScale})`,
                display: 'inline-block',
                textShadow: isActive ? 'none' : '0 4px 16px rgba(0,0,0,0.6)',
              }}
            >
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
};
