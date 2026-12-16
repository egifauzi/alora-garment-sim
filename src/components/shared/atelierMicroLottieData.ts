export type AtelierLottieKind =
  | 'tailor_needle'
  | 'fabric_roll'
  | 'garment_hanger'
  | 'warehouse_transfer';

export type AtelierLottieTone = 'navy' | 'gold' | 'on_dark';

export const ATELIER_LOTTIE_SETTLED_FRAME = 24;

type RgbaTuple = readonly [number, number, number, number];
type Vec2 = readonly [number, number];
interface LottiePathShape { c: boolean; v: Vec2[]; i: Vec2[]; o: Vec2[]; }

export interface AtelierLottieDocument {
  v: string;
  fr: number;
  ip: number;
  op: number;
  w: number;
  h: number;
  nm: string;
  ddd: number;
  assets: unknown[];
  layers: Record<string, unknown>[];
}

const NAVY: RgbaTuple = [0.043, 0.114, 0.227, 1];
const GOLD: RgbaTuple = [0.71, 0.537, 0.353, 1];
const GOLD_LIGHT: RgbaTuple = [0.831, 0.686, 0.478, 1];
const LINEN: RgbaTuple = [0.961, 0.953, 0.925, 1];

const ZERO_TR = {
  ty: 'tr',
  p: { a: 0, k: [0, 0] },
  a: { a: 0, k: [0, 0] },
  s: { a: 0, k: [100, 100] },
  r: { a: 0, k: 0 },
  o: { a: 0, k: 100 },
  sk: { a: 0, k: 0 },
  sa: { a: 0, k: 0 },
};

function paletteForTone(tone: AtelierLottieTone): { primary: RgbaTuple; accent: RgbaTuple; highlight: RgbaTuple } {
  if (tone === 'on_dark') return { primary: LINEN, accent: GOLD_LIGHT, highlight: GOLD };
  if (tone === 'gold') return { primary: GOLD, accent: GOLD_LIGHT, highlight: NAVY };
  return { primary: NAVY, accent: GOLD, highlight: GOLD_LIGHT };
}

const poly = (pts: Vec2[], closed = false): LottiePathShape => ({
  c: closed,
  v: pts,
  i: pts.map(() => [0, 0] as Vec2),
  o: pts.map(() => [0, 0] as Vec2),
});

const trimOp = (s: number, e: number): Record<string, unknown> => ({
  ty: 'tm',
  nm: 'Trim',
  s: { a: 0, k: 0 },
  e: { a: 1, k: [{ t: s, s: [0], o: { x: [0.22], y: [0.55] }, i: { x: [0.24], y: [1] } }, { t: e, s: [100] }] },
  o: { a: 0, k: 0 },
  m: 1,
});

function strokeGroup(
  nm: string,
  paths: LottiePathShape[],
  color: RgbaTuple,
  width: number,
  trim?: [number, number],
  fill?: RgbaTuple,
): Record<string, unknown> {
  const it: Record<string, unknown>[] = paths.map((p, idx) => ({ ty: 'sh', d: 1, ks: { a: 0, k: p }, nm: `${nm}P${idx}` }));
  if (trim) it.push(trimOp(trim[0], trim[1]));
  it.push({ ty: 'st', nm: `${nm}St`, c: { a: 0, k: [...color] }, o: { a: 0, k: 100 }, w: { a: 0, k: width }, lc: 2, lj: 2 });
  if (fill) it.push({ ty: 'fl', nm: `${nm}Fl`, c: { a: 0, k: [...fill] }, o: { a: 0, k: 10 }, r: 1 });
  it.push(ZERO_TR);
  return { ty: 'gr', nm, it };
}

function makeLayer(
  ind: number,
  nm: string,
  shapes: Record<string, unknown>[],
  ksOver?: Partial<Record<'o' | 'r' | 'p' | 'a' | 's', Record<string, unknown>>>,
): Record<string, unknown> {
  return {
    ddd: 0, ind, ty: 4, nm, sr: 1, ao: 0, ip: 0, op: 28, st: 0, bm: 0, shapes,
    ks: {
      o: ksOver?.o ?? { a: 0, k: 100 },
      r: ksOver?.r ?? { a: 0, k: 0 },
      p: ksOver?.p ?? { a: 0, k: [24, 24, 0] },
      a: ksOver?.a ?? { a: 0, k: [24, 24, 0] },
      s: ksOver?.s ?? { a: 0, k: [100, 100, 100] },
    },
  };
}

const wrapDoc = (nm: string, layers: Record<string, unknown>[]): AtelierLottieDocument => ({
  v: '5.7.4', fr: 30, ip: 0, op: 28, w: 48, h: 48, nm, ddd: 0, assets: [], layers,
});

function buildTailorNeedle(tone: AtelierLottieTone): AtelierLottieDocument {
  const pal = paletteForTone(tone);
  const thread: LottiePathShape = {
    c: false,
    v: [[34, 14], [40, 22], [29, 29], [20, 37], [9, 36]],
    i: [[0, 0], [0, -5], [6, -2], [4, -4], [5, 2]],
    o: [[6, 2], [0, 5], [-5, 3], [-5, 3], [0, 0]],
  };
  const eye: LottiePathShape = { c: true, v: [[33, 12], [36, 15]], i: [[-1.6, 1.6], [1.6, -1.6]], o: [[1.6, -1.6], [-1.6, 1.6]] };
  return wrapDoc('AloraTailorNeedle', [
    makeLayer(1, 'GoldStitchThread', [
      strokeGroup('Thread', [thread], pal.accent, 2.5, [3, 21]),
      strokeGroup('SeamTicks', [poly([[9, 41], [15, 41]]), poly([[20, 41], [27, 41]]), poly([[32, 41], [39, 41]])], pal.highlight, 2, [9, 23]),
    ]),
    makeLayer(2, 'SewingNeedle', [strokeGroup('NeedleShaft', [poly([[37, 10], [13, 34]]), eye], pal.primary, 2.8)], {
      p: { a: 1, k: [{ t: 0, s: [28, 20, 0], o: { x: [0.22], y: [1] }, i: { x: [0.3], y: [1] }, to: [0, 0, 0], ti: [0, 0, 0] }, { t: 16, s: [24, 24, 0] }] },
    }),
  ]);
}

function buildFabricRoll(tone: AtelierLottieTone): AtelierLottieDocument {
  const pal = paletteForTone(tone);
  const boltTop = poly([[11, 13], [33, 13]], false);
  const boltBottom = poly([[11, 29], [33, 29]], false);
  const leftCap: LottiePathShape = { c: false, v: [[11, 13], [11, 29]], i: [[0, 0], [-4.5, 0]], o: [[-4.5, 0], [0, 0]] };
  const rightCap: LottiePathShape = { c: true, v: [[33, 13], [33, 29]], i: [[-4, 0], [4, 0]], o: [[4, 0], [-4, 0]] };
  const core: LottiePathShape = { c: false, v: [[33, 18.5], [33, 23.5]], i: [[0, 0], [2.2, 0]], o: [[2.2, 0], [0, 0]] };
  const ribbon: LottiePathShape = { c: false, v: [[14, 29], [14, 37], [39, 37]], i: [[0, 0], [0, -2], [-4, 0]], o: [[0, 3], [4, 0], [0, 0]] };
  return wrapDoc('AloraFabricRoll', [
    makeLayer(1, 'SelvedgeRibbon', [
      strokeGroup('Ribbon', [ribbon], pal.accent, 2.8, [4, 22]),
      strokeGroup('SelvedgeHem', [poly([[18, 33.5], [37, 33.5]])], pal.highlight, 1.8, [8, 23]),
    ]),
    makeLayer(2, 'FabricBolt', [
      strokeGroup('Bolt', [boltTop, boltBottom, leftCap, rightCap], pal.primary, 2.5, undefined, pal.primary),
      strokeGroup('BoltCore', [core], pal.accent, 2.2, [0, 16]),
    ], {
      s: { a: 1, k: [{ t: 0, s: [93, 93, 100], o: { x: [0.2], y: [1] }, i: { x: [0.3], y: [1] } }, { t: 16, s: [100, 100, 100] }] },
    }),
  ]);
}

function buildGarmentHanger(tone: AtelierLottieTone): AtelierLottieDocument {
  const pal = paletteForTone(tone);
  const hook: LottiePathShape = {
    c: false,
    v: [[21, 11], [24, 8], [27, 11], [24, 15], [24, 17]],
    i: [[0, 0], [-2, 0], [0, -2], [2, -1], [0, 0]],
    o: [[0, -2], [2, 0], [0, 2], [0, 1], [0, 0]],
  };
  const shoulders = poly([[24, 17], [40, 28], [8, 28], [24, 17]], true);
  return wrapDoc('AloraGarmentHanger', [
    makeLayer(1, 'PressedCollar', [
      strokeGroup('Collar', [poly([[19, 28], [15, 38], [24, 34]]), poly([[29, 28], [33, 38], [24, 34]])], pal.accent, 2.5, [5, 22]),
    ]),
    makeLayer(2, 'AtelierHanger', [strokeGroup('HangerFrame', [hook, shoulders], pal.primary, 2.6)], {
      a: { a: 0, k: [24, 11, 0] },
      p: { a: 0, k: [24, 11, 0] },
      r: {
        a: 1,
        k: [
          { t: 0, s: [-6], o: { x: [0.3], y: [0] }, i: { x: [0.4], y: [1] } },
          { t: 12, s: [2.5], o: { x: [0.3], y: [0] }, i: { x: [0.4], y: [1] } },
          { t: 22, s: [0] },
        ],
      },
    }),
  ]);
}

function buildWarehouseTransfer(tone: AtelierLottieTone): AtelierLottieDocument {
  const pal = paletteForTone(tone);
  const boxA = poly([[7, 12], [20, 12], [20, 24], [7, 24]], true);
  const boxB = poly([[28, 24], [41, 24], [41, 36], [28, 36]], true);
  return wrapDoc('AloraWarehouseTransfer', [
    makeLayer(1, 'TransferChevrons', [
      strokeGroup('TopChevron', [poly([[23, 15], [36, 15]]), poly([[32.5, 11.5], [36.5, 15], [32.5, 18.5]])], pal.accent, 2.5, [2, 20]),
      strokeGroup('BottomChevron', [poly([[25, 33], [12, 33]]), poly([[15.5, 29.5], [11.5, 33], [15.5, 36.5]])], pal.highlight, 2.5, [5, 22]),
    ]),
    makeLayer(2, 'ParcelBoxes', [
      strokeGroup('OriginBox', [boxA, poly([[11.5, 12], [11.5, 16.5], [15.5, 16.5], [15.5, 12]])], pal.primary, 2.4, undefined, pal.primary),
      strokeGroup('DestBox', [boxB, poly([[32.5, 24], [32.5, 28.5], [36.5, 28.5], [36.5, 24]])], pal.primary, 2.4, undefined, pal.primary),
    ], {
      s: { a: 1, k: [{ t: 0, s: [94, 94, 100], o: { x: [0.22], y: [1] }, i: { x: [0.3], y: [1] } }, { t: 15, s: [100, 100, 100] }] },
    }),
  ]);
}

export function getAtelierMicroLottieJson(
  kind: AtelierLottieKind,
  tone: AtelierLottieTone = 'navy',
): AtelierLottieDocument {
  switch (kind) {
    case 'tailor_needle': return buildTailorNeedle(tone);
    case 'fabric_roll': return buildFabricRoll(tone);
    case 'garment_hanger': return buildGarmentHanger(tone);
    case 'warehouse_transfer': return buildWarehouseTransfer(tone);
  }
}
