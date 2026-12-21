import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { MarqueeTextInput } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled } from '../../types';
import { CODE_GLOSSARY, CODE_GLOSSARY_GROUPS, glossaryEntryId } from './codeGlossaryData';

export interface CodeGlossarySectionProps {
  /** Entry code to scroll to and highlight (set when jumping from a clickable term). */
  focusCode?: string | null;
  /** Changes on every jump so the same entry can be re-focused. */
  focusNonce?: number;
  /** Name of the tab the reader came from, shown on the return button. */
  returnLabel?: string | null;
  onReturn?: () => void;
}

export const CodeGlossarySection: React.FC<CodeGlossarySectionProps> = ({ focusCode = null, focusNonce = 0, returnLabel = null, onReturn }) => {
  const store = useOptionalAloraStore();
  const showMultiWh = store ? isMultiWarehouseEnabled(store.companySettings) : false;
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();

  useEffect(() => {
    if (!focusCode) return;
    const target = document.getElementById(glossaryEntryId(focusCode));
    if (!target) return;
    const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [focusCode, focusNonce]);

  const visibleGroups = useMemo(
    () =>
      CODE_GLOSSARY_GROUPS.map((group) => ({
        ...group,
        entries: CODE_GLOSSARY.filter(
          (entry) =>
            (showMultiWh || !entry.requiresMultiWarehouse) &&
            entry.group === group.id &&
            (needle.length === 0 ||
              `${entry.code} ${entry.meaning} ${entry.example}`.toLowerCase().includes(needle)),
        ),
      })).filter((group) => group.entries.length > 0),
    [needle, showMultiWh],
  );

  return (
    <div className="space-y-4" data-testid="code-glossary">
      {onReturn && returnLabel && (
        <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-alora-gold/45 bg-alora-linen px-3 py-2 shadow-2xs">
          <button
            type="button"
            data-testid="glossary-return-btn"
            onClick={onReturn}
            className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg bg-alora-navy px-3 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light sm:min-h-10"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
            <span>Kembali ke {returnLabel}</span>
          </button>
        </div>
      )}
      <div className="rounded-xl border border-alora-border bg-white p-3">
        <label htmlFor="code-glossary-search" className="text-xs font-semibold text-alora-muted">
          Cari kode atau singkatan
        </label>
        <div className="relative mt-1.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-alora-muted" aria-hidden="true" />
          <MarqueeTextInput
            id="code-glossary-search"
            name="codeGlossarySearch"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Contoh: ALR-R, SPK, Majun, rak retur"
            className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white py-2 pl-9 pr-3 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
          />
        </div>
      </div>

      {visibleGroups.length === 0 ? (
        <p className="rounded-xl border border-alora-border bg-white p-4 text-xs text-[#334155]">
          Tidak ada kode yang cocok. Coba kata lain, misalnya SPK atau retur.
        </p>
      ) : (
        visibleGroups.map((group) => (
          <section key={group.id} aria-label={group.label} className="space-y-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-alora-navy">{group.label}</h3>
              <p className="text-xs text-[#334155]">{group.hint}</p>
            </div>
            <ul className="alora-odd-last-full-all grid gap-2 md:grid-cols-2">
              {group.entries.map((entry) => (
                <li
                  key={entry.code}
                  id={glossaryEntryId(entry.code)}
                  data-focused={focusCode === entry.code ? 'true' : undefined}
                  className={`scroll-mt-16 rounded-xl border bg-white p-3 shadow-2xs transition-colors ${focusCode === entry.code ? 'border-alora-gold ring-2 ring-alora-gold/40' : 'border-alora-border'}`}
                >
                  <span className="inline-flex rounded-md border border-alora-border bg-alora-linen px-2 py-0.5 font-mono text-xs font-bold text-alora-navy">
                    {entry.code}
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#14171A]">{entry.meaning}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                    <span className="font-semibold text-alora-gold-ink">Contoh: </span>
                    {entry.example}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
};
