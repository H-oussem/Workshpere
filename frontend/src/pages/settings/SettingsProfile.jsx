import { useEffect, useRef, useState } from 'react';
import useAuthStore from '../../store/authStore';
import useDirectoryStore from '../../store/directoryStore';
import useWorkspaceStore, { selectWorkspaceDepartments } from '../../store/workspaceStore';
import UserAvatar from '../../components/shared/UserAvatar';
import { updateProfile, updateStatus, uploadAvatar } from '../../services/users.service';

const INPUT_CLASS =
  'w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/30';

const CARD_CLASS =
  'mb-6 rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

const STATUS_OPTIONS = [
  { value: 'AVAILABLE', label: 'Available', dotClass: 'bg-status-available' },
  { value: 'BUSY', label: 'Busy', dotClass: 'bg-status-busy' },
  { value: 'MEETING', label: 'In a Meeting', dotClass: 'bg-status-meeting' },
  { value: 'REMOTE', label: 'Remote', dotClass: 'bg-status-remote' },
  { value: 'OFFLINE', label: 'Offline', dotClass: 'bg-status-offline' },
];

function SettingsProfile() {
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const setUser = useAuthStore((state) => state.setUser);
  const updateUserInDirectory = useDirectoryStore((state) => state.updateUser);
  const departmentOptions = useWorkspaceStore(selectWorkspaceDepartments);

  const [draft, setDraft] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const avatarInputRef = useRef(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const successTimeoutRef = useRef(null);

  const formValues = draft ?? {
    name: user?.name ?? '',
    department: user?.department ?? '',
    bio: user?.bio ?? '',
  };

  const updateField = (field, value) => {
    setDraft((prev) => ({
      ...(prev ?? {
        name: user?.name ?? '',
        department: user?.department ?? '',
        bio: user?.bio ?? '',
      }),
      [field]: value,
    }));
  };

  useEffect(() => {
    return () => {
      if (successTimeoutRef.current) {
        clearTimeout(successTimeoutRef.current);
      }
    };
  }, []);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMessage('');
    setSuccessMessage('');
    setIsUploadingAvatar(true);
    try {
      const updatedUser = await uploadAvatar(file);
      setUser(updatedUser);
      updateUserInDirectory(updatedUser);
      setSuccessMessage('Profile photo updated');
      successTimeoutRef.current = setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setErrorMessage(err.response?.data?.error || err.message || 'Failed to upload photo');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
      successTimeoutRef.current = null;
    }

    setIsSaving(true);
    try {
      const updatedUser = await updateProfile({
        name: formValues.name.trim(),
        department: formValues.department.trim() || undefined,
        bio: formValues.bio.trim() || undefined,
      });
      setUser(updatedUser);
      updateUserInDirectory(updatedUser);
      setDraft(null);
      setSuccessMessage('Profile updated');
      successTimeoutRef.current = setTimeout(() => {
        setSuccessMessage('');
        successTimeoutRef.current = null;
      }, 3000);
    } catch (err) {
      setErrorMessage(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (status) => {
    if (isUpdatingStatus || status === user?.status) return;

    setErrorMessage('');
    setIsUpdatingStatus(true);
    try {
      const updatedUser = await updateStatus(status);
      setUser(updatedUser);
      updateUserInDirectory(updatedUser);
    } catch (err) {
      setErrorMessage(err.response?.data?.error || 'Failed to update status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-8">
        <div className={`${CARD_CLASS} animate-pulse space-y-4`}>
          <div className="h-6 w-48 rounded bg-stone-100" />
          <div className="h-16 w-16 rounded-full bg-stone-100" />
          <div className="h-10 rounded-lg bg-stone-100" />
          <div className="h-10 rounded-lg bg-stone-100" />
          <div className="h-20 rounded-lg bg-stone-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <div className={CARD_CLASS}>
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          Profile Information
        </h2>

        <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
          <div className="flex items-center gap-4">
            <UserAvatar
              key={user?.avatar || 'no-avatar'}
              user={user}
              size="lg"
              className="h-16 w-16 text-lg"
            />
            <div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-stone-200/40 disabled:opacity-60"
              >
                {isUploadingAvatar ? 'Uploading…' : 'Change photo'}
              </button>
              <p className="mt-1 text-xs text-ink-muted">JPEG, PNG, WebP, or GIF up to 2 MB</p>
              {errorMessage && (
                <p className="mt-2 text-xs text-semantic-error">{errorMessage}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="profile-name" className="mb-1 block text-sm text-ink-muted">
              Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              value={formValues.name}
              onChange={(e) => updateField('name', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor="profile-department"
              className="mb-1 block text-sm text-ink-muted"
            >
              Department
            </label>
            <select
              id="profile-department"
              value={formValues.department}
              onChange={(e) => updateField('department', e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">None</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profile-bio" className="mb-1 block text-sm text-ink-muted">
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={500}
              value={formValues.bio}
              onChange={(e) => updateField('bio', e.target.value)}
              className={`${INPUT_CLASS} resize-none`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
            {successMessage && (
              <span className="text-sm text-semantic-success">{successMessage}</span>
            )}
            {errorMessage && (
              <span className="text-sm text-semantic-error">{errorMessage}</span>
            )}
          </div>
        </form>
      </div>

      <div className={CARD_CLASS}>
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          Availability Status
        </h2>
        <p className="mb-4 mt-2 text-sm text-ink-muted">
          This status is visible to all team members.
        </p>

        <div
          className={`flex flex-wrap gap-2 ${isUpdatingStatus ? 'pointer-events-none opacity-70' : ''}`}
        >
          {STATUS_OPTIONS.map((option) => {
            const isActive = user?.status === option.value;
            const isLoading = isUpdatingStatus && isActive;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleStatusChange(option.value)}
                disabled={isUpdatingStatus}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  isActive
                    ? 'border-accent-warm bg-accent-warm font-medium text-white'
                    : 'border-stone-200/60 bg-warm-surface text-ink-muted hover:border-stone-300'
                } ${isLoading ? 'animate-pulse' : ''}`}
              >
                <span
                  className={`mr-2 inline-block h-2 w-2 rounded-full ${
                    isActive ? 'bg-white/90' : option.dotClass
                  }`}
                />
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={CARD_CLASS}>
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          Change Password
        </h2>

        <div className="mt-6 space-y-4">
          <div>
            <label htmlFor="old-password" className="mb-1 block text-sm text-ink-muted">
              Old Password
            </label>
            <input
              id="old-password"
              type="password"
              disabled
              className={`${INPUT_CLASS} cursor-not-allowed opacity-60`}
            />
          </div>

          <div>
            <label htmlFor="new-password" className="mb-1 block text-sm text-ink-muted">
              New Password
            </label>
            <input
              id="new-password"
              type="password"
              disabled
              className={`${INPUT_CLASS} cursor-not-allowed opacity-60`}
            />
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1 block text-sm text-ink-muted"
            >
              Confirm Password
            </label>
            <input
              id="confirm-password"
              type="password"
              disabled
              className={`${INPUT_CLASS} cursor-not-allowed opacity-60`}
            />
          </div>

          <button
            type="button"
            disabled
            title="Backend endpoint coming next"
            className="cursor-not-allowed rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white opacity-60"
          >
            Update Password
          </button>
        </div>
      </div>
    </div>
  );
}

export default SettingsProfile;
