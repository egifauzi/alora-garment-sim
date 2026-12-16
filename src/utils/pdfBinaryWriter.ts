const ADLER_MOD = 65521;
const MAX_STORED_BLOCK = 65535;
const encoder = new TextEncoder();
const enc = (s: string): Uint8Array => encoder.encode(s);

export interface MonochromeRasterPage {
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  bitPackedRows: Uint8Array;
}

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function wrapZlibStoredDeflate(raw: Uint8Array): Uint8Array {
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_STORED_BLOCK));
  const out = new Uint8Array(2 + blockCount * 5 + raw.length + 4);
  out[0] = 0x78;
  out[1] = 0x01;

  let pos = 2;
  let offset = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(MAX_STORED_BLOCK, raw.length - offset);
    const nlen = (~len) & 0xffff;
    out[pos++] = b === blockCount - 1 ? 0x01 : 0x00;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(offset, offset + len), pos);
      pos += len;
      offset += len;
    }
  }

  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < raw.length; i += 1) {
    s1 = (s1 + raw[i]) % ADLER_MOD;
    s2 = (s2 + s1) % ADLER_MOD;
  }
  out[pos++] = (s2 >>> 8) & 0xff;
  out[pos++] = s2 & 0xff;
  out[pos++] = (s1 >>> 8) & 0xff;
  out[pos] = s1 & 0xff;
  return out;
}

interface PdfObjectEntry {
  id: number;
  parts: readonly Uint8Array[];
}

function assemblePdf14(objects: readonly PdfObjectEntry[], rootId: number): Uint8Array {
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;
  const push = (bytes: Uint8Array): void => {
    chunks.push(bytes);
    byteOffset += bytes.length;
  };

  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const sorted = [...objects].sort((a, b) => a.id - b.id);
  const maxId = sorted.length > 0 ? sorted[sorted.length - 1].id : rootId;
  const offsets = new Array<number>(maxId + 1).fill(0);

  for (const obj of sorted) {
    offsets[obj.id] = byteOffset;
    push(enc(`${obj.id} 0 obj\n`));
    for (const part of obj.parts) push(part);
    push(enc('\nendobj\n'));
  }

  const xrefOffset = byteOffset;
  const xrefLines = [`xref\n0 ${maxId + 1}\n0000000000 65535 f \n`];
  for (let id = 1; id <= maxId; id += 1) {
    const off = offsets[id];
    xrefLines.push(`${String(off).padStart(10, '0')} 00000 ${off > 0 ? 'n' : 'f'} \n`);
  }
  push(enc(xrefLines.join('')));
  push(enc(`trailer\n<< /Size ${maxId + 1} /Root ${rootId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));

  const result = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return result;
}

export function buildMonochromeRasterPdf(pages: readonly MonochromeRasterPage[]): Uint8Array {
  const objects: PdfObjectEntry[] = [];
  const pageIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const p = pages[i];
    const imgId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const pageId = 5 + i * 3;
    pageIds.push(pageId);

    const wPt = mmToPt(p.widthMm).toFixed(2);
    const hPt = mmToPt(p.heightMm).toFixed(2);
    const compressed = wrapZlibStoredDeflate(p.bitPackedRows);
    const content = enc(`q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`);

    objects.push(
      {
        id: imgId,
        parts: [
          enc(
            `<< /Type /XObject /Subtype /Image /Width ${p.widthPx} /Height ${p.heightPx} /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [0 1] /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
          ),
          compressed,
          enc('\nendstream'),
        ],
      },
      { id: contentId, parts: [enc(`<< /Length ${content.length} >>\nstream\n`), content, enc('endstream')] },
      {
        id: pageId,
        parts: [
          enc(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`,
          ),
        ],
      },
    );
  }

  objects.push(
    { id: 1, parts: [enc('<< /Type /Catalog /Pages 2 0 R >>')] },
    { id: 2, parts: [enc(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)] },
  );
  return assemblePdf14(objects, 1);
}
