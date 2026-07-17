import { useEffect, useRef, useState } from 'react';
import useAuthStore from '../../store/authStore';
import useDirectoryStore from '../../store/directoryStore';
import useWorkspaceStore, { selectWorkspaceDepartments } from '../../store/workspaceStore';
import UserAvatar from '../../components/shared/UserAvatar';
import { ThemeSegmentedControl } from '../../components/shared/ThemeToggle';
import { usePresenceStatus } from '../../hooks/usePresenceStatus';
import { OVERRIDE_STATUS_OPTIONS } from '../../utils/presenceDisplay';
import { updateProfile, uploadAvatar, changePassword } from '../../services/users.service';

const INPUT_CLASS =
  'w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/30';

const CARD_CLASS =
  'mb-6 rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

function SettingsProfile() {
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const setUser = useAuthStore((state) => state.setUser);
  const updateUserInDirectory = useDirectoryStore((state) => state.updateUser);
  const departmentOptions = useWorkspaceStore(selectWorkspaceDepartments);

  const [draft, setDraft] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const { setStatus, isUpdating: isUpdatingStatus, error: statusError, clearError } =
    usePresenceStatus();
  const avatarInputRef = useRef(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const successTimeoutRef = useRef(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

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
    clearError();
    await setStatus(status);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }

    setIsChangingPassword(true);
    try {
      await changePassword({ currentPassword, newPassword, confirmPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Password updated');
    } catch (err) {
      const status = err.response?.status;
      const message = err.response?.data?.error || 'Failed to update password';
      setPasswordError(message);
      if (status === 401) {
        setCurrentPassword('');
      }
    } finally {
      setIsChangingPassword(false);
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
        <h2 className="font-display text-lg font-semibold text-ink-primary">Appearance</h2>
        <p className="mb-4 mt-2 text-sm text-ink-muted">
          Choose how CentraSpace looks on this device. System matches your OS setting.
        </p>
        <ThemeSegmentedControl />
      </div>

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
          You appear Available when using CentraSpace. Change your status here or from the dashboard
          header when you need to signal Busy, Meeting, or Remote.
        </p>

        <div
          className={`flex flex-wrap gap-2 ${isUpdatingStatus ? 'pointer-events-none opacity-70' : ''}`}
        >
          {OVERRIDE_STATUS_OPTIONS.map((option) => {
            const isActive = user?.status === option.value;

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
                }`}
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

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {user?.status !== 'AVAILABLE' && (
            <button
              type="button"
              onClick={() => handleStatusChange('AVAILABLE')}
              disabled={isUpdatingStatus}
              className="rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-stone-200/40 disabled:opacity-60"
            >
              Set as Available
            </button>
          )}
          <button
            type="button"
            onClick={() => handleStatusChange('OFFLINE')}
            disabled={isUpdatingStatus || user?.status === 'OFFLINE'}
            className="rounded-lg border border-stone-200/60 px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            Appear offline
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-muted">
          Appear offline is session-scoped and clears when you reconnect.
        </p>
        {statusError && (
          <p className="mt-2 text-sm text-semantic-error">{statusError}</p>
        )}
      </div>

      <div className={CARD_CLASS}>
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          Change Password
        </h2>

        <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
          <div>
            <label htmlFor="old-password" className="mb-1 block text-sm text-ink-muted">
              Current Password
            </label>
            <input
              id="old-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="new-password" className="mb-1 block text-sm text-ink-muted">
              New Password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              className={INPUT_CLASS}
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
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isChangingPassword}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isChangingPassword ? 'Updating…' : 'Update Password'}
            </button>
            {passwordSuccess && (
              <span className="text-sm text-semantic-success">{passwordSuccess}</span>
            )}
            {passwordError && (
              <span className="text-sm text-semantic-error">{passwordError}</span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default SettingsProfile;
