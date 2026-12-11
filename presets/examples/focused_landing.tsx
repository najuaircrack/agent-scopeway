import React from 'react';
import './web-ui-tokens.css';

export interface ProofMetric {
  label: string;
  value: string;
}

export interface FocusedLandingProps {
  headline: string;
  summary: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  proof: ProofMetric[];
  detailsSummary: string;
  detailsBody: string;
}

export function FocusedLanding({
  headline,
  summary,
  primaryActionLabel,
  onPrimaryAction,
  proof,
  detailsSummary,
  detailsBody
}: FocusedLandingProps) {
  const headingId = React.useId();

  return (
    <main aria-labelledby={headingId} className="hig-panel">
      <header className="hig-header">
        <div>
          <h1 id={headingId} className="hig-title">{headline}</h1>
          <p className="hig-muted">{summary}</p>
        </div>
        <button type="button" className="hig-btn-primary" onClick={onPrimaryAction}>
          {primaryActionLabel}
        </button>
      </header>

      <ul className="hig-list">
        {proof.slice(0, 3).map(item => (
          <li key={item.label} className="hig-row sm:grid">
            <span className="hig-muted">{item.label}</span>
            <strong className="hig-numeric">{item.value}</strong>
          </li>
        ))}
      </ul>

      <details className="hig-state">
        <summary>{detailsSummary}</summary>
        <p>{detailsBody}</p>
      </details>
    </main>
  );
}
