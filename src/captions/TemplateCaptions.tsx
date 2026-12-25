import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { CaptionWord } from '../types';
import { fontFamily } from './fonts';
import {
  TPL,
  emphasisIndex,
  isSplash,
  lineCss,
  resolveTemplateStyle,
  transStyle,
  wordCss,
  type ResolvedTemplateStyle,
  type TemplateDescriptor,
  type TemplateId,
  type TemplateStyle,
  type TransitionConfig,
} from './templates';

interface WordSec {
  text: string;
  start: number;
  end: number;
}

const DEFAULT_TRANSITION: TransitionConfig = {
  kind: 'fade',
  scope: 'line',
  dir: 'out',
};

function groupLines(words: WordSec[], maxChars: number, oneWord: boolean): WordSec[][] {
  if (words.length === 0) return [];
  if (oneWord) return words.map((w) => [w]);
  const out: WordSec[][] = [];
  let cur: WordSec[] = [];
  words.forEach((w, i) => {
    cur.push(w);
    const txt = cur.map((x) => x.text).join(' ');
    const gap = i + 1 < words.length ? words[i + 1].start - w.end : 99;
    if (
      /[.,?!…]$/.test((w.text || '').trim()) ||
      txt.length >= maxChars ||
      w.end - cur[0].start >= 2.6 ||
      gap >= 0.5
    ) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

interface WordProps {
  w: WordSec;
  i: number;
  activeIdx: number;
  emphIdx: number;
  splash: boolean;
  lineStart: number;
  def: TemplateDescriptor;
  st: ResolvedTemplateStyle;
  ff: string;
  ffAct: string;
  lineIndex: number;
  oneWord: boolean;
  trans: TransitionConfig;
  fps: number;
}

const Word: React.FC<WordProps> = ({
  w,
  i,
  activeIdx,
  emphIdx,
  splash,
  lineStart,
  def,
  st,
  ff,
  ffAct,
  lineIndex,
  oneWord,
  trans,
  fps,
}) => {
  const frame = useCurrentFrame();

  const active = i === activeIdx;
  const passed = i < activeIdx;
  const on = splash ? i === emphIdx : active;
  const css = wordCss(def, st, { active: on, passed, line: lineIndex, ff, ffAct });

  const perWord = (trans.scope === 'word' && trans.kind !== 'none') || !!def.enter;
  const stagger = oneWord || !perWord ? 0 : i * 2.2;
  const t = spring({
    frame: frame - stagger,
    fps,
    config: { damping: 200, stiffness: 190, mass: 0.55 },
  });

  let anim: React.CSSProperties = {};
  if (trans.scope === 'word' && trans.kind !== 'none') {
    anim = transStyle(trans.kind, trans.dir, t);
  } else if (def.enter === 'pop') {
    anim = {
      opacity: t,
      transform: `translateY(${(1 - t) * 0.16}em) scale(${0.88 + 0.12 * t})`,
    };
  } else if (def.enter === 'drop') {
    anim = {
      opacity: t,
      transform: `translateY(${(t - 1) * 0.34}em)`,
    };
  }

  const a = def.act || {};
  const hit = spring({
    frame: frame - Math.round((w.start - lineStart) * fps),
    fps,
    config: { damping: 200, stiffness: 260, mass: 0.5 },
  });

  if (splash && on) {
    const lit = active || passed ? 1 : 0.62;
    anim.opacity = (Number(anim.opacity ?? 1)) * lit;
    if (active) {
      anim.transform = `${anim.transform || ''} scale(${(1 + 0.05 * hit).toFixed(3)})`.trim();
    }
  } else if (!splash && active && a.scale) {
    const sc = 1 + (a.scale - 1) * (0.85 + 0.15 * hit);
    anim.transform = `${anim.transform || ''} scale(${sc.toFixed(3)})`.trim();
    anim.transformOrigin = i === 0 ? 'left center' : 'center center';
  }

  if (def.pulse) {
    const p = 0.7 + 0.3 * Math.abs(Math.sin((frame / fps) * 2.4));
    css.textShadow = [css.textShadow, `0 0 ${(0.18 * p).toFixed(3)}em ${st.accent}`]
      .filter(Boolean)
      .join(', ');
  }

  const finalOpacity = Number(anim.opacity ?? 1) * Number(css.opacity ?? 1);
  return <span style={{ ...css, ...anim, opacity: finalOpacity }}>{w.text}</span>;
};

interface LineProps {
  line: WordSec[];
  lineIndex: number;
  def: TemplateDescriptor;
  st: ResolvedTemplateStyle;
  posYPct: number;
  autoRtl: boolean;
  oneWord: boolean;
  trans: TransitionConfig;
  frames: number;
}

const Line: React.FC<LineProps> = ({
  line,
  lineIndex,
  def,
  st,
  posYPct,
  autoRtl,
  oneWord,
  trans,
  frames,
}) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const tSec = line[0].start + frame / fps;

  let activeIdx = -1;
  for (let i = 0; i < line.length; i++) {
    if (tSec >= line[i].start - 0.02) activeIdx = i;
  }

  const splash = isSplash(def);
  const emphIdx = splash ? emphasisIndex(line) : -1;

  const t = spring({
    frame,
    fps,
    config: { damping: 200, stiffness: 190, mass: 0.55 },
  });

  const out = Math.max(3, Math.min(6, Math.round(frames * 0.22)));
  const fadeOut = interpolate(frame, [Math.max(0, frames - out), frames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Avoid double-fading lines when the template already animates word entrances.
  const lineAnim: React.CSSProperties =
    trans.scope === 'line' && trans.kind !== 'none'
      ? def.enter && trans.kind === 'fade'
        ? { opacity: 1 }
        : transStyle(trans.kind, trans.dir, t)
      : def.enter
        ? { opacity: 1 }
        : { opacity: t, transform: `translateY(${(1 - t) * 0.12}em)` };

  const ff = fontFamily(st.font || def.font);
  const ffAct = def.act && def.act.font ? fontFamily(def.act.font) : ff;
  const fontSize = Math.round((height * st.fontSizePct) / 100);

  return (
    <AbsoluteFill style={{ opacity: fadeOut, pointerEvents: 'none' }}>
      <div
        dir={autoRtl ? 'rtl' : 'ltr'}
        style={{
          position: 'absolute',
          left: '5%',
          right: '5%',
          top: `${posYPct}%`,
          transform: 'translateY(-50%)',
          textAlign: def.align || 'center',
          fontSize,
        }}
      >
        <div
          style={{
            ...lineCss(def, st),
            ...lineAnim,
            opacity: Number(lineAnim.opacity ?? 1),
          }}
        >
          {line.map((w, i) => (
            <Word
              key={`${w.text}-${w.start}-${i}`}
              w={w}
              i={i}
              lineIndex={lineIndex}
              oneWord={oneWord}
              trans={trans}
              activeIdx={activeIdx}
              emphIdx={emphIdx}
              splash={splash}
              fps={fps}
              lineStart={line[0].start}
              def={def}
              st={st}
              ff={ff}
              ffAct={ffAct}
            />
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export interface TemplateCaptionsProps {
  captions: CaptionWord[];
  template: TemplateId;
  transition?: Partial<TransitionConfig>;
  style?: TemplateStyle;
  bottomOffset?: number;
  autoRtl: boolean;
}

export const TemplateCaptions: React.FC<TemplateCaptionsProps> = ({
  captions,
  template,
  transition,
  style,
  bottomOffset,
  autoRtl,
}) => {
  const { fps, height } = useVideoConfig();
  const def = TPL[template];
  const st = useMemo(() => resolveTemplateStyle(def, style), [def, style]);
  const trans: TransitionConfig = { ...DEFAULT_TRANSITION, ...(transition || {}) };

  const wordsSec = useMemo<WordSec[]>(
    () =>
      [...captions]
        .sort((a, b) => a.startMs - b.startMs)
        .map((w) => ({
          text: w.text,
          start: Math.max(0, w.startMs / 1000),
          end: Math.max(w.startMs / 1000, w.endMs / 1000),
        })),
    [captions],
  );

  const lines = useMemo(
    () => groupLines(wordsSec, st.maxCharsPerLine, st.oneWord),
    [wordsSec, st.maxCharsPerLine, st.oneWord],
  );

  const posYPct =
    style?.posYPct !== undefined
      ? style.posYPct
      : bottomOffset !== undefined
        ? Math.max(12, Math.min(88, ((height - bottomOffset - 90) / height) * 100))
        : 76;

  return (
    <>
      {lines.map((line, idx) => {
        const from = Math.max(0, Math.round(line[0].start * fps));
        const next = lines[idx + 1];
        const nextStart = next ? Math.max(from + 2, Math.round(next[0].start * fps)) : Infinity;
        const hold = Math.round((line[line.length - 1].end + 0.28) * fps);
        const to = Math.min(hold, nextStart);
        const durationInFrames = Math.max(2, to - from);
        return (
          <Sequence
            key={`${idx}-${from}`}
            from={from}
            durationInFrames={durationInFrames}
            layout="none"
          >
            <Line
              line={line}
              lineIndex={idx}
              def={def}
              st={st}
              posYPct={posYPct}
              autoRtl={autoRtl}
              oneWord={st.oneWord}
              trans={trans}
              frames={durationInFrames}
            />
          </Sequence>
        );
      })}
    </>
  );
};
