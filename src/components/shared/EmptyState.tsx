import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={`rounded-xl border border-dashed border-alora-border-strong bg-alora-linen px-4 py-7 text-center ${className}`}
    >
      {icon && (
        <div
          className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-alora-border bg-white text-alora-muted shadow-2xs"
          aria-hidden="true"
        >
          {icon}
        </div>
      )}
      <p className="font-display text-[15px] font-bold text-[#14171A]">{title}</p>
      {description && (
        <p className="mx-auto mt-1 max-w-md text-xs font-normal leading-relaxed text-alora-muted">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
};
