import { useMemo, useState } from 'react';
import { useAuth } from './useAuth';

// Projects the user removed from their history. Stored in the account
// (user_metadata.hidden_projects), so a removed project stays removed on every
// device. The project itself stays on the server; the backend has no delete
// endpoint yet.
//
// Changes show at once (optimistic) and are rolled back if saving fails.
export function useHiddenProjects() {
  const { user, updateUserData } = useAuth();
  const saved = user?.user_metadata?.hidden_projects;
  const [pending, setPending] = useState({}); // taskId -> true (hide) | false (restore)

  const hidden = useMemo(() => {
    const set = new Set(Array.isArray(saved) ? saved : []);
    for (const [id, hide] of Object.entries(pending)) {
      if (hide) set.add(id); else set.delete(id);
    }
    return set;
  }, [saved, pending]);

  const change = async (taskId, hide) => {
    setPending(p => ({ ...p, [taskId]: hide }));
    const next = new Set(Array.isArray(saved) ? saved : []);
    for (const [id, h] of Object.entries({ ...pending, [taskId]: hide })) {
      if (h) next.add(id); else next.delete(id);
    }
    try {
      await updateUserData({ hidden_projects: [...next] });
    } finally {
      // Saved: the account now holds it. Failed: drop the change (roll back).
      setPending(p => {
        const rest = { ...p };
        delete rest[taskId];
        return rest;
      });
    }
  };

  return {
    hidden,
    hide: taskId => change(taskId, true),
    restore: taskId => change(taskId, false)
  };
}
