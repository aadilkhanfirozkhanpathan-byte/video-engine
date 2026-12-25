import { Lottie, type LottieAnimationData } from '@remotion/lottie';
import React, { useEffect, useState } from 'react';
import {
  Img,
  OffthreadVideo,
  Sequence,
  Video,
  cancelRender,
  continueRender,
  delayRender,
  staticFile,
  useVideoConfig,
} from 'remotion';
import type { JitterAsset } from '../types';

type AssetKind = 'video' | 'image' | 'lottie';

const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);

const getExtension = (file: string): string => {
  const clean = file.split('?')[0].split('#')[0].toLowerCase();
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot) : '';
};

const resolveAssetKind = (asset: JitterAsset): AssetKind => {
  if (asset.type) return asset.type;
  const ext = getExtension(asset.file);
  if (ext === '.json') return 'lottie';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (IMAGE_EXTS.has(ext)) return 'image';
  throw new Error(
    `Unsupported Jitter asset extension "${ext || '(none)'}" for "${asset.file}". Set "type" explicitly to "video", "image", or "lottie".`,
  );
};

interface LottieAssetProps {
  src: string;
  fit: 'cover' | 'contain';
  loop: boolean;
  playbackRate: number;
  style: React.CSSProperties;
}

const LottieAsset: React.FC<LottieAssetProps> = ({
  src,
  fit,
  loop,
  playbackRate,
  style,
}) => {
  const [animationData, setAnimationData] = useState<LottieAnimationData | null>(null);
  const [handle] = useState(() => delayRender(`Loading Lottie asset ${src}`));

  useEffect(() => {
    let cancelled = false;
    fetch(src)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch Lottie asset ${src}: HTTP ${res.status}`);
        }
        return res.json() as Promise<LottieAnimationData>;
      })
      .then((data) => {
        if (cancelled) return;
        setAnimationData(data);
        continueRender(handle);
      })
      .catch((err) => {
        if (cancelled) return;
        cancelRender(err);
      });

    return () => {
      cancelled = true;
    };
  }, [handle, src]);

  if (!animationData) return null;

  return (
    <Lottie
      animationData={animationData}
      loop={loop}
      playbackRate={playbackRate}
      preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
      style={style}
    />
  );
};

interface JitterAssetLayerProps {
  asset: JitterAsset;
  defaultPlacement?: 'background' | 'foreground';
  zIndex?: number;
}

export const JitterAssetLayer: React.FC<JitterAssetLayerProps> = ({
  asset,
  defaultPlacement = 'foreground',
  zIndex,
}) => {
  const { fps } = useVideoConfig();

  const kind = resolveAssetKind(asset);
  const placement = asset.placement ?? defaultPlacement;
  const fit = asset.fit ?? (placement === 'background' ? 'cover' : 'contain');
  const opacity = asset.opacity ?? 1;
  const x = asset.x ?? 0;
  const y = asset.y ?? 0;
  const scale = asset.scale ?? 1;
  const playbackRate = asset.playbackRate ?? 1;
  const muted = asset.muted ?? true;
  const loop = asset.loop ?? kind === 'lottie';
  const ext = getExtension(asset.file);
  const transparent = asset.transparent ?? (ext === '.webm' && placement === 'foreground');

  const resolvedZIndex = zIndex ?? (placement === 'background' ? 1 : 25);
  const src = staticFile(asset.file);

  const hasExplicitSize = asset.width !== undefined || asset.height !== undefined;
  const wrapperWidth = asset.width ?? (hasExplicitSize ? 'auto' : '100%');
  const wrapperHeight = asset.height ?? (hasExplicitSize ? 'auto' : '100%');

  const mediaStyle: React.CSSProperties = {
    width: asset.width !== undefined || !hasExplicitSize ? '100%' : 'auto',
    height: asset.height !== undefined || !hasExplicitSize ? '100%' : 'auto',
    objectFit: fit,
  };

  let mediaNode: React.ReactNode;
  if (kind === 'lottie') {
    mediaNode = (
      <LottieAsset
        src={src}
        fit={fit}
        loop={loop}
        playbackRate={playbackRate}
        style={mediaStyle}
      />
    );
  } else if (kind === 'video') {
    if (loop) {
      mediaNode = (
        <Video
          src={src}
          loop
          muted={muted}
          playbackRate={playbackRate}
          style={mediaStyle}
        />
      );
    } else {
      mediaNode = (
        <OffthreadVideo
          src={src}
          muted={muted}
          playbackRate={playbackRate}
          transparent={transparent}
          style={mediaStyle}
        />
      );
    }
  } else {
    mediaNode = <Img src={src} style={mediaStyle} />;
  }

  const content = (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: resolvedZIndex,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        pointerEvents: 'none',
        opacity,
        mixBlendMode: asset.blendMode,
      }}
    >
      <div
        style={{
          width: wrapperWidth,
          height: wrapperHeight,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `translate(${x}px, ${y}px) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {mediaNode}
      </div>
    </div>
  );

  if (asset.startSec !== undefined || asset.durationSec !== undefined) {
    const from = Math.max(0, Math.round((asset.startSec ?? 0) * fps));
    const durationInFrames =
      asset.durationSec !== undefined
        ? Math.max(1, Math.round(asset.durationSec * fps))
        : undefined;

    return (
      <Sequence from={from} durationInFrames={durationInFrames} layout="none">
        {content}
      </Sequence>
    );
  }

  return content;
};
