import React from 'react';

export interface ProjectItem {
  id: string;
  name: string;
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
  return (
    <section aria-labelledby="projects-heading" className="panel responsive-stack">
      <header className="panel-header">
        <h2 id="projects-heading">Projects</h2>
        <button type="button" className="btn-primary min-h-[44px] min-w-[44px]" onClick={onCreate}>
          New project
        </button>
      </header>

      {isLoading ? (
        <div role="status" aria-live="polite" className="panel-state">
          Loading projects...
        </div>
      ) : errorMessage ? (
        <div role="alert" className="panel-state panel-error">
          <p>{errorMessage}</p>
          <button type="button" className="btn-secondary min-h-[44px]" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="panel-state panel-empty">
          <p>No projects yet. Create your first project to begin tracking changes.</p>
          <button type="button" className="btn-primary min-h-[44px]" onClick={onCreate}>
            Create first project
          </button>
        </div>
      ) : (
        <ul className="project-list">
          {items.map(item => (
            <li key={item.id} className="project-row sm:flex sm:items-center sm:justify-between">
              <span>{item.name}</span>
              <time dateTime={item.updatedAt}>{item.updatedAt}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
