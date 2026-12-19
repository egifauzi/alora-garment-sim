import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BarChart3, Calendar, Coins, Recycle, RotateCcw, TrendingUp, Truck } from 'lucide-react';
import {
  EmptyState, EntityThumbnail, MetricCard, MotifSwatchStrip, OverflowMarqueeText, StatusBadge, buildModelMotifSwatchStack,
} from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  FabricMotif, FactoryValuationReport, MasterModel, OutboundLog,
  ProductionSpk, SpkMotifItem, UserProfile, WasteLog,
} from '../../types';
import { formatQty, formatRp, toWibDateKey } from '../../utils/formatters';
import { BestSellerRankingCard, type MotifRankingRow } from './BestSellerRankingCard';

interface PeriodAnalyticsTabProps {
  outboundLogs: OutboundLog[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  wasteLogs?: WasteLog[];
  datasetEpoch?: number;
  currentUser: UserProfile;
  getValuationByPeriod: (fromDate?: string, toDate?: string) => FactoryValuationReport;
}

function normalizeWibDateKey(isoOrDate: string): string {
  return isoOrDate.length === 10 ? isoOrDate : toWibDateKey(isoOrDate);
}

export function classifyChannel(destination: string): string {
  const lower = destination.toLowerCase();
  const hasShopee = lower.includes('shopee');
  const hasTiktok = lower.includes('tiktok');
  if (hasShopee && hasTiktok) return 'Marketplace Gabungan';
  if (hasShopee) return 'Shopee';
  if (hasTiktok) return 'TikTok Shop';
  if (lower.includes('live sample') || lower.includes('sample')) return 'Live Sample';
  if (lower.includes('reseller') || (lower.includes('agen') && !lower.includes('grosir'))) {
    return 'Agen & Reseller';
  }
  if (lower.includes('grosir') || lower.includes('pasar') || /\bpo\b/.test(lower) || lower.includes('/po')) {
    return 'Grosir / PO';
  }
  return 'Penjualan Langsung';
}

export const PeriodAnalyticsTab: React.FC<PeriodAnalyticsTabProps> = ({
  outboundLogs, spks, spkMotifs, models, fabricMotifs, wasteLogs, datasetEpoch,
  currentUser, getValuationByPeriod,
}) => {
  const store = useOptionalAloraStore();
  const resolvedWasteLogs = wasteLogs ?? store?.wasteLogs ?? [];
  const effectiveEpoch = datasetEpoch ?? store?.datasetEpoch ?? 0;

  const defaultBounds = useMemo(() => {
    const today = toWibDateKey(new Date());
    const keys: string[] = [
      ...outboundLogs.map((o) => normalizeWibDateKey(o.shippedAt)),
      ...resolvedWasteLogs.flatMap((w) => [
        ...(w.createdAt ? [normalizeWibDateKey(w.createdAt)] : []),
        ...(w.soldDate ? [normalizeWibDateKey(w.soldDate)] : []),
      ]),
    ];
    const minDay = keys.length > 0 ? keys.reduce((a, b) => (a < b ? a : b)) : today;
    const maxDay = keys.length > 0 ? keys.reduce((a, b) => (a > b ? a : b)) : today;
    return {
      from: minDay < today ? minDay : today,
      to: maxDay > today ? maxDay : today,
    };
  }, [outboundLogs, resolvedWasteLogs]);

  const [fromDate, setFromDate] = useState(defaultBounds.from);
  const [toDate, setToDate] = useState(defaultBounds.to);
  const userEditedRangeRef = useRef(false);
  const lastEpochRef = useRef(effectiveEpoch);

  useEffect(() => {
    if (lastEpochRef.current !== effectiveEpoch) {
      lastEpochRef.current = effectiveEpoch;
      userEditedRangeRef.current = false;
      setFromDate(defaultBounds.from);
      setToDate(defaultBounds.to);
      return;
    }
    if (!userEditedRangeRef.current) {
      setFromDate(defaultBounds.from);
      setToDate(defaultBounds.to);
    }
  }, [effectiveEpoch, defaultBounds.from, defaultBounds.to]);

  const isDateRangeInverted = Boolean(fromDate && toDate && fromDate > toDate);

  const periodReport = useMemo(
    () =>
      isDateRangeInverted
        ? getValuationByPeriod(undefined, undefined)
        : getValuationByPeriod(fromDate || undefined, toDate || undefined),
    [getValuationByPeriod, fromDate, toDate, isDateRangeInverted]
  );

  const { filteredOutbounds, channelStats, motifRanking } = useMemo(() => {
    const filtered = outboundLogs.filter((ob) => {
      const day = toWibDateKey(ob.shippedAt);
      return (!fromDate || day >= fromDate) && (!toDate || day <= toDate);
    });
    const breakdownMap = new Map(periodReport.motifBreakdowns.map((mb) => [mb.spkMotifId, mb]));
    const spkMap = new Map(spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(models.map((m) => [m.id, m]));
    const motifMap = new Map(fabricMotifs.map((fm) => [fm.id, fm]));

    const chMap = new Map<
      string,
      { channel: string; shipmentCount: number; qtyPcs: number; estRevenueRp: number; estCogsRp: number }
    >();
    const mtfMap = new Map<string, MotifRankingRow>();

    for (const ob of filtered) {
      const ch = classifyChannel(ob.destination);
      const spk = spkMap.get(ob.spkId);
      const sm = spkMotifMap.get(ob.spkMotifId);
      const model = spk ? modelMap.get(spk.modelId) : undefined;
      const motif = sm ? motifMap.get(sm.motifId) : undefined;
      const mb = breakdownMap.get(ob.spkMotifId);
      const unitHpp =
        ob.grade === 'A' ? (mb?.unitHppGradeAExact ?? 0) : (mb?.unitHppGradeBExact ?? 0);
      const rev = ob.qtyPcs * (model?.sellingPriceEstimateRp ?? 0);
      const cogs = ob.qtyPcs * unitHpp;

      const curCh = chMap.get(ch) ?? {
        channel: ch, shipmentCount: 0, qtyPcs: 0, estRevenueRp: 0, estCogsRp: 0,
      };
      curCh.shipmentCount += 1;
      curCh.qtyPcs += ob.qtyPcs;
      curCh.estRevenueRp += rev;
      curCh.estCogsRp += cogs;
      chMap.set(ch, curCh);

      const mKey = `${spk?.modelId ?? 'mdl'}__${sm?.motifId ?? ob.spkMotifId}`;
      const curMtf = mtfMap.get(mKey) ?? {
        key: mKey, modelCode: model?.modelCode, modelName: model?.modelName ?? '-',
        category: model?.category, modelPhotoUrl: model?.samplePhotoUrl,
        motifCode: motif?.motifCode ?? '-',
        motifName: motif ? `${motif.motifName} (${motif.colorVariant})` : '-',
        motifPhotoUrl: motif?.photoUrl, shippedPcs: 0, estRevenueRp: 0, estCogsRp: 0,
      };
      curMtf.shippedPcs += ob.qtyPcs;
      curMtf.estRevenueRp += rev;
      curMtf.estCogsRp += cogs;
      mtfMap.set(mKey, curMtf);
    }

    return {
      filteredOutbounds: filtered,
      channelStats: Array.from(chMap.values()).sort((a, b) => b.qtyPcs - a.qtyPcs),
      motifRanking: Array.from(mtfMap.values()).sort((a, b) => b.shippedPcs - a.shippedPcs),
    };
  }, [outboundLogs, fromDate, toDate, periodReport.motifBreakdowns, spks, spkMotifs, models, fabricMotifs]);

  const totalShippedPcs = filteredOutbounds.reduce((s, o) => s + o.qtyPcs, 0);
  const totalEstRevenueRp = channelStats.reduce((s, c) => s + c.estRevenueRp, 0);
  const totalEstCogsRp = channelStats.reduce((s, c) => s + c.estCogsRp, 0);
  const netEstCogsRp = Math.max(0, totalEstCogsRp - periodReport.wasteMajunSoldRevenueRp);

  const chartData = useMemo(
    () =>
      models
        .map((m) => {
          const found = periodReport.bestSellerModels.find((bm) => bm.modelId === m.id);
          const motifStack = buildModelMotifSwatchStack({ modelId: m.id, spks, spkMotifs, fabricMotifs });
          return { modelCode: m.modelCode, modelName: m.modelName, samplePhotoUrl: m.samplePhotoUrl, shippedPcs: found?.shippedPcs ?? 0, motifStack };
        })
        .sort((a, b) => b.shippedPcs - a.shippedPcs || a.modelCode.localeCompare(b.modelCode)),
    [models, periodReport.bestSellerModels, spks, spkMotifs, fabricMotifs]
  );
  const maxChartPcs = Math.max(1, ...chartData.map((d) => d.shippedPcs));

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-end sm:gap-3">
            <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:items-end">
              <div className="min-w-0">
                <label htmlFor="finance-period-from" className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#14171A]">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-alora-navy" /> Dari Tanggal (WIB)
                </label>
                <input
                  id="finance-period-from"
                  name="financePeriodFrom"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    userEditedRangeRef.current = true;
                    setFromDate(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="finance-period-to" className="mb-1.5 block text-xs font-semibold text-[#14171A]">
                  Sampai Tanggal (WIB)
                </label>
                <input
                  id="finance-period-to"
                  name="financePeriodTo"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    userEditedRangeRef.current = true;
                    setToDate(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-2.5 py-2 text-xs tabular-nums sm:px-3"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                userEditedRangeRef.current = false;
                setFromDate(defaultBounds.from);
                setToDate(defaultBounds.to);
              }}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs font-semibold text-[#14171A] hover:bg-alora-linen sm:w-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Semua Periode
            </button>
          </div>

          <StatusBadge
            label={
              isDateRangeInverted
                ? 'Rentang tanggal tidak valid'
                : fromDate || toDate
                  ? `Periode: ${fromDate || 'Awal'} s/d ${toDate || 'Kini'}`
                  : 'Seluruh Riwayat'
            }
            tone={isDateRangeInverted ? 'danger' : 'navy'}
          />
        </div>

        {isDateRangeInverted && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-semibold text-alora-danger-ink"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <span>Tanggal mulai tidak boleh melebihi tanggal akhir.</span>
          </div>
        )}
      </section>

      {!isDateRangeInverted && (
        <>
          <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
            <MetricCard label="Total Pcs Terkirim" value={formatQty(totalShippedPcs, 'pcs')} sublabel={`${filteredOutbounds.length} pengiriman barang jadi`} accent="navy" icon={<Truck className="h-4 w-4" />} />
            <MetricCard label="Estimasi Omzet Kotor" value={formatRp(totalEstRevenueRp, currentUser)} sublabel="Berdasarkan harga jual model" accent="gold" icon={<TrendingUp className="h-4 w-4" />} />
            <MetricCard label="HPP Bersih (Pasca Penjualan Majun)" value={formatRp(netEstCogsRp, currentUser)} sublabel={`HPP Kotor: ${formatRp(totalEstCogsRp, currentUser)}`} accent="neutral" icon={<Coins className="h-4 w-4" />} />
            <MetricCard label="Penjualan Perca / Majun" value={formatRp(periodReport.wasteMajunSoldRevenueRp, currentUser)} sublabel="Kas masuk penjualan sisa potong" accent="emerald" icon={<Recycle className="h-4 w-4" />} />
          </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
          <div className="flex items-center justify-between border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-alora-navy" />
              <h3 className="alora-type-subheading">
                Volume Pengiriman per Model
              </h3>
            </div>
            <span className="text-xs text-[#334155]">Satuan: Pcs</span>
          </div>

          {chartData.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                icon={<BarChart3 className="h-5 w-5 text-alora-navy" />}
                title="Belum Ada Data Pengiriman"
                description="Belum ada master model maupun data pengiriman pada periode ini."
              />
            </div>
          ) : (
            <div
              className="space-y-3 p-4 sm:p-5"
              role="list"
              aria-label="Grafik batang penjualan per model"
            >
              {chartData.map((item, idx) => {
                const widthPct =
                  item.shippedPcs > 0
                    ? Math.max(4, Math.round((item.shippedPcs / maxChartPcs) * 100))
                    : 0;
                const isTop = idx === 0 && item.shippedPcs > 0;
                return (
                  <div key={item.modelCode} role="listitem" className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <EntityThumbnail src={item.samplePhotoUrl} alt={item.modelName} fallbackCode={item.modelCode} size="sm" />
                        <div className="min-w-0 flex-1">
                          <OverflowMarqueeText text={item.modelName} className="text-xs font-semibold text-[#14171A]" />
                          <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs text-[#334155]">{item.modelCode}</span>
                            <MotifSwatchStrip items={item.motifStack} label={`${item.motifStack.length} Motif Terhubung`} className="text-[0.6875rem] text-[#334155]" />
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-[#14171A]">{item.shippedPcs} pcs</span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full border border-alora-border bg-alora-stone">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isTop ? 'bg-alora-gold' : 'bg-alora-navy'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
          <div className="border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <h3 className="alora-type-subheading">
              Rincian Kanal Pengiriman Pesanan
            </h3>
          </div>
          {channelStats.length === 0 ? (
            <div className="p-4 sm:p-5">
              <EmptyState
                icon={<Calendar className="h-5 w-5 text-alora-navy" />}
                title="Belum Ada Pengiriman di Periode Ini"
                description="Tidak ada pengiriman barang jadi pada rentang tanggal ini."
              />
            </div>
          ) : (
            <>
              <div className="alora-odd-last-full grid grid-cols-1 max-md:divide-y max-md:divide-alora-border md:grid-cols-2 md:gap-3 md:p-3.5 lg:hidden">
                {channelStats.map((ch) => (
                  <div key={ch.channel} className="min-w-0 space-y-1.5 p-4 text-xs md:rounded-xl md:border md:border-alora-border md:bg-white md:p-3.5">
                    <div className="flex items-center justify-between font-bold text-[#14171A]">
                      <span>{ch.channel}</span>
                      <span className="tabular-nums">
                        {formatQty(ch.qtyPcs, 'pcs')} ({ch.shipmentCount}x)
                      </span>
                    </div>
                    <div className="flex justify-between text-xs tabular-nums text-[#334155]">
                      <span>Omzet: {formatRp(ch.estRevenueRp, currentUser)}</span>
                      <span>HPP: {formatRp(ch.estCogsRp, currentUser)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full border-collapse text-left alora-type-table tabular-nums">
                  <thead>
                    <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                      <th className="px-4 py-2.5">Kanal Tujuan</th>
                      <th className="px-4 py-2.5 text-right">Kirim</th>
                      <th className="px-4 py-2.5 text-right">Qty Pcs</th>
                      <th className="px-4 py-2.5 text-right">Est. Omzet</th>
                      <th className="px-4 py-2.5 text-right">HPP Terkirim</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-alora-border">
                    {channelStats.map((ch) => (
                      <tr key={ch.channel} className="hover:bg-alora-linen">
                        <td className="px-4 py-2.5 font-semibold text-[#14171A]">{ch.channel}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">{ch.shipmentCount}x</td>
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14171A]">{formatQty(ch.qtyPcs, 'pcs')}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#14171A]">{formatRp(ch.estRevenueRp, currentUser)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#334155]">{formatRp(ch.estCogsRp, currentUser)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      <BestSellerRankingCard motifRanking={motifRanking} currentUser={currentUser} />
        </>
      )}
    </div>
  );
};
