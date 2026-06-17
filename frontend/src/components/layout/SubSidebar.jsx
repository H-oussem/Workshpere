function SubSidebar({ children }) {
  if (!children) {
    if (import.meta.env.DEV) {
      console.warn('[SubSidebar] rendered without children — sidebar will not mount');
    }
    return null;
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-stone-200/60 bg-card-base">
      {children}
    </aside>
  );
}

export default SubSidebar;
