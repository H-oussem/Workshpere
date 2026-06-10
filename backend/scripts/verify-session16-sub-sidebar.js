/**
 * Session 16 — Fix Empty Sub-Sidebar Layout verification
 */
const fs = require('fs');
const path = require('path');

const FRONTEND_SRC = path.join(__dirname, '../../frontend/src');

function read(rel) {
  return fs.readFileSync(path.join(FRONTEND_SRC, rel), 'utf8');
}

function main() {
  const checks = [];
  const workspaceLayoutSrc = read('components/layout/WorkspaceLayout.jsx');
  const subSidebarSrc = read('components/layout/SubSidebar.jsx');
  const appSrc = read('App.jsx');
  const projectGridSrc = read('pages/ProjectGrid.jsx');
  const projectDetailSrc = read('pages/ProjectDetail.jsx');
  const employeeDirSrc = read('pages/EmployeeDirectory.jsx');
  const settingsViewSrc = read('pages/SettingsView.jsx');
  const settingsNavSrc = read('components/settings/SettingsNav.jsx');
  const directoryToolbarSrc = read('components/directory/DirectoryToolbar.jsx');
  const chatWorkspaceSrc = read('pages/ChatWorkspace.jsx');

  checks.push([
    'Static: WorkspaceLayout conditional SubSidebar mount',
    workspaceLayoutSrc.includes('displayedContent ? <SubSidebar>'),
  ]);
  checks.push([
    'Static: isSubSidebarActive prefix guard for /projects',
    workspaceLayoutSrc.includes('isSubSidebarActive') &&
      workspaceLayoutSrc.includes("startsWith('/projects')"),
  ]);
  checks.push([
    'Static: WorkspaceLayout has no SettingsSubSidebar import',
    !workspaceLayoutSrc.includes('SettingsSubSidebar'),
  ]);
  checks.push([
    'Static: SubSidebar dev console.warn when no children',
    subSidebarSrc.includes('console.warn') && subSidebarSrc.includes('import.meta.env.DEV'),
  ]);
  checks.push([
    'Static: ProjectsLayout.jsx exists',
    fs.existsSync(path.join(FRONTEND_SRC, 'components/projects/ProjectsLayout.jsx')),
  ]);
  checks.push([
    'Static: App.jsx nests project routes under ProjectsLayout',
    appSrc.includes('ProjectsLayout') &&
      appSrc.includes('<Route index element={<ProjectGrid />}') &&
      appSrc.includes('path=":projectId"'),
  ]);
  checks.push([
    'Static: ProjectGrid has no setSubSidebarContent',
    !projectGridSrc.includes('setSubSidebarContent'),
  ]);
  checks.push([
    'Static: ProjectDetail has no setSubSidebarContent',
    !projectDetailSrc.includes('setSubSidebarContent'),
  ]);
  checks.push([
    'Static: EmployeeDirectory has no setSubSidebarContent',
    !employeeDirSrc.includes('setSubSidebarContent'),
  ]);
  checks.push([
    'Static: SettingsView imports SettingsNav',
    settingsViewSrc.includes('SettingsNav'),
  ]);
  checks.push([
    'Static: SettingsNav uses border-b-2 active style',
    settingsNavSrc.includes('border-b-2') && settingsNavSrc.includes('border-accent-warm'),
  ]);
  checks.push([
    'Static: DirectoryToolbar has flex-wrap and min-w-0 on search',
    directoryToolbarSrc.includes('flex-wrap') && directoryToolbarSrc.includes('min-w-0'),
  ]);
  checks.push([
    'Static: ChatWorkspace uses useLayoutEffect for sidebar injection',
    chatWorkspaceSrc.includes('useLayoutEffect') &&
      chatWorkspaceSrc.includes('setSubSidebarContent') &&
      chatWorkspaceSrc.includes('MessagesSubSidebar'),
  ]);
  checks.push([
    'Static: DirectorySubSidebar removed',
    !fs.existsSync(path.join(FRONTEND_SRC, 'components/directory/DirectorySubSidebar.jsx')),
  ]);
  checks.push([
    'Static: SettingsSubSidebar removed',
    !fs.existsSync(path.join(FRONTEND_SRC, 'components/settings/SettingsSubSidebar.jsx')),
  ]);
  checks.push([
    'Static: EmployeeDirectory uses max-w-7xl for list mode',
    employeeDirSrc.includes('max-w-7xl'),
  ]);
  checks.push([
    'Static: EmployeeDirectory grid xl:grid-cols-5',
    employeeDirSrc.includes('xl:grid-cols-5'),
  ]);

  let passed = 0;
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}: ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log(`\n${passed}/${checks.length} checks passed`);
  if (failed > 0) process.exit(1);
}

main();
