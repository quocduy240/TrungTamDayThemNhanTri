import { loadFirebaseAuth } from '../../lib/firebase';

export const GOOGLE_DRIVE_BOARD_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
] as const;

// Strictly in-memory OAuth access token cache (NEVER localStorage or sessionStorage).
let cachedDriveAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;
let driveCleanupListenerBound = false;

export function getCachedDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getCachedDriveUserEmail(): string | null {
  return cachedDriveUserEmail;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveUserEmail = null;
}

export async function connectPersonalGoogleDrive(): Promise<{
  accessToken: string;
  email: string;
  displayName: string;
}> {
  const { auth, authMod } = await loadFirebaseAuth();
  if (!driveCleanupListenerBound) {
    driveCleanupListenerBound = true;
    authMod.onAuthStateChanged(auth, (user) => {
      if (!user) {
        cachedDriveAccessToken = null;
        cachedDriveUserEmail = null;
      }
    });
  }
  const provider = new authMod.GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_BOARD_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await authMod.signInWithPopup(auth, provider);
  const credential = authMod.GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Không lấy được mã truy cập Google Drive từ phiên đăng nhập. Vui lòng thử lại và đồng ý cấp quyền chọn tệp.',
    );
  }
  cachedDriveAccessToken = credential.accessToken;
  cachedDriveUserEmail = result.user.email || null;
  return {
    accessToken: credential.accessToken,
    email: result.user.email || '',
    displayName: result.user.displayName || result.user.email || 'Giáo viên Nhân Trí',
  };
}

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  iconUrl?: string;
}

interface GooglePickerDoc {
  id?: string;
  name?: string;
  mimeType?: string;
  url?: string;
  iconUrl?: string;
}

interface GooglePickerResponse {
  action?: string;
  docs?: GooglePickerDoc[];
}

interface GooglePickerBuilderInstance {
  addView: (view: unknown) => GooglePickerBuilderInstance;
  setOAuthToken: (token: string) => GooglePickerBuilderInstance;
  setCallback: (cb: (data: GooglePickerResponse) => void) => GooglePickerBuilderInstance;
  setOrigin: (origin: string) => GooglePickerBuilderInstance;
  setLocale: (locale: string) => GooglePickerBuilderInstance;
  setTitle: (title: string) => GooglePickerBuilderInstance;
  build: () => { setVisible: (visible: boolean) => void };
}

interface WindowWithGapi extends Window {
  gapi?: {
    load: (apiName: string, options: { callback: () => void; onerror?: () => void }) => void;
  };
  google?: {
    picker?: {
      ViewId: { DOCS: string; DOCS_IMAGES: string; PDFS: string };
      Action: { PICKED: string; CANCEL: string };
      DocsView: new (viewId?: string) => {
        setIncludeFolders: (include: boolean) => unknown;
        setSelectFolderEnabled: (enabled: boolean) => unknown;
      };
      PickerBuilder: new () => GooglePickerBuilderInstance;
    };
  };
}

let pickerLoaderPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker chỉ chạy trên trình duyệt.'));
  }
  const win = window as WindowWithGapi;
  if (win.google?.picker) return Promise.resolve();
  if (pickerLoaderPromise) return pickerLoaderPromise;

  pickerLoaderPromise = new Promise<void>((resolve, reject) => {
    const onScriptReady = () => {
      if (!win.gapi) {
        reject(new Error('Không tải được Google API Client (gapi).'));
        return;
      }
      win.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => reject(new Error('Không thể khởi tạo Google Picker.')),
      });
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://apis.google.com/js/api.js"]',
    );
    if (existing) {
      if (win.gapi) onScriptReady();
      else existing.addEventListener('load', onScriptReady, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = onScriptReady;
    script.onerror = () => reject(new Error('Không thể nạp thư viện Google Picker.'));
    document.head.appendChild(script);
  });

  return pickerLoaderPromise;
}

export async function openPersonalGoogleDrivePicker(
  accessToken: string,
  title = 'Chọn tệp từ Google Drive cá nhân (Nhân Trí)',
): Promise<PickedDriveFile | null> {
  await loadGooglePickerApi();
  const win = window as WindowWithGapi;
  const pickerNs = win.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Picker chưa sẵn sàng trên trình duyệt này.');
  }

  return new Promise<PickedDriveFile | null>((resolve) => {
    const docsView = new pickerNs.DocsView(pickerNs.ViewId.DOCS);
    docsView.setIncludeFolders(true);

    const picker = new pickerNs.PickerBuilder()
      .setTitle(title)
      .setLocale('vi')
      .setOrigin(window.location.origin)
      .setOAuthToken(accessToken)
      .addView(docsView)
      .setCallback((data: GooglePickerResponse) => {
        if (data.action === pickerNs.Action.PICKED && data.docs && data.docs.length > 0) {
          const d = data.docs[0];
          resolve({
            id: d.id || '',
            name: d.name || 'Tài liệu Google Drive',
            mimeType: d.mimeType || 'application/octet-stream',
            url: d.url || `https://drive.google.com/file/d/${d.id}/view`,
            iconUrl: d.iconUrl,
          });
        } else if (data.action === pickerNs.Action.CANCEL) {
          resolve(null);
        }
      })
      .build();
    picker.setVisible(true);
  });
}

export async function downloadPickedDriveFileAsBlob(
  fileId: string,
  mimeType: string,
  accessToken: string,
): Promise<{ blob: Blob; effectiveMimeType: string }> {
  const safeId = encodeURIComponent(fileId);
  let url = `https://www.googleapis.com/drive/v3/files/${safeId}?alt=media`;
  let effectiveMimeType = mimeType;

  if (mimeType === 'application/vnd.google-apps.document') {
    url = `https://www.googleapis.com/drive/v3/files/${safeId}/export?mimeType=text%2Fplain`;
    effectiveMimeType = 'text/plain';
  } else if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    url = `https://www.googleapis.com/drive/v3/files/${safeId}/export?mimeType=text%2Fcsv`;
    effectiveMimeType = 'text/csv';
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Không tải được nội dung tệp từ Google Drive (mã ${res.status}).`);
  }
  const blob = await res.blob();
  return { blob, effectiveMimeType };
}

export interface UploadedDriveExamFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
}

export async function uploadExamDocumentToGoogleDrive(params: {
  title: string;
  htmlContent: string;
  targetFormat: 'google_doc' | 'word_doc';
  accessToken?: string | null;
}): Promise<UploadedDriveExamFile> {
  let token = params.accessToken || cachedDriveAccessToken;
  if (!token) {
    const connected = await connectPersonalGoogleDrive();
    token = connected.accessToken;
  }

  const safeTitle = params.title.trim().slice(0, 120) || 'De_Thi_Nhan_Tri';
  const isGoogleDoc = params.targetFormat === 'google_doc';
  const fileName = isGoogleDoc
    ? safeTitle
    : safeTitle.toLowerCase().endsWith('.doc')
      ? safeTitle
      : `${safeTitle}.doc`;

  const metadata = {
    name: fileName,
    mimeType: isGoogleDoc ? 'application/vnd.google-apps.document' : 'application/msword',
  };

  const boundary = `nhantri_exam_boundary_${Date.now().toString(36)}`;
  const mediaContentType = isGoogleDoc
    ? 'text/html; charset=UTF-8'
    : 'application/msword; charset=UTF-8';
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mediaContentType}`,
    '',
    params.htmlContent,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (res.status === 401 || res.status === 403) {
    cachedDriveAccessToken = null;
    throw new Error(
      'Phiên Google Drive đã hết hạn hoặc thiếu quyền lưu tệp. Vui lòng bấm lại để kết nối Google Drive.',
    );
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Không thể đẩy tài liệu lên Google Drive (${res.status}). ${errText.slice(0, 140)}`,
    );
  }

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
  };
  return {
    id: data.id || '',
    name: data.name || fileName,
    mimeType: data.mimeType || metadata.mimeType,
    webViewLink:
      data.webViewLink ||
      (isGoogleDoc
        ? `https://docs.google.com/document/d/${data.id}/edit`
        : `https://drive.google.com/file/d/${data.id}/view`),
  };
}
