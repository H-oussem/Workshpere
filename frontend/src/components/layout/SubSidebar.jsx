function SubSidebar({ children }) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-stone-200/60 bg-card-base">
      {children}
    </aside>
  );
}

export default SubSidebar;
