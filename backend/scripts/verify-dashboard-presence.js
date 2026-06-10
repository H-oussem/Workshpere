/**
 * Dashboard Header — Availability Status verification
 */
const fs = require('fs');
const path = require('path');

const FRONTEND_SRC = path.join(__dirname, '../../frontend/src');

function read(rel) {
  return fs.readFileSync(path.join(FRONTEND_SRC, rel), 'utf8');
}

function main() {
  const checks = [];
  const userPresenceMenuSrc = read('components/layout/UserPresenceMenu.jsx');
  const dashboardControlSrc = read('components/dashboard/DashboardPresenceControl.jsx');
  const dashboardHeaderSrc = read('components/dashboard/DashboardHeader.jsx');
  const popoverSrc = read('components/shared/PresenceStatusPopover.jsx');
  const dashboardSrc = read('pages/Dashboard.jsx');

  checks.push([
    'Static: useClickOutside.js exists',
    fs.existsSync(path.join(FRONTEND_SRC, 'hooks/useClickOutside.js')),
  ]);
  checks.push([
    'Static: PresenceStatusPopover.jsx exists',
    fs.existsSync(path.join(FRONTEND_SRC, 'components/shared/PresenceStatusPopover.jsx')),
  ]);
  checks.push([
    'Static: DashboardPresenceControl.jsx exists',
    fs.existsSync(path.join(FRONTEND_SRC, 'components/dashboard/DashboardPresenceControl.jsx')),
  ]);
  checks.push([
    'Static: UserPresenceMenu imports PresenceStatusPopover + useClickOutside',
    userPresenceMenuSrc.includes('PresenceStatusPopover') &&
      userPresenceMenuSrc.includes('useClickOutside'),
  ]);
  checks.push([
    'Static: DashboardPresenceControl imports useClickOutside',
    dashboardControlSrc.includes('useClickOutside'),
  ]);
  checks.push([
    'Static: DashboardHeader imports DashboardPresenceControl + AvatarWithPresence',
    dashboardHeaderSrc.includes('DashboardPresenceControl') &&
      dashboardHeaderSrc.includes('AvatarWithPresence'),
  ]);
  checks.push([
    'Static: PresenceStatusPopover has no createPortal',
    !popoverSrc.includes('createPortal'),
  ]);
  checks.push([
    'Static: PresenceStatusPopover is menu-only (no popover trigger)',
    popoverSrc.includes('role="menu"') && !popoverSrc.includes('aria-haspopup'),
  ]);
  checks.push([
    'Static: Footer uses status !== AVAILABLE',
    popoverSrc.includes("user?.status !== 'AVAILABLE'"),
  ]);
  checks.push([
    'Static: Dashboard.jsx has no presence imports',
    !dashboardSrc.includes('usePresenceStatus') &&
      !dashboardSrc.includes('DashboardPresenceControl') &&
      !dashboardSrc.includes('PresenceStatusPopover'),
  ]);
  checks.push([
    'Static: DashboardHeader inline chip with greeting',
    dashboardHeaderSrc.includes('DashboardPresenceControl') &&
      dashboardHeaderSrc.includes('items-baseline'),
  ]);
  checks.push([
    'Static: DashboardPresenceControl compact chip styling',
    dashboardControlSrc.includes('rounded-full') && dashboardControlSrc.includes('z-50'),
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
