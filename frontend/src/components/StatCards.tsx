import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import './StatCards.css';

interface StatCardProps {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  detail?: ReactNode;
  progress?: { value: number; target?: number; label?: ReactNode };
  action?: { label: string; run: () => void };
}

export function StatCards({ children, label, columns = 4 }: {
  children: ReactNode;
  label: string;
  columns?: 2 | 3 | 4 | 5;
}) {
  return (
    <section className="forma-stat-cards" aria-label={label}>
      <div className="forma-stat-grid" data-columns={columns}>{children}</div>
    </section>
  );
}

const percentage = (value: number) => Math.min(100, Math.max(0, value));

export function StatCard({ label, value, icon, detail, progress, action }: StatCardProps) {
  const content = (
    <>
      <span className="forma-stat-heading">
        <span className="forma-stat-icon" aria-hidden="true">{icon}</span>
        <span className="forma-stat-label">{label}</span>
      </span>
      <span className="forma-stat-value">{value}</span>
      {detail != null && <span className="forma-stat-detail">{detail}</span>}
      {progress && Number.isFinite(progress.value) && (
        <span className="forma-stat-progress">
          {progress.label != null && <span className="forma-stat-progress-label">{progress.label}</span>}
          <span className="forma-stat-track" aria-hidden="true">
            <span style={{ width: `${percentage(progress.value)}%` }} />
            {progress.target !== undefined && Number.isFinite(progress.target) && (
              <span className="forma-stat-target" style={{ left: `${percentage(progress.target)}%` }} />
            )}
          </span>
        </span>
      )}
      {action && (
        <span className="forma-stat-footer">
          {action.label} <ChevronRight size={15} aria-hidden="true" />
        </span>
      )}
    </>
  );

  return action
    ? <button type="button" className="forma-stat-card" onClick={action.run}>{content}</button>
    : <article className="forma-stat-card">{content}</article>;
}
