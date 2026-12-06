import React, { useEffect, useState } from 'react';
import { Scale, X } from 'lucide-react';
import type { ActionResult, ProductionSpk, UserProfile, WasteLog } from '../../types';
import {
  canViewFinancials,
  formatDateWib,
  formatQty,
  formatRp,
  toWibDateKey,
} from '../../utils/formatters';
import { AloraSelect, ConfirmDialog, EmptyState, NumericInput, StatusBadge } from '../../components/shared';

export interface WasteMajunCardProps {
  canWrite: boolean;
  currentUser: UserProfile | null;
  spks: ProductionSpk[];
  wasteLogs: WasteLog[];
  onLogWasteMajun: (params: {
    weightKg: number;
    spkId?: string;
    buyerNotes?: string;
  }) => ActionResult<WasteLog>;
  onMarkWasteSold: (params: {
    wasteId: string;
    soldDate: string;
    soldAmountRp: number;
    buyerNotes?: string;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const WasteMajunCard: React.FC<WasteMajunCardProps> = ({
  canWrite,
  currentUser,
  spks,
  wasteLogs,
  onLogWasteMajun,
  onMarkWasteSold,
  onFeedback,
}) => {
  const showFinancialColumn = canViewFinancials(currentUser);

  const [wasteWeightKg, setWasteWeightKg] = useState<number | null>(null);
  const [wasteSpkId, setWasteSpkId] = useState<string>('');
  const [wasteNotes, setWasteNotes] = useState<string>('');

  const [sellingWaste, setSellingWaste] = useState<WasteLog | null>(null);
  const [soldDate, setSoldDate] = useState<string>(() => toWibDateKey(new Date()));
  const [soldAmountRp, setSoldAmountRp] = useState<number>(0);
  const [soldBuyerNotes, setSoldBuyerNotes] = useState<string>('');
  const [confirmSoldOpen, setConfirmSoldOpen] = useState(false);

  useEffect(() => {
    if (wasteSpkId && !spks.some((s) => s.id === wasteSpkId)) {
      setWasteSpkId('');
    }
  }, [spks, wasteSpkId]);

  useEffect(() => {
    if (sellingWaste && !wasteLogs.some((w) => w.id === sellingWaste.id)) {
      setSellingWaste(null);
    }
  }, [wasteLogs, sellingWaste]);

  const storedTotalKg = wasteLogs
    .filter((w) => w.status === 'stored')
    .reduce((s, w) => s + w.weightKg, 0);

  const handleAddWaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (wasteWeightKg === null || !Number.isFinite(wasteWeightKg) || wasteWeightKg <= 0) {
      onFeedback({ ok: false, text: 'Berat waste/majun wajib lebih dari 0 Kg.' });
      return;
    }
    const res = onLogWasteMajun({
      weightKg: wasteWeightKg,
      spkId: wasteSpkId || undefined,
      buyerNotes: wasteNotes.trim() || undefined,
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setWasteWeightKg(null);
      setWasteNotes('');
    }
  };

  const openSellModal = (item: WasteLog) => {
    setSellingWaste(item);
    setSoldDate(toWibDateKey(new Date()));
    setSoldAmountRp(0);
    setSoldBuyerNotes(item.buyerNotes ?? '');
  };

  const handleConfirmSellWaste = () => {
    setConfirmSoldOpen(false);
    if (!sellingWaste) return;
    const res = onMarkWasteSold({
      wasteId: sellingWaste.id,
      soldDate,
      soldAmountRp: Math.max(0, Math.round(soldAmountRp)),
      buyerNotes: soldBuyerNotes.trim() || undefined,
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setSellingWaste(null);
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-alora-navy" />
          <h3 className="alora-type-subheading">Waste / Majun (Kg)</h3>
        </div>
        <span className="rounded-full border border-alora-gold/40 bg-alora-gold-muted px-3 py-0.5 text-xs font-bold tabular-nums text-alora-gold-ink">
          Karung Siap Jual: {formatQty(storedTotalKg, 'Kg')}
        </span>
      </div>

      {canWrite && (
        <form
          onSubmit={handleAddWaste}
          className="grid grid-cols-1 gap-2.5 border-b border-alora-border bg-alora-linen p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-3">
            <NumericInput
              value={wasteWeightKg}
              onChange={() => undefined}
              onChangeNullable={setWasteWeightKg}
              allowEmpty
              allowDecimal
              step={0.1}
              min={0.1}
              required
              placeholder="Berat (Kg)"
              ariaLabel="Berat waste dalam kilogram"
              inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
            />
          </div>
          <div className="sm:col-span-3">
            <AloraSelect
              aria-label="Pilih SPK untuk waste"
              value={wasteSpkId}
              onChange={(e) => setWasteSpkId(e.target.value)}
              className="min-w-0 w-full"
            >
              <option value="">Tanpa SPK</option>
              {spks.map((s) => (
                <option key={s.id} value={s.id}>{s.spkCode}</option>
              ))}
            </AloraSelect>
          </div>
          <div className="sm:col-span-4">
            <input
              type="text"
              aria-label="Keterangan karung waste"
              value={wasteNotes}
              onChange={(e) => setWasteNotes(e.target.value)}
              placeholder="Keterangan karung..."
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A]"
            />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className="min-h-11 w-full rounded-xl bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
              + Catat Kg
            </button>
          </div>
        </form>
      )}

      {wasteLogs.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada catatan karung Waste / Majun."
            description={
              canWrite
                ? 'Catat berat karung sisa potongan kain dalam satuan kilogram pada form di atas.'
                : 'Belum ada pencatatan sisa potongan kain (majun) dari lantai produksi.'
            }
          />
        </div>
      ) : (
        <>
          <div className="divide-y divide-alora-border md:hidden">
            {wasteLogs.map((w) => {
              const spk = w.spkId ? spks.find((s) => s.id === w.spkId) : undefined;
              return (
                <div key={w.id} className="flex items-center justify-between gap-3 p-4 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold tabular-nums text-[#14171A]">{formatQty(w.weightKg, 'Kg')}</span>
                      {spk && <span className="text-xs font-semibold text-alora-navy">(<span className="font-mono">{spk.spkCode}</span>)</span>}
                    </div>
                    <div className="mt-0.5 text-[#334155]">{w.buyerNotes || 'Karung Majun'}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {w.status === 'sold' ? (
                        <StatusBadge label={`Terjual ${w.soldDate ?? ''}`} tone="success" />
                      ) : (
                        <StatusBadge label="Tersimpan" tone="warning" />
                      )}
                      {showFinancialColumn && w.status === 'sold' && (
                        <span className="font-semibold tabular-nums text-[#14171A]">{formatRp(w.soldAmountRp, currentUser)}</span>
                      )}
                    </div>
                  </div>
                  {canWrite && w.status === 'stored' && (
                    <button
                      type="button"
                      onClick={() => openSellModal(w)}
                      className="min-h-11 sm:min-h-10 shrink-0 rounded-xl border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy"
                    >
                      Catat Terjual
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left alora-type-table">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="px-4 py-2.5">Tanggal</th>
                  <th className="px-4 py-2.5">SPK / Catatan</th>
                  <th className="px-4 py-2.5 text-right">Berat</th>
                  <th className="px-4 py-2.5">Status</th>
                  {showFinancialColumn && <th className="px-4 py-2.5 text-right">Nilai Jual</th>}
                  {canWrite && <th className="px-4 py-2.5 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {wasteLogs.map((w) => {
                  const spk = w.spkId ? spks.find((s) => s.id === w.spkId) : undefined;
                  return (
                    <tr key={w.id} className="hover:bg-alora-linen">
                      <td className="px-4 py-2.5 tabular-nums text-[#334155]">{formatDateWib(w.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        {spk && <span className="mr-1.5 font-mono text-xs font-semibold text-alora-navy">{spk.spkCode}</span>}
                        <span className="text-[#14171A]">{w.buyerNotes || 'Karung Majun'}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">{formatQty(w.weightKg, 'Kg')}</td>
                      <td className="px-4 py-2.5">
                        {w.status === 'sold' ? (
                          <StatusBadge label={`Terjual (${w.soldDate ?? '-'})`} tone="success" />
                        ) : (
                          <StatusBadge label="Tersimpan" tone="warning" />
                        )}
                      </td>
                      {showFinancialColumn && (
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#14171A]">
                          {w.status === 'sold' ? formatRp(w.soldAmountRp, currentUser) : '—'}
                        </td>
                      )}
                      {canWrite && (
                        <td className="px-4 py-2.5 text-right">
                          {w.status === 'stored' ? (
                            <button
                              type="button"
                              onClick={() => openSellModal(w)}
                              className="rounded-lg border border-alora-navy bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-linen"
                            >
                              Catat Terjual
                            </button>
                          ) : (
                            <span className="text-xs text-[#526071]">Selesai</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {sellingWaste && (
        <div
          className="alora-scrim-frost fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Catat Penjualan Waste / Majun"
        >
          <div className="alora-modal-enter max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
              <h3 className="font-display text-base font-semibold leading-snug tracking-[-0.015em] text-white">Catat Penjualan Waste / Majun</h3>
              <button
                type="button"
                onClick={() => setSellingWaste(null)}
                aria-label="Tutup form penjualan waste"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmSoldOpen(true);
              }}
              className="space-y-3.5 p-4 sm:p-5"
            >
              <div className="rounded-xl border border-alora-border bg-alora-linen px-3.5 py-2.5 text-xs tabular-nums text-[#14171A]">
                Berat Karung: <strong>{formatQty(sellingWaste.weightKg, 'Kg')}</strong>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Tanggal Terjual (WIB)</label>
                <input
                  type="date"
                  required
                  value={soldDate}
                  onChange={(e) => setSoldDate(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Setoran Tunai ke Finance (Rp)</label>
                <NumericInput
                  value={soldAmountRp}
                  onChange={setSoldAmountRp}
                  min={0}
                  step={500}
                  formatThousands
                  required
                  ariaLabel="Setoran Tunai ke Finance (Rp)"
                  inputClassName="rounded-xl font-bold text-[#14171A]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Pembeli / Pengepul</label>
                <input
                  type="text"
                  value={soldBuyerNotes}
                  onChange={(e) => setSoldBuyerNotes(e.target.value)}
                  placeholder="Contoh: Pengepul Majun Kawalu"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSellingWaste(null)} className="min-h-11 rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#334155]">
                  Batal
                </button>
                <button type="submit" className="min-h-11 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                  Simpan Terjual
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSoldOpen}
        title="Konfirmasi Penjualan Waste?"
        description="Status karung ditandai Terjual dan setoran diteruskan ke buku Finance."
        details={
          sellingWaste
            ? [
                { label: 'Berat Waste', value: formatQty(sellingWaste.weightKg, 'Kg') },
                { label: 'Tanggal Terjual', value: soldDate },
                { label: 'Pembeli', value: soldBuyerNotes || '-' },
              ]
            : []
        }
        onConfirm={handleConfirmSellWaste}
        onCancel={() => setConfirmSoldOpen(false)}
      />
    </div>
  );
};
