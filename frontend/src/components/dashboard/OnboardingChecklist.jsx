import { useEffect, useState } from 'react';
import useAuthStore from '../../store/authStore';
import useWorkspaceStore from '../../store/workspaceStore';
import useMessagesStore from '../../store/messagesStore';
import useProjectsStore from '../../store/projectsStore';
import { getAdminUsers, getPendingInvites, inviteUser } from '../../services/adminUsers.service';
import InviteMemberModal from '../settings/InviteMemberModal';

function ChecklistRow({ done, label, actionLabel, onAction }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-lg bg-warm-surface/40 px-3 py-2">
      <div className="flex items-center gap-2">
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${
            done ? 'bg-accent-warm text-white' : 'border border-stone-300 text-transparent'
          }`}
        >
          ✓
        </span>
        <span className={`text-sm ${done ? 'text-ink-muted line-through' : 'text-ink-primary'}`}>
          {label}
        </span>
      </div>
      {!done && (
        <button
          type="button"
          onClick={onAction}
          className="min-h-11 shrink-0 rounded-lg border border-stone-200/60 px-3 text-xs font-medium text-ink-primary hover:bg-warm-surface"
        >
          {actionLabel}
        </button>
      )}
    </li>
  );
}

function OnboardingChecklist() {
  const user = useAuthStore((s) => s.user);
  const workspace = useWorkspaceStore((s) => s.workspace);
  const dismissOnboarding = useWorkspaceStore((s) => s.dismissOnboarding);
  const channels = useMessagesStore((s) => s.channels);
  const projects = useProjectsStore((s) => s.projects);
  const openNewMessageModal = useMessagesStore((s) => s.openNewMessageModal);
  const openNewProjectModal = useProjectsStore((s) => s.openNewProjectModal);

  const [hasInvitedSomeone, setHasInvitedSomeone] = useState(null); // null = not checked yet
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  const isAdmin = user?.role === 'ADMIN';
  const isDismissed = Boolean(workspace?.onboardingDismissedAt);
  const hasCheckedMembers = hasInvitedSomeone !== null;

  useEffect(() => {
    if (!isAdmin || isDismissed) return undefined;
    let cancelled = false;
    // An invite doesn't create a WorkspaceMember until it's accepted, so member count
    // alone would make this step falsely reset to unchecked on reload while an invite
    // is still pending — check both a real member joining and an invite already sent.
    Promise.all([getAdminUsers(), getPendingInvites()])
      .then(([users, invites]) => {
        if (!cancelled) setHasInvitedSomeone(users.length > 1 || invites.length > 0);
      })
      .catch(() => {
        // Fail safe rather than leaving the card stuck loading forever — worst case
        // the "invite" step under-reports until the next successful check.
        if (!cancelled) setHasInvitedSomeone(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, isDismissed]);

  // Every new workspace auto-creates an ANNOUNCEMENT channel on signup, so that type
  // alone would make this step trivially pre-satisfied — require a real GROUP channel.
  const hasChannel = channels.some((c) => c.type === 'GROUP');
  const hasProject = projects.length > 0;
  const hasInvited = Boolean(hasInvitedSomeone);
  const allDone = hasChannel && hasProject && hasInvited;

  useEffect(() => {
    if (!isAdmin || isDismissed || !hasCheckedMembers || !allDone || isCompleting) return;
    setIsCompleting(true);
    dismissOnboarding().catch(() => {
      // If the write fails, stay visible with the completed steps still checked
      // rather than silently losing the "all done" signal.
      setIsCompleting(false);
    });
  }, [isAdmin, isDismissed, hasCheckedMembers, allDone, isCompleting, dismissOnboarding]);

  async function handleInvite(payload) {
    const invite = await inviteUser(payload);
    setHasInvitedSomeone(true);
    return invite;
  }

  if (!isAdmin || isDismissed || !workspace || !hasCheckedMembers) return null;
  if (allDone) return null; // waiting on the dismiss write to land; don't flash the checklist again

  return (
    <div className="mx-6 mb-6 rounded-xl border border-stone-200/50 bg-card-base p-5 shadow-premium-sm">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-ink-primary">
          Get your workspace set up
        </h3>
        <button
          type="button"
          onClick={() => dismissOnboarding()}
          className="flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
        >
          Skip for now
        </button>
      </div>

      <ul className="flex flex-col gap-2">
        <ChecklistRow
          done={hasChannel}
          label="Create a channel"
          actionLabel="Create channel"
          onAction={openNewMessageModal}
        />
        <ChecklistRow
          done={hasInvited}
          label="Invite your team"
          actionLabel="Invite"
          onAction={() => setIsInviteOpen(true)}
        />
        <ChecklistRow
          done={hasProject}
          label="Create a project"
          actionLabel="Create project"
          onAction={openNewProjectModal}
        />
      </ul>

      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onInvite={handleInvite}
      />
    </div>
  );
}

export default OnboardingChecklist;
