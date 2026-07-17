/**
 * Subtasks & task dependencies — feature gate.
 *
 * Covers the parentTaskId self-relation (one level deep, sibling-scoped
 * position, cascade soft-delete) and TaskDependency (hard-blocked status
 * transitions, cycle rejection, same-project + top-level-only enforcement).
 *
 * Requires the seed-multi-tenant fixture (npx prisma db seed):
 *   Acme Inc: alice@acme.test (ADMIN), bob@acme.test (EMPLOYEE)
 *   Globex Corp: carol@globex.test (ADMIN)
 * All passwords: password123
 *
 * Usage:
 *   npm run verify:subtasks
 *   $env:API_BASE="http://localhost:3001"; node scripts/verify-subtasks-dependencies.js
 */
require('dotenv').config();

const API_BASE = process.env.API_BASE || 'http://localhost:3001';
const PASSWORD = 'password123';

let failed = 0;
const cleanup = { projectIds: [] };

function check(label, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n        ↳ ${detail}`}`);
  if (!ok) failed += 1;
}

function parseSetCookie(headers) {
  const raw =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((entry) => String(entry).split(';')[0])
    .filter(Boolean)
    .join('; ');
}

async function apiRequest(cookie, method, urlPath, body) {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, cookie: parseSetCookie(res.headers) || cookie };
}

async function login(email) {
  const { status, data, cookie } = await apiRequest(null, 'POST', '/api/auth/login', {
    email,
    password: PASSWORD,
  });
  if (status !== 200 || !data?.success) {
    throw new Error(`Login failed for ${email}: ${data?.error || status}`);
  }
  return { cookie, ...data.data };
}

// ─── Fixture helpers ───────────────────────────────────────────────────────

async function createProject(cookie, name) {
  const { status, data } = await apiRequest(cookie, 'POST', '/api/projects', {
    name,
    description: 'verify-subtasks fixture',
  });
  if (status !== 201 || !data?.success) {
    throw new Error(`Project create failed: ${data?.error || status}`);
  }
  cleanup.projectIds.push({ cookie, id: data.data.project.id });
  return data.data.project;
}

async function createTask(cookie, projectId, payload) {
  const { status, data } = await apiRequest(
    cookie,
    'POST',
    `/api/projects/${projectId}/tasks`,
    payload
  );
  return { status, task: data?.data?.task, error: data?.error };
}

async function mustCreateTask(cookie, projectId, payload) {
  const { status, task, error } = await createTask(cookie, projectId, payload);
  if (status !== 201) throw new Error(`Task create failed (${status}): ${error}`);
  return task;
}

const patchTask = (cookie, projectId, taskId, body) =>
  apiRequest(cookie, 'PATCH', `/api/projects/${projectId}/tasks/${taskId}`, body);

const getTask = (cookie, projectId, taskId) =>
  apiRequest(cookie, 'GET', `/api/projects/${projectId}/tasks/${taskId}`);

const listTasks = (cookie, projectId) =>
  apiRequest(cookie, 'GET', `/api/projects/${projectId}/tasks`);

const addDep = (cookie, projectId, taskId, blockerId) =>
  apiRequest(cookie, 'POST', `/api/projects/${projectId}/tasks/${taskId}/dependencies`, {
    blockerId,
  });

const removeDep = (cookie, projectId, taskId, blockerId) =>
  apiRequest(cookie, 'DELETE', `/api/projects/${projectId}/tasks/${taskId}/dependencies/${blockerId}`);

const deleteTask = (cookie, projectId, taskId) =>
  apiRequest(cookie, 'DELETE', `/api/projects/${projectId}/tasks/${taskId}`);

async function addMember(cookie, projectId, userId) {
  return apiRequest(cookie, 'POST', `/api/projects/${projectId}/members`, { userId });
}

// ─── Checks ────────────────────────────────────────────────────────────────

async function runSubtaskChecks(alice, project) {
  console.log('\n=== Subtasks ===\n');
  const { cookie } = alice;
  const pid = project.id;

  const parent = await mustCreateTask(cookie, pid, { title: 'Parent A' });
  const sub1 = await mustCreateTask(cookie, pid, { title: 'Sub 1', parentTaskId: parent.id });
  const sub2 = await mustCreateTask(cookie, pid, { title: 'Sub 2', parentTaskId: parent.id });

  check('Subtask create returns parentTaskId', Number(sub1.parentTaskId) === Number(parent.id));

  const { data: listData } = await listTasks(cookie, pid);
  const listed = listData.data.tasks;
  const listedIds = listed.map((t) => Number(t.id));
  check(
    'GET /tasks returns only top-level tasks (subtasks hidden from board)',
    listedIds.includes(parent.id) && !listedIds.includes(sub1.id) && !listedIds.includes(sub2.id),
    `listed: ${listedIds.join(',')}`
  );
  check(
    'Board row carries nested subtasks for the 3/5 badge',
    (listed.find((t) => Number(t.id) === parent.id)?.subtasks || []).length === 2
  );

  const { data: detail } = await getTask(cookie, pid, parent.id);
  check('Parent detail carries both subtasks', (detail.data.task.subtasks || []).length === 2);

  // One level deep.
  const nested = await createTask(cookie, pid, { title: 'Nope', parentTaskId: sub1.id });
  check('Nesting under a subtask -> 400', nested.status === 400, `got ${nested.status}`);

  const selfParent = await patchTask(cookie, pid, parent.id, { parentTaskId: parent.id });
  check('Task as its own parent -> 400', selfParent.status === 400, `got ${selfParent.status}`);

  const demoteParent = await patchTask(cookie, pid, parent.id, { parentTaskId: null });
  check(
    'Detaching an already top-level task is a no-op 200',
    demoteParent.status === 200,
    `got ${demoteParent.status}`
  );

  // position is per sibling group, not the project column.
  const parentB = await mustCreateTask(cookie, pid, { title: 'Parent B' });
  const subB1 = await mustCreateTask(cookie, pid, { title: 'B Sub 1', parentTaskId: parentB.id });
  check(
    'First subtask of each parent starts at position 0 (sibling-scoped, not column-scoped)',
    Number(sub1.position) === 0 && Number(subB1.position) === 0,
    `sub1=${sub1.position} subB1=${subB1.position}`
  );
  check(
    'Second subtask increments within its own parent',
    Number(sub2.position) === 1,
    `sub2=${sub2.position}`
  );
  check(
    'Top-level positions are unaffected by subtasks',
    Number(parentB.position) > Number(parent.position),
    `parent=${parent.position} parentB=${parentB.position}`
  );

  // Parent cannot complete while subtasks are open.
  const earlyDone = await patchTask(cookie, pid, parent.id, { status: 'DONE' });
  check('Parent -> DONE with open subtasks -> 409', earlyDone.status === 409, `got ${earlyDone.status}`);

  await patchTask(cookie, pid, sub1.id, { status: 'DONE' });
  await patchTask(cookie, pid, sub2.id, { status: 'DONE' });
  const nowDone = await patchTask(cookie, pid, parent.id, { status: 'DONE' });
  check('Parent -> DONE once all subtasks are DONE -> 200', nowDone.status === 200, `got ${nowDone.status}`);

  // Reopen cascades nothing.
  const reopen = await patchTask(cookie, pid, parent.id, { status: 'IN_PROGRESS' });
  const { data: afterReopen } = await getTask(cookie, pid, parent.id);
  check('Reopening a parent -> 200', reopen.status === 200, `got ${reopen.status}`);
  check(
    'Reopening a parent leaves subtasks DONE (no cascade)',
    (afterReopen.data.task.subtasks || []).every((s) => s.status === 'DONE')
  );

  return { parent, sub1, sub2, parentB, subB1 };
}

async function runDependencyChecks(alice, project) {
  console.log('\n=== Dependencies ===\n');
  const { cookie } = alice;
  const pid = project.id;

  const a = await mustCreateTask(cookie, pid, { title: 'Dep A' });
  const b = await mustCreateTask(cookie, pid, { title: 'Dep B' });

  const added = await addDep(cookie, pid, b.id, a.id);
  check('Add dependency -> 201', added.status === 201, `got ${added.status}: ${added.data?.error}`);
  check(
    'Response carries blockedBy with the blocker inlined',
    added.data?.data?.task?.blockedBy?.[0]?.blocker?.id === a.id
  );

  const blockedMove = await patchTask(cookie, pid, b.id, { status: 'IN_PROGRESS' });
  check(
    'Blocked task -> IN_PROGRESS while blocker is open -> 409',
    blockedMove.status === 409,
    `got ${blockedMove.status}`
  );

  const stayTodo = await patchTask(cookie, pid, b.id, { status: 'TODO' });
  check('Blocked task -> TODO (no-op) still allowed', stayTodo.status === 200, `got ${stayTodo.status}`);

  await patchTask(cookie, pid, a.id, { status: 'DONE' });
  const unblockedMove = await patchTask(cookie, pid, b.id, { status: 'IN_PROGRESS' });
  check(
    'Same move succeeds once the blocker is DONE -> 200',
    unblockedMove.status === 200,
    `got ${unblockedMove.status}: ${unblockedMove.data?.error}`
  );

  // Cycles.
  const selfDep = await addDep(cookie, pid, a.id, a.id);
  check('Self-dependency -> 400', selfDep.status === 400, `got ${selfDep.status}`);

  const backEdge = await addDep(cookie, pid, a.id, b.id);
  check('A->B->A two-node cycle -> 400', backEdge.status === 400, `got ${backEdge.status}`);

  // Deep chain: A <- B <- C <- D, then D as a blocker of A must cycle.
  const c = await mustCreateTask(cookie, pid, { title: 'Dep C' });
  const d = await mustCreateTask(cookie, pid, { title: 'Dep D' });
  await addDep(cookie, pid, c.id, b.id);
  await addDep(cookie, pid, d.id, c.id);
  const deepCycle = await addDep(cookie, pid, a.id, d.id);
  check(
    'Deep chain A<-B<-C<-D, adding D as A\'s blocker -> 400 (BFS beyond one hop)',
    deepCycle.status === 400,
    `got ${deepCycle.status}: ${deepCycle.data?.error}`
  );

  // Top-level blockers only.
  const parent = await mustCreateTask(cookie, pid, { title: 'Blocker parent' });
  const sub = await mustCreateTask(cookie, pid, { title: 'Blocker sub', parentTaskId: parent.id });
  const subBlocker = await addDep(cookie, pid, a.id, sub.id);
  check('Subtask used as a blocker -> 400', subBlocker.status === 400, `got ${subBlocker.status}`);

  // Idempotency + removal.
  const dup = await addDep(cookie, pid, c.id, b.id);
  check('Re-adding the same dependency -> 201 (idempotent upsert)', dup.status === 201, `got ${dup.status}`);
  const { data: cDetail } = await getTask(cookie, pid, c.id);
  check('Duplicate add does not double the edge', (cDetail.data.task.blockedBy || []).length === 1);

  const removed = await removeDep(cookie, pid, c.id, b.id);
  check('Remove dependency -> 200', removed.status === 200, `got ${removed.status}`);
  check('blockedBy is empty after removal', (removed.data?.data?.task?.blockedBy || []).length === 0);

  return { a, b, c, d };
}

async function runIsolationChecks(alice, carol, acmeProject) {
  console.log('\n=== Cross-project / cross-tenant isolation ===\n');

  // Second Acme project: same tenant, different project.
  const otherAcme = await createProject(alice.cookie, 'Verify Subtasks — Other Acme');
  const foreignTask = await mustCreateTask(alice.cookie, otherAcme.id, { title: 'Foreign task' });
  const local = await mustCreateTask(alice.cookie, acmeProject.id, { title: 'Local task' });

  const crossParent = await createTask(alice.cookie, acmeProject.id, {
    title: 'Cross parent',
    parentTaskId: foreignTask.id,
  });
  check(
    'parentTaskId pointing at another project -> 400',
    crossParent.status === 400,
    `got ${crossParent.status}`
  );

  const crossBlocker = await addDep(alice.cookie, acmeProject.id, local.id, foreignTask.id);
  check(
    'blockerId pointing at another project -> 400',
    crossBlocker.status === 400,
    `got ${crossBlocker.status}`
  );

  // Different tenant entirely.
  const globexProject = await createProject(carol.cookie, 'Verify Subtasks — Globex');
  const globexTask = await mustCreateTask(carol.cookie, globexProject.id, { title: 'Globex task' });

  const crossTenantBlocker = await addDep(alice.cookie, acmeProject.id, local.id, globexTask.id);
  check(
    'blockerId pointing at another workspace -> 400 (no cross-tenant leak)',
    crossTenantBlocker.status === 400,
    `got ${crossTenantBlocker.status}`
  );

  const carolReadsAcme = await getTask(carol.cookie, acmeProject.id, local.id);
  check(
    "Other tenant's admin cannot read an Acme task -> 403/404",
    [403, 404].includes(carolReadsAcme.status),
    `got ${carolReadsAcme.status}`
  );
}

async function runPermissionChecks(alice, bob, project) {
  console.log('\n=== Permissions (EMPLOYEE) ===\n');
  const pid = project.id;

  const bobId = bob.user?.id;
  await addMember(alice.cookie, pid, bobId);

  const parent = await mustCreateTask(alice.cookie, pid, { title: 'Perm parent' });
  const sub = await mustCreateTask(alice.cookie, pid, {
    title: 'Perm sub',
    parentTaskId: parent.id,
    assigneeId: bobId,
  });

  const bobCreates = await createTask(bob.cookie, pid, { title: 'Bob task' });
  check('EMPLOYEE creating a task -> 403', bobCreates.status === 403, `got ${bobCreates.status}`);

  const bobReparents = await patchTask(bob.cookie, pid, sub.id, { parentTaskId: null });
  check(
    'EMPLOYEE sending parentTaskId -> 403',
    bobReparents.status === 403,
    `got ${bobReparents.status}`
  );

  const bobStatusTopLevel = await patchTask(bob.cookie, pid, parent.id, { status: 'IN_PROGRESS' });
  check(
    'EMPLOYEE status-only PATCH on a top-level task -> 200 (isStatusOnly path intact)',
    bobStatusTopLevel.status === 200,
    `got ${bobStatusTopLevel.status}: ${bobStatusTopLevel.data?.error}`
  );

  const bobStatusSubtask = await patchTask(bob.cookie, pid, sub.id, { status: 'DONE' });
  check(
    'EMPLOYEE status-only PATCH on a SUBTASK -> 200 (subtasks are real tasks)',
    bobStatusSubtask.status === 200,
    `got ${bobStatusSubtask.status}: ${bobStatusSubtask.data?.error}`
  );

  const bobAddsDep = await addDep(bob.cookie, pid, parent.id, sub.id);
  check('EMPLOYEE adding a dependency -> 403', bobAddsDep.status === 403, `got ${bobAddsDep.status}`);
}

async function runSoftDeleteChecks(alice, project) {
  console.log('\n=== Soft delete ===\n');
  const { cookie } = alice;
  const pid = project.id;

  // Deleting a blocker must free its dependents rather than wedge them.
  const blocker = await mustCreateTask(cookie, pid, { title: 'Doomed blocker' });
  const dependent = await mustCreateTask(cookie, pid, { title: 'Dependent' });
  await addDep(cookie, pid, dependent.id, blocker.id);

  const wedged = await patchTask(cookie, pid, dependent.id, { status: 'IN_PROGRESS' });
  check('Dependent is blocked before the blocker is deleted -> 409', wedged.status === 409, `got ${wedged.status}`);

  await deleteTask(cookie, pid, blocker.id);
  const { data: freed } = await getTask(cookie, pid, dependent.id);
  check(
    'Deleting a blocker drops the edge (blockedBy empty)',
    (freed.data.task.blockedBy || []).length === 0
  );
  const movable = await patchTask(cookie, pid, dependent.id, { status: 'IN_PROGRESS' });
  check(
    'Dependent is movable after its blocker is deleted -> 200 (not wedged forever)',
    movable.status === 200,
    `got ${movable.status}: ${movable.data?.error}`
  );

  // Deleting a parent cascades to subtasks.
  const parent = await mustCreateTask(cookie, pid, { title: 'Doomed parent' });
  const sub = await mustCreateTask(cookie, pid, { title: 'Doomed sub', parentTaskId: parent.id });
  await deleteTask(cookie, pid, parent.id);

  const subAfter = await getTask(cookie, pid, sub.id);
  check(
    'Deleting a parent soft-deletes its subtasks -> 404 on the subtask',
    subAfter.status === 404,
    `got ${subAfter.status}`
  );
}

async function cleanUp() {
  for (const { cookie, id } of cleanup.projectIds) {
    try {
      await apiRequest(cookie, 'DELETE', `/api/projects/${id}`);
    } catch {
      // Fixture teardown is best-effort; a leftover project fails nothing.
    }
  }
}

async function main() {
  console.log(`\nSubtasks & dependencies verification against ${API_BASE}\n`);

  try {
    const alice = await login('alice@acme.test');
    const bob = await login('bob@acme.test');
    const carol = await login('carol@globex.test');

    const project = await createProject(alice.cookie, 'Verify Subtasks — Acme');

    await runSubtaskChecks(alice, project);
    await runDependencyChecks(alice, project);
    await runIsolationChecks(alice, carol, project);
    await runPermissionChecks(alice, bob, project);
    await runSoftDeleteChecks(alice, project);
  } catch (err) {
    console.log(`\nFAIL  Suite threw: ${err.message}\n`);
    failed += 1;
  } finally {
    await cleanUp();
  }

  console.log(`\n${failed === 0 ? 'ALL CHECKS PASSED' : `${failed} CHECK(S) FAILED`}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
