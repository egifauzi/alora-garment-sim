/**
 * Official Alora Garment Emblem — Master Vector Palette & Reference Geometry (viewBox 0 0 120 120).
 * Pairs the cleaned 6-tone master artwork (`aloraEmblemMasterLayers.ts`) with calibrated
 * Deep Navy / Antique Gold metallic gradients and exact Lottie-aligned geometric anchors.
 */

export {
  ALORA_MASTER_EMBLEM_VIEWBOX as ALORA_EMBLEM_VIEWBOX,
  ALORA_MASTER_LAYERS,
  ALORA_MASTER_NEEDLE_EYE_120,
  ALORA_MASTER_NEEDLE_EYE_LOTTIE_360,
  type AloraMasterEmblemLayers,
} from './aloraEmblemMasterLayers';

export const ALORA_EMBLEM_PATHS = {
  /** Master-aligned continuous gold thread centerline passing through needle eye (101.02, 21.36) */
  threadLoop:
    'M25.8 71.5 C12.5 65.8 9.2 50.8 14.0 37.8 C19.5 23.0 38.5 20.6 54.0 18.2 C66.2 16.4 76.5 14.2 84.8 12.2 C93.5 10.2 98.8 14.8 101.02 21.36 C106.8 26.8 115.6 38.0 112.4 53.5 C110.2 63.8 103.5 70.2 94.8 75.6',
  /** Front-wall overpass segment entering needle eye (101.02, 21.36) from upper-left */
  threadEyeOverpass:
    'M91.8 15.2 C95.6 16.4 98.8 18.6 101.02 21.36',
  /** Reference left leg & inner bevel anchor matching master vector silhouette */
  monogramLeftAndBevel:
    'M57.6 7.8 L27.6 87.2 C24.6 95.8 19.6 104.2 11.4 106.4 L11.4 111.6 L38.6 111.6 L38.6 106.4 C30.4 104.4 28.4 97.6 31.8 88.2 L55.4 33.4 L67.6 62.6 L73.2 58.6 L58.6 7.8 Z',
  /** Reference right bright bevel plane matching master vector silhouette */
  monogramRightHighlight:
    'M57.6 7.8 L63.2 7.8 L79.8 54.8 L72.6 58.6 L57.6 7.8 Z',
  /** Reference upper silk ribbon wave matching master vector silhouette */
  silkRibbonUpper:
    'M8.6 46.8 C6.8 66.2 18.4 81.6 35.6 80.2 C49.4 79.0 59.8 64.2 73.2 61.6 C83.4 59.6 89.2 67.4 95.2 81.2 C100.6 93.8 106.4 104.8 113.8 111.0 C105.0 111.8 97.8 105.6 91.6 92.2 C85.8 79.4 81.2 68.4 72.2 68.0 C61.2 67.6 51.4 80.4 36.2 85.4 C19.8 90.8 4.4 75.8 8.6 46.8 Z',
  /** Reference lower silk ribbon wave matching master vector silhouette */
  silkRibbonLower:
    'M20.2 85.4 C34.8 88.8 47.6 80.6 60.0 74.6 C70.2 69.8 77.6 71.8 83.2 82.4 C88.8 93.2 94.2 106.4 106.8 112.0 C96.4 112.6 88.0 108.8 82.2 98.4 C76.8 88.6 73.0 78.8 65.8 78.0 C56.8 77.0 46.4 88.6 31.2 88.6 C26.8 88.6 23.0 87.4 20.2 85.4 Z',
  /** Knockout corridor along master needle axis across ribbons */
  needleRibbonKnockout:
    'M77.4 55.6 L83.8 59.4 L69.8 82.4 L64.4 79.2 Z',
  /** Sharp tapered diagonal sewing needle body matching master vector silhouette */
  needleBody:
    'M108.2 8.4 C110.2 9.6 109.8 12.6 108.6 15.2 L100.3 30.7 L51.2 109.1 L93.2 34.8 L102.3 14.0 C104.2 10.6 106.2 7.4 108.2 8.4 Z',
  /** Elongated slender needle eye cutout symmetrically centered at (101.02, 21.36) */
  needleEye:
    'M106.5 12.5 C107.6 13.4 98.6 29.8 95.6 30.2 C94.5 29.3 103.5 12.9 106.5 12.5 Z',
} as const;

export interface AloraGradientStop {
  readonly offset: string;
  readonly color: string;
}

export interface AloraEmblemPalette {
  readonly ivoryMonogramStops: readonly AloraGradientStop[];
  readonly ivorySilkStops: readonly AloraGradientStop[];
  readonly champagneMonogramStops: readonly AloraGradientStop[];
  readonly champagneSilkStops: readonly AloraGradientStop[];
  readonly silkShadowStops: readonly AloraGradientStop[];
  readonly bronzeGoldStops: readonly AloraGradientStop[];
  readonly brightGoldStops: readonly AloraGradientStop[];
  readonly antiqueGoldStops: readonly AloraGradientStop[];
  readonly seamStrokeWidth: number;
  readonly showSpecularHighlight: boolean;
}

export const ALORA_EMBLEM_PALETTES: Record<'navy' | 'light', AloraEmblemPalette> = {
  navy: {
    ivoryMonogramStops: [
      { offset: '0%', color: '#FFF9EE' },
      { offset: '52%', color: '#F6E4C7' },
      { offset: '100%', color: '#EAD2AC' },
    ],
    ivorySilkStops: [
      { offset: '0%', color: '#FFF9EE' },
      { offset: '52%', color: '#F6E4C7' },
      { offset: '100%', color: '#EAD2AC' },
    ],
    champagneMonogramStops: [
      { offset: '0%', color: '#F5E4C6' },
      { offset: '55%', color: '#EBD5B0' },
      { offset: '100%', color: '#DCBF91' },
    ],
    champagneSilkStops: [
      { offset: '0%', color: '#F5E4C6' },
      { offset: '55%', color: '#EBD5B0' },
      { offset: '100%', color: '#DCBF91' },
    ],
    silkShadowStops: [
      { offset: '0%', color: '#B6924D' },
      { offset: '55%', color: '#C4A25B' },
      { offset: '100%', color: '#D8B66E' },
    ],
    bronzeGoldStops: [
      { offset: '0%', color: '#9A7538' },
      { offset: '50%', color: '#AF8A48' },
      { offset: '100%', color: '#C49D58' },
    ],
    brightGoldStops: [
      { offset: '0%', color: '#D4AF5A' },
      { offset: '50%', color: '#E0BF6A' },
      { offset: '100%', color: '#F1D483' },
    ],
    antiqueGoldStops: [
      { offset: '0%', color: '#B6924D' },
      { offset: '55%', color: '#C4A25B' },
      { offset: '100%', color: '#D8B66E' },
    ],
    seamStrokeWidth: 0.24,
    showSpecularHighlight: true,
  },
  light: {
    ivoryMonogramStops: [
      { offset: '0%', color: '#CFA46D' },
      { offset: '55%', color: '#B5895A' },
      { offset: '100%', color: '#966D3B' },
    ],
    ivorySilkStops: [
      { offset: '0%', color: '#142C54' },
      { offset: '55%', color: '#0B1D3A' },
      { offset: '100%', color: '#07152B' },
    ],
    champagneMonogramStops: [
      { offset: '0%', color: '#9A713E' },
      { offset: '55%', color: '#B5895A' },
      { offset: '100%', color: '#CFA46D' },
    ],
    champagneSilkStops: [
      { offset: '0%', color: '#1D3966' },
      { offset: '55%', color: '#12274B' },
      { offset: '100%', color: '#0B1D3A' },
    ],
    silkShadowStops: [
      { offset: '0%', color: '#1D3966' },
      { offset: '55%', color: '#12274B' },
      { offset: '100%', color: '#0B1D3A' },
    ],
    bronzeGoldStops: [
      { offset: '0%', color: '#6B4A24' },
      { offset: '55%', color: '#8C6438' },
      { offset: '100%', color: '#A67C46' },
    ],
    brightGoldStops: [
      { offset: '0%', color: '#9A713E' },
      { offset: '55%', color: '#B5895A' },
      { offset: '100%', color: '#CFA46D' },
    ],
    antiqueGoldStops: [
      { offset: '0%', color: '#7B562D' },
      { offset: '55%', color: '#9A713E' },
      { offset: '100%', color: '#B5895A' },
    ],
    seamStrokeWidth: 0.28,
    showSpecularHighlight: false,
  },
};
