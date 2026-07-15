// Shared safe user field selector — never returns password.
// role/department moved to WorkspaceMember (per-workspace) — not selected here.
const PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  bio: true,
  avatar: true,
  status: true,
  isActive: true,
  lastLogin: true,
  createdAt: true,
  prefTaskAssigned: true,
  prefMeetingInvite: true,
  prefAnnouncement: true,
  prefChatMention: true,
  prefCallMissed: true,
  prefDirectMessage: true,
  updatedAt: true,
};

const MEMBERSHIP_SELECT = {
  workspaceId: true,
  role: true,
  department: true,
  status: true,
};

// Preserves the flat {...profile, role, department} shape every existing
// frontend consumer already expects, now composed from a separate
// WorkspaceMember row instead of columns on User directly.
function composeUserWithMembership(user, membership) {
  if (!user) return user;
  return {
    ...user,
    role: membership?.role ?? null,
    department: membership?.department ?? null,
  };
}

// USER_SELECT kept as an alias of PROFILE_SELECT for any lingering import —
// callers that need role/department must use composeUserWithMembership.
const USER_SELECT = PROFILE_SELECT;

module.exports = { PROFILE_SELECT, MEMBERSHIP_SELECT, composeUserWithMembership, USER_SELECT };
