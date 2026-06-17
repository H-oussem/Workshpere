/**
 * Session 26 — Ship readiness (deploy config, seed, Azure/Vercel prep)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BASE = process.env.API_BASE || 'http://localhost:3001';
const ROOT = path.join(__dirname, '../..');
const SKIP_SEED = process.argv.includes('--skip-seed');

function read(relFromBackend) {
  return fs.readFileSync(path.join(__dirname, '..', relFromBackend), 'utf8');
}

function readFrontend(rel) {
  return fs.readFileSync(path.join(ROOT, 'frontend/src', rel), 'utf8');
}

function readRoot(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function fileExists(relFromRoot) {
  return fs.existsSync(path.join(ROOT, relFromRoot));
}

async function apiReachable() {
  try {
    const res = await fetch(`${BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function runChildVerify(scriptName) {
  try {
    execSync(`node scripts/${scriptName}`, {
      cwd: path.join(__dirname, '..'),
      stdio: 'pipe',
      env: { ...process.env, API_BASE: BASE },
    });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const checks = [];
  const packageJson = JSON.parse(read('package.json'));
  const indexJs = read('src/index.js');
  const authRoutes = read('src/routes/auth.routes.js');
  const socketIndex = read('src/socket/index.js');
  const seedScript = read('scripts/seed-team-users.js');
  const apiJs = readFrontend('services/api.js');
  const socketService = readFrontend('services/socket.service.js');
  const messagesStore = readFrontend('store/messagesStore.js');
  const dashboardStore = readFrontend('store/dashboardStore.js');
  const unreadWidget = readFrontend('components/dashboard/UnreadMessagesWidget.jsx');
  const workspaceLayout = readFrontend('components/layout/WorkspaceLayout.jsx');

  // --- Seed ---
  checks.push(['prisma.seed points to seed-team-users.js', Boolean(packageJson.prisma?.seed?.includes('seed-team-users'))]);
  checks.push(['Seed production guard exits with error', seedScript.includes('process.exit(1)') && seedScript.includes('ALLOW_PROD_SEED')]);

  // --- Azure runtime ---
  checks.push(['start:azure script exists', Boolean(packageJson.scripts?.['start:azure']?.includes('prisma migrate deploy'))]);
  checks.push(['postinstall runs prisma generate', packageJson.scripts?.postinstall?.includes('prisma generate')]);
  checks.push(['prisma in dependencies (not devDependencies)', Boolean(packageJson.dependencies?.prisma)]);
  checks.push(['engines node >=20 <21', packageJson.engines?.node?.includes('20')]);
  checks.push(['Server binds 0.0.0.0', indexJs.includes("'0.0.0.0'")]);
  checks.push(['trust proxy enabled', indexJs.includes("set('trust proxy'")]);
  checks.push(['PORT fallback', indexJs.includes('process.env.PORT || 3001')]);

  // --- Auth / CORS ---
  checks.push(['Production cookie sameSite lax', authRoutes.includes("sameSite: isProd ? 'lax'") || authRoutes.includes("sameSite: isProd ? 'lax'")]);
  checks.push(['HTTP CORS credentials: true', indexJs.includes('credentials: true')]);
  checks.push(['Socket.io CORS credentials: true', socketIndex.includes('credentials: true')]);
  checks.push(['Frontend axios withCredentials', apiJs.includes('withCredentials: true')]);
  checks.push(['Frontend socket withCredentials', socketService.includes('withCredentials: true')]);
  checks.push(['CORS uses FRONTEND_URL env', indexJs.includes('FRONTEND_URL') && socketIndex.includes('FRONTEND_URL')]);
  checks.push(['GET /socket-token route', authRoutes.includes("'/socket-token'")]);
  checks.push(['Socket auth.token handshake', socketIndex.includes('handshake.auth?.token')]);
  checks.push(['vercel.json no socket.io rewrite', !readRoot('frontend/vercel.json').includes('/socket.io')]);
  checks.push(['socketStore + SocketStatusDot', fileExists('frontend/src/store/socketStore.js') && fileExists('frontend/src/components/layout/SocketStatusDot.jsx')]);

  // --- Health (side-effect free) ---
  const healthBlock = indexJs.slice(indexJs.indexOf("app.get('/health'"), indexJs.indexOf("app.use('/api/auth'"));
  checks.push(['/health route exists', indexJs.includes("app.get('/health'")]);
  checks.push(['/health has no prisma/auth', !healthBlock.includes('prisma') && !healthBlock.includes('verifyToken')]);

  // --- Docs ---
  checks.push(['deploy-azure-vercel.md exists', fileExists('docs/deploy-azure-vercel.md')]);
  checks.push(['mobile-qa-v1.md exists', fileExists('docs/mobile-qa-v1.md')]);
  checks.push(['README mentions prisma db seed', readRoot('README.md').includes('prisma db seed') || readRoot('README.md').includes('db seed')]);

  // --- Mobile ---
  checks.push(['WorkspaceLayout uses h-dvh', workspaceLayout.includes('h-dvh')]);
  checks.push(['MobileTabBar component exists', fileExists('frontend/src/components/layout/MobileTabBar.jsx')]);

  // --- FR-DASH-06 wiring ---
  checks.push(['UnreadMessagesWidget reads messagesStore.channels', unreadWidget.includes('messagesStore') && unreadWidget.includes('channels')]);
  checks.push(['onMessageNew updates channels', messagesStore.includes('onMessageNew') && messagesStore.includes('unreadCount')]);
  checks.push(['dashboardStore handleSocketNotification', dashboardStore.includes('handleSocketNotification')]);

  // --- npm scripts ---
  checks.push(['verify:session26 script', Boolean(packageJson.scripts?.['verify:session26'])]);
  checks.push(['verify:all script', Boolean(packageJson.scripts?.['verify:all'])]);

  console.log('\n=== Session 26 — Static checks ===\n');
  let staticFailed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (!ok) staticFailed += 1;
  }

  console.log('\n=== Session 26 — Live checks ===\n');
  let liveFailed = 0;

  if (await apiReachable()) {
    const res = await fetch(`${BASE}/health`);
    const healthOk = res.status === 200;
    console.log(`${healthOk ? 'PASS' : 'FAIL'}  GET ${BASE}/health → 200`);
    if (!healthOk) liveFailed += 1;
  } else {
    console.log(`SKIP  API not reachable at ${BASE} (start backend or set API_BASE)`);
  }

  if (!SKIP_SEED && process.env.NODE_ENV !== 'production') {
    try {
      execSync('npx prisma db seed', {
        cwd: path.join(__dirname, '..'),
        stdio: 'pipe',
      });
      console.log('PASS  npx prisma db seed');
    } catch {
      console.log('FAIL  npx prisma db seed');
      liveFailed += 1;
    }
  } else {
    console.log('SKIP  seed live test (--skip-seed or NODE_ENV=production)');
  }

  console.log('\n=== Session 26 — Prior verify scripts ===\n');
  for (const script of ['verify-session23-prd-gaps.js', 'verify-session24-prd-gaps.js', 'verify-session25-prd-gaps.js']) {
    if (!(await apiReachable())) {
      console.log(`SKIP  ${script} (API not reachable)`);
      continue;
    }
    const ok = await runChildVerify(script);
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${script}`);
    if (!ok) liveFailed += 1;
  }

  console.log('\n=== Manual QA reminders (fill PASS/FAIL in docs/mobile-qa-v1.md) ===\n');
  console.log('- Login on production (no instant logout)');
  console.log('- WebSocket persistent connection (DevTools → WS)');
  console.log('- SPA hard refresh on /messages');
  console.log('- FR-DASH-06: unread widget updates without navigation');
  console.log('- Safari iOS login persistence');
  console.log('- TURN hotspot call: PASS/FAIL');

  const totalFailed = staticFailed + liveFailed;
  console.log(`\n${totalFailed === 0 ? 'ALL CHECKS PASSED' : `${totalFailed} CHECK(S) FAILED`}\n`);
  process.exit(totalFailed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
