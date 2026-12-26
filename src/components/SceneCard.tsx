import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { SceneConfig } from '../types';
import { JitterAssetLayer } from './JitterAssetLayer';

interface SceneCardProps {
  scene: SceneConfig;
  defaultAccent: string;
  defaultBg: string;
  textColor: string;
  sceneIndex: number;
  totalScenes: number;
}

export const SceneCard: React.FC<SceneCardProps> = ({
  scene,
  defaultAccent,
  defaultBg,
  textColor,
  sceneIndex,
  totalScenes,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const accent = scene.accentColor ?? defaultAccent;
  const bgStart = scene.backgroundStart ?? defaultBg;
  const bgEnd = scene.backgroundEnd ?? '#10182b';
  const hasBgMedia = scene.media !== undefined && scene.media.placement !== 'foreground';
  const hasTextOverlay = Boolean(scene.title || scene.subtitle || scene.badge);

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 130, mass: 0.9 },
  });

  const exitProgress = interpolate(
    frame,
    [Math.max(0, durationInFrames - 10), Math.max(1, durationInFrames)],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 36]);
  const orbScale = interpolate(
    Math.sin(frame / 18),
    [-1, 1],
    [0.94, 1.08],
  );

  const titleY = interpolate(enter, [0, 1], [60, 0]) - exitProgress * 28;
  const titleOpacity = interpolate(enter, [0, 1], [0, 1]) * (1 - exitProgress * 0.85);
  const subY = interpolate(
    spring({
      frame: Math.max(0, frame - 6),
      fps,
      config: { damping: 16, stiffness: 140 },
    }),
    [0, 1],
    [40, 0],
  );
  const subOpacity = interpolate(frame, [5, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  }) * (1 - exitProgress * 0.85);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `radial-gradient(circle at 20% 22%, ${bgEnd} 0%, ${bgStart} 72%)`,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '280px 84px 660px 84px',
      }}
    >
      {hasBgMedia && scene.media ? (
        <>
          <JitterAssetLayer asset={scene.media} defaultPlacement="background" zIndex={1} />
          {hasTextOverlay ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(6, 9, 16, 0.42)',
                zIndex: 2,
                pointerEvents: 'none',
              }}
            />
          ) : null}
        </>
      ) : null}

      {/* Ambient animated glow orbs */}
      <div
        style={{
          position: 'absolute',
          top: -120 + drift,
          right: -120,
          width: 640,
          height: 640,
          borderRadius: '50%',
          background: accent,
          opacity: hasBgMedia ? 0.1 : 0.2,
          filter: 'blur(120px)',
          transform: `scale(${orbScale})`,
          zIndex: 3,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 220 - drift * 0.6,
          left: -180,
          width: 560,
          height: 560,
          borderRadius: '50%',
          background: '#38bdf8',
          opacity: hasBgMedia ? 0.07 : 0.14,
          filter: 'blur(130px)',
          zIndex: 3,
        }}
      />

      {/* Subtle grid texture */}
      {!hasBgMedia ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
            backgroundSize: '84px 84px',
            opacity: 0.8,
            zIndex: 3,
          }}
        />
      ) : null}

      {scene.media?.placement === 'foreground' ? (
        <JitterAssetLayer asset={scene.media} defaultPlacement="foreground" zIndex={20} />
      ) : null}

      {hasTextOverlay ? (
        <div style={{ position: 'relative', zIndex: 10 }}>
          {/* Scene counter + badge */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              marginBottom: 42,
              opacity: titleOpacity,
              transform: `translateY(${titleY * 0.5}px)`,
            }}
          >
            <span
              style={{
                fontFamily: 'Inter, system-ui, sans-serif',
                fontSize: 30,
                fontWeight: 900,
                color: '#090b10',
                backgroundColor: accent,
                padding: '10px 22px',
                borderRadius: 16,
                letterSpacing: '0.04em',
              }}
            >
              {String(sceneIndex + 1).padStart(2, '0')} / {String(totalScenes).padStart(2, '0')}
            </span>
            {scene.badge ? (
              <span
                style={{
                  fontFamily: 'Inter, system-ui, sans-serif',
                  fontSize: 30,
                  fontWeight: 700,
                  color: 'rgba(255,255,255,0.86)',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                {scene.badge}
              </span>
            ) : null}
          </div>

          {/* Main headline */}
          {scene.title ? (
            <h1
              style={{
                margin: 0,
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontSize: 96,
                fontWeight: 900,
                lineHeight: 1.04,
                letterSpacing: '-0.03em',
                color: textColor,
                textShadow: '0 12px 40px rgba(0,0,0,0.4)',
                transform: `translateY(${titleY}px)`,
                opacity: titleOpacity,
              }}
            >
              {scene.title}
            </h1>
          ) : null}

          {/* Accent divider bar */}
          <div
            style={{
              width: interpolate(enter, [0, 1], [0, 160]),
              height: 12,
              borderRadius: 999,
              backgroundColor: accent,
              marginTop: 42,
              marginBottom: 42,
              boxShadow: `0 0 24px ${accent}`,
              opacity: titleOpacity,
            }}
          />

          {/* Subtitle */}
          {scene.subtitle ? (
            <p
              style={{
                margin: 0,
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontSize: 44,
                fontWeight: 600,
                lineHeight: 1.35,
                color: 'rgba(255,255,255,0.82)',
                maxWidth: 880,
                transform: `translateY(${subY}px)`,
                opacity: subOpacity,
              }}
            >
              {scene.subtitle}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
