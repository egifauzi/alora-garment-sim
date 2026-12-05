import type { Worker, WorkerType } from '../types';

const WORKER_CODE_PREFIX: Record<WorkerType, string> = {
  penjahit_internal: 'JHT',
  cmt_maklon: 'CMT',
  operator_kancing: 'KNC',
};

export function suggestNextWorkerCode(
  workers: Worker[],
  workerType: WorkerType
): string {
  const prefix = WORKER_CODE_PREFIX[workerType];
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  const usedCodes = new Set<string>();
  let maxNum = 0;

  for (const w of workers) {
    const normalized = w.workerCode.trim().toUpperCase();
    usedCodes.add(normalized);
    const match = pattern.exec(normalized);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  let nextNum = maxNum + 1;
  let candidate = `${prefix}-${String(nextNum).padStart(3, '0')}`;
  while (usedCodes.has(candidate)) {
    nextNum += 1;
    candidate = `${prefix}-${String(nextNum).padStart(3, '0')}`;
  }

  return candidate;
}
