import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import { createInitialAloraState } from '../../data/seedIndex';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { ManageFabricTypesModal } from '../../features/gudang-kain/ManageFabricTypesModal';
import { CuttingMatrixCard } from '../../features/produksi-wip/CuttingMatrixCard';
import { SpkMonitoringDesktopCards } from '../../features/spk-koordinator/SpkMonitoringDesktopCards';
import { SpkMonitoringTable } from '../../features/spk-koordinator/SpkMonitoringTable';
import { buildSpkCancelEligibilityDataset } from '../../features/spk-koordinator/spkActiveDialogState';
import { buildSpkMonitoringRows } from '../../features/spk-koordinator/spkMetricsHelper';
import type { AloraDataset } from '../../store/storeTypes';
import type { FabricMotif, FabricType, ProductionSpk, SpkMotifItem } from '../../types';
import {
  findButton, findNodes, fireChange, fireClick, fireSubmit, getTreeText, mountReactTree,
  type RenderedNode,
} from './reactTestHost';

interface LatencyGate {
  afterServerConfirm: AfterServerConfirmFn;
  pendingCount: () => number;
  rejectLatest: (msg: string) => void;
  confirmLatest: () => void;
}

function createLatencyGate(): LatencyGate {
  const queue: Array<{ onConfirmed: () => void; onRejected?: (msg: string) => void }> = [];
  return {
    afterServerConfirm: (onConfirmed, onRejected) => {
      queue.push({ onConfirmed, onRejected });
    },
    pendingCount: () => queue.length,
    rejectLatest: (msg: string) => {
      const top = queue.pop();
      if (!top) throw new Error('No pending confirmation');
      top.onRejected?.(msg);
    },
    confirmLatest: () => {
      const top = queue.pop();
      if (!top) throw new Error('No pending confirmation');
      top.onConfirmed();
    },
  };
}

function openDialogs(root: RenderedNode): RenderedNode[] {
  return findNodes(root, (n) => n.type === ConfirmDialog && n.props.open === true);
}

function dialogConfirmBtn(dialogNode: RenderedNode, label: string): RenderedNode {
  return findButton(dialogNode, label);
}

function buildIsolatedSpkState(status: ProductionSpk['status']): {
  dataset: AloraDataset;
  spk: ProductionSpk;
  spkMotifs: SpkMotifItem[];
} {
  const base = createInitialAloraState();
  const spk: ProductionSpk = {
    ...base.spks[0],
    id: `spk-s3-${status}`,
    spkCode: `SPK-S3-${status.toUpperCase()}`,
    status,
    pauseReason: status === 'ditunda_kain_cacat' ? 'Roll cacat tepi 12 yd' : undefined,
    pausedAt: status === 'ditunda_kain_cacat' ? '2026-12-14T10:00:00+07:00' : undefined,
  };
  const sm: SpkMotifItem = {
    ...base.spkMotifs[0],
    id: `sm-s3-${status}`,
    spkId: spk.id,
    targetRolls: 2,
    sizeCutBreakdown: { S: 0, M: 0, L: 0, XL: 0, ALL: 0 },
    totalCutPcs: 0,
  };
  const dataset: AloraDataset = {
    ...base,
    spks: [spk],
    spkMotifs: [sm],
    fabricRolls: base.fabricRolls.map((r) => (r.spkId === base.spks[0].id ? { ...r, spkId: undefined, status: 'in_stock' } : r)),
    sewingAssignments: [],
    buttoningAssignments: [],
    qcInspections: [],
    qcInProcessLogs: [],
    steamEntries: [],
    fgBatches: [],
    outboundLogs: [],
    customerReturns: [],
    pieceRateLedger: [],
    remnantPermakTxs: [],
    inventoryTransactions: [],
    wasteLogs: [],
  };
  return { dataset, spk, spkMotifs: [sm] };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('S3 ConfirmDialog Lifecycle, 1.5s Server Latency & Conflict Rejection (F-19)', () => {
  it('F-19.1: SpkMonitoringTable keeps Batalkan SPK & Lanjutkan SPK ConfirmDialogs mounted across 1.5s latency, optimistic status flip, and VERSION_CONFLICT', () => {
    vi.useFakeTimers();

    // 1) Batalkan SPK on planned SPK
    const cancelGate = createLatencyGate();
    const cancelInit = buildIsolatedSpkState('planned');
    let currentDataset = cancelInit.dataset;
    const renderTable = (ds: AloraDataset) =>
      React.createElement(SpkMonitoringTable, {
        spks: ds.spks, spkMotifs: ds.spkMotifs, models: ds.models, fabricMotifs: ds.fabricMotifs,
        fabricRolls: ds.fabricRolls, sewingAssignments: ds.sewingAssignments,
        buttoningAssignments: ds.buttoningAssignments, qcInspections: ds.qcInspections,
        steamEntries: ds.steamEntries, fgBatches: ds.fgBatches, warehouses: ds.warehouses,
        canWriteSpk: true, afterServerConfirm: cancelGate.afterServerConfirm,
        externalFilterRequest: { seq: 1, statusFilter: 'planned' },
        onCancelSpk: ({ spkId, cancelReason }) => {
          currentDataset = {
            ...currentDataset,
            spks: currentDataset.spks.map((s) => (s.id === spkId ? { ...s, status: 'cancelled', cancelReason } : s)),
          };
          return { ok: true, message: 'SPK dibatalkan' };
        },
      });

    const tableTree = mountReactTree(renderTable(currentDataset));
    fireClick(findButton(tableTree.root, 'Batalkan SPK'));
    const reasonInput = findNodes(tableTree.root, (n) => n.type === 'input' && String(n.props.name ?? '').startsWith('cancelSpkReason_'))[0];
    fireChange(reasonInput, 'Revisi PO buyer');
    fireSubmit(findNodes(tableTree.root, (n) => n.type === 'form' && getTreeText(n).includes('Lanjut Batalkan SPK'))[0]);

    expect(openDialogs(tableTree.root).length).toBe(1);
    fireClick(dialogConfirmBtn(openDialogs(tableTree.root)[0], 'Batalkan SPK'));
    expect(currentDataset.spks[0].status).toBe('cancelled');
    // Simulate optimistic store update propagating cancelled status down to SpkMonitoringTable
    tableTree.rerender(renderTable(currentDataset));

    let activeDlg = openDialogs(tableTree.root)[0];
    expect(activeDlg).toBeDefined();
    expect(activeDlg.props.isSubmitting).toBe(true);
    expect(getTreeText(activeDlg)).toContain('Menyimpan...');

    vi.advanceTimersByTime(1500);
    expect(openDialogs(tableTree.root).length).toBe(1);
    expect(openDialogs(tableTree.root)[0].props.isSubmitting).toBe(true);

    // Forced VERSION_CONFLICT + optimistic rollback
    currentDataset = cancelInit.dataset;
    cancelGate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    tableTree.rerender(renderTable(currentDataset));
    activeDlg = openDialogs(tableTree.root)[0];
    expect(activeDlg).toBeDefined();
    expect(activeDlg.props.isSubmitting).toBe(false);
    expect(activeDlg.props.errorMessage).toBe('Data bentrok (VERSION_CONFLICT)');
    expect(getTreeText(activeDlg)).toContain('Data bentrok (VERSION_CONFLICT)');
    tableTree.unmount();

    // 2) Lanjutkan SPK on ditunda_kain_cacat SPK
    const resumeGate = createLatencyGate();
    const resumeInit = buildIsolatedSpkState('ditunda_kain_cacat');
    let resumeDs = resumeInit.dataset;
    const renderResumeTable = (ds: AloraDataset) =>
      React.createElement(SpkMonitoringTable, {
        spks: ds.spks, spkMotifs: ds.spkMotifs, models: ds.models, fabricMotifs: ds.fabricMotifs,
        fabricRolls: ds.fabricRolls, sewingAssignments: ds.sewingAssignments,
        buttoningAssignments: ds.buttoningAssignments, qcInspections: ds.qcInspections,
        steamEntries: ds.steamEntries, fgBatches: ds.fgBatches, warehouses: ds.warehouses,
        canWriteSpk: true, afterServerConfirm: resumeGate.afterServerConfirm,
        externalFilterRequest: { seq: 1, statusFilter: 'ditunda_kain_cacat' },
        onResumePausedSpk: ({ spkId }) => {
          resumeDs = {
            ...resumeDs,
            spks: resumeDs.spks.map((s) => (s.id === spkId ? { ...s, status: 'cutting', pauseReason: undefined } : s)),
          };
          return { ok: true, message: 'SPK dilanjutkan' };
        },
      });

    const resumeTree = mountReactTree(renderResumeTable(resumeDs));
    fireClick(findButton(resumeTree.root, 'Lanjutkan SPK'));
    expect(openDialogs(resumeTree.root).length).toBe(1);
    fireClick(dialogConfirmBtn(openDialogs(resumeTree.root)[0], 'Lanjutkan SPK'));
    expect(resumeDs.spks[0].status).toBe('cutting');
    resumeTree.rerender(renderResumeTable(resumeDs));

    vi.advanceTimersByTime(1500);
    expect(openDialogs(resumeTree.root).length).toBe(1);
    expect(openDialogs(resumeTree.root)[0].props.isSubmitting).toBe(true);

    resumeDs = resumeInit.dataset;
    resumeGate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    resumeTree.rerender(renderResumeTable(resumeDs));
    expect(openDialogs(resumeTree.root).length).toBe(1);
    expect(getTreeText(openDialogs(resumeTree.root)[0])).toContain('Data bentrok (VERSION_CONFLICT)');
    resumeTree.unmount();
  });

  it('F-19.2: SpkMonitoringDesktopCards keeps ConfirmDialogs mounted across 1.5s latency & VERSION_CONFLICT for cancel and resume', () => {
    vi.useFakeTimers();

    const gate = createLatencyGate();
    const initCancel = buildIsolatedSpkState('planned');
    const initPaused = buildIsolatedSpkState('ditunda_kain_cacat');
    let ds: AloraDataset = {
      ...initCancel.dataset,
      spks: [initCancel.spk, initPaused.spk],
      spkMotifs: [...initCancel.spkMotifs, ...initPaused.spkMotifs],
    };

    const renderDesktop = (d: AloraDataset) =>
      React.createElement(SpkMonitoringDesktopCards, {
        rows: buildSpkMonitoringRows(d),
        warehouses: d.warehouses,
        expandedSpkIds: { [initCancel.spk.id]: true, [initPaused.spk.id]: true },
        onToggleSpk: () => undefined,
        canWriteSpk: true,
        fabricMotifs: d.fabricMotifs,
        guardDataset: buildSpkCancelEligibilityDataset(d),
        afterServerConfirm: gate.afterServerConfirm,
        onCancelSpk: ({ spkId, cancelReason }) => {
          ds = { ...ds, spks: ds.spks.map((s) => (s.id === spkId ? { ...s, status: 'cancelled', cancelReason } : s)) };
          return { ok: true, message: 'Dibatalkan' };
        },
        onResumePausedSpk: ({ spkId }) => {
          ds = { ...ds, spks: ds.spks.map((s) => (s.id === spkId ? { ...s, status: 'cutting' } : s)) };
          return { ok: true, message: 'Dilanjutkan' };
        },
      });

    const tree = mountReactTree(renderDesktop(ds));
    fireClick(findButton(tree.root, 'Batalkan SPK'));
    const reasonInput = findNodes(tree.root, (n) => n.type === 'input' && String(n.props.name ?? '').startsWith('cancelSpkReason_'))[0];
    fireChange(reasonInput, 'Uji batal desktop');
    fireSubmit(findNodes(tree.root, (n) => n.type === 'form' && getTreeText(n).includes('Lanjut Batalkan SPK'))[0]);
    fireClick(dialogConfirmBtn(openDialogs(tree.root)[0], 'Batalkan SPK'));
    expect(ds.spks.find((s) => s.id === initCancel.spk.id)?.status).toBe('cancelled');
    tree.rerender(renderDesktop(ds));
    vi.advanceTimersByTime(1500);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    gate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    expect(getTreeText(openDialogs(tree.root)[0])).toContain('Data bentrok (VERSION_CONFLICT)');
    fireClick(findButton(openDialogs(tree.root)[0], 'Batal'));

    fireClick(findButton(tree.root, 'Lanjutkan SPK'));
    fireClick(dialogConfirmBtn(openDialogs(tree.root)[0], 'Lanjutkan SPK'));
    expect(ds.spks.find((s) => s.id === initPaused.spk.id)?.status).toBe('cutting');
    tree.rerender(renderDesktop(ds));
    vi.advanceTimersByTime(1500);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    gate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    expect(getTreeText(openDialogs(tree.root)[0])).toContain('Data bentrok (VERSION_CONFLICT)');
    tree.unmount();
  });

  it('F-19.3: CuttingMatrixCard preserves unsaved size & permak drafts across optimistic prop updates & rollback, clearing only on confirm', () => {
    vi.useFakeTimers();
    const seed = createInitialAloraState();
    const spk = seed.spks[0];
    const baseMotifs = seed.spkMotifs.filter((sm) => sm.spkId === spk.id);
    const targetSm = baseMotifs[0];
    const gate = createLatencyGate();
    let currentMotifs = baseMotifs;

    const renderCutting = (motifsInSpk: SpkMotifItem[]) =>
      React.createElement(CuttingMatrixCard, {
        canWrite: true,
        activeSpk: spk,
        motifsInSpk,
        fabricMotifs: seed.fabricMotifs,
        fabricRolls: seed.fabricRolls,
        remnantPermakStocks: seed.remnantPermakStocks,
        afterServerConfirm: gate.afterServerConfirm,
        onFeedback: () => undefined,
        onSaveCuttingBreakdown: ({ spkMotifId, sizeCutBreakdown }) => {
          currentMotifs = currentMotifs.map((m) =>
            m.id === spkMotifId
              ? { ...m, sizeCutBreakdown, totalCutPcs: Object.values(sizeCutBreakdown).reduce((a, b) => a + (b ?? 0), 0) }
              : m,
          );
          return { ok: true, message: 'Realisasi potong tersimpan' };
        },
      });

    const tree = mountReactTree(renderCutting(currentMotifs));
    fireClick(findButton(tree.root, 'Ubah / Koreksi'));
    const mInput = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${targetSm.id}-M`)[0];
    const permakInput = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-permak-${targetSm.id}`)[0];
    fireChange(mInput, '25');
    fireChange(permakInput, '2.5');

    fireClick(findButton(tree.root, 'Simpan'));
    expect(openDialogs(tree.root).length).toBe(1);
    fireClick(dialogConfirmBtn(openDialogs(tree.root)[0], 'Konfirmasi'));

    // Optimistic update propagates mutated motifsInSpk while awaiting 1500ms server confirm
    tree.rerender(renderCutting(currentMotifs));
    vi.advanceTimersByTime(1500);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);

    // Reject with VERSION_CONFLICT & roll back motifsInSpk to original
    currentMotifs = baseMotifs;
    gate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    tree.rerender(renderCutting(currentMotifs));

    expect(getTreeText(openDialogs(tree.root)[0])).toContain('Data bentrok (VERSION_CONFLICT)');
    const mAfterReject = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-${targetSm.id}-M`)[0];
    const permakAfterReject = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-permak-${targetSm.id}`)[0];
    expect(mAfterReject.props.value).toBe('25');
    expect(permakAfterReject.props.value).toBe('2.5');

    // Retry and confirm: permak clears ONLY after onConfirmed
    fireClick(dialogConfirmBtn(openDialogs(tree.root)[0], 'Konfirmasi'));
    tree.rerender(renderCutting(currentMotifs));
    gate.confirmLatest();
    tree.rerender(renderCutting(currentMotifs));

    expect(openDialogs(tree.root).length).toBe(0);
    const permakAfterConfirm = findNodes(tree.root, (n) => n.type === 'input' && n.props.id === `cut-desktop-permak-${targetSm.id}`)[0];
    expect(permakAfterConfirm.props.value).toBe('0');
    tree.unmount();
  });

  it('F-19.4: ManageFabricTypesModal blocks usedCount > 0 without calling onDeleteFabricType and keeps delete ConfirmDialog through 1.5s + rejection', () => {
    vi.useFakeTimers();
    const usedType: FabricType = { id: 'ft-used', code: 'CTN', name: 'Katun Twill', isActive: true, createdAt: '2026-12-01T00:00:00Z' };
    const unusedType: FabricType = { id: 'ft-free', code: 'LIN', name: 'Linen Baru', isActive: true, createdAt: '2026-12-01T00:00:00Z' };
    const motifUsingCtn: FabricMotif = {
      id: 'mtf-1', fabricTypeId: 'ft-used', motifCode: 'CTN-NVY', motifName: 'Polos Navy',
      colorVariant: 'Navy', photoUrl: '', minStockYards: 0, isActive: true, createdAt: '2026-12-01T00:00:00Z',
    };
    const gate = createLatencyGate();
    const onDeleteFabricType = vi.fn(() => ({ ok: true, message: 'Jenis bahan dihapus' }));

    const tree = mountReactTree(React.createElement(ManageFabricTypesModal, {
      open: true,
      fabricTypes: [usedType, unusedType],
      fabricMotifs: [motifUsingCtn],
      onDeleteFabricType,
      onSetFabricTypeActive: () => ({ ok: true, message: 'ok' }),
      onAddFabricType: () => ({ ok: true, message: 'ok' }),
      onNotify: () => undefined,
      onClose: () => undefined,
      afterServerConfirm: gate.afterServerConfirm,
    }));

    const deleteBtns = findNodes(tree.root, (n) => n.type === 'button' && getTreeText(n).includes('Hapus'));
    expect(deleteBtns.length).toBe(2);

    // 1) Click Hapus on usedType (usedCount > 0) -> blocked alert, zero call to onDeleteFabricType
    fireClick(deleteBtns[0]);
    expect(onDeleteFabricType).not.toHaveBeenCalled();
    expect(openDialogs(tree.root).length).toBe(0);
    expect(getTreeText(tree.root)).toContain('masih digunakan oleh 1 motif kain');

    // 2) Click Hapus on unusedType -> ConfirmDialog opens, survives 1.5s latency + VERSION_CONFLICT
    fireClick(deleteBtns[1]);
    expect(openDialogs(tree.root).length).toBe(1);
    fireClick(dialogConfirmBtn(openDialogs(tree.root)[0], 'Hapus Permanen'));
    expect(onDeleteFabricType).toHaveBeenCalledWith('ft-free');

    vi.advanceTimersByTime(1500);
    expect(openDialogs(tree.root).length).toBe(1);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(true);
    expect(getTreeText(openDialogs(tree.root)[0])).toContain('Menyimpan...');

    gate.rejectLatest('Data bentrok (VERSION_CONFLICT)');
    expect(openDialogs(tree.root).length).toBe(1);
    expect(openDialogs(tree.root)[0].props.isSubmitting).toBe(false);
    expect(getTreeText(openDialogs(tree.root)[0])).toContain('Data bentrok (VERSION_CONFLICT)');
    tree.unmount();
  });
});
