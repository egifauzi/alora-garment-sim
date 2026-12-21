import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createRichDemoAloraState } from '../../data/seedIndex';
import { RejectQuarantineCard } from '../../features/produksi-wip/RejectQuarantineCard';
import { FabricPausedSpkNotice } from '../../features/gudang-kain/FabricPausedSpkNotice';
import { FabricReturPickupBanner } from '../../features/gudang-kain/FabricReturPickupBanner';
import { applyUpdateRejectDisposition } from '../../store/rejectDispositionActions';
import type { FabricRoll, ProductionSpk } from '../../types';
import rejectCardSrc from '../../features/produksi-wip/RejectQuarantineCard.tsx?raw';
import rejectActionsSrc from '../../store/rejectDispositionActions.ts?raw';
import insightsSrc from '../../features/dashboard/OperationalInsightsStrip.tsx?raw';
import roleHomeSrc from '../../features/dashboard/RoleWorkspaceHomeSection.tsx?raw';
import pausedNoticeSrc from '../../features/gudang-kain/FabricPausedSpkNotice.tsx?raw';
import returPickupSrc from '../../features/gudang-kain/FabricReturPickupBanner.tsx?raw';
import spkPausedSrc from '../../features/spk-koordinator/SpkPausedBanner.tsx?raw';
import goLiveSrc from '../../features/auth/GoLiveSecurityGateCard.tsx?raw';
import cloudBannerSrc from '../../components/shared/CloudLedgerAlertBanner.tsx?raw';
import auditBannerSrc from '../../components/shared/AuditSyncAlertBanner.tsx?raw';

const BANNER_SOURCES: Record<string, string> = {
  'OperationalInsightsStrip': insightsSrc,
  'RoleWorkspaceHomeSection': roleHomeSrc,
  'FabricPausedSpkNotice': pausedNoticeSrc,
  'FabricReturPickupBanner': returPickupSrc,
  'SpkPausedBanner': spkPausedSrc,
  'GoLiveSecurityGateCard': goLiveSrc,
  'CloudLedgerAlertBanner': cloudBannerSrc,
  'AuditSyncAlertBanner': auditBannerSrc,
};

describe('R32.2 Tindak Lanjut Reject wording', () => {
  it('has no visible Disposisi wording in RejectQuarantineCard or reject action messages', () => {
    expect(rejectCardSrc).not.toMatch(/disposisi/i);
    expect(rejectActionsSrc).not.toMatch(/disposisi/i);
  });

  it('uses plain Tindak Lanjut labels and keeps internal types stable', () => {
    const src = rejectCardSrc;
    for (const label of [
      'Area Reject &amp; Tindak Lanjut Fisik', 'Selesai Tindak Lanjut', 'Atur Tindak Lanjut',
      'Status Tindak Lanjut', 'Catatan Tindak Lanjut (Opsional)', 'Simpan Tindak Lanjut',
      'Simpan Tindak Lanjut Reject?',
      'Hasil Final QC yang masuk kategori Reject akan tercatat lokasi fisik & tindak lanjutnya di sini.',
    ]) expect(src).toContain(label);
    expect(src).toContain('RejectDispositionStatus');
    expect(src).toContain('onUpdateRejectDisposition');
    expect(src).not.toMatch(/Karantina/);
  });

  it('returns Tindak Lanjut messages and keeps the audit action code', () => {
    const seed = createRichDemoAloraState();
    const rec = seed.rejectRecords[0];
    expect(rec).toBeDefined();
    const denied = applyUpdateRejectDisposition(seed, null, {
      rejectId: rec.id, storageLocation: 'BP-REJECT-01', dispositionStatus: 'dimusnahkan',
    });
    expect(denied.ok).toBe(false);
    expect(denied.message).toContain('tindak lanjut Reject');
    const actor = seed.users.find((u) => u.role === 'admin_produksi') ?? seed.users[0];
    const ok = applyUpdateRejectDisposition(seed, actor, {
      rejectId: rec.id, storageLocation: 'bp-reject-01', dispositionStatus: 'dimusnahkan',
    });
    if (ok.ok) {
      expect(ok.message).toMatch(/^Tindak lanjut /);
      expect(JSON.stringify(ok.data?.next.auditLogs[0])).toContain('REJECT_DISPOSITION');
      expect(ok.data?.next.auditLogs[0].summary ?? '').toMatch(/^Tindak lanjut /);
    }
  });

  it('renders RejectQuarantineCard cleanly for write and read-only roles', () => {
    const seed = createRichDemoAloraState();
    const props = {
      rejectRecords: seed.rejectRecords, spks: seed.spks, spkMotifs: seed.spkMotifs, models: seed.models,
      fabricMotifs: seed.fabricMotifs, workers: seed.workers,
    };
    const writeHtml = renderToStaticMarkup(React.createElement(RejectQuarantineCard, {
      ...props, canWrite: true, onUpdateRejectDisposition: () => ({ ok: true, message: 'OK' }), onFeedback: () => undefined,
    }));
    const readHtml = renderToStaticMarkup(React.createElement(RejectQuarantineCard, { ...props, canWrite: false }));
    for (const html of [writeHtml, readHtml]) {
      expect(html).toContain('Area Reject &amp; Tindak Lanjut Fisik');
      expect(html).not.toMatch(/disposisi/i);
    }
    if (seed.rejectRecords.length > 0) {
      expect(writeHtml).toContain('Atur');
      expect(readHtml).not.toContain('Atur Tindak Lanjut:');
    }
  });
});

describe('R32.2 editorial banner calibration', () => {
  it('uses calm surfaces with a 3px semantic accent bar and no pastel wall fills', () => {
    for (const [rel, src] of Object.entries(BANNER_SOURCES)) {
      expect(src, rel).toContain('border-l-[3px]');
      expect(src, rel).not.toContain('border-l-4');
      expect(src, rel).not.toMatch(/bg-alora-(warning|danger|info|success|gold)-(soft|muted)/);
      expect(src, rel).not.toMatch(/\b(truncate|line-clamp-)/);
    }
  });

  it('keeps alert semantics and test hooks on the alert banners', () => {
    const cloud = cloudBannerSrc;
    expect(cloud).toContain('role="alert"');
    expect(cloud).toContain("data-testid={isDanger ? 'cloud-ledger-offline-banner' : 'cloud-ledger-conflict-banner'}");
    expect(cloud).toMatch(/bg-white text-\[#14171A\]/);
    const audit = auditBannerSrc;
    expect(audit).toContain('role="alert"');
    expect(audit).toContain('border-l-alora-danger bg-white');
    expect(spkPausedSrc).toContain('role="status"');
  });

  it('renders Fabric banners with white surface and accent bar', () => {
    const spk = { pauseReason: 'Kain cacat', pausedAt: '2026-12-20T01:00:00Z' } as ProductionSpk;
    const notice = renderToStaticMarkup(React.createElement(FabricPausedSpkNotice, { spk }));
    expect(notice).toContain('border-l-alora-warning');
    expect(notice).toContain('bg-white');
    expect(notice).toContain('Ditunda (Kain Cacat)');

    const roll = {
      id: 'r1', motifId: 'm1', rollNumber: 1, qrCode: 'ALR-R-X', yardReturned: 12, returnedAt: '2026-12-20T01:00:00Z', spkId: 'x',
    } as unknown as FabricRoll;
    const banner = renderToStaticMarkup(React.createElement(FabricReturPickupBanner, {
      rolls: [roll], motifMap: new Map(), spkMap: new Map(), canWrite: false,
      defaultRackCode: 'BP-RETUR-01', onScanTerima: () => undefined,
    }));
    expect(banner).toContain('border-l-alora-danger');
    expect(banner).not.toContain('bg-alora-danger-soft');
  });
});
