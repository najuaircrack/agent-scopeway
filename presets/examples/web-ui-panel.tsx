import React from 'react';
import './web-ui-tokens.css';

export interface ProjectItem {
  id: string;
  name: string;
  amount: string;
  updatedAt: string;
}

export interface ProjectListPanelProps {
  items: ProjectItem[];
  isLoading: boolean;
  errorMessage: string | null;
  onCreate: () => void;
  onRetry: () => void;
}

export function ProjectListPanel({
  items,
  isLoading,
  errorMessage,
  onCreate,
  onRetry
}: ProjectListPanelProps) {
  const headingId = React.useId();

  return (
    <section aria-labelledby={headingId} className="hig-panel">
      <header className="hig-header">
        <div>
          <h2 id={headingId} className="hig-title">Projects</h2>
          <p className="hig-muted">{items.length} active</p>
        </div>
        <button type="button" className="hig-btn-primary" onClick={onCreate}>
          New project
        </button>
      </header>

      {isLoading ? (
        <div role="status" aria-live="polite" className="hig-state">
          Loading projects...
        </div>
      ) : errorMessage ? (
        <div role="alert" className="hig-state hig-state-error">
          <p>{errorMessage}</p>
          <button type="button" className="hig-btn-secondary" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div role="status" aria-live="polite" className="hig-state">
          <p>No projects yet. Create one to start tracking work.</p>
          <button type="button" className="hig-btn-primary" onClick={onCreate}>
            Create first project
          </button>
        </div>
      ) : (
        <ul className="hig-list">
          {items.map(item => (
            <li key={item.id} className="hig-row sm:grid">
              <span className="hig-numeric hig-muted">{item.id}</span>
              <span>{item.name}</span>
              <span className="hig-numeric">{item.amount}</span>
              <time className="hig-numeric hig-muted" dateTime={item.updatedAt}>
                {item.updatedAt}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
