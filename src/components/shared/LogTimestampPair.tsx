import React from 'react';
import { formatDateTimePartsWib } from '../../utils/formatters';

export interface LogTimestampCellsProps {
  iso?: string;
  className?: string;
  dateClassName?: string;
  timeClassName?: string;
}

export const LogTimestampCells: React.FC<LogTimestampCellsProps> = ({
  iso,
  className = 'px-3 py-2',
  dateClassName = 'text-[#14171A]',
  timeClassName = 'text-[#334155]',
}) => {
  const parts = formatDateTimePartsWib(iso);
  return (
    <>
      <td
        data-log-col="date"
        className={`whitespace-nowrap tabular-nums text-xs ${className} ${dateClassName}`.trim()}
      >
        {parts.date}
      </td>
      <td
        data-log-col="time"
        className={`whitespace-nowrap tabular-nums text-xs ${className} ${timeClassName}`.trim()}
      >
        {parts.time}
      </td>
    </>
  );
};

export interface LogTimestampGridProps {
  iso?: string;
  dateLabel?: string;
  timeLabel?: string;
  className?: string;
}

export const LogTimestampGrid: React.FC<LogTimestampGridProps> = ({
  iso,
  dateLabel = 'Tanggal',
  timeLabel = 'Waktu',
  className = '',
}) => {
  const parts = formatDateTimePartsWib(iso);
  return (
    <div className={`alora-timestamp-container ${className}`.trim()}>
      <div
        data-testid="log-timestamp-grid"
        className="alora-timestamp-grid rounded-lg border border-alora-divider bg-alora-linen/75 px-2.5 py-1.5 text-xs tabular-nums"
      >
        <div className="min-w-0">
          <span className="block text-xs font-medium text-alora-muted">{dateLabel}</span>
          <span className="block break-words font-semibold text-[#14171A]">{parts.date}</span>
        </div>
        <div className="alora-timestamp-time-col min-w-0">
          <span className="block text-xs font-medium text-alora-muted">{timeLabel}</span>
          <span className="block break-words font-medium text-[#334155]">{parts.time}</span>
        </div>
      </div>
    </div>
  );
};
