// PawMap design tokens for React Native.
// A one-to-one port of frontend/css/pawmap-tokens.css (+ the status families in
// app/src/styles/app.css). Change the CSS first, then mirror it here.

export const palette = {
  teal50: '#e6f4f4',
  teal100: '#c6e6e7',
  teal200: '#93cfd2',
  teal300: '#57afb5',
  teal400: '#2a8f97',
  teal500: '#0b7480',
  teal600: '#05616e', // logo outline
  teal700: '#044f5a',
  teal800: '#033d46',
  teal900: '#022b32',
  teal950: '#011c21',

  pink50: '#fff0f9',
  pink100: '#ffddf1',
  pink200: '#ffbfe5',
  pink300: '#ffa1da',
  pink400: '#ff83d1', // logo pink
  pink500: '#f25dbc',
  pink600: '#d63a9e',
  pink700: '#a8237a',
  pink800: '#7d185a',

  sun50: '#fff9ec',
  sun100: '#fff0d2',
  sun200: '#fee3ab',
  sun300: '#fdcd7b', // logo yellow
  sun400: '#f9b54b',
  sun500: '#ee9a24',
  sun600: '#c97a12',
  sun700: '#8a5209',

  band1: '#ff83d1',
  band2: '#fe95bb',
  band3: '#fea8a6',
  band4: '#feba90',
  band5: '#fdcd7b',

  aqua100: '#d3f5f7',
  aqua300: '#7adce3',
  aqua400: '#3fc6d1',
  aqua700: '#0e7c86',

  dusk1: '#ff83d1',
  dusk2: '#de99d6',
  dusk3: '#bdb0da',
  dusk4: '#9bc6de',
  dusk5: '#7adce3',

  cream: '#fff8ef',
  paper: '#ffffff',
  ink: '#0b2e33',

  mint100: '#ddf5ea',
  mint400: '#5fd3a5',
  mint700: '#1d7a55',
  coral100: '#ffe3df',
  coral400: '#ff7b6b',
  coral700: '#b3261e',
}

const p = palette

/** Semantic colours, "day" theme. */
const day = {
  bg: p.cream,
  surface: p.paper,
  surfaceSunk: p.teal50,
  text: p.ink,
  textMuted: '#4a6a6e',
  textOnBrand: p.ink,
  textOnTeal: p.cream,
  outline: p.teal600,
  outlineSoft: p.teal200,
  focus: p.pink600,
  link: p.teal700,
  linkMark: p.sun300,

  accent: p.sun300,
  accentHover: p.sun200,
  accentSoft: p.sun100,
  accentWash: p.sun50,
  accentStrong: p.sun700,
  accentOn: p.ink,
  accent2: p.pink400,
  accent2Hover: p.pink300,
  accent2Soft: p.pink100,
  accent2Strong: p.pink700,
  iconAccent: p.teal600,
  inputFocus: p.sun600,
  inputRing: 'rgba(253,205,123,0.55)',

  navBg: p.teal600,
  navEdge: p.teal800,
  tertiary: p.teal600,
  tertiaryHover: p.teal500,
  chipText: p.teal700,
  alertText: p.teal700,

  status: {
    lost: { bg: p.pink100, fg: p.pink700, solid: p.pink400 },
    found: { bg: p.mint100, fg: p.mint700, solid: p.mint400 },
    sighting: { bg: p.sun100, fg: p.sun700, solid: p.sun300 },
    injured: { bg: p.coral100, fg: p.coral700, solid: p.coral400 },
    urgent: { bg: p.coral100, fg: p.coral700, solid: p.coral400 },
    litter: { bg: p.pink100, fg: p.pink700, solid: p.pink400 },
    resolved: { bg: p.mint100, fg: p.mint700, solid: p.mint400 },
    evidence: { bg: p.teal100, fg: p.teal800, solid: p.teal300 },
  },

  // Hard-banded "sunset": pink dominates the top, like the wordmark.
  signature: [p.band1, p.band2, p.band3, p.band4, p.band5],
  signatureStops: [0, 0.46, 0.56, 0.66, 0.76, 1],
  signatureX: [p.band1, p.band2, p.band3, p.band4, p.band5],
  signatureXStops: [0, 0.2, 0.4, 0.6, 0.8, 1],
  backdrop: 'rgba(1,28,33,0.55)',
}

/** "Night map": the logo's teal becomes the canvas. */
const night = {
  ...day,
  bg: p.teal950,
  surface: p.teal900,
  surfaceSunk: p.teal950,
  text: p.cream,
  textMuted: '#9fc3c6',
  textOnTeal: p.cream,
  outline: '#000f12',
  outlineSoft: p.teal700,
  focus: p.aqua300,
  link: p.aqua300,
  linkMark: p.pink400,

  accent: p.pink400,
  accentHover: p.pink300,
  accentSoft: p.teal700,
  accentWash: p.teal800,
  accentStrong: p.pink300,
  accentOn: p.teal950,
  accent2: p.aqua300,
  accent2Hover: p.aqua100,
  accent2Soft: p.teal800,
  accent2Strong: p.aqua300,
  iconAccent: p.aqua300,
  inputFocus: p.pink400,
  inputRing: 'rgba(255,131,209,0.35)',

  navBg: p.teal900,
  navEdge: p.pink400,
  tertiary: p.teal500,
  tertiaryHover: p.teal400,
  chipText: p.teal100,
  alertText: p.teal100,

  status: {
    lost: { bg: p.pink800, fg: p.pink100, solid: p.pink400 },
    found: { bg: '#0f4a34', fg: p.mint100, solid: p.mint400 },
    sighting: { bg: '#5a3a08', fg: p.sun100, solid: p.sun300 },
    injured: { bg: '#6e1a14', fg: p.coral100, solid: p.coral400 },
    urgent: { bg: '#6e1a14', fg: p.coral100, solid: p.coral400 },
    litter: { bg: p.pink800, fg: p.pink100, solid: p.pink400 },
    resolved: { bg: '#0f4a34', fg: p.mint100, solid: p.mint400 },
    evidence: { bg: p.teal700, fg: p.teal50, solid: p.teal300 },
  },

  signature: [p.dusk1, p.dusk2, p.dusk3, p.dusk4, p.dusk5],
  signatureX: [p.dusk1, p.dusk2, p.dusk3, p.dusk4, p.dusk5],
}

export const themes = { day, night }

/** Font families (loaded in src/app/_layout.jsx). */
export const fonts = {
  display: 'Fredoka_600SemiBold',
  displayMedium: 'Fredoka_500Medium',
  displayBold: 'Fredoka_700Bold',
  body: 'Nunito_400Regular',
  bodySemi: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
  bodyBlack: 'Nunito_800ExtraBold',
  note: 'Caveat',
}

/** Type scale: the phone end (360–430px) of the web's fluid clamp() scale. */
export const text = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 22,
  '2xl': 28,
  '3xl': 36,
  '4xl': 44,
}

export const leading = { tight: 1.1, snug: 1.3, body: 1.55 }

/** 4px grid. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 }
export const gutter = 16

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  pill: 999,
  // Hand-cut, slightly uneven corners, like the logo's sticker edge.
  sticker: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomRightRadius: 24, borderBottomLeftRadius: 24 },
  stickerUneven: { borderTopLeftRadius: 22, borderTopRightRadius: 28, borderBottomRightRadius: 20, borderBottomLeftRadius: 26 },
  // Organic blob for avatars and icon frames (RN can't do elliptical radii; this is the closest).
  blob: (size) => ({
    borderTopLeftRadius: size * 0.5,
    borderTopRightRadius: size * 0.46,
    borderBottomRightRadius: size * 0.52,
    borderBottomLeftRadius: size * 0.48,
  }),
}

export const border = { thick: 3, thin: 2 }

/** Solid "sticker" drops, never blurry. RN 0.76+ supports CSS box-shadow strings on both platforms. */
export const lift = (outline, px) => ({ boxShadow: `0 ${px}px 0 0 ${outline}` })
export const float = (outline) => ({ boxShadow: `0 5px 0 0 ${outline}, 0 14px 30px -10px rgba(1,28,33,0.35)` })

export const tap = 44
export const navH = 64
