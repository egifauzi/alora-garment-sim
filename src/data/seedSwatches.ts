/**
 * Lightweight SVG data-URI swatches (< 1 KB each) for Alora Garment seed data.
 * Palette strictly adheres to Alora official tokens (Deep Navy, Brushed Gold, Warm Stone/Linen, Sage, Mocha).
 */

const toSvgDataUri = (svg: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;

export const SEED_MODEL_SWATCHES = {
  'MDL-MLS': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#FAF9F5"/>
      <path d="M22 14 L26 11 H38 L42 14 L52 24 L46 31 L41 26 V52 H23 V26 L18 31 L12 24 Z" fill="#0B1D3A"/>
      <line x1="32" y1="15" x2="32" y2="52" stroke="#D4AF7A" stroke-width="1.5"/>
      <circle cx="32" cy="21" r="1.8" fill="#D4AF7A"/>
      <circle cx="32" cy="29" r="1.8" fill="#D4AF7A"/>
      <circle cx="32" cy="37" r="1.8" fill="#D4AF7A"/>
      <circle cx="32" cy="45" r="1.8" fill="#D4AF7A"/>
    </svg>`
  ),
  'MDL-LLA': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F6F5F1"/>
      <path d="M25 12 H39 L47 22 L43 28 L39 24 L45 54 H19 L25 24 L21 28 L17 22 Z" fill="#7A5A43"/>
      <line x1="32" y1="14" x2="32" y2="34" stroke="#D4AF7A" stroke-width="2" stroke-dasharray="2 1.5"/>
      <rect x="30.5" y="13" width="3" height="4" rx="1" fill="#0B1D3A"/>
    </svg>`
  ),
  'MDL-NDN': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <path d="M22 13 L27 11 H37 L42 13 L51 23 L45 30 L41 26 V51 H23 V26 L19 30 L13 23 Z" fill="#FAF9F5"/>
      <path d="M26 11 L32 19 L38 11" fill="none" stroke="#B5895A" stroke-width="2"/>
      <circle cx="32" cy="24" r="1.6" fill="#0B1D3A"/>
      <circle cx="32" cy="32" r="1.6" fill="#0B1D3A"/>
      <circle cx="32" cy="40" r="1.6" fill="#0B1D3A"/>
    </svg>`
  ),
} as const;

export const SEED_MOTIF_SWATCHES = {
  'mtf-polka-navy': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#0B1D3A"/>
      <g fill="#F5EFE6">
        <circle cx="12" cy="12" r="4"/><circle cx="36" cy="12" r="4"/><circle cx="60" cy="12" r="4"/>
        <circle cx="24" cy="28" r="4"/><circle cx="48" cy="28" r="4"/>
        <circle cx="12" cy="44" r="4"/><circle cx="36" cy="44" r="4"/><circle cx="60" cy="44" r="4"/>
        <circle cx="24" cy="60" r="4"/><circle cx="48" cy="60" r="4"/>
      </g>
    </svg>`
  ),
  'mtf-floral-sage': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#5D7563"/>
      <g fill="#FAF9F5" opacity="0.92">
        <circle cx="18" cy="13" r="4"/><circle cx="23" cy="18" r="4"/><circle cx="18" cy="23" r="4"/><circle cx="13" cy="18" r="4"/>
        <circle cx="46" cy="40" r="4"/><circle cx="51" cy="45" r="4"/><circle cx="46" cy="50" r="4"/><circle cx="41" cy="45" r="4"/>
      </g>
      <circle cx="18" cy="18" r="3" fill="#D4AF7A"/><circle cx="46" cy="45" r="3" fill="#D4AF7A"/>
    </svg>`
  ),
  'mtf-salur-cream': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#FAF9F5"/>
      <rect x="6" width="6" height="64" fill="#B5895A"/>
      <rect x="18" width="2.5" height="64" fill="#0B1D3A" opacity="0.75"/>
      <rect x="28" width="6" height="64" fill="#D4AF7A"/>
      <rect x="40" width="2.5" height="64" fill="#0B1D3A" opacity="0.75"/>
      <rect x="50" width="6" height="64" fill="#B5895A"/>
    </svg>`
  ),
  'mtf-crinkle-mocha': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#8E725B"/>
      <g fill="none" stroke="#F5EFE6" stroke-width="1.4" opacity="0.35">
        <path d="M0 10 Q16 6 32 10 T64 10"/>
        <path d="M0 22 Q16 18 32 22 T64 22"/>
        <path d="M0 34 Q16 30 32 34 T64 34"/>
        <path d="M0 46 Q16 42 32 46 T64 46"/>
        <path d="M0 58 Q16 54 32 58 T64 58"/>
      </g>
    </svg>`
  ),
} as const;
