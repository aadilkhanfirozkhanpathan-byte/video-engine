import { z } from 'zod';

export const captionWordSchema = z.object({
  text: z.string(),
  startMs: z.number().min(0),
  endMs: z.number().min(0),
});

export const sceneSchema = z.object({
  id: z.string(),
  badge: z.string().optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  durationSec: z.number().positive(),
  accentColor: z.string().optional(),
  backgroundStart: z.string().optional(),
  backgroundEnd: z.string().optional(),
});

export const shortVideoSchema = z.object({
  hook: z.string().optional(),
  brandHandle: z.string().optional(),
  accentColor: z.string(),
  backgroundColor: z.string(),
  textColor: z.string(),
  audioFile: z.string().optional(),
  showProgressBar: z.boolean(),
  showSafeZone: z.boolean(),
  scenes: z.array(sceneSchema).min(1),
  captions: z.array(captionWordSchema),
});

export type CaptionWord = z.infer<typeof captionWordSchema>;
export type SceneConfig = z.infer<typeof sceneSchema>;
export type ShortVideoProps = z.infer<typeof shortVideoSchema>;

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
