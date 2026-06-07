export function computeMidPosition(tasks, targetIndex) {
  if (!tasks.length) return 0;
  if (targetIndex <= 0) return tasks[0].position - 1;
  if (targetIndex >= tasks.length) return tasks[tasks.length - 1].position + 1;

  const before = tasks[targetIndex - 1];
  const after = tasks[targetIndex];
  return (before.position + after.position) / 2;
}
