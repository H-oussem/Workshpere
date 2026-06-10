import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import GlobalSidebar from './GlobalSidebar';
import SubSidebar from './SubSidebar';
import TopUtilityBar from './TopUtilityBar';

function isSubSidebarActive(contentPath, pathname) {
  if (!contentPath) return false;
  if (contentPath === pathname) return true;
  if (contentPath.startsWith('/projects') && pathname.startsWith('/projects')) return true;
  return false;
}

function WorkspaceLayout() {
  const location = useLocation();
  const [subSidebarContent, setSubSidebarContent] = useState(null);
  const [contentPath, setContentPath] = useState(null);

  const handleSetSubSidebarContent = useCallback(
    (content) => {
      setSubSidebarContent(content);
      setContentPath(content === null ? null : location.pathname);
    },
    [location.pathname]
  );

  const displayedContent = isSubSidebarActive(contentPath, location.pathname)
    ? subSidebarContent
    : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-warm-canvas text-ink-primary">
      <GlobalSidebar />
      {displayedContent ? <SubSidebar>{displayedContent}</SubSidebar> : null}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopUtilityBar />
        <main className="flex min-h-0 w-full flex-1">
          <Outlet context={{ setSubSidebarContent: handleSetSubSidebarContent }} />
        </main>
      </div>
    </div>
  );
}

export default WorkspaceLayout;
