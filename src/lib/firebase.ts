import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Cloudflare-First Authentication Module:
 * - Retains Firebase Authentication strictly for Google Sign-In (Gmail) and
 *   least-privilege client-side Google Drive read-only OAuth.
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

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Drive-scoped GoogleAuthProvider reusing existing Firebase app & auth instance
const googleDriveProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => googleDriveProvider.addScope(scope));
googleDriveProvider.setCustomParameters({ prompt: 'select_account' });

// Keep Google Drive OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveAccountEmail: string | null = null;

onAuthStateChanged(auth, (fbUser) => {
  if (!fbUser) {
    cachedDriveAccessToken = null;
    cachedDriveAccountEmail = null;
  }
});

export async function signInWithGmailPopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function connectGoogleDriveWithPopup(): Promise<{
  accessToken: string;
  email: string;
}> {
  const result = await signInWithPopup(auth, googleDriveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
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

export async function signOutGmail() {
  cachedDriveAccessToken = null;
  cachedDriveAccountEmail = null;
  return signOut(auth);
}
