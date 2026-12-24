import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

interface ProgressBarProps {
  color: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ color }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames - 1)));

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        width: '100%',
        height: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        zIndex: 40,
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${progress * 100}%`,
          background: `linear-gradient(90deg, ${color}, #ffffff)`,
          boxShadow: `0 0 18px ${color}`,
        }}
      />
    </div>
  );
};
