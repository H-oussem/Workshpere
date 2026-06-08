// Shared safe user field selector — never returns password
const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  department: true,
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
  updatedAt: true,
};

module.exports = { USER_SELECT };
