import React from 'react';

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'neutral';
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    brand: 'bg-brand-soft text-brand',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
    danger: 'bg-danger-soft text-danger',
    neutral: 'bg-surface-muted text-foreground-muted',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
