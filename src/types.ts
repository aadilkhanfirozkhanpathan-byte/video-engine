import { z } from 'zod';

export const captionWordSchema = z.object({
  text: z.string(),
  startMs: z.number().min(0),
  endMs: z.number().min(0),
});

export const jitterAssetSchema = z.object({
  file: z.string().min(1),
  type: z.enum(['video', 'image', 'lottie']).optional(),
  fit: z.enum(['cover', 'contain']).optional(),
  placement: z.enum(['background', 'foreground']).optional(),
  opacity: z.number().min(0).max(1).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  scale: z.number().positive().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  startSec: z.number().min(0).optional(),
  durationSec: z.number().positive().optional(),
  playbackRate: z.number().positive().optional(),
  loop: z.boolean().optional(),
  muted: z.boolean().optional(),
  transparent: z.boolean().optional(),
  blendMode: z
    .enum(['normal', 'screen', 'lighten', 'multiply', 'overlay', 'plus-lighter'])
    .optional(),
});

export type JitterAsset = z.infer<typeof jitterAssetSchema>;

export const audioTrackSchema = z.object({
  file: z.string().min(1),
  startSec: z.number().min(0).optional(),
  durationSec: z.number().positive().optional(),
  trimBeforeSec: z.number().min(0).optional(),
  volume: z.number().min(0).max(2).optional(),
  playbackRate: z.number().positive().optional(),
  loop: z.boolean().optional(),
  fadeInSec: z.number().min(0).optional(),
  fadeOutSec: z.number().min(0).optional(),
});

export type AudioTrack = z.infer<typeof audioTrackSchema>;

export const sceneSchema = z.object({
  id: z.string(),
  badge: z.string().optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  durationSec: z.number().positive(),
  accentColor: z.string().optional(),
  backgroundStart: z.string().optional(),
  backgroundEnd: z.string().optional(),
  media: jitterAssetSchema.optional(),
  sfx: z.array(audioTrackSchema).optional(),
});

export const shortVideoSchema = z.object({
  hook: z.string().optional(),
  brandHandle: z.string().optional(),
  accentColor: z.string(),
  backgroundColor: z.string(),
  textColor: z.string(),
  audioFile: z.string().optional(),
  audioTracks: z.array(audioTrackSchema).optional(),
  showProgressBar: z.boolean(),
  showSafeZone: z.boolean(),
  scenes: z.array(sceneSchema).min(1),
  overlays: z.array(jitterAssetSchema).optional(),
  captions: z.array(captionWordSchema),
});

export type CaptionWord = z.infer<typeof captionWordSchema>;
export type SceneConfig = z.infer<typeof sceneSchema>;
export type ShortVideoProps = z.infer<typeof shortVideoSchema>;

export const transitionSchema = z.object({
  kind: z.enum(['none', 'fade', 'pop', 'zoom', 'scale', 'slide-left', 'slide-up']).optional(),
  scope: z.enum(['line', 'word']).optional(),
  dir: z.enum(['in', 'out']).optional(),
});

export const captionStyleSchema = z.object({
  font: z.string().optional(),
  fontSizePct: z.number().min(1).max(15).optional(),
  color: z.string().optional(),
  accent: z.string().optional(),
  outline: z.number().min(0).max(12).optional(),
  posYPct: z.number().min(5).max(95).optional(),
  uppercase: z.boolean().optional(),
  oneWord: z.boolean().optional(),
  maxCharsPerLine: z.number().int().min(4).max(60).optional(),
});

export const captionedVideoSchema = z.object({
  videoFile: z.string(),
  durationSec: z.number().positive(),
  accentColor: z.string(),
  textColor: z.string(),
  direction: z.enum(['ltr', 'rtl']).optional(),
  wordsPerPage: z.number().int().min(1).max(10).optional(),
  bottomOffset: z.number().min(40).max(900).optional(),
  fontSize: z.number().min(28).max(88).optional(),
  showProgressBar: z.boolean(),
  showSafeZone: z.boolean(),
  template: z.string().optional(),
  transition: transitionSchema.optional(),
  style: captionStyleSchema.optional(),
  muteVideo: z.boolean().optional(),
  videoVolume: z.number().min(0).max(2).optional(),
  audioTracks: z.array(audioTrackSchema).optional(),
  overlays: z.array(jitterAssetSchema).optional(),
  captions: z.array(captionWordSchema),
});

export type CaptionedVideoProps = z.infer<typeof captionedVideoSchema>;

export const SHORT_WIDTH = 1080;
export const SHORT_HEIGHT = 1920;
export const SHORT_FPS = 30;

export const getTotalDurationInFrames = (
  props: Pick<ShortVideoProps, 'scenes'>,
  fps: number = SHORT_FPS,
): number => {
  const totalSec = props.scenes.reduce((sum, s) => sum + s.durationSec, 0);
  return Math.max(fps, Math.round(totalSec * fps));
};
