import { useParams } from 'react-router-dom';

function ProjectDetail() {
  const { projectId } = useParams();

  return (
    <div className="flex flex-1 items-center justify-center">
      <p className="font-display text-xl text-ink-muted">Project {projectId}</p>
    </div>
  );
}

export default ProjectDetail;
