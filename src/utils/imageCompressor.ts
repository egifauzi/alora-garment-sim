export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export const INVENTORY_SAMPLE_MAX_DIMENSION = 480;
export const INVENTORY_SAMPLE_WEBP_QUALITY = 0.72;
export const INVENTORY_SAMPLE_TARGET_BYTES = 25 * 1024;

/**
 * Client-side WebP compressor for motif & sample model photos (<= 900px).
 * Keeps browser storage & Supabase bucket payloads lightweight on factory Wi-Fi/4G.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 900,
  quality = 0.78
): Promise<CompressedImageResult> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas 2D context tidak tersedia.');
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const mimeType = 'image/webp';
  const dataUrl = canvas.toDataURL(mimeType, quality);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal mengompresi foto produk/motif.'));
      },
      mimeType,
      quality
    );
  });

  return {
    blob,
    dataUrl,
    width,
    height,
    sizeBytes: blob.size,
  };
}

/**
 * Compact 480px WebP q0.72 compressor for optional per-SKU inventory sample photos.
 */
export async function compressInventorySamplePhoto(
  file: File
): Promise<CompressedImageResult> {
  return compressImageFile(
    file,
    INVENTORY_SAMPLE_MAX_DIMENSION,
    INVENTORY_SAMPLE_WEBP_QUALITY
  );
}
