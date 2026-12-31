import { useCallback, useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  isApiConflictError,
  normalizeBootstrapPayload,
  persistBootstrapCache,
  type BootstrapPayload,
  type WorkspacePayload,
} from '../lib/api';

/**
 * Smart Client Dataflow Coordinator:
 * - Single-flight request coalescing (prevents duplicate concurrent GET /workspace & /bootstrap)
 * - Background revalidation without blanking active screens (isBackgroundSyncing)
 * - Optimistic mutation helper with instant snapshot rollback & retry callback on failure/409
 * - Debounced realtime refresh trigger (400ms batch window)
 * - Automatic visibility & online-reconnect silent revalidation
 */
export function useSmartWorkspaceSync(options: {
  bootstrap: BootstrapPayload | null;
  setBootstrap: React.Dispatch<React.SetStateAction<BootstrapPayload | null>>;
  workspace: WorkspacePayload | null;
  setWorkspace: React.Dispatch<React.SetStateAction<WorkspacePayload | null>>;
  isAuthenticated: boolean;
  onSyncError?: (message: string, retry?: () => void) => void;
}) {
  const { setBootstrap, setWorkspace, isAuthenticated, onSyncError } = options;

  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(0);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const inFlightBootstrapRef = useRef<Promise<BootstrapPayload | null> | null>(null);
  const inFlightWorkspaceRef = useRef<Promise<WorkspacePayload | null> | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const lastSyncedRef = useRef<number>(0);
  const workspaceRef = useRef<WorkspacePayload | null>(options.workspace);
  workspaceRef.current = options.workspace;

  const syncPublicTeachersFromWorkspace = useCallback(
    (data: WorkspacePayload) => {
      setBootstrap((prev) => {
        if (!prev || !Array.isArray(data.teachers)) return prev;
        const freshById = new Map(data.teachers.map((t) => [t.id, t]));
        return {
          ...prev,
          teachers: prev.teachers.map((pubT) => {
            const fresh = freshById.get(pubT.id);
            if (!fresh) return pubT;
            return {
              ...pubT,
              name: fresh.name,
              shortName: fresh.shortName,
              degree: fresh.degree,
              experienceYears: fresh.experienceYears,
              subjects: fresh.subjects,
              roomDefault: fresh.roomDefault,
              status: fresh.status,
              avatarUrl: fresh.avatarUrl,
              avatarMode: fresh.avatarMode,
              avatarPresetId: fresh.avatarPresetId,
            };
          }),
        };
      });
    },
    [setBootstrap],
  );

  // Single-flight coalesced bootstrap fetch
  const fetchBootstrapCoalesced = useCallback(async (): Promise<BootstrapPayload | null> => {
    if (inFlightBootstrapRef.current) {
      return inFlightBootstrapRef.current;
    }
    const promise = apiRequest<unknown>('/api/v1/bootstrap')
      .then((raw) => {
        const data = normalizeBootstrapPayload(raw);
        if (!data) {
          throw new Error('Dữ liệu khởi tạo từ máy chủ chưa hợp lệ.');
        }
        setBootstrap(data);
        persistBootstrapCache(data);
        const now = Date.now();
        lastSyncedRef.current = now;
        setLastSyncedAt(now);
        return data;
      })
      .finally(() => {
        inFlightBootstrapRef.current = null;
      });
    inFlightBootstrapRef.current = promise;
    return promise;
  }, [setBootstrap]);

  // Single-flight coalesced workspace refresh (never clears screen while syncing)
  const refreshWorkspaceCoalesced = useCallback(async (): Promise<WorkspacePayload | null> => {
    if (inFlightWorkspaceRef.current) {
      return inFlightWorkspaceRef.current;
    }
    setIsBackgroundSyncing(true);
    const promise = apiRequest<WorkspacePayload>('/api/v1/workspace')
      .then((data) => {
        setWorkspace((prev) => ({
          ...data,
          // Preserve client-enriched user metadata (e.g., photoURL / authProvider) if present
          user: prev?.user
            ? {
                ...data.user,
                photoURL: prev.user.photoURL || data.user.photoURL,
                authProvider: prev.user.authProvider || data.user.authProvider,
              }
            : data.user,
        }));
        syncPublicTeachersFromWorkspace(data);
        const now = Date.now();
        lastSyncedRef.current = now;
        setLastSyncedAt(now);
        return data;
      })
      .catch(() => null)
      .finally(() => {
        inFlightWorkspaceRef.current = null;
        setIsBackgroundSyncing(false);
      });
    inFlightWorkspaceRef.current = promise;
    return promise;
  }, [setWorkspace, syncPublicTeachersFromWorkspace]);

  // Debounced background refresh for bursts of realtime SSE/WebSocket events (400ms batch)
  const scheduleDebouncedSync = useCallback(
    (includeBootstrap = false) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        if (includeBootstrap) {
          void fetchBootstrapCoalesced().catch(() => {});
        }
        if (isAuthenticated) {
          void refreshWorkspaceCoalesced();
        }
      }, 400);
    },
    [fetchBootstrapCoalesced, isAuthenticated, refreshWorkspaceCoalesced],
  );

  // Optimistic workspace patcher with automatic snapshot rollback & retry handler
  const mutateWorkspaceOptimistic = useCallback(
    async <T,>(
      optimisticPatch: (prev: WorkspacePayload) => WorkspacePayload,
      mutationFn: () => Promise<T>,
      opts?: {
        reconcileAfter?: boolean;
        errorFallback?: string;
        onSuccess?: (result: T) => void;
      },
    ): Promise<T | null> => {
      const snapshot = workspaceRef.current;
      if (snapshot) {
        setWorkspace((prev) => (prev ? optimisticPatch(prev) : prev));
      }
      try {
        const result = await mutationFn();
        opts?.onSuccess?.(result);
        if (opts?.reconcileAfter !== false) {
          scheduleDebouncedSync(false);
        }
        return result;
      } catch (err) {
        // Instant rollback to pre-mutation snapshot
        if (snapshot) {
          setWorkspace(snapshot);
        }
        const msg = isApiConflictError(err)
          ? 'Dữ liệu vừa được cập nhật từ thiết bị khác. Đang tải bản mới nhất...'
          : err instanceof Error
            ? err.message
            : opts?.errorFallback || 'Thao tác chưa thể hoàn tất. Đã hoàn nguyên dữ liệu.';
        if (isApiConflictError(err)) {
          void refreshWorkspaceCoalesced();
        }
        onSyncError?.(msg, () => {
          void mutateWorkspaceOptimistic(optimisticPatch, mutationFn, opts);
        });
        return null;
      }
    },
    [onSyncError, refreshWorkspaceCoalesced, scheduleDebouncedSync, setWorkspace],
  );

  // Online / Offline detection + Silent auto-revalidation on reconnect or tab refocus (>45s stale)
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      scheduleDebouncedSync(true);
    };
    const handleOffline = () => {
      setIsOffline(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastSyncedRef.current;
        if (elapsed > 120_000) {
          scheduleDebouncedSync(true);
        }
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [scheduleDebouncedSync]);

  return {
    isBackgroundSyncing,
    lastSyncedAt,
    isOffline,
    fetchBootstrapCoalesced,
    refreshWorkspaceCoalesced,
    scheduleDebouncedSync,
    mutateWorkspaceOptimistic,
  };
}
