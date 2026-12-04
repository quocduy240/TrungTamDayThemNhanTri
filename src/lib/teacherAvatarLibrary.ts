import type { Teacher, TeacherAvatarMode } from '../types';

export interface TeacherAvatarPreset {
  id: string;
  label: string;
  category: 'MALE' | 'FEMALE' | 'EMBLEM';
  toneLabel: string;
  dataUrl: string;
}

function encodeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

function buildPortraitPresetSvg(opts: {
  bgFrom: string;
  bgTo: string;
  accent: string;
  suit: string;
  shirt: string;
  skin: string;
  hair: string;
  variant: 'male' | 'female' | 'male-glasses' | 'female-bun';
}): string {
  const { bgFrom, bgTo, accent, suit, shirt, skin, hair, variant } = opts;
  const isFemale = variant === 'female' || variant === 'female-bun';
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgFrom}"/>
      <stop offset="100%" stop-color="${bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#bg)"/>
  <circle cx="330" cy="70" r="88" fill="${accent}" opacity="0.10"/>
  <circle cx="58" cy="340" r="72" fill="${accent}" opacity="0.08"/>
  <rect x="24" y="24" width="352" height="352" rx="18" fill="none" stroke="${accent}" stroke-opacity="0.16" stroke-width="2"/>
  ${
    variant === 'female'
      ? `<path d="M126 168 C126 106 160 82 200 82 C240 82 274 106 274 168 L278 242 C254 254 146 254 122 242 Z" fill="${hair}"/>`
      : variant === 'female-bun'
        ? `<circle cx="200" cy="84" r="28" fill="${hair}"/><path d="M132 162 C132 108 162 88 200 88 C238 88 268 108 268 162 L264 218 C242 228 158 228 136 218 Z" fill="${hair}"/>`
        : ''
  }
  <!-- Shoulders & Suit -->
  <path d="M74 400 C80 314 130 278 200 278 C270 278 320 314 326 400 Z" fill="${suit}"/>
  <!-- Shirt / Collar -->
  <path d="M164 278 L200 342 L236 278 Z" fill="${shirt}"/>
  ${
    isFemale
      ? `<path d="M164 278 Q200 312 236 278" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>`
      : `<polygon points="193,306 207,306 211,362 200,376 189,362" fill="${accent}"/><polygon points="192,292 208,292 204,310 196,310" fill="${accent}"/>`
  }
  <!-- Neck -->
  <rect x="178" y="238" width="44" height="48" rx="18" fill="${skin}"/>
  <!-- Head -->
  <ellipse cx="200" cy="182" rx="60" ry="68" fill="${skin}"/>
  <!-- Hair front -->
  ${
    isFemale
      ? `<path d="M138 176 C140 120 166 98 200 98 C234 98 260 120 262 176 C244 146 226 136 200 136 C174 136 156 146 138 176 Z" fill="${hair}"/>`
      : `<path d="M138 168 C138 112 166 94 200 94 C236 94 262 114 262 168 C252 140 232 130 196 132 C168 134 150 146 138 168 Z" fill="${hair}"/>`
  }
  ${
    variant === 'male-glasses'
      ? `<g stroke="${suit}" stroke-width="3.5" fill="none" opacity="0.82">
           <rect x="158" y="168" width="34" height="22" rx="7"/>
           <rect x="208" y="168" width="34" height="22" rx="7"/>
           <line x1="192" y1="178" x2="208" y2="178"/>
         </g>`
      : ''
  }
  <!-- Subtle warm smile -->
  <path d="M184 214 Q200 225 216 214" fill="none" stroke="#9A6B54" stroke-width="3.2" stroke-linecap="round" opacity="0.72"/>
</svg>`;
}

function buildEmblemPresetSvg(opts: {
  bgFrom: string;
  bgTo: string;
  accent: string;
  fg: string;
  icon: 'book' | 'cap';
}): string {
  const { bgFrom, bgTo, accent, fg, icon } = opts;
  const motif =
    icon === 'book'
      ? `<g fill="none" stroke="${fg}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
           <path d="M118 144 C150 134 178 140 200 156 C222 140 250 134 282 144 L282 260 C250 250 222 256 200 272 C178 256 150 250 118 260 Z"/>
           <line x1="200" y1="156" x2="200" y2="272"/>
           <line x1="142" y1="176" x2="176" y2="184" stroke="${accent}" stroke-width="6"/>
           <line x1="142" y1="204" x2="176" y2="212" stroke="${accent}" stroke-width="6"/>
           <line x1="224" y1="184" x2="258" y2="176" stroke="${accent}" stroke-width="6"/>
           <line x1="224" y1="212" x2="258" y2="204" stroke="${accent}" stroke-width="6"/>
         </g>`
      : `<g fill="none" stroke="${fg}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
           <polygon points="200,122 296,168 200,214 104,168" fill="${accent}" fill-opacity="0.16"/>
           <path d="M142 188 L142 240 C142 256 168 270 200 270 C232 270 258 256 258 240 L258 188"/>
           <line x1="286" y1="174" x2="286" y2="236" stroke="${accent}"/>
           <circle cx="286" cy="244" r="8" fill="${accent}" stroke="none"/>
         </g>`;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="ebg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgFrom}"/>
      <stop offset="100%" stop-color="${bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#ebg)"/>
  <rect x="26" y="26" width="348" height="348" rx="20" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="2.5"/>
  <circle cx="200" cy="196" r="118" fill="${accent}" opacity="0.08"/>
  ${motif}
</svg>`;
}

export const TEACHER_AVATAR_PRESETS: TeacherAvatarPreset[] = [
  {
    id: 'preset-male-navy',
    label: 'Thầy giáo · Xanh Navy',
    category: 'MALE',
    toneLabel: 'Cổ điển',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#EFF6FF',
        bgTo: '#DBEAFE',
        accent: '#1E3A8A',
        suit: '#1E3A8A',
        shirt: '#FFFFFF',
        skin: '#F3D2BD',
        hair: '#1E293B',
        variant: 'male',
      }),
    ),
  },
  {
    id: 'preset-female-royal',
    label: 'Cô giáo · Xanh Hoàng gia',
    category: 'FEMALE',
    toneLabel: 'Thanh lịch',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#F0F4FF',
        bgTo: '#E0E7FF',
        accent: '#3730A3',
        suit: '#1E3A8A',
        shirt: '#FFFFFF',
        skin: '#F5D6C3',
        hair: '#27272A',
        variant: 'female',
      }),
    ),
  },
  {
    id: 'preset-male-scholar',
    label: 'Thầy giáo · Học thuật',
    category: 'MALE',
    toneLabel: 'Kính tri thức',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#F8FAFC',
        bgTo: '#E2E8F0',
        accent: '#0F766E',
        suit: '#334155',
        shirt: '#FFFFFF',
        skin: '#F2CFB9',
        hair: '#1E293B',
        variant: 'male-glasses',
      }),
    ),
  },
  {
    id: 'preset-female-amber',
    label: 'Cô giáo · Vàng Hổ phách',
    category: 'FEMALE',
    toneLabel: 'Ấm áp',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#FFFBEB',
        bgTo: '#FEF3C7',
        accent: '#B45309',
        suit: '#92400E',
        shirt: '#FFFBEB',
        skin: '#F5D6C3',
        hair: '#292524',
        variant: 'female-bun',
      }),
    ),
  },
  {
    id: 'preset-male-emerald',
    label: 'Thầy giáo · Xanh Lục bảo',
    category: 'MALE',
    toneLabel: 'Tự nhiên',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#ECFDF5',
        bgTo: '#D1FAE5',
        accent: '#047857',
        suit: '#065F46',
        shirt: '#FFFFFF',
        skin: '#F3D2BD',
        hair: '#1F2937',
        variant: 'male',
      }),
    ),
  },
  {
    id: 'preset-female-rose',
    label: 'Cô giáo · Đỏ Mận',
    category: 'FEMALE',
    toneLabel: 'Văn học',
    dataUrl: encodeSvgDataUrl(
      buildPortraitPresetSvg({
        bgFrom: '#FFF1F2',
        bgTo: '#FFE4E6',
        accent: '#9F1239',
        suit: '#881337',
        shirt: '#FFFFFF',
        skin: '#F6D8C6',
        hair: '#27272A',
        variant: 'female',
      }),
    ),
  },
  {
    id: 'preset-emblem-book',
    label: 'Biểu trưng Sách Tri thức',
    category: 'EMBLEM',
    toneLabel: 'Học thuật',
    dataUrl: encodeSvgDataUrl(
      buildEmblemPresetSvg({
        bgFrom: '#F8FAFC',
        bgTo: '#E0E7FF',
        accent: '#D97706',
        fg: '#1E3A8A',
        icon: 'book',
      }),
    ),
  },
  {
    id: 'preset-emblem-cap',
    label: 'Biểu trưng Cử nhân Sư phạm',
    category: 'EMBLEM',
    toneLabel: 'Sư phạm',
    dataUrl: encodeSvgDataUrl(
      buildEmblemPresetSvg({
        bgFrom: '#F0FDF4',
        bgTo: '#DBEAFE',
        accent: '#1D4ED8',
        fg: '#0F172A',
        icon: 'cap',
      }),
    ),
  },
];

const PRESET_MAP = new Map<string, TeacherAvatarPreset>(
  TEACHER_AVATAR_PRESETS.map((p) => [p.id, p]),
);

export function getTeacherAvatarPresetById(id?: string): TeacherAvatarPreset | undefined {
  if (!id) return undefined;
  return PRESET_MAP.get(id);
}

/**
 * Deterministic, tasteful default preset based on teacher honorific ("Cô" vs "Thầy") and ID.
 */
export function pickDefaultPresetForTeacher(
  teacher: Pick<Teacher, 'id' | 'name' | 'shortName'>,
): TeacherAvatarPreset {
  const probe = `${teacher.shortName || ''} ${teacher.name || ''}`.trim().toLowerCase();
  const isFemale =
    /^cô\b/.test(probe) ||
    /\bthị\b/.test(probe) ||
    /\b(lan|hương|hoa|trang|linh|thảo|nga|mai|yến|hạnh|dung|ngọc|phương|nhung|vân|chi|thu|huyền|oanh|hằng)\b/.test(
      probe,
    );
  const isMale = /^thầy\b/.test(probe) || /\bvăn\b/.test(probe);

  const pool = isFemale
    ? TEACHER_AVATAR_PRESETS.filter((p) => p.category === 'FEMALE')
    : isMale
      ? TEACHER_AVATAR_PRESETS.filter((p) => p.category === 'MALE')
      : TEACHER_AVATAR_PRESETS;

  const seed = `${teacher.id || ''}:${teacher.name || ''}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length] || TEACHER_AVATAR_PRESETS[0];
}

/**
 * Strict URL allowlist for teacher avatarUrl (prevents XSS/javascript:, SVG injection, and SSRF private IPs).
 */
export function isSafeTeacherAvatarUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (/[\s<>"'`]/.test(trimmed)) return false;

  // Relative verified endpoints (server/R2 media store or built-in public assets)
  if (/^\/api\/v1\/media\/\d{4}\/\d{2}\/[a-zA-Z0-9_-]{8,64}\.(?:jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return true;
  }
  if (/^\/assets\/[a-zA-Z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return true;
  }

  // Safe HTTPS external image URL (blocking localhost / private network literals)
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        /^169\.254\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export interface TeacherAvatarPatch {
  hasChanges: boolean;
  avatarMode?: TeacherAvatarMode;
  avatarUrl?: string;
  avatarPresetId?: string;
}

/**
 * Validates and normalizes incoming avatar fields from Admin or Teacher PATCH/POST payloads.
 */
export function sanitizeTeacherAvatarPatch(raw: Record<string, unknown>): TeacherAvatarPatch {
  const hasMode = raw.avatarMode !== undefined;
  const hasUrl = raw.avatarUrl !== undefined;
  const hasPreset = raw.avatarPresetId !== undefined;
  if (!hasMode && !hasUrl && !hasPreset) {
    return { hasChanges: false };
  }

  const out: TeacherAvatarPatch = { hasChanges: true };

  if (hasUrl) {
    const val = String(raw.avatarUrl || '').trim();
    if (!val) {
      out.avatarUrl = undefined;
    } else if (isSafeTeacherAvatarUrl(val)) {
      out.avatarUrl = val;
    }
  }

  if (hasPreset) {
    const pid = String(raw.avatarPresetId || '').trim();
    out.avatarPresetId = PRESET_MAP.has(pid) ? pid : undefined;
  }

  if (hasMode) {
    const modeStr = String(raw.avatarMode || '').trim().toUpperCase();
    if (modeStr === 'CUSTOM' || modeStr === 'PRESET' || modeStr === 'HIDDEN') {
      out.avatarMode = modeStr;
    }
  }

  return out;
}

/**
 * Applies sanitized avatar patch onto a Teacher record while preserving coherent fallback state.
 */
export function applyTeacherAvatarPatch(teacher: Teacher, raw: Record<string, unknown>): boolean {
  const patch = sanitizeTeacherAvatarPatch(raw);
  if (!patch.hasChanges) return false;

  if (raw.avatarUrl !== undefined) {
    teacher.avatarUrl = patch.avatarUrl;
  }
  if (raw.avatarPresetId !== undefined) {
    teacher.avatarPresetId = patch.avatarPresetId;
  }
  if (patch.avatarMode) {
    teacher.avatarMode = patch.avatarMode;
  }

  // Guarantee valid mode integrity
  if (teacher.avatarMode === 'CUSTOM' && !isSafeTeacherAvatarUrl(teacher.avatarUrl)) {
    teacher.avatarMode = teacher.avatarPresetId ? 'PRESET' : 'PRESET';
  }
  if (teacher.avatarMode === 'PRESET' && !getTeacherAvatarPresetById(teacher.avatarPresetId)) {
    teacher.avatarPresetId = pickDefaultPresetForTeacher(teacher).id;
  }

  return true;
}

export interface ResolvedTeacherAvatar {
  visible: boolean;
  mode: TeacherAvatarMode;
  src: string | null;
  presetId?: string;
  presetLabel?: string;
  isCustom: boolean;
}

export function resolveTeacherAvatarDisplay(
  teacher: Pick<Teacher, 'id' | 'name' | 'shortName' | 'avatarMode' | 'avatarUrl' | 'avatarPresetId'>,
): ResolvedTeacherAvatar {
  if (teacher.avatarMode === 'HIDDEN') {
    return {
      visible: false,
      mode: 'HIDDEN',
      src: null,
      isCustom: false,
    };
  }

  if (teacher.avatarMode === 'CUSTOM' && isSafeTeacherAvatarUrl(teacher.avatarUrl)) {
    return {
      visible: true,
      mode: 'CUSTOM',
      src: teacher.avatarUrl,
      isCustom: true,
    };
  }

  if (teacher.avatarMode === 'PRESET') {
    const preset = getTeacherAvatarPresetById(teacher.avatarPresetId) || pickDefaultPresetForTeacher(teacher);
    return {
      visible: true,
      mode: 'PRESET',
      src: preset.dataUrl,
      presetId: preset.id,
      presetLabel: preset.label,
      isCustom: false,
    };
  }

  // Backward-compatible default for teachers without explicit avatarMode
  if (isSafeTeacherAvatarUrl(teacher.avatarUrl)) {
    return {
      visible: true,
      mode: 'CUSTOM',
      src: teacher.avatarUrl,
      isCustom: true,
    };
  }

  const fallbackPreset = getTeacherAvatarPresetById(teacher.avatarPresetId) || pickDefaultPresetForTeacher(teacher);
  return {
    visible: true,
    mode: 'PRESET',
    src: fallbackPreset.dataUrl,
    presetId: fallbackPreset.id,
    presetLabel: fallbackPreset.label,
    isCustom: false,
  };
}

export function describeTeacherAvatarState(
  teacher: Pick<Teacher, 'avatarMode' | 'avatarUrl' | 'avatarPresetId'>,
): string {
  if (teacher.avatarMode === 'HIDDEN') return 'Không hiển thị ảnh';
  if (teacher.avatarMode === 'CUSTOM' && teacher.avatarUrl) return 'Ảnh đại diện tải lên (1:1)';
  if (teacher.avatarMode === 'PRESET') {
    const preset = getTeacherAvatarPresetById(teacher.avatarPresetId);
    return preset ? `Ảnh mẫu: ${preset.label}` : 'Ảnh mẫu thư viện';
  }
  if (teacher.avatarUrl) return 'Ảnh đại diện tải lên (1:1)';
  return 'Ảnh mẫu mặc định';
}

export interface CompressedAvatarResult {
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  fileName: string;
}

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  const b64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh từ máy tính.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ hoặc bị lỗi định dạng.'));
    img.src = src;
  });
}

/**
 * Pure client-side 1:1 square center-crop, smart portrait framing, resize (default 400x400),
 * and adaptive WebP/JPEG compression to minimize R2/bandwidth footprint.
 */
export async function compressAndCropSquareAvatar(
  source: File | string,
  options?: { size?: number; maxKB?: number; originalName?: string },
): Promise<CompressedAvatarResult> {
  if (typeof document === 'undefined') {
    throw new Error('Trình nén ảnh chỉ hoạt động trên trình duyệt.');
  }

  const targetSize = Math.max(160, Math.min(512, options?.size || 400));
  const maxBytes = Math.max(25, Math.min(250, options?.maxKB || 85)) * 1024;

  let rawDataUrl = '';
  let originalBytes = 0;
  let baseName = options?.originalName || 'teacher-avatar';

  if (typeof source === 'string') {
    if (!source.startsWith('data:image/')) {
      throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.');
    }
    rawDataUrl = source;
    originalBytes = estimateBase64Bytes(source);
  } else {
    if (!source.type.startsWith('image/')) {
      throw new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).');
    }
    if (source.size > 15 * 1024 * 1024) {
      throw new Error('Ảnh gốc quá lớn (vượt quá 15MB). Vui lòng chọn ảnh nhẹ hơn.');
    }
    baseName = source.name.replace(/\.[^.]+$/, '') || 'teacher-avatar';
    originalBytes = source.size;
    rawDataUrl = await readFileAsDataUrl(source);
  }

  const img = await loadHtmlImage(rawDataUrl);
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  if (!nw || !nh) {
    throw new Error('Không xác định được kích thước ảnh.');
  }

  // Portrait-aware 1:1 square crop (keeps teacher face framed cleanly)
  const side = Math.min(nw, nh);
  const sx = Math.round((nw - side) / 2);
  const sy = nh > nw ? Math.round((nh - side) * 0.22) : Math.round((nh - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');
  }

  // White background for transparent PNGs so JPEG/WebP stays clean
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  // Detect real WebP encode support (Safari older versions fall back to PNG when asked for webp)
  const webpProbe = canvas.toDataURL('image/webp', 0.82);
  const preferredMime: 'image/webp' | 'image/jpeg' = webpProbe.startsWith('data:image/webp')
    ? 'image/webp'
    : 'image/jpeg';

  const qualitySteps = [0.84, 0.76, 0.68, 0.6];
  let bestUrl = canvas.toDataURL(preferredMime, qualitySteps[0]);
  let bestBytes = estimateBase64Bytes(bestUrl);

  for (let i = 1; i < qualitySteps.length && bestBytes > maxBytes; i += 1) {
    const candidate = canvas.toDataURL(preferredMime, qualitySteps[i]);
    const candidateBytes = estimateBase64Bytes(candidate);
    bestUrl = candidate;
    bestBytes = candidateBytes;
  }

  const ext = preferredMime === 'image/webp' ? 'webp' : 'jpg';
  const safeBase = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'teacher-avatar';

  const savingsPercent =
    originalBytes > 0 ? Math.max(0, Math.round((1 - bestBytes / originalBytes) * 100)) : 0;

  return {
    dataUrl: bestUrl,
    mimeType: preferredMime,
    width: targetSize,
    height: targetSize,
    originalBytes,
    compressedBytes: bestBytes,
    savingsPercent,
    fileName: `${safeBase}-1x1.${ext}`,
  };
}
