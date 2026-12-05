/**
 * Official Alora Garment Emblem — Precision Vector Geometry (viewBox 0 0 120 120).
 * Reproduces all 5 official elements of IMG_8397.JPG & IMG_8078.JPG:
 * 1) Continuous calligraphic gold thread loop, 2) Sculpted Serif A w/ 3D bevel & bracketed serif,
 * 3) Parallel twin silk ribbon waves into twin right tails, 4) Tapered needle + slender eye, 5) Knockout gap.
 */

export const ALORA_EMBLEM_VIEWBOX = '0 0 120 120' as const;

export const ALORA_EMBLEM_PATHS = {
  /** Continuous calligraphic gold thread from left silk tail, behind apex of A, dead-center through needle eye (97.67, 27.33), curving right */
  threadLoop:
    'M30.5 72.2 C19.2 66.8 15.6 57.8 17.4 49.6 C19.8 39.6 33.4 36.6 50.8 34.8 C58.6 33.9 64.6 32.6 69.2 30.8 C77.6 25.2 89.17 22.33 97.67 27.33 C106.17 32.33 109.8 40.6 105.6 51.4 C102.8 58.6 97.2 62.6 89.8 65.0',
  /** Outgoing gold thread overpass starting at exact needle eye center (97.67, 27.33) over lower-right eye wall to right tail */
  threadEyeOverpass:
    'M97.67 27.33 C106.17 32.33 109.8 40.6 105.6 51.4 C102.8 58.6 97.2 62.6 89.8 65.0',
  /** Serif A left leg, concave bracketed serif foot, and inner dark-bronze bevel plane */
  monogramLeftAndBevel:
    'M58.0 14.8 L27.2 86.5 C24.8 93.8 20.6 101.4 12.6 102.4 L12.6 105.0 L38.0 105.0 L38.0 102.4 C30.6 101.4 28.6 95.4 31.2 87.2 L54.4 35.5 L63.8 59.5 Q67.8 57.9 71.8 56.6 L58.6 14.8 Z',
  /** Serif A right bright champagne-gold bevel highlight plane (cut cleanly above silk ribbon crest) */
  monogramRightHighlight:
    'M58.0 14.8 L62.4 14.8 L78.6 55.2 Q74.8 55.4 71.2 56.8 L58.0 14.8 Z',
  /** Upper parallel silk ribbon wave (bright cream) sweeping into outer-right twin tail of A */
  silkRibbonUpper:
    'M14.4 53.5 C15.6 66.0 24.4 74.6 37.8 73.6 C48.8 72.8 57.4 62.0 69.6 60.4 C79.0 59.2 85.4 66.2 91.4 78.6 C96.2 88.6 100.8 97.4 107.6 102.6 C100.2 103.0 93.6 98.2 88.4 87.6 C83.2 77.0 78.4 67.0 69.2 66.6 C59.2 66.2 51.0 75.2 38.6 79.6 C24.6 84.6 11.4 74.8 14.4 53.5 Z',
  /** Lower parallel silk ribbon wave (warm gold-cream) separated by shadow gap into inner-right twin tail */
  silkRibbonLower:
    'M23.8 81.0 C37.2 84.2 49.0 77.6 60.2 72.2 C69.0 68.0 75.6 69.4 80.8 78.4 C86.0 87.4 90.8 99.6 101.8 104.8 C92.8 105.6 85.2 102.4 80.0 93.8 C75.0 85.6 71.6 76.2 65.2 75.4 C57.0 74.4 47.0 84.4 33.4 84.2 C29.4 84.1 26.2 83.0 23.8 81.0 Z',
  /** Symmetrical knockout corridor strictly inside ribbon crossing zone along needle centerline */
  needleRibbonKnockout:
    'M75.3 58.5 L81.1 61.9 L67.7 83.0 L63.2 80.4 Z',
  /** Sharp tapered diagonal sewing needle body from rounded eye head to razor point */
  needleBody:
    'M102.4 19.4 C104.4 20.6 104.0 22.6 102.8 24.6 L97.2 33.7 L51.8 104.8 L92.3 30.8 L98.2 21.2 C99.4 19.3 100.8 18.5 102.4 19.4 Z',
  /** Elongated slender needle eye cutout symmetrically centered along the needle axis */
  needleEye:
    'M100.3 22.8 C101.4 23.5 97.3 31.3 95.0 31.8 C93.9 31.1 98.0 23.3 100.3 22.8 Z',
} as const;

export interface AloraGradientStop {
  readonly offset: string;
  readonly color: string;
}

export interface AloraEmblemPalette {
  readonly goldDarkStops: readonly AloraGradientStop[];
  readonly goldBrightStops: readonly AloraGradientStop[];
  readonly threadStops: readonly AloraGradientStop[];
  readonly silkUpperStops: readonly AloraGradientStop[];
  readonly silkLowerStops: readonly AloraGradientStop[];
  readonly needleStops: readonly AloraGradientStop[];
  readonly knockout: string;
}

export const ALORA_EMBLEM_PALETTES: Record<'navy' | 'light', AloraEmblemPalette> = {
  navy: {
    goldDarkStops: [
      { offset: '0%', color: '#8A6136' },
      { offset: '48%', color: '#B5895A' },
      { offset: '100%', color: '#D4AF7A' },
    ],
    goldBrightStops: [
      { offset: '0%', color: '#FFF2D1' },
      { offset: '42%', color: '#E8CC99' },
      { offset: '78%', color: '#D4AF7A' },
      { offset: '100%', color: '#B5895A' },
    ],
    threadStops: [
      { offset: '0%', color: '#8A6136' },
      { offset: '40%', color: '#D4AF7A' },
      { offset: '72%', color: '#FFF2D1' },
      { offset: '100%', color: '#B5895A' },
    ],
    silkUpperStops: [
      { offset: '0%', color: '#FFFDF7' },
      { offset: '55%', color: '#F4E8D1' },
      { offset: '100%', color: '#DFC496' },
    ],
    silkLowerStops: [
      { offset: '0%', color: '#F4E8D1' },
      { offset: '52%', color: '#DFC496' },
      { offset: '100%', color: '#C5A06B' },
    ],
    needleStops: [
      { offset: '0%', color: '#FFF2D1' },
      { offset: '38%', color: '#D4AF7A' },
      { offset: '74%', color: '#B5895A' },
      { offset: '100%', color: '#8A6136' },
    ],
    knockout: '#0B1D3A',
  },
  light: {
    goldDarkStops: [
      { offset: '0%', color: '#6B4A24' },
      { offset: '55%', color: '#8C6438' },
      { offset: '100%', color: '#B5895A' },
    ],
    goldBrightStops: [
      { offset: '0%', color: '#B5895A' },
      { offset: '55%', color: '#8C6438' },
      { offset: '100%', color: '#6B4A24' },
    ],
    threadStops: [
      { offset: '0%', color: '#6B4A24' },
      { offset: '50%', color: '#8C6438' },
      { offset: '100%', color: '#6B4A24' },
    ],
    silkUpperStops: [
      { offset: '0%', color: '#0B1D3A' },
      { offset: '100%', color: '#152C52' },
    ],
    silkLowerStops: [
      { offset: '0%', color: '#152C52' },
      { offset: '100%', color: '#061022' },
    ],
    needleStops: [
      { offset: '0%', color: '#B5895A' },
      { offset: '50%', color: '#8C6438' },
      { offset: '100%', color: '#6B4A24' },
    ],
    knockout: '#FFFFFF',
  },
};
