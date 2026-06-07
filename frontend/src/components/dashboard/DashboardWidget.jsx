import { Link } from 'react-router-dom';

function DashboardWidget({ title, footerLabel, footerTo, children, className = '' }) {
  return (
    <section
      className={`flex flex-col rounded-xl border border-stone-200/50 bg-card-base shadow-premium-sm transition-shadow ${className}`}
    >
      <div className="border-b border-stone-200/50 bg-warm-surface/30 px-5 py-3">
        <h3 className="font-display text-sm font-semibold text-ink-primary">{title}</h3>
      </div>
      <div className="flex-1 p-4">{children}</div>
      {footerLabel && footerTo && (
        <div className="border-t border-stone-200/60 px-5 py-3">
          <Link
            to={footerTo}
            className="text-sm font-medium text-accent-warm transition-colors hover:text-accent-hover"
          >
            {footerLabel}
          </Link>
        </div>
      )}
    </section>
  );
}

export default DashboardWidget;
