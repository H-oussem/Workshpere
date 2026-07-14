import { useEffect, useState } from 'react';
import useWorkspaceStore, { selectWorkspaceDepartments } from '../../store/workspaceStore';
import SelectMenu from '../shared/SelectMenu';

const ROLE_OPTIONS = [
  { value: 'EMPLOYEE', label: 'Employee' },
  { value: 'MANAGER', label: 'Manager' },
  { value: 'ADMIN', label: 'Admin' },
];

const INPUT_CLASS =
  'w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/30';

function InviteMemberModal({ isOpen, onClose, onInvite }) {
  const departments = useWorkspaceStore(selectWorkspaceDepartments);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('EMPLOYEE');
  const [department, setDepartment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentInvite, setSentInvite] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setName('');
      setEmail('');
      setRole('EMPLOYEE');
      setDepartment('');
      setError('');
      setIsSubmitting(false);
      setSentInvite(null);
      setLinkCopied(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setError('');
    try {
      const invite = await onInvite({
        name: name.trim(),
        email: email.trim(),
        role,
        department: department || undefined,
      });
      setSentInvite(invite);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to invite member');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyLink() {
    if (!sentInvite?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(sentInvite.inviteUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setError('Could not copy automatically — select and copy the link manually.');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/40 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-md rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-lg"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Invite member"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">Invite member</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-muted hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {sentInvite ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-primary">
              Invite email sent to <span className="font-medium">{sentInvite.email}</span>. If it
              doesn&apos;t arrive, share this link directly — it works the same way and expires in
              48 hours.
            </p>

            <div>
              <label htmlFor="invite-link" className="mb-1 block text-sm text-ink-muted">
                Invite link
              </label>
              <div className="flex gap-2">
                <input
                  id="invite-link"
                  type="text"
                  readOnly
                  value={sentInvite.inviteUrl || ''}
                  onFocus={(e) => e.target.select()}
                  className={`${INPUT_CLASS} font-mono text-xs`}
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="shrink-0 rounded-lg border border-stone-200/60 px-3 py-2 text-sm font-medium text-ink-primary hover:bg-warm-surface"
                >
                  {linkCopied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {error && <p className="text-sm text-semantic-error">{error}</p>}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="invite-name" className="mb-1 block text-sm text-ink-muted">
              Name
            </label>
            <input
              id="invite-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="invite-email" className="mb-1 block text-sm text-ink-muted">
              Email
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="mb-1 block text-sm text-ink-muted">Role</p>
              <SelectMenu
                ariaLabel="Role"
                value={role}
                onChange={setRole}
                options={ROLE_OPTIONS}
              />
            </div>
            <div>
              <p className="mb-1 block text-sm text-ink-muted">Department</p>
              <SelectMenu
                ariaLabel="Department"
                value={department}
                onChange={setDepartment}
                options={[
                  { value: '', label: 'None' },
                  ...departments.map((dept) => ({ value: dept, label: dept })),
                ]}
              />
            </div>
          </div>

          <p className="text-xs text-ink-muted">
            An invite email with a one-time link will be sent. The link expires in 48 hours.
          </p>

          {error && <p className="text-sm text-semantic-error">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200/60 px-4 py-2 text-sm text-ink-muted hover:bg-warm-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {isSubmitting ? 'Sending invite…' : 'Send invite'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}

export default InviteMemberModal;
