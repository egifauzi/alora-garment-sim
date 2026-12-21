import React, { useMemo } from 'react';
import { CODE_GLOSSARY } from './codeGlossaryData';

/** Exact-case tokens that map 1:1 to a Kamus Kode entry. */
const CODE_TERMS: readonly string[] = [
  'ALR-R', 'ALR-B', 'ALR-U', 'BP-FG-GRADE-B', 'BP-FG-A1', 'BP-REJECT-01', 'BP-RETUR-01', 'BP-ACC-01', 'BP-PRT-01', 'BP-A1',
  'SPK', 'GRN', 'HPP', 'COGS', 'CMT', 'QC', 'WIP', 'FG', 'MIX',
];

/** Phrases (matched as written, lowercase, and Title Case) mapped to their Kamus Kode entry. */
const PHRASE_TERMS: ReadonlyArray<readonly [string, string]> = [
  ['Selisih Rp 0', 'Selisih Rp 0'], ['Zero-Drift', 'Selisih Rp 0'], ['Cadangan Permak', 'Cadangan Permak'],
  ['Tindak Lanjut Reject', 'Tindak Lanjut Reject'], ['Menunggu Nota', 'Menunggu Nota'], ['Oper Garapan', 'Oper Garapan'],
  ['Stock Opname', 'Stock Opname'], ['Titik Kancing', 'Titik Kancing'], ['All Size', 'All Size'], ['Grade A', 'Grade A'],
  ['Grade B', 'Grade B'], ['Rework', 'Rework'], ['Majun', 'Majun'], ['Rak Retur', 'BP-RETUR-01'], ['Area Reject', 'BP-REJECT-01'],
  ['Surat Jalan Retur', 'SJR'], ['SJ Retur', 'SJR'],
];

const titleCase = (value: string): string => value.replace(/(^|\s)(\S)/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase());
const escapeRe = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildMatcher(): { re: RegExp; codeOf: Map<string, string> } {
  const known = new Set(CODE_GLOSSARY.map((entry) => entry.code));
  const codeOf = new Map<string, string>();
  for (const term of CODE_TERMS) if (known.has(term)) codeOf.set(term, term);
  for (const [phrase, code] of PHRASE_TERMS) {
    if (!known.has(code)) continue;
    for (const variant of [phrase, phrase.toLowerCase(), titleCase(phrase)]) codeOf.set(variant, code);
  }
  const alternation = [...codeOf.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join('|');
  return { re: new RegExp(`(^|[^A-Za-z0-9-])(${alternation})(?![A-Za-z0-9])`, 'g'), codeOf };
}

const MATCHER = buildMatcher();

export interface GlossaryLinkedTextProps {
  text: string;
  /** When omitted (print / PDF), the text renders as plain copy without jump buttons. */
  onJump?: (code: string) => void;
}

/** Turns known terms into dotted-underline buttons that jump to the Kamus Kode entry. First mention per block only. */
export const GlossaryLinkedText: React.FC<GlossaryLinkedTextProps> = ({ text, onJump }) => {
  const nodes = useMemo(() => {
    if (!onJump) return null;
    const out: React.ReactNode[] = [];
    const seen = new Set<string>();
    const re = new RegExp(MATCHER.re.source, 'g');
    let cursor = 0;
    let match = re.exec(text);
    while (match !== null) {
      const term = match[2] ?? '';
      const code = MATCHER.codeOf.get(term);
      const termStart = match.index + (match[1]?.length ?? 0);
      if (code && !seen.has(code)) {
        seen.add(code);
        if (termStart > cursor) out.push(text.slice(cursor, termStart));
        out.push(
          <button
            key={`${termStart}-${code}`}
            type="button"
            data-glossary-term={code}
            aria-label={`Buka arti ${term} di Kamus Kode`}
            onClick={() => onJump(code)}
            className="inline cursor-pointer rounded-xs bg-transparent p-0 text-left font-semibold text-inherit underline decoration-alora-gold-ink decoration-dotted underline-offset-[3px] hover:text-alora-gold-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-alora-gold"
          >
            {term}
          </button>,
        );
        cursor = termStart + term.length;
      }
      match = re.exec(text);
    }
    if (cursor < text.length) out.push(text.slice(cursor));
    return out;
  }, [text, onJump]);

  if (!nodes) return <>{text}</>;
  return <>{nodes}</>;
};
