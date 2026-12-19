export interface SwatchStyle {
  bg: string;
  fg: string;
}

const COLOR_KEYWORD_MAP: ReadonlyArray<readonly [RegExp, SwatchStyle]> = [
  [/\b(navy|dongker)\b/i, { bg: '#0B1D3A', fg: '#F5F3EC' }],
  [/\b(sage|olive|lumut|army)\b/i, { bg: '#4E6B56', fg: '#FFFFFF' }],
  [/\b(hijau|emerald|green|mint)\b/i, { bg: '#3D6647', fg: '#FFFFFF' }],
  [/\b(terracotta|bata|rust|cinnamon)\b/i, { bg: '#9E4735', fg: '#FFFFFF' }],
  [/\b(maroon|marun|burgundy|merah|red)\b/i, { bg: '#7A283B', fg: '#FFFFFF' }],
  [/\b(milo|mocca|moka|coklat|brown|choco|caramel|khaki)\b/i, { bg: '#7A5B40', fg: '#FFFFFF' }],
  [/\b(gold|emas|mustard|kuning|amber)\b/i, { bg: '#8C6223', fg: '#FFFFFF' }],
  [/\b(biru|blue|denim|sky|slate)\b/i, { bg: '#23436E', fg: '#FFFFFF' }],
  [/\b(dusty|rose|pink|mauve|salem|peach)\b/i, { bg: '#9E5A68', fg: '#FFFFFF' }],
  [/\b(hitam|black|charcoal|jet)\b/i, { bg: '#1F2937', fg: '#F5F3EC' }],
  [/\b(abu|grey|gray|silver)\b/i, { bg: '#4B5563', fg: '#FFFFFF' }],
  [/\b(cream|krem|ivory|broken|putih|white|sand|beige|oat|linen)\b/i, { bg: '#DED8C8', fg: '#0B1D3A' }],
];

const FALLBACK_SWATCHES: readonly SwatchStyle[] = [
  { bg: '#0B1D3A', fg: '#F5F3EC' },
  { bg: '#3D6647', fg: '#FFFFFF' },
  { bg: '#7A5326', fg: '#FFFFFF' },
  { bg: '#23436E', fg: '#FFFFFF' },
  { bg: '#6E2319', fg: '#FFFFFF' },
  { bg: '#475569', fg: '#FFFFFF' },
];

export function resolveSwatchStyle(colorHint: string | undefined, seedText: string): SwatchStyle {
  const hint = colorHint?.trim() ?? '';
  if (hint) {
    for (const [pattern, style] of COLOR_KEYWORD_MAP) {
      if (pattern.test(hint)) return style;
    }
  }
  const source = (hint || seedText || 'ALR').toLowerCase();
  let hash = 0;
  for (let i = 0; i < source.length; i += 1) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_SWATCHES[hash % FALLBACK_SWATCHES.length];
}

export function buildMonogramInitials(nameOrLabel: string): string {
  const cleaned = nameOrLabel
    .replace(/^(?:MTF|MDL)-[A-Z0-9-]+(?:\s*[—–-]\s*)?/i, '')
    .replace(/\([^)]*\)/g, '')
    .trim();
  const words = cleaned.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const single = (words[0] ?? nameOrLabel.replace(/^(?:MTF|MDL)-/i, '')).replace(/[^A-Za-z0-9]/g, '');
  return (single.slice(0, 2) || 'AL').toUpperCase();
}

export function formatSwatchMonogram(rawCodeOrLabel: string): string {
  const stripped = rawCodeOrLabel
    .trim()
    .replace(/^(?:MTF|MDL|SPK|ACC|KEM|SPR)-/i, '');
  const firstToken = stripped.split(/[-_\s]+/)[0] ?? '';
  if (/^[A-Za-z]{2,4}$/.test(firstToken)) {
    return firstToken.toUpperCase();
  }
  const compact = stripped.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (compact || 'AL').slice(0, 4);
}
