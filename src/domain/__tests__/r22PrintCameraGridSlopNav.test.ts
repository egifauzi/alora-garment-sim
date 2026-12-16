import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { classifyCameraError } from '../../utils/cameraErrorHelper';
import { buildMonochromeRasterPdf, mmToPt } from '../../utils/pdfBinaryWriter';
import { shareThermalPdfWithGesture, THERMAL_PDF_SPECS } from '../../utils/thermalPdfShare';
import { detectIosStandaloneWebApp } from '../../components/shared/AloraPrintPortal';
import { PrintA4Modal } from '../../components/shared/PrintA4Modal';
import {
  THERMAL_PRESET_STORAGE_KEY,
  ThermalLabelModal,
} from '../../components/shared/ThermalLabelModal';
import { AloraStoreProvider } from '../../store/useAloraStore';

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

describe('R22 Mandatory Regression Guards: Camera, Simple Unified Print, Odd Grids, Anti-Slop & ERP Nav', () => {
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

  describe('2. Simple Unified Print & Multi-Size Thermal Guards', () => {
    it('supports all 4 thermal presets with 50x30mm default, localStorage persistence, z-[90], and clean footers', () => {
      expect(THERMAL_PRESET_STORAGE_KEY).toBe('alora_thermal_preset_v1');
      expect(thermalLabelModalSrc).toContain("defaultPreset = '50x30'");
      expect(thermalLabelModalSrc).toContain("'50x30', '40x30', '60x40', '100x50'");
      expect(thermalLabelModalSrc).toContain('alora_thermal_preset_v1');
      expect(thermalLabelModalSrc).toContain('z-[90]');
      expect(thermalLabelModalSrc).toContain('Cetak Label');
      expect(thermalLabelModalSrc).toContain('onSilentNoOp');
      expect(thermalLabelModalSrc).toContain(
        'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.',
      );

      expect(printA4ModalSrc).toContain('z-[90]');
      expect(printA4ModalSrc).toContain('Cetak Dokumen A4');
      expect(printA4ModalSrc).toContain('onSilentNoOp');
      expect(printA4ModalSrc).toContain(
        'Dialog cetak tidak terbuka otomatis. Buka halaman ini di Safari untuk cetak langsung ke printer.',
      );

      expect(gudangJadiSrc).toContain('defaultPreset="50x30"');
      expect(fabricMotifGridSrc).toContain('setPreviewMotif(null)');

      for (const src of [thermalLabelModalSrc, printA4ModalSrc]) {
        expect(src).not.toContain('PDF ');
        expect(src).not.toContain('Salin Tautan');
        expect(src).not.toContain('TANPA UAP');
        expect(src).not.toContain('TEMPEL SETELAH UAP DINGIN');
      }
      expect(printA4ModalSrc).toContain('Bagikan untuk Cetak');
      expect(printA4ModalSrc).toContain('shareA4PdfWithGesture');

      const thermalHtml = renderToStaticMarkup(
        React.createElement(ThermalLabelModal, {
          open: true,
          items: [{ qrCode: 'ALR-R-000101', title: 'Polkadot Navy', subtitle: '80 Yd • RAK-A1', metaRight: '80 YD' }],
          onClose: () => undefined,
        }),
      );
      expect(thermalHtml).toContain('50 x 30 mm');
      expect(thermalHtml).toContain('40 x 30 mm');
      expect(thermalHtml).toContain('60 x 40 mm');
      expect(thermalHtml).toContain('100 x 50 mm');
      expect(thermalHtml).toContain('Cetak Label');
      expect(thermalHtml).toContain('Tutup');
      expect(thermalHtml).not.toContain('PDF ');
      expect(thermalHtml).not.toContain('Bagikan');
      expect(thermalHtml).not.toContain('Salin Tautan');
      expect(thermalHtml).not.toContain('TANPA UAP');
      expect(thermalHtml).not.toContain('TEMPEL SETELAH UAP DINGIN');

      const a4Html = renderToStaticMarkup(
        React.createElement(
          AloraStoreProvider,
          null,
          React.createElement(PrintA4Modal, {
            open: true,
            documentTitle: 'Surat Jalan Uji',
            onClose: () => undefined,
            children: React.createElement('div', null, 'Isi A4'),
          }),
        ),
      );
      expect(a4Html).toContain('Cetak Dokumen A4');
      expect(a4Html).toContain('Tutup');
      expect(a4Html).not.toContain('PDF ');
      expect(a4Html).not.toContain('Bagikan');
      expect(a4Html).not.toContain('Salin Tautan');
      expect(a4Html).not.toContain('TANPA UAP');
      expect(a4Html).not.toContain('TEMPEL SETELAH UAP DINGIN');
    });

    it('initializes ThermalLabelModal preset from localStorage and adapts iOS standalone print/share & PDF output', async () => {
      expect(detectIosStandaloneWebApp()).toBe(false);
      expect(aloraPrintPortalSrc).toContain('window.print()');
      expect(aloraPrintPortalSrc).toContain('alora-print-portal');
      expect(aloraPrintPortalSrc).toContain('onSilentNoOp');
      expect(aloraPrintPortalSrc).toContain('700');
      expect(aloraPrintPortalSrc).not.toContain('sharePrintFilesWithGesture');
      expect(aloraPrintPortalSrc).not.toContain('copyCurrentUrlForSafari');

      const origNavigator = globalThis.navigator;
      const origWindow = (globalThis as { window?: unknown }).window;
      const mem = new Map<string, string>([[THERMAL_PRESET_STORAGE_KEY, '60x40']]);
      const fakeStorage = {
        get length() { return mem.size; },
        key: (i: number) => Array.from(mem.keys())[i] ?? null,
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => { mem.set(k, v); },
        removeItem: (k: string) => { mem.delete(k); },
        clear: () => { mem.clear(); },
      };

      try {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: { localStorage: fakeStorage, matchMedia: () => ({ matches: false }) },
        });

        const storedHtml = renderToStaticMarkup(
          React.createElement(ThermalLabelModal, {
            open: true,
            items: [{ qrCode: 'ALR-R-000102', title: 'Rayon Polos', subtitle: '60 Yd' }],
            onClose: () => undefined,
          }),
        );
        expect(storedHtml).toContain('width:60mm;height:40mm');

        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: {
            standalone: true,
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
          },
        });
        expect(detectIosStandaloneWebApp()).toBe(true);

        const iosThermalHtml = renderToStaticMarkup(
          React.createElement(ThermalLabelModal, { open: true, items: [{ qrCode: 'ALR-R-000102', title: 'Rayon Polos', subtitle: '60 Yd' }], onClose: () => undefined }),
        );
        expect(iosThermalHtml).toContain('Bagikan untuk Cetak');
        expect(iosThermalHtml).toContain('Tutup');
        expect(iosThermalHtml).not.toContain('Cetak Label');
        expect(iosThermalHtml).not.toContain('TANPA UAP');

        const iosA4Html = renderToStaticMarkup(
          React.createElement(AloraStoreProvider, null, React.createElement(PrintA4Modal, { open: true, documentTitle: 'Surat Jalan Uji', onClose: () => undefined, children: React.createElement('div', null, 'Isi A4') })),
        );
        expect(iosA4Html).toContain('Bagikan untuk Cetak');
        expect(iosA4Html).toContain('Tutup');
        expect(iosA4Html).not.toContain('Cetak Dokumen A4');
        expect(iosA4Html).not.toContain('Buka di Safari');

        const pdfBytes = buildMonochromeRasterPdf([{ widthPx: 591, heightPx: 354, widthMm: 50, heightMm: 30, bitPackedRows: new Uint8Array(Math.ceil(591 / 8) * 354) }]);
        const pdfText = new TextDecoder('latin1').decode(pdfBytes);
        expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
        expect(pdfText).toContain(`/MediaBox [0 0 ${mmToPt(50).toFixed(2)} ${mmToPt(30).toFixed(2)}]`);
        expect(pdfText).toContain('/DeviceGray /BitsPerComponent 1');
        expect(THERMAL_PDF_SPECS['100x50']).toMatchObject({ widthMm: 100, heightMm: 50, widthPx: 1181, heightPx: 591 });
        const sampleFile = new File([pdfBytes.slice()], 'test-50x30.pdf', { type: 'application/pdf' });
        expect(await shareThermalPdfWithGesture(sampleFile, 'Uji')).toBe('unsupported');
        Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { canShare: () => true, share: async () => undefined } });
        expect(await shareThermalPdfWithGesture(sampleFile, 'Uji')).toBe('shared');
        Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { canShare: () => true, share: async () => { throw new DOMException('Cancelled', 'AbortError'); } } });
        expect(await shareThermalPdfWithGesture(sampleFile, 'Uji')).toBe('cancelled');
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
