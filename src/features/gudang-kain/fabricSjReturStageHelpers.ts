import type { BadgeTone } from '../../components/shared';
import type { SuratJalanRetur } from '../../types';
import { formatDateWib } from '../../utils/formatters';

export interface SjStageDetail {
  done: boolean;
  tone: BadgeTone;
  heading: string;
  actorMeta: string | null;
  summary: string;
}

export function deriveSjReturStageInfo(sj: SuratJalanRetur): {
  gudang: SjStageDetail;
  finance: SjStageDetail;
} {
  const stage1Done =
    Boolean(sj.shippedAt) ||
    sj.status === 'dikirim_ke_supplier' ||
    sj.status === 'selesai_retur';
  const stage2Done = Boolean(sj.settledAt) || sj.status === 'selesai_retur';

  const gudangActor = sj.shippedBy || 'Admin Gudang';
  const gudangDate = sj.shippedAt ? formatDateWib(sj.shippedAt, true) : null;
  const gudangMeta = `${gudangActor}${gudangDate ? ` · ${gudangDate}` : ''}`;
  const gudang: SjStageDetail = stage1Done
    ? {
        done: true,
        tone: 'success',
        heading: 'Gudang: Selesai Dikirim',
        actorMeta: gudangMeta,
        summary: `Gudang: Selesai Dikirim · ${gudangMeta}`,
      }
    : {
        done: false,
        tone: 'warning',
        heading: 'Gudang: Belum Dikirim',
        actorMeta: null,
        summary: 'Gudang: Belum Dikirim',
      };

  const finActor = sj.settledBy || 'Admin Finance';
  const finDate = sj.settledAt ? formatDateWib(sj.settledAt, true) : null;
  const finMeta = `${finActor}${finDate ? ` · ${finDate}` : ''}`;
  const finance: SjStageDetail = stage2Done
    ? {
        done: true,
        tone: 'success',
        heading: 'Finance: Selesai Penyelesaian',
        actorMeta: finMeta,
        summary: `Finance: Selesai Penyelesaian · ${finMeta}`,
      }
    : {
        done: false,
        tone: stage1Done ? 'warning' : 'neutral',
        heading: 'Finance: Menunggu',
        actorMeta: null,
        summary: 'Finance: Menunggu',
      };

  return { gudang, finance };
}
