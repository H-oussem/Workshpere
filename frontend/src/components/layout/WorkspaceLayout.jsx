import { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import SettingsSubSidebar from '../settings/SettingsSubSidebar';
import GlobalSidebar from './GlobalSidebar';
import SubSidebar from './SubSidebar';
import TopUtilityBar from './TopUtilityBar';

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

  const isSettingsRoute = location.pathname.startsWith('/settings');
  const displayedContent = isSettingsRoute ? (
    <SettingsSubSidebar />
  ) : contentPath === location.pathname ? (
    subSidebarContent
  ) : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-warm-canvas text-ink-primary">
      <GlobalSidebar />
      <SubSidebar>{displayedContent}</SubSidebar>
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
