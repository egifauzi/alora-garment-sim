import type { InventoryCategory } from '../../types';

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

const AKSESORIS_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="12" fill="#FAF9F5"/>
  <circle cx="28" cy="34" r="16" fill="#0B1D3A" stroke="#B5895A" stroke-width="2.5"/>
  <circle cx="28" cy="34" r="11" stroke="#D4AF7A" stroke-width="1.2" stroke-dasharray="2 2"/>
  <circle cx="23.5" cy="29.5" r="2.2" fill="#FAF9F5"/>
  <circle cx="32.5" cy="29.5" r="2.2" fill="#FAF9F5"/>
  <circle cx="23.5" cy="38.5" r="2.2" fill="#FAF9F5"/>
  <circle cx="32.5" cy="38.5" r="2.2" fill="#FAF9F5"/>
  <path d="M23.5 29.5L32.5 38.5M32.5 29.5L23.5 38.5" stroke="#B5895A" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M44 16H54V30H44V16Z" rx="2" fill="#B5895A"/>
  <path d="M42 14H56M42 32H56" stroke="#0B1D3A" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M44 20H54M44 24H54M44 28H54" stroke="#FAF9F5" stroke-width="1.2"/>
</svg>`;

const KEMASAN_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="12" fill="#FAF9F5"/>
  <path d="M14 23L32 14L50 23V43L32 52L14 43V23Z" fill="#0B1D3A" stroke="#B5895A" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M14 23L32 32L50 23" stroke="#D4AF7A" stroke-width="2" stroke-linejoin="round"/>
  <path d="M32 32V52" stroke="#D4AF7A" stroke-width="2" stroke-linecap="round"/>
  <path d="M23 18.5L41 27.5V35L36 33V29.5L23 23" fill="#B5895A"/>
  <rect x="20" y="38" width="8" height="4" rx="1" fill="#FAF9F5" fill-opacity="0.85"/>
</svg>`;

const SPAREPART_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="12" fill="#FAF9F5"/>
  <circle cx="30" cy="36" r="11" fill="#0B1D3A" stroke="#B5895A" stroke-width="2.5"/>
  <circle cx="30" cy="36" r="4.5" fill="#FAF9F5" stroke="#B5895A" stroke-width="1.8"/>
  <path d="M30 21V25M30 47V51M15 36H19M41 36H45M19.4 25.4L22.2 28.2M37.8 43.8L40.6 46.6M40.6 25.4L37.8 28.2M22.2 43.8L19.4 46.6" stroke="#0B1D3A" stroke-width="3" stroke-linecap="round"/>
  <path d="M47 13L38 26" stroke="#B5895A" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="48.5" cy="11.5" r="2.2" stroke="#0B1D3A" stroke-width="1.8" fill="#FAF9F5"/>
</svg>`;

export const INVENTORY_CATEGORY_ICON_URIS: Record<InventoryCategory, string> = {
  aksesoris: encodeSvgDataUri(AKSESORIS_SVG),
  kemasan: encodeSvgDataUri(KEMASAN_SVG),
  sparepart: encodeSvgDataUri(SPAREPART_SVG),
};

export function getInventoryCategoryIconUri(category: InventoryCategory): string {
  return INVENTORY_CATEGORY_ICON_URIS[category] ?? INVENTORY_CATEGORY_ICON_URIS.aksesoris;
}

export function resolveInventorySampleSrc(
  photoUrl: string | undefined,
  category: InventoryCategory,
): string {
  const trimmed = photoUrl?.trim();
  if (trimmed && trimmed.length > 0) {
    return trimmed;
  }
  return getInventoryCategoryIconUri(category);
}
