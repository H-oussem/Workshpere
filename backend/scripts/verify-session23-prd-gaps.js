/**
 * Session 23 — TURN ICE config (FR-CALL-06) + Message search (FR-COMM-05)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const prisma = require('../src/utils/prisma');

const BASE = process.env.API_BASE_AZURE || process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';

const USERS = {
  admin: 'houssem@worksphere.com',
  employee: 'khalil@worksphere.com',
  manager: 'hassib@worksphere.com',
};

function read(rel) {
  return fs.readFileSync(path.join(__dirname, '../../frontend/src', rel), 'utf8');
}

function readBackend(rel) {
  return fs.readFileSync(path.join(__dirname, '../src', rel), 'utf8');
}

function grepFrontendSrc(pattern) {
  const root = path.join(__dirname, '../../frontend/src');
  const hits = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8');
        if (pattern.test(content)) {
          hits.push(path.relative(path.join(__dirname, '../..'), full));
        }
      }
    }
  }

  walk(root);
  return hits;
}

function readFrontendRel(rel) {
  const normalized = rel.replace(/^frontend[\\/]src[\\/]/, '').replace(/\\/g, '/');
  return read(normalized);
}

function collectPeerSetupSources(fallback) {
  const hits = grepFrontendSrc(/setupPeerConnection\(|createPeerConnection\(/);
  if (hits.length === 0) return fallback;
  return hits.map((rel) => readFrontendRel(rel)).join('\n');
}

function checkAwaitOnPeerSetup(source) {
  const lines = source.split('\n');
  const issues = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (
      line.includes('setupPeerConnection:') ||
      line.includes('async function createPeerConnection') ||
      line.includes('function createPeerConnection') ||
      line.trim().startsWith('//')
    ) {
      continue;
    }

    const callsSetup = line.includes('setupPeerConnection(');
    const callsCreate = line.includes('createPeerConnection({');
    if (!callsSetup && !callsCreate) continue;

    if (!line.includes('await ')) {
      issues.push(`line ${i + 1}: ${line.trim()}`);
    }
  }

  return issues;
}

function parseSetCookie(headers) {
  const raw = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

class ApiClient {
  constructor() {
    this.cookie = '';
    this.user = null;
  }

  async login(email, password = PASSWORD) {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    this.cookie = parseSetCookie(res.headers);
    const data = await res.json();
    if (!res.ok) throw new Error(`Login failed: ${data.error}`);
    this.user = data.data.user;
    return this.user;
  }

  async request(method, urlPath, body) {
    const res = await fetch(`${BASE}${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: this.cookie },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }
}

async function apiReachable() {
  try {
    const res = await fetch(`${BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function main() {
  const checks = [];

  const callsRoutes = readBackend('routes/calls.routes.js');
  const messagesRoutes = readBackend('routes/messages.routes.js');
  const webrtc = read('services/webrtc.service.js');
  const callsStore = read('store/callsStore.js');
  const callsServiceBe = readBackend('services/calls.service.js');
  const searchService = readBackend('services/search.service.js');
  const envExample = fs.readFileSync(path.join(__dirname, '../.env.example'), 'utf8');
  const frontendEnvExample = fs.readFileSync(
    path.join(__dirname, '../../frontend/.env.example'),
    'utf8'
  );
  const topBar = read('components/layout/TopUtilityBar.jsx');
  const messagesServiceFe = read('services/messages.service.js');
  const connectionFailedBanner = read('components/calls/CallConnectionFailedBanner.jsx');

  const migrationDir = path.join(__dirname, '../prisma/migrations');
  const migrationFiles = fs
    .readdirSync(migrationDir)
    .filter((d) => d.includes('search_vector') || d.includes('message_search'))
    .flatMap((d) => {
      const sqlPath = path.join(migrationDir, d, 'migration.sql');
      return fs.existsSync(sqlPath) ? [fs.readFileSync(sqlPath, 'utf8')] : [];
    });
  const migrationSql = migrationFiles.join('\n');

  checks.push([
    'Backend: GET /ice-config route exists',
    callsRoutes.includes("'/ice-config'") || callsRoutes.includes('"/ice-config"'),
  ]);
  checks.push([
    'Backend: calls router uses verifyToken',
    callsRoutes.includes('verifyToken'),
  ]);
  checks.push([
    'Backend: getIceConfig in calls.service.js',
    callsServiceBe.includes('function getIceConfig'),
  ]);
  checks.push([
    'Backend: TURN_URLS in .env.example',
    envExample.includes('TURN_URLS'),
  ]);
  checks.push([
    'Backend: parseTurnUrls in calls.service.js',
    callsServiceBe.includes('parseTurnUrls') || callsServiceBe.includes('TURN_URLS'),
  ]);
  checks.push([
    'Frontend: no VITE_TURN in .env.example',
    !frontendEnvExample.includes('VITE_TURN'),
  ]);

  const viteTurnHits = grepFrontendSrc(/VITE_TURN/);
  checks.push([
    'Frontend: no VITE_TURN in frontend/src',
    viteTurnHits.length === 0,
  ]);

  checks.push([
    'Frontend: webrtc.service fetches ICE from API',
    webrtc.includes('getIceConfig') && webrtc.includes('iceConfigPromise'),
  ]);

  checks.push([
    'Frontend: loadIceConfig preload in initiateCall and acceptCall',
    callsStore.includes('await loadIceConfig()') &&
      (callsStore.match(/await loadIceConfig\(\)/g) || []).length >= 2,
  ]);

  const awaitIssues = checkAwaitOnPeerSetup(collectPeerSetupSources(callsStore));
  checks.push([
    'Frontend: all setupPeerConnection calls use await',
    awaitIssues.length === 0,
  ]);
  if (awaitIssues.length > 0) {
    console.log('  Await issues:', awaitIssues.join('; '));
  }

  checks.push([
    'Frontend: CONNECTING_TIMEOUT_MS = 10_000',
    callsStore.includes('CONNECTING_TIMEOUT_MS = 10_000'),
  ]);
  checks.push([
    'Frontend: CallConnectionFailedBanner + retryConnection',
    connectionFailedBanner.includes('retryConnection') &&
      fs.existsSync(path.join(__dirname, '../../frontend/src/components/calls/CallConnectionFailedBanner.jsx')),
  ]);

  checks.push([
    'Migration: search_vector + GIN on "Message"',
    migrationSql.includes('search_vector') &&
      migrationSql.includes('GIN') &&
      migrationSql.includes('"Message"'),
  ]);
  checks.push([
    'Backend: search.service uses websearch_to_tsquery',
    searchService.includes('websearch_to_tsquery') &&
      !searchService.includes('plainto_tsquery') &&
      !searchService.includes('ILIKE'),
  ]);
  checks.push([
    'Backend: search ORDER BY createdAt DESC (recency-first)',
    searchService.includes('ORDER BY m."createdAt" DESC') &&
      !/ORDER BY.*ts_rank/i.test(searchService),
  ]);
  checks.push([
    'Backend: explicit DM peer join in search SQL',
    searchService.includes('cm2') || searchService.includes('cm_peer'),
  ]);
  checks.push([
    'Backend: GET /search route before :messageId',
    messagesRoutes.indexOf("'/search'") !== -1 &&
      messagesRoutes.indexOf("'/search'") < messagesRoutes.indexOf('/:messageId'),
  ]);
  checks.push([
    'Backend: beforeId validation on search route',
    messagesRoutes.includes('beforeId') && messagesRoutes.includes('isInt'),
  ]);
  checks.push([
    'Frontend: SearchModal exists',
    fs.existsSync(path.join(__dirname, '../../frontend/src/components/messages/SearchModal.jsx')),
  ]);
  checks.push([
    'Frontend: TopUtilityBar opens SearchModal',
    topBar.includes('SearchModal') && topBar.includes('setSearchOpen'),
  ]);
  checks.push([
    'Frontend: messages.service searchMessages',
    messagesServiceFe.includes('searchMessages'),
  ]);

  const live = await apiReachable();
  checks.push(['API reachable for live tests', live]);

  if (live) {
    const anonSearch = await fetch(`${BASE}/api/messages/search?q=test`);
    checks.push(['Live: search returns 401 without cookie', anonSearch.status === 401]);

    const anonIce = await fetch(`${BASE}/api/calls/ice-config`);
    checks.push(['Live: ice-config returns 401 without cookie', anonIce.status === 401]);

    const admin = new ApiClient();
    await admin.login(USERS.admin);

    const whitespaceRes = await admin.request('GET', '/api/messages/search?q=%20%20');
    checks.push(['Live: whitespace query returns 400', whitespaceRes.status === 400]);

    const badBeforeId = await admin.request('GET', '/api/messages/search?q=hello&beforeId=abc');
    checks.push(['Live: invalid beforeId returns 400', badBeforeId.status === 400]);

    const iceRes = await admin.request('GET', '/api/calls/ice-config');
    const iceServers = iceRes.data?.data?.iceServers || [];
    checks.push(['Live: ice-config returns STUN server(s)', iceRes.status === 200 && iceServers.length >= 1]);

    const hasTurn = Boolean(
      (process.env.TURN_URLS?.trim() || process.env.TURN_URL?.trim()) &&
        process.env.TURN_USERNAME?.trim() &&
        process.env.TURN_CREDENTIAL?.trim()
    );
    if (hasTurn) {
      const turnEntry = iceServers.find((s) => s.username && s.credential);
      checks.push(['Live: ice-config includes TURN when env set', Boolean(turnEntry)]);
      const urls = turnEntry?.urls;
      const urlCount = Array.isArray(urls) ? urls.length : urls ? 1 : 0;
      checks.push([
        'Live: ice-config TURN has multiple URLs when TURN_URLS set',
        !process.env.TURN_URLS?.trim() || urlCount >= 2,
      ]);
    } else {
      checks.push(['Live: TURN env not set (SKIP TURN live check)', true]);
    }

    const employee = new ApiClient();
    await employee.login(USERS.employee);

    const keyword = `s23verify${Date.now()}`;
    const dmRes = await admin.request('POST', '/api/channels/dm', { userId: employee.user.id });
    const dmChannelId = dmRes.data?.data?.channel?.id;

    if (dmChannelId) {
      await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
        content: `${keyword} older message`,
      });
      await new Promise((r) => setTimeout(r, 50));
      await admin.request('POST', `/api/channels/${dmChannelId}/messages`, {
        content: `${keyword} newer message`,
      });

      const searchRes = await admin.request('GET', `/api/messages/search?q=${encodeURIComponent(keyword)}`);
      const results = searchRes.data?.data?.results || [];
      checks.push(['Live: search matches message content', results.length >= 2]);

      if (results.length >= 2) {
        const first = new Date(results[0].createdAt).getTime();
        const second = new Date(results[1].createdAt).getTime();
        checks.push(['Live: results ordered by recency (newer first)', first >= second]);
      } else {
        checks.push(['Live: results ordered by recency (newer first)', false]);
      }

      const dmResult = results.find((r) => Number(r.channelId) === Number(dmChannelId));
      checks.push([
        'Live: DM channelName is peer name',
        dmResult?.channelName === employee.user.name,
      ]);

      const firstName = employee.user.name.split(' ')[0];
      const senderSearch = await admin.request(
        'GET',
        `/api/messages/search?q=${encodeURIComponent(firstName)}`
      );
      const senderResults = senderSearch.data?.data?.results || [];
      checks.push([
        'Live: search matches sender name',
        senderResults.some((r) => r.sender?.name === employee.user.name),
      ]);
    } else {
      checks.push(['Live: search matches message content', false]);
      checks.push(['Live: results ordered by recency (newer first)', false]);
      checks.push(['Live: DM channelName is peer name', false]);
      checks.push(['Live: search matches sender name', false]);
    }

    const groupName = `S23Group${Date.now()}`;
    const groupRes = await admin.request('POST', '/api/channels', {
      name: groupName,
      memberIds: [employee.user.id],
    });
    const groupChannelId = groupRes.data?.data?.id;

    if (groupChannelId) {
      const groupKeyword = `groupkw${Date.now()}`;
      await admin.request('POST', `/api/channels/${groupChannelId}/messages`, {
        content: `${groupKeyword} in group`,
      });

      const groupSearch = await admin.request(
        'GET',
        `/api/messages/search?q=${encodeURIComponent(groupName)}`
      );
      const groupResults = groupSearch.data?.data?.results || [];
      checks.push([
        'Live: search matches channel name',
        groupResults.some((r) => r.channelName === groupName),
      ]);

      const manager = new ApiClient();
      await manager.login(USERS.manager);
      const leakSearch = await manager.request(
        'GET',
        `/api/messages/search?q=${encodeURIComponent(groupKeyword)}`
      );
      const leakResults = leakSearch.data?.data?.results || [];
      checks.push([
        'Live: search scoped to member channels only',
        !leakResults.some((r) => r.content?.includes(groupKeyword)),
      ]);
    } else {
      checks.push(['Live: search matches channel name', false]);
      checks.push(['Live: search scoped to member channels only', false]);
    }
  } else {
    checks.push(['Live: skipped (API down)', true]);
  }

  let passed = 0;
  let failed = 0;

  console.log('\nSession 23 — TURN + Message Search\n');
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
    if (ok) passed += 1;
    else failed += 1;
  }

  console.log('\n--- Manual QA (fill in after hotspot test) ---');
  console.log('TURN hotspot call (Wi-Fi vs mobile hotspot): PASS / FAIL / SKIP');
  console.log(`TURN env configured: ${Boolean(process.env.TURN_URL?.trim())}`);

  console.log(`\n${passed}/${passed + failed} passed\n`);

  await prisma.$disconnect();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
