import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  NumericInput,
  commitNumericDraft,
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
    expect(intStepperHtml).toContain('font-mono');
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
  });
});
