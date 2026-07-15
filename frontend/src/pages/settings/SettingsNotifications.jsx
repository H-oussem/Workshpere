import { useEffect, useRef, useState } from 'react';
import ToggleSwitch from '../../components/shared/ToggleSwitch';
import useAuthStore from '../../store/authStore';
import { updateNotificationPrefs } from '../../services/users.service';

const CARD_CLASS =
  'mb-6 rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

const NOTIFICATION_PREF_KEYS = [
  'prefTaskAssigned',
  'prefMeetingInvite',
  'prefAnnouncement',
  'prefChatMention',
  'prefCallMissed',
  'prefDirectMessage',
];

const NOTIFICATION_PREFS = [
  {
    key: 'prefTaskAssigned',
    label: 'Task Assignments',
    description: 'Receive a notification whenever a new task is assigned to you',
    ariaLabel: 'Task assignment notifications',
  },
  {
    key: 'prefMeetingInvite',
    label: 'Meeting Invitations',
    description: 'Receive a notification when you are invited to a calendar event',
    ariaLabel: 'Meeting invitation notifications',
  },
  {
    key: 'prefAnnouncement',
    label: 'Company Announcements',
    description: 'Receive a notification for company-wide announcements',
    ariaLabel: 'Company announcement notifications',
  },
  {
    key: 'prefChatMention',
    label: 'Chat Mentions',
    description: 'Receive a notification when someone mentions you in chat',
    ariaLabel: 'Chat mention notifications',
  },
  {
    key: 'prefCallMissed',
    label: 'Missed Voice Calls',
    description: 'Receive a notification when you miss a voice call',
    ariaLabel: 'Missed voice call notifications',
  },
  {
    key: 'prefDirectMessage',
    label: 'Direct Messages',
    description: 'Receive a notification for new direct messages',
    ariaLabel: 'Direct message notifications',
  },
];

function buildDefaults(user) {
  return Object.fromEntries(
    NOTIFICATION_PREF_KEYS.map((key) => [key, !!user?.[key]])
  );
}

function SettingsNotifications() {
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const setUser = useAuthStore((state) => state.setUser);

  const [draft, setDraft] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const successTimeoutRef = useRef(null);

  const defaults = buildDefaults(user);
  const formValues = draft ?? defaults;

  const isDirty =
    draft != null &&
    NOTIFICATION_PREF_KEYS.some((key) => formValues[key] !== !!user?.[key]);

  useEffect(() => {
    return () => {
      if (successTimeoutRef.current) {
        clearTimeout(successTimeoutRef.current);
      }
    };
  }, []);

  const updatePref = (key) => {
    if (isSaving) return;

    setDraft((prev) => {
      const base = prev ?? buildDefaults(user);
      return { ...base, [key]: !base[key] };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (successTimeoutRef.current) {
      clearTimeout(successTimeoutRef.current);
      successTimeoutRef.current = null;
    }

    setIsSaving(true);
    try {
      const updatedUser = await updateNotificationPrefs(formValues);
      setUser(updatedUser);
      setDraft(null);
      setSuccessMessage('Notification preferences updated');
      successTimeoutRef.current = setTimeout(() => {
        setSuccessMessage('');
        successTimeoutRef.current = null;
      }, 3000);
    } catch (err) {
      setErrorMessage(
        err.response?.data?.error || 'Failed to update notification preferences'
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading || !user) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-8">
        <div className={`${CARD_CLASS} animate-pulse space-y-4`}>
          <div className="h-6 w-48 rounded bg-stone-100" />
          <div className="h-4 w-full max-w-md rounded bg-stone-100" />
          <div className="space-y-4 pt-2">
            {NOTIFICATION_PREFS.map((pref) => (
              <div
                key={pref.key}
                className="flex items-center justify-between gap-4 border-b border-stone-200/60 py-4 last:border-b-0"
              >
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-36 rounded bg-stone-100" />
                  <div className="h-3 w-full max-w-sm rounded bg-stone-100" />
                </div>
                <div className="h-6 w-11 rounded-full bg-stone-100" />
              </div>
            ))}
          </div>
          <div className="h-10 w-32 rounded-lg bg-stone-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <div className={CARD_CLASS}>
        <h2 className="font-display text-lg font-semibold text-ink-primary">
          Notification Preferences
        </h2>
        <p className="mb-6 mt-2 text-sm text-ink-muted">
          Choose which events should trigger notifications for your account.
        </p>

        <form onSubmit={handleSave}>
          <div className="divide-y divide-stone-200/60">
            {NOTIFICATION_PREFS.map((pref) => (
              <div
                key={pref.key}
                className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-medium text-ink-primary">{pref.label}</p>
                  <p className="text-xs text-ink-muted">{pref.description}</p>
                </div>
                <ToggleSwitch
                  isActive={formValues[pref.key]}
                  onToggle={() => updatePref(pref.key)}
                  disabled={isSaving}
                  ariaLabel={pref.ariaLabel}
                />
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!isDirty || isSaving}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>

          {successMessage && (
            <p className="mt-4 text-sm font-medium text-semantic-success">
              {successMessage}
            </p>
          )}
          {errorMessage && (
            <p className="mt-4 text-sm text-semantic-error">{errorMessage}</p>
          )}
        </form>
      </div>
    </div>
  );
}

export default SettingsNotifications;
