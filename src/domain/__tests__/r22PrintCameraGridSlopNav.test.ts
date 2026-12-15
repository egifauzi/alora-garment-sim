import { describe, expect, it } from 'vitest';
import { classifyCameraError } from '../../utils/cameraErrorHelper';
import {
  buildA4DomVectorPdf,
  buildMonochromeRasterPdf,
  mmToPt,
  wrapZlibStoredDeflate,
} from '../../utils/pdfBinaryWriter';
import { THERMAL_PRESET_SPECS } from '../../utils/thermalStickerRenderer';
import {
  detectIosStandaloneWebApp,
  sharePrintFilesWithGesture,
} from '../../components/shared/AloraPrintPortal';

import lazyQrCameraSrc from '../../components/shared/LazyQrCamera.tsx?raw';
import thermalLabelModalSrc from '../../components/shared/ThermalLabelModal.tsx?raw';
import printA4ModalSrc from '../../components/shared/PrintA4Modal.tsx?raw';
import aloraPrintPortalSrc from '../../components/shared/AloraPrintPortal.tsx?raw';
import gudangJadiSrc from '../../features/gudang-jadi/GudangJadiPage.tsx?raw';
import fabricMotifGridSrc from '../../features/gudang-kain/FabricMotifSummaryGrid.tsx?raw';
import zeroDriftSrc from '../../features/finance-hpp/ZeroDriftAssetTab.tsx?raw';
import roleHomeSrc from '../../features/dashboard/RoleWorkspaceHomeSection.tsx?raw';
import insightsStripSrc from '../../features/dashboard/OperationalInsightsStrip.tsx?raw';
import spkMonitorSrc from '../../features/dashboard/WarehouseSpkMonitorPanel.tsx?raw';
import execBannerSrc from '../../features/dashboard/ExecutiveAssetBanner.tsx?raw';
import execHomeDomainSrc from '../../domain/roleWorkspaceHomeExec.ts?raw';
import topNavSrc from '../../features/auth/TopNavHeader.tsx?raw';

const decodeLatin1 = (bytes: Uint8Array): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
};

describe('R22 Mandatory Regression Guards: Camera, iOS Standalone Print, Odd Grids, Anti-Slop & ERP Nav', () => {
  describe('1. WebKit QR Camera Guards', () => {
    it('classifies plain-object react-qr-scanner errors and DOMExceptions across all 8 error kinds', () => {
      const insecure = classifyCameraError(null, { isSecureContext: false, hasMediaDevices: true });
      expect(insecure.kind).toBe('insecure_context');
      expect(insecure.message.toLowerCase()).toContain('https');

      const unsupported = classifyCameraError(null, { isSecureContext: true, hasMediaDevices: false });
      expect(unsupported.kind).toBe('unsupported');

      const permStandalone = classifyCameraError(
        { kind: 'permission', message: 'NotAllowedError', cause: { name: 'NotAllowedError' } },
        { isSecureContext: true, hasMediaDevices: true, isStandalone: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' },
      );
      expect(permStandalone.kind).toBe('permission_denied');
      expect(permStandalone.steps.join(' ')).toContain('Pengaturan');

      const permMacSafari = classifyCameraError(
        new DOMException('Permission denied', 'NotAllowedError'),
        { isSecureContext: true, hasMediaDevices: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15' },
      );
      expect(permMacSafari.kind).toBe('permission_denied');
      expect(permMacSafari.steps.join(' ')).toContain('Safari');

      expect(classifyCameraError({ kind: 'overconstrained', message: 'OverconstrainedError' }).kind).toBe('overconstrained');
      expect(classifyCameraError(new DOMException('Missing', 'NotFoundError')).kind).toBe('not_found');
      expect(classifyCameraError(new DOMException('Busy', 'NotReadableError')).kind).toBe('in_use');
      expect(classifyCameraError({ kind: 'timeout', message: 'start timeout' }).kind).toBe('timeout');
    });

    it('bundles local zxing_reader.wasm, removes min:640 constraints, and uses 10s timeout', () => {
      expect(lazyQrCameraSrc).toContain('zxing_reader.wasm?url');
      expect(lazyQrCameraSrc).toContain('setZXingModuleOverrides');
      expect(lazyQrCameraSrc).toContain('startTimeoutMs={10000}');
      expect(lazyQrCameraSrc).toContain('classifyCameraError');
      expect(lazyQrCameraSrc).toContain('Coba Lagi Kamera');
      expect(lazyQrCameraSrc).not.toContain('fastly.jsdelivr.net');
      expect(lazyQrCameraSrc).not.toMatch(/width:\s*\{\s*min:/);
      expect(lazyQrCameraSrc).not.toContain('permissions.query');
    });
  });

  describe('2. iOS Standalone Print & Multi-Size Thermal Guards', () => {
    it('supports all 4 thermal presets with 50x30mm as default and exact 300-DPI dimensions', () => {
      expect(Object.keys(THERMAL_PRESET_SPECS)).toEqual(['50x30', '40x30', '60x40', '100x50']);
      expect(THERMAL_PRESET_SPECS['50x30']).toMatchObject({ widthMm: 50, heightMm: 30, widthPx: 591, heightPx: 354 });
      expect(THERMAL_PRESET_SPECS['40x30']).toMatchObject({ widthMm: 40, heightMm: 30, widthPx: 472, heightPx: 354 });
      expect(THERMAL_PRESET_SPECS['60x40']).toMatchObject({ widthMm: 60, heightMm: 40, widthPx: 709, heightPx: 472 });
      expect(THERMAL_PRESET_SPECS['100x50']).toMatchObject({ widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591 });

      expect(thermalLabelModalSrc).toContain("defaultPreset = '50x30'");
      expect(thermalLabelModalSrc).toContain('z-[90]');
      expect(gudangJadiSrc).toContain('defaultPreset="50x30"');
      expect(fabricMotifGridSrc).toContain('setPreviewMotif(null)');
      expect(printA4ModalSrc).toContain('z-[90]');
    });

    it('produces valid RFC 1950 zlib streams and exact PDF 1.4 MediaBox for all 4 thermal sizes and A4', () => {
      const sample = new Uint8Array(70000);
      for (let i = 0; i < sample.length; i += 1) sample[i] = i % 251;
      const wrapped = wrapZlibStoredDeflate(sample);
      expect(wrapped[0]).toBe(0x78);
      expect(wrapped[1]).toBe(0x01);
      // 2 stored blocks (65535 + 4465): 2 header + 2*5 block headers + 70000 data + 4 Adler-32 = 70016
      expect(wrapped.length).toBe(2 + 10 + 70000 + 4);
      expect(wrapped[2]).toBe(0x00); // first block BFINAL=0, stored
      expect(wrapped[2 + 5 + 65535]).toBe(0x01); // final block BFINAL=1, stored

      for (const spec of Object.values(THERMAL_PRESET_SPECS)) {
        const rowBytes = Math.ceil(spec.widthPx / 8);
        const bits = new Uint8Array(rowBytes * spec.heightPx).fill(0xff);
        const pdf = buildMonochromeRasterPdf([
          { widthPx: spec.widthPx, heightPx: spec.heightPx, widthMm: spec.widthMm, heightMm: spec.heightMm, bitPackedRows: bits },
        ]);
        const text = decodeLatin1(pdf);
        expect(text.startsWith('%PDF-1.4')).toBe(true);
        expect(text).toContain(`/MediaBox [0 0 ${mmToPt(spec.widthMm).toFixed(2)} ${mmToPt(spec.heightMm).toFixed(2)}]`);
        expect(text).toContain('%%EOF');
      }

      const a4Pdf = buildA4DomVectorPdf({ title: 'Surat Jalan Uji', rootEl: null });
      const a4Text = decodeLatin1(a4Pdf);
      expect(a4Text.startsWith('%PDF-1.4')).toBe(true);
      expect(a4Text).toContain('/MediaBox [0 0 595.28 841.89]');
      expect(a4Text).toContain('%%EOF');
    });

    it('detects iOS standalone mode and maps navigator.share resolved, AbortError, and unsupported outcomes synchronously', async () => {
      expect(detectIosStandaloneWebApp()).toBe(false);
      expect(aloraPrintPortalSrc).toMatch(/\.share\(/);
      expect(aloraPrintPortalSrc).toContain('AbortError');
      expect(aloraPrintPortalSrc).toContain('onSilentNoOp');

      const origNavigator = globalThis.navigator;
      const origWindow = (globalThis as { window?: unknown }).window;
      const sampleFile = new File(['%PDF-1.4'], 'stiker-50x30.pdf', { type: 'application/pdf' });
      try {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: { matchMedia: () => ({ matches: false }) },
        });
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: {
            standalone: true,
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
            canShare: () => true,
            share: () => Promise.resolve(),
          },
        });
        expect(detectIosStandaloneWebApp()).toBe(true);
        expect(await sharePrintFilesWithGesture([sampleFile], 'Stiker Alora')).toBe('shared');

        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: {
            standalone: true,
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
            canShare: () => true,
            share: () => Promise.reject(new DOMException('Cancelled by user', 'AbortError')),
          },
        });
        expect(await sharePrintFilesWithGesture([sampleFile], 'Stiker Alora')).toBe('cancelled');

        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: { standalone: true, userAgent: 'Mozilla/5.0 (iPhone)' },
        });
        expect(await sharePrintFilesWithGesture([sampleFile], 'Stiker Alora')).toBe('unsupported');
      } finally {
        Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNavigator });
        if (origWindow === undefined) {
          delete (globalThis as { window?: unknown }).window;
        } else {
          Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
        }
      }
    });
  });

  describe('3. Global Odd Card Grid, Anti-Slop Sweep & ERP TopNav Guards', () => {
    it('fills odd trailing cards horizontally across ZeroDriftAssetTab and dashboard strips', () => {
      expect(zeroDriftSrc).toContain('col-span-2 lg:col-span-3');
      expect(zeroDriftSrc).toContain('alora-odd-last-full');
      expect(roleHomeSrc).toContain('alora-odd-last-full');
      expect(insightsStripSrc).toContain('alora-odd-last-full');
      expect(spkMonitorSrc).toContain('alora-odd-last-full');
    });

    it('removes static Hitungan Potong Cocok / Unit Seimbang 100% slop and keeps ERP nav icons + dividers', () => {
      expect(execBannerSrc).not.toContain('Hitungan Potong Cocok');
      expect(execBannerSrc).not.toContain('Unit Seimbang 100%');
      expect(execBannerSrc).toContain('!p.unitBalanced');

      expect(execHomeDomainSrc.toLowerCase()).not.toContain('seimbang penuh');
      expect(execHomeDomainSrc.toLowerCase()).not.toContain('terrekonsiliasi penuh');

      expect(topNavSrc).toContain('strokeWidth={1.85}');
      expect(topNavSrc).toContain('data-alora-glide-pill="true"');
      expect(topNavSrc).toContain('LayoutGrid');
      expect(topNavSrc).toContain('ClipboardList');
    });
  });
});
