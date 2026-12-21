import React from 'react';
import { BookOpen, GitBranch, Layers, Network, Users } from 'lucide-react';
import { HorizontalScrollSlider } from '../../components/shared';
import type { GuideTabId } from './wholeSystemFlowData';

const TABS: ReadonlyArray<{ id: GuideTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'alur', label: 'Alur 12 Tahap (Hulu - Hilir)', icon: Layers },
  { id: 'usecase', label: 'Peta Peran & Tugas', icon: Network },
  { id: 'peran', label: '6 Peran Login & 4 Mitra Tanpa Akun Login', icon: Users },
  { id: 'kasus', label: '8 Skenario Kasus Lapangan', icon: GitBranch },
  { id: 'kamus', label: 'Kamus Kode', icon: BookOpen },
];

/** Short tab names used by the "Kembali ke ..." button after jumping into Kamus Kode. */
export const GUIDE_TAB_SHORT_LABELS: Record<GuideTabId, string> = {
  alur: 'Alur 12 Tahap',
  usecase: 'Peta Peran & Tugas',
  peran: '6 Peran Login',
  kasus: 'Skenario Kasus',
  kamus: 'Kamus Kode',
};

export interface WholeSystemFlowTabBarProps {
  activeTab: GuideTabId;
  onSelectTab: (tab: GuideTabId) => void;
}

export const WholeSystemFlowTabBar: React.FC<WholeSystemFlowTabBarProps> = ({ activeTab, onSelectTab }) => (
  <HorizontalScrollSlider
    ariaLabel="Bagian panduan alur sistem"
    className="border-b border-alora-border bg-alora-linen px-4 py-2.5 sm:px-6"
    activeKey={activeTab}
    fadeBg="linen"
  >
    <div role="tablist" aria-label="Bagian panduan alur sistem" className="flex flex-nowrap items-center gap-1.5">
      {TABS.map(({ id, label, icon: Icon }) => {
        const selected = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={selected}
            data-active={selected ? 'true' : undefined}
            onClick={() => onSelectTab(id)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold sm:min-h-11 sm:px-3.5 ${
              selected ? 'border-alora-navy bg-alora-navy text-white shadow-2xs' : 'border-alora-border bg-white text-[#14171A] hover:border-alora-gold'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-alora-gold-light' : 'text-alora-gold-ink'}`} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  </HorizontalScrollSlider>
);
