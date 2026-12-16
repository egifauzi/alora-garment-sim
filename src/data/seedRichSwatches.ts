import { SEED_MODEL_SWATCHES, SEED_MOTIF_SWATCHES } from './seedSwatches';

const toSvgDataUri = (svg: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;

export const RICH_MODEL_SWATCHES = {
  ...SEED_MODEL_SWATCHES,
  'MDL-SFR': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F5F3EC"/>
      <path d="M24 11 H40 L48 21 L44 27 L40 23 L46 53 H18 L24 23 L20 27 L16 21 Z" fill="#0B1D3A"/>
      <path d="M19 42 H45" stroke="#D4AF7A" stroke-width="1.5" stroke-dasharray="3 2"/>
      <circle cx="32" cy="18" r="1.5" fill="#D4AF7A"/>
      <circle cx="32" cy="25" r="1.5" fill="#D4AF7A"/>
      <circle cx="32" cy="32" r="1.5" fill="#D4AF7A"/>
    </svg>`
  ),
  'MDL-KNN': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#EAE6DD"/>
      <path d="M22 14 L27 11 H37 L42 14 L51 24 L45 30 L41 25 V48 H23 V25 L19 30 L13 24 Z" fill="#5D7563"/>
      <rect x="27" y="10" width="10" height="4" rx="1.5" fill="#0B1D3A"/>
      <circle cx="32" cy="20" r="1.6" fill="#FAF9F5"/>
      <circle cx="32" cy="28" r="1.6" fill="#FAF9F5"/>
      <circle cx="32" cy="36" r="1.6" fill="#FAF9F5"/>
    </svg>`
  ),
  'MDL-ZHR': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <path d="M24 11 H40 L50 23 L45 30 L40 24 L46 54 H18 L24 24 L19 30 L14 23 Z" fill="#D4AF7A"/>
      <line x1="32" y1="13" x2="32" y2="33" stroke="#0B1D3A" stroke-width="1.8"/>
    </svg>`
  ),
  'MDL-ARM': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#FAF9F5"/>
      <rect x="20" y="13" width="24" height="6" rx="2" fill="#0B1D3A"/>
      <path d="M20 19 H44 L47 53 H35 L32 31 L29 53 H17 Z" fill="#8E725B"/>
      <line x1="22" y1="16" x2="42" y2="16" stroke="#D4AF7A" stroke-width="1.4" stroke-dasharray="2 2"/>
    </svg>`
  ),
  'MDL-KML': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#F5F3EC"/><path d="M23 12 H41 L49 23 L44 29 L40 24 L43 52 H21 L24 24 L20 29 L15 23 Z" fill="#1F4D3A"/><line x1="28" y1="30" x2="26" y2="51" stroke="#D4AF7A" stroke-width="1.2"/><line x1="36" y1="30" x2="38" y2="51" stroke="#D4AF7A" stroke-width="1.2"/><circle cx="32" cy="18" r="1.4" fill="#FAF9F5"/><circle cx="32" cy="24" r="1.4" fill="#FAF9F5"/></svg>`
  ),
  'MDL-RNI': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#EAE6DD"/><path d="M25 10 H39 L48 22 L43 28 L40 23 L48 54 H16 L24 23 L21 28 L16 22 Z" fill="#6F8672"/><path d="M20 38 Q32 43 44 38" fill="none" stroke="#FAF9F5" stroke-width="1.6"/></svg>`
  ),
} as const;

export const RICH_MOTIF_SWATCHES = {
  ...SEED_MOTIF_SWATCHES,
  'mtf-paisley-terracotta': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#9C624A"/>
      <circle cx="20" cy="20" r="8" fill="none" stroke="#F5EFE6" stroke-width="2"/>
      <circle cx="20" cy="20" r="3" fill="#D4AF7A"/>
      <circle cx="46" cy="44" r="8" fill="none" stroke="#F5EFE6" stroke-width="2"/>
      <circle cx="46" cy="44" r="3" fill="#D4AF7A"/>
    </svg>`
  ),
  'mtf-abstrak-olive': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#4A5D4E"/>
      <path d="M12 48 Q20 20 44 14 Q38 38 12 48 Z" fill="#EAE6DD" opacity="0.88"/>
      <path d="M34 54 Q42 36 56 32 Q50 50 34 54 Z" fill="#D4AF7A" opacity="0.85"/>
    </svg>`
  ),
  'mtf-crinkle-hitam': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#18202C"/>
      <g fill="none" stroke="#D4AF7A" stroke-width="1.2" opacity="0.32">
        <path d="M0 14 Q16 10 32 14 T64 14"/>
        <path d="M0 32 Q16 28 32 32 T64 32"/>
        <path d="M0 50 Q16 46 32 50 T64 50"/>
      </g>
    </svg>`
  ),
  'mtf-crinkle-dusty': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#A67B7E"/>
      <g fill="none" stroke="#FAF9F5" stroke-width="1.3" opacity="0.4">
        <path d="M0 16 Q16 12 32 16 T64 16"/>
        <path d="M0 34 Q16 30 32 34 T64 34"/>
        <path d="M0 52 Q16 48 32 52 T64 52"/>
      </g>
    </svg>`
  ),
  'mtf-poplin-kotak': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#FAF9F5"/>
      <g fill="#0B1D3A" opacity="0.22">
        <rect x="0" y="0" width="64" height="12"/><rect x="0" y="26" width="64" height="12"/><rect x="0" y="52" width="64" height="12"/>
        <rect x="0" y="0" width="12" height="64"/><rect x="26" y="0" width="12" height="64"/><rect x="52" y="0" width="12" height="64"/>
      </g>
    </svg>`
  ),
  'mtf-poplin-salur': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#E5ECF2"/>
      <g fill="#152C52" opacity="0.7">
        <rect x="8" width="3" height="64"/><rect x="20" width="3" height="64"/>
        <rect x="32" width="3" height="64"/><rect x="44" width="3" height="64"/><rect x="56" width="3" height="64"/>
      </g>
    </svg>`
  ),
  'mtf-linen-oat': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#DFD6C5"/>
      <g stroke="#928A7A" stroke-width="1" opacity="0.45">
        <line x1="0" y1="16" x2="64" y2="16"/><line x1="0" y1="32" x2="64" y2="32"/><line x1="0" y1="48" x2="64" y2="48"/>
        <line x1="16" y1="0" x2="16" y2="64"/><line x1="32" y1="0" x2="32" y2="64"/><line x1="48" y1="0" x2="48" y2="64"/>
      </g>
    </svg>`
  ),
  'mtf-linen-espresso': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#4E3B2C"/>
      <g stroke="#D8C7AE" stroke-width="1" opacity="0.35">
        <line x1="0" y1="16" x2="64" y2="16"/><line x1="0" y1="32" x2="64" y2="32"/><line x1="0" y1="48" x2="64" y2="48"/>
        <line x1="16" y1="0" x2="16" y2="64"/><line x1="32" y1="0" x2="32" y2="64"/><line x1="48" y1="0" x2="48" y2="64"/>
      </g>
    </svg>`
  ),
  'mtf-shakila-emerald': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#1F4D3A"/>
      <line x1="0" y1="64" x2="64" y2="0" stroke="#D4AF7A" stroke-width="6" opacity="0.4"/>
      <line x1="-16" y1="48" x2="48" y2="-16" stroke="#FAF9F5" stroke-width="2" opacity="0.3"/>
    </svg>`
  ),
  'mtf-shakila-champagne': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#DFC9A6"/>
      <line x1="0" y1="64" x2="64" y2="0" stroke="#FAF9F5" stroke-width="6" opacity="0.45"/>
      <line x1="-16" y1="48" x2="48" y2="-16" stroke="#B5895A" stroke-width="2" opacity="0.35"/>
    </svg>`
  ),
  'mtf-poplin-floral': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#FAF7F0"/><g fill="#0B1D3A" opacity="0.78"><circle cx="16" cy="18" r="4"/><circle cx="48" cy="16" r="3.5"/><circle cx="32" cy="34" r="4.5"/><circle cx="18" cy="50" r="3.5"/><circle cx="46" cy="48" r="4"/></g><g fill="#D4AF7A"><circle cx="16" cy="18" r="1.5"/><circle cx="32" cy="34" r="1.7"/><circle cx="46" cy="48" r="1.5"/></g></svg>`
  ),
  'mtf-linen-terracotta': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#A95C42"/><g stroke="#F5EFE6" stroke-width="1" opacity="0.32"><line x1="0" y1="16" x2="64" y2="16"/><line x1="0" y1="32" x2="64" y2="32"/><line x1="0" y1="48" x2="64" y2="48"/><line x1="16" y1="0" x2="16" y2="64"/><line x1="32" y1="0" x2="32" y2="64"/><line x1="48" y1="0" x2="48" y2="64"/></g></svg>`
  ),
  'mtf-crinkle-sage': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#7D9380"/><g fill="none" stroke="#FAF9F5" stroke-width="1.3" opacity="0.4"><path d="M0 15 Q16 11 32 15 T64 15"/><path d="M0 32 Q16 28 32 32 T64 32"/><path d="M0 49 Q16 45 32 49 T64 49"/></g></svg>`
  ),
  'mtf-shakila-navy': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0E2444"/><line x1="0" y1="64" x2="64" y2="0" stroke="#D4AF7A" stroke-width="5" opacity="0.35"/><line x1="12" y1="64" x2="64" y2="12" stroke="#FAF9F5" stroke-width="1.5" opacity="0.25"/></svg>`
  ),
} as const;

export const RICH_INVENTORY_SWATCHES = {
  'ACC-KNC-14': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F5F3EC"/>
      <circle cx="32" cy="32" r="17" fill="#0B1D3A" stroke="#D4AF7A" stroke-width="2"/>
      <circle cx="27" cy="27" r="2.2" fill="#FAF9F5"/><circle cx="37" cy="27" r="2.2" fill="#FAF9F5"/>
      <circle cx="27" cy="37" r="2.2" fill="#FAF9F5"/><circle cx="37" cy="37" r="2.2" fill="#FAF9F5"/>
    </svg>`
  ),
  'ACC-KNC-12': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <circle cx="32" cy="32" r="15" fill="#FAF9F5" stroke="#D4AF7A" stroke-width="3"/>
      <circle cx="32" cy="32" r="4" fill="#D4AF7A"/>
    </svg>`
  ),
  'ACC-ZIP-25': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#EAE6DD"/>
      <rect x="27" y="10" width="10" height="44" rx="2" fill="#7A5A43"/>
      <line x1="32" y1="12" x2="32" y2="52" stroke="#D4AF7A" stroke-width="3" stroke-dasharray="3 2"/>
      <rect x="28" y="16" width="8" height="9" rx="2" fill="#0B1D3A"/>
    </svg>`
  ),
  'ACC-BNG-402': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#FAF9F5"/>
      <polygon points="24,16 40,16 44,50 20,50" fill="#0B1D3A"/>
      <rect x="27" y="10" width="10" height="6" rx="1" fill="#B5895A"/>
      <rect x="18" y="50" width="28" height="4" rx="1" fill="#B5895A"/>
    </svg>`
  ),
  'KEM-HTG-ALR': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#EAE6DD"/>
      <path d="M22 14 H42 L46 22 V52 H18 V22 Z" fill="#0B1D3A"/>
      <circle cx="32" cy="21" r="2.5" fill="#EAE6DD"/>
      <rect x="24" y="31" width="16" height="2.5" fill="#D4AF7A"/>
      <rect x="26" y="37" width="12" height="2" fill="#F5EFE6"/>
    </svg>`
  ),
  'KEM-PLB-3040': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F5F3EC"/>
      <rect x="17" y="12" width="30" height="40" rx="3" fill="#FFFFFF" stroke="#928A7A" stroke-width="2"/>
      <line x1="17" y1="19" x2="47" y2="19" stroke="#0B1D3A" stroke-width="1.5" stroke-dasharray="3 2"/>
    </svg>`
  ),
  'SPR-JRM-DB1': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <line x1="18" y1="48" x2="46" y2="16" stroke="#FAF9F5" stroke-width="3" stroke-linecap="round"/>
      <circle cx="43" cy="19" r="2" fill="#D4AF7A"/>
    </svg>`
  ),
  'SPR-OLI-1L': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#EAE6DD"/>
      <rect x="21" y="22" width="22" height="30" rx="4" fill="#0B1D3A"/>
      <rect x="27" y="13" width="10" height="9" rx="2" fill="#B5895A"/>
      <circle cx="32" cy="37" r="5" fill="#D4AF7A"/>
    </svg>`
  ),
  'ACC-KNC-BTK': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F5F3EC"/>
      <circle cx="32" cy="32" r="16" fill="#8E725B" stroke="#5D4632" stroke-width="2"/>
      <circle cx="27" cy="27" r="2" fill="#F5EFE6"/><circle cx="37" cy="27" r="2" fill="#F5EFE6"/>
      <circle cx="27" cy="37" r="2" fill="#F5EFE6"/><circle cx="37" cy="37" r="2" fill="#F5EFE6"/>
    </svg>`
  ),
  'ACC-TLK-05': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <path d="M14 44 Q32 12 50 44" fill="none" stroke="#7A1F2B" stroke-width="5" stroke-linecap="round"/>
      <circle cx="50" cy="44" r="4" fill="#D4AF7A"/>
    </svg>`
  ),
  'ACC-RND-03': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#FAF9F5"/>
      <g fill="none" stroke="#B5895A" stroke-width="2">
        <path d="M8 24 q4 -8 8 0 q4 8 8 0 q4 -8 8 0 q4 8 8 0 q4 -8 8 0"/>
        <path d="M8 42 q4 -8 8 0 q4 8 8 0 q4 -8 8 0 q4 8 8 0 q4 -8 8 0"/>
      </g>
    </svg>`
  ),
  'SPR-SKC-01': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#EAE6DD"/>
      <circle cx="32" cy="32" r="14" fill="none" stroke="#0B1D3A" stroke-width="3"/>
      <circle cx="32" cy="32" r="5" fill="#B5895A"/>
      <line x1="32" y1="18" x2="32" y2="27" stroke="#0B1D3A" stroke-width="3"/>
    </svg>`
  ),
  'SPR-PSO-08': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#0B1D3A"/>
      <circle cx="32" cy="32" r="16" fill="#C0C6CE" stroke="#D4AF7A" stroke-width="2"/>
      <circle cx="32" cy="32" r="4" fill="#0B1D3A"/>
    </svg>`
  ),
  'SPR-DNM-SV1': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#F5F3EC"/>
      <rect x="16" y="20" width="32" height="24" rx="5" fill="#0B1D3A"/>
      <circle cx="32" cy="32" r="6" fill="#D4AF7A"/>
      <rect x="24" y="46" width="16" height="4" rx="2" fill="#B5895A"/>
    </svg>`
  ),
  'SPR-LMP-LED': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <rect width="64" height="64" rx="10" fill="#18202C"/>
      <rect x="14" y="27" width="36" height="10" rx="5" fill="#FAF9F5"/>
      <g fill="#D4AF7A"><circle cx="22" cy="32" r="2"/><circle cx="32" cy="32" r="2"/><circle cx="42" cy="32" r="2"/></g>
    </svg>`
  ),
  'ACC-RND-MTR': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#F5F3EC"/><path d="M10 26 q5 -9 10 0 t10 0 t10 0 t14 0" fill="none" stroke="#0B1D3A" stroke-width="2.2"/><path d="M10 40 q5 -9 10 0 t10 0 t10 0 t14 0" fill="none" stroke="#B5895A" stroke-width="2.2"/></svg>`
  ),
  'ACC-LBL-SZ': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#EAE6DD"/><rect x="14" y="20" width="36" height="24" rx="4" fill="#0B1D3A"/><text x="32" y="36" text-anchor="middle" font-size="11" font-family="sans-serif" fill="#D4AF7A" font-weight="bold">S-XL</text></svg>`
  ),
  'KEM-STG-ALR': toSvgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="10" fill="#FAF9F5"/><circle cx="32" cy="32" r="17" fill="#FFFFFF" stroke="#0B1D3A" stroke-width="3"/><circle cx="32" cy="32" r="7" fill="#EAE6DD" stroke="#B5895A" stroke-width="2"/></svg>`
  ),
} as const;
