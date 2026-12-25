// Caption-friendly Google Fonts. Loaded lazily + cached the first time a family
// is actually used (loading all 31 up-front wastes requests and risks timing out
// Remotion's delayRender budget).
//
// Weights are matched to each font's actual available weights in
// @remotion/google-fonts so 600/900 template styles render crisply without
// invalid weight requests.

import { loadFont as loadMontserrat } from '@remotion/google-fonts/Montserrat';
import { loadFont as loadPoppins } from '@remotion/google-fonts/Poppins';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadAnton } from '@remotion/google-fonts/Anton';
import { loadFont as loadBebasNeue } from '@remotion/google-fonts/BebasNeue';
import { loadFont as loadArchivoBlack } from '@remotion/google-fonts/ArchivoBlack';
import { loadFont as loadOswald } from '@remotion/google-fonts/Oswald';
import { loadFont as loadRubik } from '@remotion/google-fonts/Rubik';
import { loadFont as loadBangers } from '@remotion/google-fonts/Bangers';
import { loadFont as loadRoboto } from '@remotion/google-fonts/Roboto';
import { loadFont as loadRobotoCondensed } from '@remotion/google-fonts/RobotoCondensed';
import { loadFont as loadBarlowCondensed } from '@remotion/google-fonts/BarlowCondensed';
import { loadFont as loadNunito } from '@remotion/google-fonts/Nunito';
import { loadFont as loadOutfit } from '@remotion/google-fonts/Outfit';
import { loadFont as loadKanit } from '@remotion/google-fonts/Kanit';
import { loadFont as loadLato } from '@remotion/google-fonts/Lato';
import { loadFont as loadLuckiestGuy } from '@remotion/google-fonts/LuckiestGuy';
import { loadFont as loadFredoka } from '@remotion/google-fonts/Fredoka';
import { loadFont as loadTitanOne } from '@remotion/google-fonts/TitanOne';
import { loadFont as loadInstrumentSans } from '@remotion/google-fonts/InstrumentSans';
import { loadFont as loadInstrumentSerif } from '@remotion/google-fonts/InstrumentSerif';
import { loadFont as loadMichroma } from '@remotion/google-fonts/Michroma';
import { loadFont as loadKaushanScript } from '@remotion/google-fonts/KaushanScript';
import { loadFont as loadBitter } from '@remotion/google-fonts/Bitter';
import { loadFont as loadPressStart2P } from '@remotion/google-fonts/PressStart2P';
import { loadFont as loadLobsterTwo } from '@remotion/google-fonts/LobsterTwo';
import { loadFont as loadManrope } from '@remotion/google-fonts/Manrope';
import { loadFont as loadTeko } from '@remotion/google-fonts/Teko';
import { loadFont as loadChivo } from '@remotion/google-fonts/Chivo';
import { loadFont as loadSora } from '@remotion/google-fonts/Sora';
import { loadFont as loadSyne } from '@remotion/google-fonts/Syne';

const FALLBACK_STACK =
  '"Noto Sans Arabic", "Noto Naskh Arabic", "Noto Sans Devanagari", "DejaVu Sans", sans-serif';

const wFull = {
  weights: ['400', '600', '700', '800', '900'] as const,
  subsets: ['latin'] as const,
  ignoreTooManyRequestsWarning: true,
};
const wUpTo800 = {
  weights: ['400', '600', '700', '800'] as const,
  subsets: ['latin'] as const,
  ignoreTooManyRequestsWarning: true,
};
const wUpTo700 = {
  weights: ['400', '600', '700'] as const,
  subsets: ['latin'] as const,
  ignoreTooManyRequestsWarning: true,
};
const wLato = {
  weights: ['400', '700', '900'] as const,
  subsets: ['latin'] as const,
  ignoreTooManyRequestsWarning: true,
};
const wSingle = {
  subsets: ['latin'] as const,
  ignoreTooManyRequestsWarning: true,
};

const LOADERS: Record<string, () => { fontFamily: string }> = {
  Montserrat: () =>
    loadMontserrat('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Poppins: () =>
    loadPoppins('normal', { weights: [...wFull.weights], subsets: ['latin', 'devanagari'], ignoreTooManyRequestsWarning: true }),
  Inter: () =>
    loadInter('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Anton: () => loadAnton('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  'Bebas Neue': () => loadBebasNeue('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  'Archivo Black': () => loadArchivoBlack('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  Oswald: () =>
    loadOswald('normal', { weights: [...wUpTo700.weights], subsets: [...wUpTo700.subsets], ignoreTooManyRequestsWarning: true }),
  Rubik: () =>
    loadRubik('normal', { weights: [...wFull.weights], subsets: ['latin', 'arabic'], ignoreTooManyRequestsWarning: true }),
  Bangers: () => loadBangers('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  Roboto: () =>
    loadRoboto('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  'Roboto Condensed': () =>
    loadRobotoCondensed('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  'Barlow Condensed': () =>
    loadBarlowCondensed('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Nunito: () =>
    loadNunito('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Outfit: () =>
    loadOutfit('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Kanit: () =>
    loadKanit('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Lato: () =>
    loadLato('normal', { weights: [...wLato.weights], subsets: [...wLato.subsets], ignoreTooManyRequestsWarning: true }),
  'Luckiest Guy': () => loadLuckiestGuy('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  Fredoka: () =>
    loadFredoka('normal', { weights: [...wUpTo700.weights], subsets: [...wUpTo700.subsets], ignoreTooManyRequestsWarning: true }),
  'Titan One': () => loadTitanOne('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  'Instrument Sans': () =>
    loadInstrumentSans('normal', { weights: [...wUpTo700.weights], subsets: [...wUpTo700.subsets], ignoreTooManyRequestsWarning: true }),
  'Instrument Serif': () => {
    loadInstrumentSerif('normal', { weights: ['400'], subsets: ['latin'], ignoreTooManyRequestsWarning: true });
    return loadInstrumentSerif('italic', { weights: ['400'], subsets: ['latin'], ignoreTooManyRequestsWarning: true });
  },
  Michroma: () => loadMichroma('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  'Kaushan Script': () => loadKaushanScript('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  Bitter: () =>
    loadBitter('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  'Press Start 2P': () => loadPressStart2P('normal', { subsets: [...wSingle.subsets], ignoreTooManyRequestsWarning: true }),
  'Lobster Two': () => {
    loadLobsterTwo('normal', { weights: ['400', '700'], subsets: ['latin'], ignoreTooManyRequestsWarning: true });
    return loadLobsterTwo('italic', { weights: ['400', '700'], subsets: ['latin'], ignoreTooManyRequestsWarning: true });
  },
  Manrope: () =>
    loadManrope('normal', { weights: [...wUpTo800.weights], subsets: [...wUpTo800.subsets], ignoreTooManyRequestsWarning: true }),
  Teko: () =>
    loadTeko('normal', { weights: [...wUpTo700.weights], subsets: ['latin', 'devanagari'], ignoreTooManyRequestsWarning: true }),
  Chivo: () =>
    loadChivo('normal', { weights: [...wFull.weights], subsets: [...wFull.subsets], ignoreTooManyRequestsWarning: true }),
  Sora: () =>
    loadSora('normal', { weights: [...wUpTo800.weights], subsets: [...wUpTo800.subsets], ignoreTooManyRequestsWarning: true }),
  Syne: () =>
    loadSyne('normal', { weights: [...wUpTo800.weights], subsets: [...wUpTo800.subsets], ignoreTooManyRequestsWarning: true }),
};

export const FONT_NAMES = Object.keys(LOADERS);

const cache: Record<string, string> = {};

export const fontFamily = (name?: string): string => {
  const key = name && LOADERS[name] ? name : 'Montserrat';
  if (!cache[key]) {
    try {
      const loaded = LOADERS[key]().fontFamily;
      cache[key] = `${loaded}, ${FALLBACK_STACK}`;
    } catch {
      cache[key] = `"${key}", ${FALLBACK_STACK}`;
    }
  }
  return cache[key];
};
