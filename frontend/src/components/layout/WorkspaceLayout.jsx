import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import GlobalSidebar from './GlobalSidebar';
import MobileTabBar from './MobileTabBar';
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
    <div className="flex h-dvh w-screen overflow-hidden bg-warm-canvas text-ink-primary">
      <div className="hidden lg:contents">
        <GlobalSidebar />
      </div>
      {displayedContent ? (
        <div className="hidden lg:contents">
          <SubSidebar>{displayedContent}</SubSidebar>
        </div>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col pb-[52px] lg:pb-0">
        <TopUtilityBar />
        <main className="flex min-h-0 w-full flex-1">
          <Outlet context={{ setSubSidebarContent: handleSetSubSidebarContent }} />
        </main>
      </div>
      <MobileTabBar />
    </div>
  );
}

export default WorkspaceLayout;
