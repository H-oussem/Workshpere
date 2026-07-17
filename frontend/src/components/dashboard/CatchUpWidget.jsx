import useDashboardStore from '../../store/dashboardStore';
import DashboardWidget from './DashboardWidget';

function CatchUpWidget() {
  const catchUpDigest = useDashboardStore((s) => s.catchUpDigest);
  const isGeneratingDigest = useDashboardStore((s) => s.isGeneratingDigest);
  const generateCatchUpDigest = useDashboardStore((s) => s.generateCatchUpDigest);

  function handleGenerate() {
    generateCatchUpDigest().catch(() => {
      // Error surfaced via the shared dashboard error banner in Dashboard.jsx
    });
  }

  return (
    <DashboardWidget title="Catch Me Up" className="lg:col-span-2">
      {isGeneratingDigest ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-4 animate-pulse rounded bg-stone-100" />
          ))}
        </div>
      ) : catchUpDigest ? (
        <div className="flex flex-col gap-3">
          <p className="whitespace-pre-line text-sm text-ink-primary">{catchUpDigest}</p>
          <button
            type="button"
            onClick={handleGenerate}
            className="self-start text-xs font-medium text-accent-warm hover:text-accent-hover"
          >
            Refresh
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleGenerate}
          className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-warm-surface"
        >
          Catch me up
        </button>
      )}
    </DashboardWidget>
  );
}

export default CatchUpWidget;
