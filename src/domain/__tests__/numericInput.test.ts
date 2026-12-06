import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  NumericInput,
  commitNumericDraft,
  computeFormattedCaretIndex,
  formatNumericValue,
  sanitizeNumericDraft,
  shouldSyncNumericDraft,
  stepNumericValue,
  toggleNumericSign,
} from '../../components/shared';

describe('NumericInput state machine & pure helpers', () => {
  it('prevents Pattern A (1 -> "" -> 4 produces "4", never "14") with zero eager min clamping', () => {
    const step1Backspace = sanitizeNumericDraft('', { allowDecimal: false });
    expect(step1Backspace).toEqual({ draft: '', parsed: null });

    // While focused, parent receives 0 (lastCommitted = 0) and draft stays ""
    expect(shouldSyncNumericDraft(true, 0, 0)).toBe(false);

    const step2Type4 = sanitizeNumericDraft('4', { allowDecimal: false });
    expect(step2Type4).toEqual({ draft: '4', parsed: 4 });

    const step3Blur = commitNumericDraft(step2Type4.draft, { min: 1, max: 99 });
    expect(step3Blur).toEqual({ value: 4, draft: '4' });
  });

  it('prevents Pattern B (0 -> 4 produces "4", never "04") while keeping literal "0"', () => {
    expect(sanitizeNumericDraft('0', { allowDecimal: false })).toEqual({ draft: '0', parsed: 0 });
    expect(sanitizeNumericDraft('04', { allowDecimal: false })).toEqual({ draft: '4', parsed: 4 });
    expect(sanitizeNumericDraft('007', { allowDecimal: false })).toEqual({ draft: '7', parsed: 7 });
    expect(sanitizeNumericDraft('00', { allowDecimal: false })).toEqual({ draft: '0', parsed: 0 });
    expect(sanitizeNumericDraft('12e5+abc', { allowDecimal: false })).toEqual({
      draft: '125',
      parsed: 125,
    });
  });

  it('preserves "0." decimal typing and normalizes Indonesian comma "," to "."', () => {
    expect(sanitizeNumericDraft('0.', { allowDecimal: true })).toEqual({ draft: '0.', parsed: 0 });
    expect(sanitizeNumericDraft('0,', { allowDecimal: true })).toEqual({ draft: '0.', parsed: 0 });
    expect(sanitizeNumericDraft('0.5', { allowDecimal: true })).toEqual({
      draft: '0.5',
      parsed: 0.5,
    });
    expect(sanitizeNumericDraft('00.5', { allowDecimal: true })).toEqual({
      draft: '0.5',
      parsed: 0.5,
    });
    expect(sanitizeNumericDraft('12,5', { allowDecimal: true })).toEqual({
      draft: '12.5',
      parsed: 12.5,
    });
    expect(sanitizeNumericDraft('12,567', { allowDecimal: true, maxDecimals: 2 })).toEqual({
      draft: '12.56',
      parsed: 12.56,
    });
    expect(sanitizeNumericDraft('12.3.4', { allowDecimal: true })).toEqual({
      draft: '12.34',
      parsed: 12.34,
    });
    expect(sanitizeNumericDraft('12,5', { allowDecimal: false })).toEqual({
      draft: '125',
      parsed: 125,
    });
  });

  it('steps decimals without IEEE-754 float drift (0.1 + 0.2 === 0.3)', () => {
    const sum = stepNumericValue(0.1, 1, {
      step: 0.2,
      allowDecimal: true,
      maxDecimals: 2,
      min: 0,
    });
    expect(sum).toBe(0.3);

    const diff = stepNumericValue(0.3, -1, {
      step: 0.1,
      allowDecimal: true,
      maxDecimals: 2,
      min: 0,
    });
    expect(diff).toBe(0.2);

    expect(stepNumericValue(1, -1, { min: 1, max: 99, step: 1 })).toBe(1);
    expect(stepNumericValue(99, 1, { min: 1, max: 99, step: 1 })).toBe(99);
    expect(stepNumericValue(null, 1, { min: 1, step: 1 })).toBe(2);
    expect(stepNumericValue(0, -1, { allowNegative: false, step: 1 })).toBe(0);
    expect(stepNumericValue(0, -1, { allowNegative: true, step: 1000 })).toBe(-1000);
  });

  it('commits and clamps cleanly on blur, respecting allowEmpty and emptyFallback', () => {
    expect(commitNumericDraft('', { allowEmpty: true, min: 1 })).toEqual({
      value: null,
      draft: '',
    });
    expect(commitNumericDraft('-', { allowEmpty: true, allowNegative: true })).toEqual({
      value: null,
      draft: '',
    });
    expect(commitNumericDraft('', { allowEmpty: false, min: 1 })).toEqual({
      value: 1,
      draft: '1',
    });
    expect(commitNumericDraft('', { allowEmpty: false, emptyFallback: 5, min: 0 })).toEqual({
      value: 5,
      draft: '5',
    });
    expect(commitNumericDraft('150', { min: 1, max: 99 })).toEqual({
      value: 99,
      draft: '99',
    });
    expect(commitNumericDraft('0', { min: 1, max: 99 })).toEqual({
      value: 1,
      draft: '1',
    });
    expect(commitNumericDraft('12,567', { allowDecimal: true, maxDecimals: 2 })).toEqual({
      value: 12.57,
      draft: '12.57',
    });
    expect(commitNumericDraft('-5000', { allowNegative: true })).toEqual({
      value: -5000,
      draft: '-5000',
    });
    expect(formatNumericValue(-0)).toBe('0');
    expect(formatNumericValue(null)).toBe('');
  });

  it('syncs external presets immediately even when focused', () => {
    // Focused & value matches what user just committed -> keep local draft
    expect(shouldSyncNumericDraft(true, 0, 0)).toBe(false);
    expect(shouldSyncNumericDraft(true, null, null)).toBe(false);
    // Focused & external preset button (e.g. Maks / Isi Sisa) changed value -> sync!
    expect(shouldSyncNumericDraft(true, 50, 0)).toBe(true);
    expect(shouldSyncNumericDraft(true, 0, 12)).toBe(true);
    // Unfocused -> always sync to prop value
    expect(shouldSyncNumericDraft(false, 5, 5)).toBe(true);
  });

  it('toggles +/- sign cleanly for iOS negative numeric entry (Payroll adjustmentRp)', () => {
    expect(toggleNumericSign('5000', 5000, { allowEmpty: true })).toEqual({
      value: -5000,
      draft: '-5000',
    });
    expect(toggleNumericSign('-5000', -5000, { allowEmpty: true })).toEqual({
      value: 5000,
      draft: '5000',
    });
    expect(toggleNumericSign('', null, { allowEmpty: true })).toEqual({
      value: null,
      draft: '-',
    });
    expect(toggleNumericSign('-', null, { allowEmpty: true })).toEqual({
      value: null,
      draft: '',
    });
    expect(toggleNumericSign('0', 0, { allowEmpty: false })).toEqual({
      value: 0,
      draft: '-',
    });
  });

  it('renders accessible SSR markup with type="text", inputMode, role="spinbutton", stepper & sign toggle', () => {
    const intStepperHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        id: 'target-rolls',
        value: 4,
        onChange: () => {},
        min: 1,
        max: 99,
        showStepper: true,
        ariaLabel: 'Target Roll',
      }),
    );
    expect(intStepperHtml).toContain('type="text"');
    expect(intStepperHtml).toContain('inputMode="numeric"');
    expect(intStepperHtml).toContain('role="spinbutton"');
    expect(intStepperHtml).toContain('aria-valuenow="4"');
    expect(intStepperHtml).toContain('aria-valuemin="1"');
    expect(intStepperHtml).toContain('aria-valuemax="99"');
    expect(intStepperHtml).toContain('min-h-11 min-w-11 shrink-0');
    expect(intStepperHtml).toContain('Kurangi Target Roll');
    expect(intStepperHtml).toContain('Tambah Target Roll');
    expect(intStepperHtml).not.toContain('font-mono');
    expect(intStepperHtml).toContain('tabular-nums');
    expect(intStepperHtml).not.toContain('type="number"');
    expect(intStepperHtml).not.toContain('backdrop-blur');

    const decimalHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        value: 55.5,
        onChange: () => {},
        allowDecimal: true,
        unitSuffix: 'Yd',
        ariaLabel: 'Panjang Roll',
      }),
    );
    expect(decimalHtml).toContain('inputMode="decimal"');
    expect(decimalHtml).toContain('value="55.5"');
    expect(decimalHtml).toContain('Yd');

    const signedHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        value: -15000,
        onChange: () => {},
        allowNegative: true,
        allowEmpty: true,
        showSignToggle: true,
        ariaLabel: 'Koreksi Upah',
      }),
    );
    expect(signedHtml).toContain('±');
    expect(signedHtml).toContain('Ubah tanda Koreksi Upah');
    expect(signedHtml).toContain('value="-15000"');

    const rupiahHtml = renderToStaticMarkup(
      React.createElement(NumericInput, {
        value: 1250000,
        onChange: () => {},
        formatThousands: true,
        ariaLabel: 'Harga per Yard',
      }),
    );
    expect(rupiahHtml).toContain('value="1.250.000"');
    expect(rupiahHtml).toContain('aria-valuenow="1250000"');
  });

  it('formats and sanitizes Indonesian thousand separators when formatThousands is enabled', () => {
    expect(formatNumericValue(10000, { formatThousands: true })).toBe('10.000');
    expect(formatNumericValue(1250000, { formatThousands: true })).toBe('1.250.000');
    expect(formatNumericValue(-15000, { formatThousands: true })).toBe('-15.000');
    expect(formatNumericValue(0, { formatThousands: true })).toBe('0');
    expect(formatNumericValue(-0, { formatThousands: true })).toBe('0');
    expect(formatNumericValue(null, { formatThousands: true })).toBe('');

    // Non-Rupiah fields stay 100% unchanged
    expect(formatNumericValue(10000)).toBe('10000');
    expect(formatNumericValue(10000, { formatThousands: false })).toBe('10000');
    expect(sanitizeNumericDraft('10000', { formatThousands: false })).toEqual({
      draft: '10000',
      parsed: 10000,
    });

    // Live typing & Rupiah paste handling
    expect(sanitizeNumericDraft('10000', { formatThousands: true })).toEqual({
      draft: '10.000',
      parsed: 10000,
    });
    expect(sanitizeNumericDraft('1250000', { formatThousands: true })).toEqual({
      draft: '1.250.000',
      parsed: 1250000,
    });
    expect(sanitizeNumericDraft('Rp 22.500', { formatThousands: true })).toEqual({
      draft: '22.500',
      parsed: 22500,
    });
    expect(sanitizeNumericDraft('rp 1.250.000', { formatThousands: true })).toEqual({
      draft: '1.250.000',
      parsed: 1250000,
    });
    expect(sanitizeNumericDraft('0045000', { formatThousands: true })).toEqual({
      draft: '45.000',
      parsed: 45000,
    });
    expect(sanitizeNumericDraft('', { formatThousands: true })).toEqual({
      draft: '',
      parsed: null,
    });
  });

  it('handles negative thousand-formatted drafts, commit, stepping, and sign toggle cleanly', () => {
    expect(
      sanitizeNumericDraft('-15000', { formatThousands: true, allowNegative: true }),
    ).toEqual({ draft: '-15.000', parsed: -15000 });
    expect(
      sanitizeNumericDraft('-Rp 15.000', { formatThousands: true, allowNegative: true }),
    ).toEqual({ draft: '-15.000', parsed: -15000 });
    expect(
      sanitizeNumericDraft('-', { formatThousands: true, allowNegative: true }),
    ).toEqual({ draft: '-', parsed: null });
    expect(
      sanitizeNumericDraft('-0', { formatThousands: true, allowNegative: true }),
    ).toEqual({ draft: '-0', parsed: 0 });
    expect(
      sanitizeNumericDraft('-15000', { formatThousands: true, allowNegative: false }),
    ).toEqual({ draft: '15.000', parsed: 15000 });

    expect(
      commitNumericDraft('10.000', { formatThousands: true, min: 0 }),
    ).toEqual({ value: 10000, draft: '10.000' });
    expect(
      commitNumericDraft('-15.000', { formatThousands: true, allowNegative: true }),
    ).toEqual({ value: -15000, draft: '-15.000' });
    expect(
      commitNumericDraft('', { formatThousands: true, emptyFallback: 25000 }),
    ).toEqual({ value: 25000, draft: '25.000' });
    expect(
      commitNumericDraft('...', { formatThousands: true, allowEmpty: true }),
    ).toEqual({ value: null, draft: '' });

    expect(
      toggleNumericSign('15.000', 15000, { formatThousands: true, allowEmpty: true }),
    ).toEqual({ value: -15000, draft: '-15.000' });
    expect(
      toggleNumericSign('-15.000', -15000, { formatThousands: true, allowEmpty: true }),
    ).toEqual({ value: 15000, draft: '15.000' });

    expect(
      stepNumericValue(10000, 1, { step: 500, formatThousands: true }),
    ).toBe(10500);
  });

  it('preserves caret position accurately across thousand separator insertions and deletions', () => {
    // Inserting "5" after "10" in "10.000" -> "105.000" (caret right after "105")
    expect(computeFormattedCaretIndex('105', '105.000')).toBe(3);
    // Inserting "2" after "1" in "100.000" -> "1.200.000" (jumps over newly added dot)
    expect(computeFormattedCaretIndex('12', '1.200.000')).toBe(3);
    // Deleting "0" after "1" in "10.000" -> "1.000"
    expect(computeFormattedCaretIndex('1', '1.000')).toBe(1);
    // Deleting digit after dot in "10.000" ("10." before cursor) -> "1.000" (after "1.0")
    expect(computeFormattedCaretIndex('10.', '1.000')).toBe(3);
    // Typing at end of string
    expect(computeFormattedCaretIndex('10.0000', '100.000')).toBe(7);
    // Leading-zero replacement ("05" -> "5", "0" -> "0", leading "0" before "500")
    expect(computeFormattedCaretIndex('05', '5')).toBe(1);
    expect(computeFormattedCaretIndex('0', '0')).toBe(1);
    expect(computeFormattedCaretIndex('0', '500')).toBe(0);
    // Paste with Rp prefix
    expect(computeFormattedCaretIndex('Rp 22.5', '22.500')).toBe(4);
    // Negative formatting caret preservation
    expect(computeFormattedCaretIndex('-15', '-15.000', true)).toBe(3);
    expect(computeFormattedCaretIndex('-12', '-1.200.000', true)).toBe(4);
    expect(computeFormattedCaretIndex('-', '-15.000', true)).toBe(1);
  });
});
