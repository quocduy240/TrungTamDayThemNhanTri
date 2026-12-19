const CHUNK_RELOAD_STORAGE_KEY = 'nhantri_chunk_reload_at';
const CHUNK_RELOAD_COOLDOWN_MS = 20_000;
const CACHE_BUSTER_PARAM = '_v';

let reloadInFlight = false;

function extractErrorText(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    return `${error.name} ${error.message}`.trim();
  }
  if (typeof error === 'object') {
    const maybe = error as { name?: unknown; message?: unknown; reason?: unknown };
    const parts = [
      typeof maybe.name === 'string' ? maybe.name : '',
      typeof maybe.message === 'string' ? maybe.message : '',
      typeof maybe.reason === 'string' ? maybe.reason : '',
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
  }
  return '';
}

export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorText(error).toLowerCase();
  if (!text) return false;
  return (
    text.includes('failed to fetch dynamically imported module') ||
    text.includes('importing a module script failed') ||
    text.includes('error loading dynamically imported module') ||
    text.includes('dynamically imported module') ||
    text.includes('chunkloaderror') ||
    text.includes('loading chunk') ||
    text.includes('loading css chunk') ||
    text.includes('unable to preload css')
  );
}

export function cleanupRecoveryQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has(CACHE_BUSTER_PARAM)) {
      url.searchParams.delete(CACHE_BUSTER_PARAM);
      const nextRelative = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextRelative);
    }
  } catch {
    // Ignore history API issues in restricted environments
  }
}

export async function hardReloadClearSwCaches(): Promise<void> {
  if (typeof window === 'undefined' || reloadInFlight) return;
  reloadInFlight = true;

  const cleanupTask = (async () => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map((registration) => registration.unregister().catch(() => false)),
        );
      }
    } catch {
      // Ignore SW unregister errors
    }

    try {
      if ('caches' in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map((name) => window.caches.delete(name).catch(() => false)));
      }
    } catch {
      // Ignore Cache Storage errors
    }
  })();

  await Promise.race([
    cleanupTask,
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1500);
    }),
  ]);

  try {
    const url = new URL(window.location.href);
    url.searchParams.set(CACHE_BUSTER_PARAM, String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

export function attemptAutoChunkRecovery(error: unknown): boolean {
  if (typeof window === 'undefined' || !isChunkLoadError(error)) {
    return false;
  }

  const now = Date.now();
  try {
    const rawLast = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastReloadAt = rawLast ? Number(rawLast) : 0;
    if (Number.isFinite(lastReloadAt) && lastReloadAt > 0 && now - lastReloadAt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    // If sessionStorage is blocked, avoid unbounded reload loops
    if (reloadInFlight) return false;
  }

  void hardReloadClearSwCaches();
  return true;
}

export function installGlobalChunkErrorRecovery(): void {
  if (typeof window === 'undefined') return;
  cleanupRecoveryQueryParam();

  window.addEventListener('vite:preloadError', (event) => {
    const preloadEvent = event as Event & { payload?: unknown };
    const recovered = attemptAutoChunkRecovery(
      preloadEvent.payload ?? new Error('Failed to fetch dynamically imported module'),
    );
    if (recovered) {
      event.preventDefault();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (attemptAutoChunkRecovery(event.reason)) {
      event.preventDefault();
    }
  });

  window.addEventListener('error', (event) => {
    if (attemptAutoChunkRecovery(event.error ?? event.message)) {
      event.preventDefault();
    }
  });

  const checkForSwUpdate = () => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          reg.update().catch(() => undefined);
        }
      })
      .catch(() => undefined);
  };

  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloadInFlight) return;
      const now = Date.now();
      try {
        const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || 0);
        if (Number.isFinite(last) && last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) return;
        window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
      } catch {
        return;
      }
      reloadInFlight = true;
      window.location.reload();
    });
  }

  checkForSwUpdate();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForSwUpdate();
    }
  });
}
