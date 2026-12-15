import type { Auth, GoogleAuthProvider, User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Cloudflare-First Lazy Authentication Module:
 * - Defers downloading & initializing `firebase/app` and `firebase/auth`
 *   until a visitor actually opens Login, switches to a private portal,
 *   visits `/admin` (`?view=cms`), or returns with an active session hint.
 * - Guest landing-page visitors never download `vendor-firebase`.
 * - Cloud Firestore is 100% decoupled; all operational data, RBAC directory,
 *   sessions, and media are stored exclusively on Cloudflare D1 + KV + R2.
 */

export const SUPER_ADMIN_EMAIL = 'duyweb5@gmail.com';
export const ADMIN_EMAIL = 'lethituman2021@gmail.com';
export const ADMIN_EMAIL_SECONDARY = 'trungtamnhantri2026@gmail.com';
export const ADMIN_EMAILS: readonly string[] = [ADMIN_EMAIL, ADMIN_EMAIL_SECONDARY];
export const OFFICIAL_DOMAIN = 'daythemnhantri.com';

// Configured Google Workspace scopes (least-privilege read-only Drive access for personal images & list files)
export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'] as const;

const FIREBASE_AUTH_HINT_KEY = 'nhantri_has_firebase_session';

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function hasFirebaseAuthHint(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(FIREBASE_AUTH_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setFirebaseAuthHint(active: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (active) {
      window.localStorage.setItem(FIREBASE_AUTH_HINT_KEY, '1');
    } else {
      window.localStorage.removeItem(FIREBASE_AUTH_HINT_KEY);
    }
  } catch {
    // Ignore storage restriction in private browsing
  }
}

interface LazyFirebaseBundle {
  auth: Auth;
  authMod: typeof import('firebase/auth');
  googleProvider: GoogleAuthProvider;
  googleDriveProvider: GoogleAuthProvider;
}

let lazyBundlePromise: Promise<LazyFirebaseBundle> | null = null;
let loadedBundle: LazyFirebaseBundle | null = null;

// Keep Google Drive OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveAccountEmail: string | null = null;

export async function loadFirebaseAuth(): Promise<LazyFirebaseBundle> {
  if (loadedBundle) return loadedBundle;
  if (!lazyBundlePromise) {
    lazyBundlePromise = (async () => {
      const [{ initializeApp, getApps, getApp }, authMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);

      const googleProvider = new authMod.GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      const googleDriveProvider = new authMod.GoogleAuthProvider();
      SCOPES.forEach((scope) => googleDriveProvider.addScope(scope));
      googleDriveProvider.setCustomParameters({ prompt: 'select_account' });

      authMod.onAuthStateChanged(auth, (fbUser) => {
        if (!fbUser) {
          cachedDriveAccessToken = null;
          cachedDriveAccountEmail = null;
        }
      });

      loadedBundle = { auth, authMod, googleProvider, googleDriveProvider };
      return loadedBundle;
    })();
  }
  return lazyBundlePromise;
}

export function getLoadedFirebaseUser(): User | null {
  return loadedBundle?.auth.currentUser ?? null;
}

export async function subscribeFirebaseAuthState(
  callback: (user: User | null) => void,
): Promise<() => void> {
  const { auth, authMod } = await loadFirebaseAuth();
  return authMod.onAuthStateChanged(auth, callback);
}

export async function signInWithGmailPopup() {
  const { auth, authMod, googleProvider } = await loadFirebaseAuth();
  const result = await authMod.signInWithPopup(auth, googleProvider);
  setFirebaseAuthHint(true);
  return result;
}

export async function connectGoogleDriveWithPopup(): Promise<{
  accessToken: string;
  email: string;
}> {
  const { auth, authMod, googleDriveProvider } = await loadFirebaseAuth();
  const result = await authMod.signInWithPopup(auth, googleDriveProvider);
  const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Chưa nhận được quyền truy cập Google Drive. Vui lòng thử kết nối lại.');
  }
  cachedDriveAccessToken = credential.accessToken;
  cachedDriveAccountEmail = result.user.email || '';
  return {
    accessToken: cachedDriveAccessToken,
    email: cachedDriveAccountEmail,
  };
}

export function getGoogleDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getGoogleDriveAccountEmail(): string | null {
  return cachedDriveAccountEmail;
}

export function clearGoogleDriveToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveAccountEmail = null;
}

export async function signOutGmail(): Promise<void> {
  cachedDriveAccessToken = null;
  cachedDriveAccountEmail = null;
  const hadSession = hasFirebaseAuthHint();
  setFirebaseAuthHint(false);
  if (!loadedBundle && !hadSession) {
    return;
  }
  const { auth, authMod } = await loadFirebaseAuth();
  await authMod.signOut(auth);
}
