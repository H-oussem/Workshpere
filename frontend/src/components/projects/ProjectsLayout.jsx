import { useLayoutEffect } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router-dom';
import ProjectsSubSidebar from './ProjectsSubSidebar';

function ProjectsLayout() {
  const { setSubSidebarContent } = useOutletContext();
  const { projectId } = useParams();

  useLayoutEffect(() => {
    setSubSidebarContent(<ProjectsSubSidebar activeProjectId={projectId ?? null} />);
    return () => setSubSidebarContent(null);
  }, [setSubSidebarContent, projectId]);

  return <Outlet />;
}

export default ProjectsLayout;
