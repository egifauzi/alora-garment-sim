import React, { useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { MarqueeTextInput, NumericInput } from '../../components/shared';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import type { RepeatOrderResolution } from '../../types';
import { formatQty } from '../../utils/formatters';
import { padRollNum } from './fabricUiHelpers';

interface NewFabricTypeFormProps {
  onAdd: (
    code: string,
    name: string,
    desc?: string,
    onConfirmedReset?: () => void,
  ) => { ok: boolean; message: string } | void;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
  onClose: () => void;
}

export const NewFabricTypeForm: React.FC<NewFabricTypeFormProps> = ({
  onAdd,
  isSubmitting,
  errorMessage,
  onClearError,
  onClose,
}) => {
  const idPrefix = useId();
  const localMut = useConfirmedMutation();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const isControlled = isSubmitting !== undefined;
  const busy = isControlled ? isSubmitting : localMut.isSubmitting;
  const formError = isControlled ? (errorMessage ?? null) : localMut.submitError;

  const clearErrors = () => {
    onClearError?.();
    localMut.clearSubmitError();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const resetFields = () => {
      setCode('');
      setName('');
      setDesc('');
    };
    if (isControlled) {
      onAdd(code, name, desc || undefined, resetFields);
      return;
    }
    localMut.runConfirmedMutation({
      mutate: () => onAdd(code, name, desc || undefined) ?? { ok: true, message: '' },
      onConfirmed: resetFields,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-4 space-y-3 rounded-xl border border-alora-border bg-alora-linen p-4"
    >
      {formError ? (
        <div
          role="alert"
          className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label
            htmlFor={`${idPrefix}-code`}
            className="mb-1 block text-xs font-semibold text-[#14171A]"
          >
            Kode Jenis Bahan <span className="text-alora-danger">*</span>
          </label>
          <input
            id={`${idPrefix}-code`}
            name="fabricTypeCode"
            data-alora-new-type-code="true"
            type="text"
            autoComplete="off"
            aria-required="true"
            disabled={busy}
            value={code}
            onChange={(e) => {
              clearErrors();
              setCode(e.target.value.toUpperCase());
            }}
            placeholder="cth: VOAL"
            maxLength={6}
            className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs uppercase text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-55"
          />
        </div>
        <div className="sm:col-span-8">
          <label
            htmlFor={`${idPrefix}-name`}
            className="mb-1 block text-xs font-semibold text-[#14171A]"
          >
            Nama Jenis Bahan <span className="text-alora-danger">*</span>
          </label>
          <MarqueeTextInput
            id={`${idPrefix}-name`}
            name="fabricTypeName"
            type="text"
            autoComplete="off"
            aria-required="true"
            disabled={busy}
            value={name}
            onChange={(e) => {
              clearErrors();
              setName(e.target.value);
            }}
            placeholder="cth: Katun Voal Premium"
            className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-55"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-desc`}
          className="mb-1 block text-xs font-semibold text-[#14171A]"
        >
          Keterangan <span className="font-normal text-alora-passive">(opsional)</span>
        </label>
        <MarqueeTextInput
          id={`${idPrefix}-desc`}
          name="fabricTypeDescription"
          type="text"
          autoComplete="off"
          disabled={busy}
          value={desc}
          onChange={(e) => {
            clearErrors();
            setDesc(e.target.value);
          }}
          placeholder="cth: Jatuh lembut, cocok untuk gamis & tunik"
          className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-55"
        />
      </div>

      <div className="grid w-full grid-cols-2 gap-1.5 pt-0.5 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (!busy) onClose();
          }}
          className="inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-medium text-[#14171A] hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 min-w-0 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs"
        >
          {busy ? 'Menyimpan...' : 'Simpan Jenis Bahan'}
        </button>
      </div>
    </form>
  );
};

interface FabricGrnRollEditorProps {
  resolution: RepeatOrderResolution;
  rollYards: Array<number | null>;
  onChangeRollYards: React.Dispatch<React.SetStateAction<Array<number | null>>>;
  totalYards: number;
}

export const FabricGrnRollEditor: React.FC<FabricGrnRollEditorProps> = ({
  resolution,
  rollYards,
  onChangeRollYards,
  totalYards,
}) => {
  const rollIdPrefix = useId();

  return (
    <div className="rounded-xl border border-alora-border bg-alora-linen p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-display text-xs font-bold text-[#14171A]">
            Rincian Yard per Roll <span className="text-alora-danger">*</span> (
            {rollYards.length} Roll)
          </span>
          <span className="ml-2 text-xs font-semibold tabular-nums text-alora-navy">
            Total {formatQty(totalYards, 'Yard')}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onChangeRollYards((prev) => [...prev, null])}
          className="inline-flex min-h-11 sm:min-h-10 items-center gap-1 rounded-xl border border-alora-navy bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-gold-muted"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Roll</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {rollYards.map((yd, idx) => {
          const rollNo = resolution.startRollNumber + idx;
          const rollInputId = `${rollIdPrefix}-roll-yard-${idx}`;
          return (
            <div
              key={idx}
              className="rounded-xl border border-alora-border bg-white p-2.5"
            >
              <div className="flex items-center justify-between gap-1">
                <label
                  htmlFor={rollInputId}
                  className="text-xs font-bold tabular-nums text-[#334155]"
                >
                  {padRollNum(rollNo)}
                </label>
                {rollYards.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeRollYards((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Hapus roll ${padRollNum(rollNo)}`}
                    className="inline-flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg text-[#526071] hover:bg-alora-danger-soft hover:text-alora-danger"
                  >
                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  </button>
                ) : null}
              </div>
              <div className="mt-1.5">
                <NumericInput
                  id={rollInputId}
                  name={`rollYard-${idx}`}
                  allowEmpty
                  allowDecimal
                  allowNegative
                  step={0.5}
                  placeholder="cth: 100"
                  unitSuffix="Yd"
                  ariaLabel={`Panjang yard roll ${padRollNum(rollNo)}`}
                  value={yd}
                  onChange={() => undefined}
                  onChangeNullable={(next) =>
                    onChangeRollYards((prev) =>
                      prev.map((item, i) => (i === idx ? next : item))
                    )
                  }
                  inputClassName={`min-h-11 px-2.5 py-2 text-sm font-bold ${
                    yd !== null && yd <= 0
                      ? 'border-alora-danger text-alora-danger'
                      : 'text-[#14171A]'
                  }`}
                />
                {yd !== null && yd <= 0 ? (
                  <p role="alert" className="mt-1 text-[0.6875rem] font-medium text-alora-danger">
                    Yard wajib lebih dari 0.
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
