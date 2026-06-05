import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import GlobalSidebar from './GlobalSidebar';
import SubSidebar from './SubSidebar';
import TopUtilityBar from './TopUtilityBar';

function WorkspaceLayout() {
  const [subSidebarContent, setSubSidebarContent] = useState(null);
  const location = useLocation();

  const handleSetSubSidebarContent = useCallback((content) => {
    setSubSidebarContent(content);
  }, []);

  useEffect(() => {
    setSubSidebarContent(null);
  }, [location.pathname]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-warm-canvas text-ink-primary">
      <GlobalSidebar />
      <SubSidebar>{subSidebarContent}</SubSidebar>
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
