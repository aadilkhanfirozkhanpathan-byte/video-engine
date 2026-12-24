import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface HookBannerProps {
  text: string;
  accentColor: string;
  brandHandle?: string;
}

export const HookBanner: React.FC<HookBannerProps> = ({
  text,
  accentColor,
  brandHandle,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 180 },
  });
  const translateY = interpolate(enter, [0, 1], [-40, 0]);
  const opacity = interpolate(enter, [0, 1], [0, 1]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 170,
        left: 64,
        right: 64,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        transform: `translateY(${translateY}px)`,
        opacity,
        zIndex: 25,
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 12,
          padding: '12px 24px',
          borderRadius: 999,
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          border: `2px solid ${accentColor}`,
          backdropFilter: 'blur(8px)',
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            backgroundColor: accentColor,
            boxShadow: `0 0 12px ${accentColor}`,
          }}
        />
        <span
          style={{
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: 28,
            fontWeight: 800,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: '#ffffff',
          }}
        >
          {text}
        </span>
      </div>

      {brandHandle ? (
        <span
          style={{
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: 28,
            fontWeight: 700,
            color: 'rgba(255,255,255,0.75)',
          }}
        >
          {brandHandle}
        </span>
      ) : null}
    </div>
  );
};
