import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { MarqueeTextInput } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { isMultiWarehouseEnabled } from '../../types';
import { CODE_GLOSSARY, CODE_GLOSSARY_GROUPS } from './codeGlossaryData';

export const CodeGlossarySection: React.FC = () => {
  const store = useOptionalAloraStore();
  const showMultiWh = store ? isMultiWarehouseEnabled(store.companySettings) : false;
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();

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
            placeholder="Contoh: ALR-R, SPK, rak retur"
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
                <li key={entry.code} className="rounded-xl border border-alora-border bg-white p-3 shadow-2xs">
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
