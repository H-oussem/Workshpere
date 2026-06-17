function CallOverlayBackdrop({ children, className = '' }) {
  return (
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-ink-primary/40 p-4 backdrop-blur-sm ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export default CallOverlayBackdrop;
