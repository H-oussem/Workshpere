function CallCardShell({ children, className = '', shadow = 'premium-md' }) {
  const shadowClass = shadow === 'premium-lg' ? 'shadow-premium-lg' : 'shadow-premium-md';

  return (
    <div
      className={`w-full max-w-sm animate-scale-in rounded-3xl border border-stone-200/60 bg-card-base p-6 ${shadowClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export default CallCardShell;
