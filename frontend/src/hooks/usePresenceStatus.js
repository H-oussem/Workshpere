import { useCallback, useState } from 'react';
import { updateStatus } from '../services/users.service';
import useAuthStore from '../store/authStore';
import useDirectoryStore from '../store/directoryStore';

export function usePresenceStatus() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const updateUserInDirectory = useDirectoryStore((state) => state.updateUser);

  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState(null);

  const clearError = useCallback(() => setError(null), []);

  const setStatus = useCallback(
    async (status) => {
      if (!user || isUpdating || status === user.status) return false;

      const previousStatus = user.status;
      const optimisticUser = { ...user, status };

      setError(null);
      setIsUpdating(true);
      setUser(optimisticUser);
      updateUserInDirectory(optimisticUser);

      try {
        const updatedUser = await updateStatus(status);
        setUser(updatedUser);
        updateUserInDirectory(updatedUser);
        return true;
      } catch (err) {
        const rolledBack = { ...user, status: previousStatus };
        setUser(rolledBack);
        updateUserInDirectory(rolledBack);
        setError(err.response?.data?.error || 'Failed to update status');
        return false;
      } finally {
        setIsUpdating(false);
      }
    },
    [user, isUpdating, setUser, updateUserInDirectory]
  );

  return { setStatus, isUpdating, error, clearError };
}
