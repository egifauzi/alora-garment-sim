import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { buildMonogramInitials, resolveSwatchStyle } from './swatchColorFallback';

export interface AloraSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  sublabel?: string;
  badge?: string;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  thumbnailColorHint?: string;
  thumbnailInitials?: string;
  showThumbnail?: boolean;
}

export interface AloraSelectChangeEvent {
  target: { value: string };
}

export interface AloraSelectProps {
  id?: string;
  value: string;
  onChange: (event: AloraSelectChangeEvent) => void;
  options?: AloraSelectOption[];
  children?: React.ReactNode;
  disabled?: boolean;
  placeholder?: string;
  'aria-label'?: string;
  className?: string;
}

interface PopoverRect {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

function flattenText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  return React.isValidElement<{ children?: React.ReactNode }>(node) ? flattenText(node.props.children) : '';
}

function extractOptions(children: React.ReactNode): AloraSelectOption[] {
  const out: AloraSelectOption[] = [];
  for (const child of React.Children.toArray(children)) {
    if (!React.isValidElement(child)) continue;
    if (child.type === 'option') {
      const p = child.props as { value?: string | number; disabled?: boolean; children?: React.ReactNode };
      const label = flattenText(p.children).trim();
      const val = p.value !== undefined ? String(p.value) : label;
      out.push({ value: val, label: label || val, disabled: Boolean(p.disabled) });
    } else if (child.type === React.Fragment || child.type === 'optgroup') {
      out.push(...extractOptions((child.props as { children?: React.ReactNode }).children));
    }
  }
  return out;
}

function nextEnabled(opts: readonly AloraSelectOption[], start: number, step: 1 | -1): number {
  for (let i = 0, idx = start; i < opts.length; i += 1) {
    idx = (idx + step + opts.length) % opts.length;
    if (!opts[idx].disabled) return idx;
  }
  return -1;
}

const BASE_TRIGGER =
  'inline-flex min-h-11 sm:min-h-10 items-center justify-between gap-2 rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-left text-xs text-[#14171A] transition-colors duration-150 hover:border-alora-navy/60 focus-visible:outline-2 focus-visible:outline-alora-navy disabled:cursor-not-allowed disabled:opacity-55';

const SelectOptionThumb: React.FC<{ opt: AloraSelectOption }> = ({ opt }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = opt.thumbnailSrc?.trim();

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={opt.thumbnailAlt ?? opt.label}
        loading="lazy"
        decoding="async"
        onError={() => setImgFailed(true)}
        className="h-7 w-7 shrink-0 rounded-lg border border-alora-border-strong bg-alora-linen object-cover"
      />
    );
  }

  const swatch = resolveSwatchStyle(opt.thumbnailColorHint, opt.label);
  const initials = opt.thumbnailInitials?.trim() || buildMonogramInitials(opt.label);
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: swatch.bg, color: swatch.fg }}
      className="inline-flex h-7 w-7 shrink-0 select-none items-center justify-center rounded-lg border border-black/15 font-mono text-[10px] font-bold leading-none tracking-tight"
    >
      {initials}
    </span>
  );
};

export const AloraSelect: React.FC<AloraSelectProps> = ({
  id, value, onChange, options, children, disabled = false,
  placeholder = 'Pilih opsi...', 'aria-label': ariaLabel, className,
}) => {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [rect, setRect] = useState<PopoverRect | null>(null);

  const items = useMemo(() => options ?? extractOptions(children), [options, children]);
  const selectedIdx = useMemo(() => items.findIndex((o) => o.value === value), [items, value]);
  const selected = selectedIdx >= 0 ? items[selectedIdx] : undefined;
  const hasRichContent = useMemo(
    () => items.some((o) => Boolean(o.showThumbnail || o.thumbnailSrc || o.badge || o.sublabel)),
    [items]
  );

  const updatePos = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const r = el.getBoundingClientRect();
    const margin = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minW = hasRichContent ? 340 : 160;
    const width = Math.min(Math.max(r.width, minW), vw - margin * 2);
    const left = Math.max(margin, Math.min(r.left, vw - width - margin));
    const below = vh - r.bottom - margin;
    const above = r.top - margin;
    const flip = below < 220 && above > below;
    const maxHeight = Math.max(120, Math.min(264, (flip ? above : below) - 12));
    setRect(flip ? { left, width, maxHeight, bottom: vh - r.top + 4 } : { left, width, maxHeight, top: r.bottom + 4 });
  }, [hasRichContent]);

  const close = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || items.length === 0) return;
    updatePos();
    setHi(selectedIdx >= 0 && !items[selectedIdx].disabled ? selectedIdx : nextEnabled(items, -1, 1));
    setOpen(true);
  }, [disabled, items, selectedIdx, updatePos]);

  const choose = useCallback((opt: AloraSelectOption) => {
    if (opt.disabled) return;
    if (opt.value !== value) onChange({ target: { value: opt.value } });
    close(true);
  }, [close, onChange, value]);

  useLayoutEffect(() => { if (open) updatePos(); }, [open, updatePos, items.length]);

  useEffect(() => {
    if (open) listboxRef.current?.querySelector<HTMLElement>('[data-highlighted="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, hi]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && !triggerRef.current?.contains(t) && !listboxRef.current?.contains(t)) close(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    };
    const onMove = (e: Event) => {
      if (e.type === 'scroll' && e.target instanceof Node && listboxRef.current?.contains(e.target)) return;
      const r = triggerRef.current?.getBoundingClientRect();
      if (r && (r.bottom < 0 || r.top > window.innerHeight)) close(false);
      else updatePos();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onEsc, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, close, updatePos]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') { if (open) close(false); return; }
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openMenu(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((p) => nextEnabled(items, p < 0 ? -1 : p, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((p) => nextEnabled(items, p < 0 ? 0 : p, -1)); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(nextEnabled(items, -1, 1)); }
    else if (e.key === 'End') { e.preventDefault(); setHi(nextEnabled(items, 0, -1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (hi >= 0 && items[hi] && !items[hi].disabled) choose(items[hi]); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const ch = e.key.toLowerCase();
      for (let i = 0, start = hi >= 0 ? hi + 1 : 0; i < items.length; i += 1) {
        const idx = (start + i) % items.length;
        if (!items[idx].disabled && items[idx].label.toLowerCase().startsWith(ch)) { setHi(idx); break; }
      }
    }
  };

  const extra = className ? className.replace(/\b(?:appearance-none|pr-8|pr-9|pr-10)\b/g, '').trim() : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-activedescendant={open && hi >= 0 ? `${listboxId}-opt-${hi}` : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onKeyDown}
        className={extra ? `${BASE_TRIGGER} ${extra}` : BASE_TRIGGER}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-alora-passive'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="alora-chevron h-4 w-4 shrink-0 text-alora-gold-ink" data-open={open ? 'true' : 'false'} aria-hidden="true" />
      </button>

      {open && rect && typeof document !== 'undefined' && createPortal(
        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          style={{
            left: `${rect.left}px`,
            width: `${rect.width}px`,
            maxHeight: `${rect.maxHeight}px`,
            ...(rect.top !== undefined ? { top: `${rect.top}px` } : { bottom: `${rect.bottom}px` }),
          }}
          className="no-print alora-select-popover fixed z-[70] overflow-y-auto rounded-xl border border-alora-border-strong bg-white p-1.5 shadow-[0_14px_34px_rgba(11,29,58,0.14)]"
        >
          {items.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHi = idx === hi;
            const rowTone = opt.disabled
              ? 'cursor-not-allowed opacity-45 text-alora-passive'
              : isSelected
                ? 'bg-alora-gold-muted font-semibold text-alora-navy'
                : isHi ? 'bg-alora-stone text-[#14171A]' : 'text-[#14171A] hover:bg-alora-stone';
            const hasThumb = Boolean(opt.showThumbnail || opt.thumbnailSrc);
            return (
              <button
                key={`${opt.value}-${idx}`}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-highlighted={isHi ? 'true' : 'false'}
                disabled={opt.disabled}
                onMouseEnter={() => { if (!opt.disabled) setHi(idx); }}
                onClick={() => choose(opt)}
                className={`flex min-h-10 w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors duration-150 ${rowTone}`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  {hasThumb ? <SelectOptionThumb opt={opt} /> : null}
                  <div className="min-w-0 flex-1">
                    <div className="break-words leading-snug">{opt.label}</div>
                    {opt.sublabel ? (
                      <div className="mt-0.5 truncate text-[10px] font-normal text-alora-muted">
                        {opt.sublabel}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {opt.badge ? (
                    <span className="rounded-md border border-alora-border bg-alora-linen px-1.5 py-0.5 text-[10px] font-semibold text-alora-muted">
                      {opt.badge}
                    </span>
                  ) : null}
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-alora-gold-ink" aria-hidden="true" />}
                </div>
              </button>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
};
