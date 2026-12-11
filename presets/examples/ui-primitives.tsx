import React from 'react';
import './web-ui-tokens.css';

export type PillTone = 'neutral' | 'success' | 'danger';

export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: PillTone }) {
  const toneClass =
    tone === 'success' ? 'pill-success' : tone === 'danger' ? 'pill-danger' : 'pill-neutral';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${toneClass}`}
      style={{ borderRadius: 'var(--radius-pill, 9999px)' }}
    >
      {label}
    </span>
  );
}

export function PlusIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconButton({
  label,
  onClick,
  children
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hig-btn-secondary inline-flex items-center justify-center min-h-[44px] min-w-[44px]"
    >
      {children}
    </button>
  );
}

export function SquircleCard({
  title,
  status,
  onAction,
  children
}: {
  title: string;
  status: string;
  onAction: () => void;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="hig-panel">
      <header className="hig-header">
        <div className="flex items-center gap-2">
          <h3 id={id} className="hig-title">{title}</h3>
          <StatusPill label={status} tone="success" />
        </div>
        <IconButton label={`Add item to ${title}`} onClick={onAction}>
          <PlusIcon />
        </IconButton>
      </header>
      <div className="p-4 sm:p-6">{children}</div>
    </section>
  );
}
