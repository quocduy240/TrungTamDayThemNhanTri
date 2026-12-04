import type { Student, StudentAvatarMode } from '../types';
import {
  compressAndCropSquareAvatar,
  isSafeTeacherAvatarUrl,
  type CompressedAvatarResult,
} from './teacherAvatarLibrary';

export { compressAndCropSquareAvatar };
export type { CompressedAvatarResult };

export interface StudentAvatarPreset {
  id: string;
  label: string;
  category: 'BOY' | 'GIRL' | 'EMBLEM';
  toneLabel: string;
  dataUrl: string;
}

function encodeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;
}

function buildStudentPortraitSvg(opts: {
  bgFrom: string;
  bgTo: string;
  accent: string;
  uniform: string;
  collar: string;
  skin: string;
  hair: string;
  variant: 'boy' | 'boy-glasses' | 'girl-bob' | 'girl-ponytail';
}): string {
  const { bgFrom, bgTo, accent, uniform, collar, skin, hair, variant } = opts;
  const isGirl = variant === 'girl-bob' || variant === 'girl-ponytail';
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="sbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgFrom}"/>
      <stop offset="100%" stop-color="${bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#sbg)"/>
  <circle cx="332" cy="72" r="76" fill="${accent}" opacity="0.10"/>
  <circle cx="62" cy="336" r="64" fill="${accent}" opacity="0.08"/>
  <rect x="22" y="22" width="356" height="356" rx="20" fill="none" stroke="${accent}" stroke-opacity="0.16" stroke-width="2"/>
  ${
    variant === 'girl-bob'
      ? `<path d="M126 172 C126 108 160 84 200 84 C240 84 274 108 274 172 L276 238 C252 248 148 248 124 238 Z" fill="${hair}"/>`
      : variant === 'girl-ponytail'
        ? `<circle cx="268" cy="144" r="30" fill="${hair}"/><path d="M132 168 C132 110 162 88 200 88 C238 88 268 110 268 168 L262 222 C240 232 160 232 138 222 Z" fill="${hair}"/>`
        : ''
  }
  <!-- Student Uniform Shirt -->
  <path d="M78 400 C86 318 134 282 200 282 C266 282 314 318 322 400 Z" fill="${uniform}"/>
  <!-- Collar & Scarf/Accent -->
  <path d="M156 284 L200 338 L244 284 Z" fill="${collar}"/>
  <polygon points="184,306 216,306 200,352" fill="${accent}" opacity="0.88"/>
  <!-- Neck -->
  <rect x="180" y="242" width="40" height="44" rx="16" fill="${skin}"/>
  <!-- Head -->
  <ellipse cx="200" cy="184" rx="58" ry="64" fill="${skin}"/>
  <!-- Hair Front -->
  ${
    isGirl
      ? `<path d="M140 176 C142 122 166 100 200 100 C234 100 258 122 260 176 C242 146 224 138 200 138 C176 138 158 146 140 176 Z" fill="${hair}"/>`
      : `<path d="M140 168 C142 114 166 96 200 96 C234 96 258 114 260 168 C248 140 226 132 194 134 C168 136 150 148 140 168 Z" fill="${hair}"/>`
  }
  ${
    variant === 'boy-glasses'
      ? `<g stroke="#1E3A8A" stroke-width="3.2" fill="none" opacity="0.85">
           <rect x="160" y="172" width="32" height="20" rx="6"/>
           <rect x="208" y="172" width="32" height="20" rx="6"/>
           <line x1="192" y1="181" x2="208" y2="181"/>
         </g>`
      : ''
  }
  <!-- Friendly Smile -->
  <path d="M185 214 Q200 225 215 214" fill="none" stroke="#9A6B54" stroke-width="3.2" stroke-linecap="round" opacity="0.78"/>
</svg>`;
}

function buildStudentEmblemSvg(opts: {
  bgFrom: string;
  bgTo: string;
  accent: string;
  fg: string;
  motif: 'star' | 'compass';
}): string {
  const { bgFrom, bgTo, accent, fg, motif } = opts;
  const shape =
    motif === 'star'
      ? `<g fill="none" stroke="${fg}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round">
           <polygon points="200,118 225,172 284,180 241,220 252,278 200,249 148,278 159,220 116,180 175,172" fill="${accent}" fill-opacity="0.16"/>
         </g>`
      : `<g fill="none" stroke="${fg}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round">
           <circle cx="200" cy="200" r="76" fill="${accent}" fill-opacity="0.12"/>
           <polygon points="200,142 222,200 200,258 178,200" fill="${accent}" fill-opacity="0.32"/>
           <circle cx="200" cy="200" r="10" fill="${fg}" stroke="none"/>
         </g>`;
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <defs>
    <linearGradient id="sebg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgFrom}"/>
      <stop offset="100%" stop-color="${bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="400" fill="url(#sebg)"/>
  <rect x="24" y="24" width="352" height="352" rx="20" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="2.5"/>
  ${shape}
</svg>`;
}

export const STUDENT_AVATAR_PRESETS: StudentAvatarPreset[] = [
  {
    id: 'student-boy-navy',
    label: 'Nam sinh · Đồng phục Navy',
    category: 'BOY',
    toneLabel: 'THCS / THPT',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#EFF6FF',
        bgTo: '#DBEAFE',
        accent: '#1E3A8A',
        uniform: '#FFFFFF',
        collar: '#E2E8F0',
        skin: '#F3C8A8',
        hair: '#1E293B',
        variant: 'boy',
      }),
    ),
  },
  {
    id: 'student-boy-glasses',
    label: 'Nam sinh · Kính tri thức',
    category: 'BOY',
    toneLabel: 'Học tập',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#F0FDF4',
        bgTo: '#CCFBF1',
        accent: '#0F766E',
        uniform: '#FFFFFF',
        collar: '#D1FAE5',
        skin: '#F2C5A4',
        hair: '#0F172A',
        variant: 'boy-glasses',
      }),
    ),
  },
  {
    id: 'student-girl-teal',
    label: 'Nữ sinh · Xanh Ngọc',
    category: 'GIRL',
    toneLabel: 'Thanh lịch',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#ECFDF5',
        bgTo: '#D1FAE5',
        accent: '#0F766E',
        uniform: '#FFFFFF',
        collar: '#A7F3D0',
        skin: '#F5CBB0',
        hair: '#1E293B',
        variant: 'girl-bob',
      }),
    ),
  },
  {
    id: 'student-girl-navy',
    label: 'Nữ sinh · Tóc buộc năng động',
    category: 'GIRL',
    toneLabel: 'Năng động',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#EFF6FF',
        bgTo: '#E0E7FF',
        accent: '#1D4ED8',
        uniform: '#FFFFFF',
        collar: '#DBEAFE',
        skin: '#F6CEB4',
        hair: '#27272A',
        variant: 'girl-ponytail',
      }),
    ),
  },
  {
    id: 'student-boy-amber',
    label: 'Nam sinh · Tiểu học ấm áp',
    category: 'BOY',
    toneLabel: 'Tiểu học',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#FFFBEB',
        bgTo: '#FEF3C7',
        accent: '#B45309',
        uniform: '#FFFFFF',
        collar: '#FDE68A',
        skin: '#F3C7A6',
        hair: '#292524',
        variant: 'boy',
      }),
    ),
  },
  {
    id: 'student-girl-rose',
    label: 'Nữ sinh · Tiểu học tươi sáng',
    category: 'GIRL',
    toneLabel: 'Tiểu học',
    dataUrl: encodeSvgDataUrl(
      buildStudentPortraitSvg({
        bgFrom: '#FFF1F2',
        bgTo: '#FFE4E6',
        accent: '#BE123C',
        uniform: '#FFFFFF',
        collar: '#FECDD3',
        skin: '#F6CEB2',
        hair: '#1F2937',
        variant: 'girl-ponytail',
      }),
    ),
  },
  {
    id: 'student-emblem-star',
    label: 'Huy hiệu Ngôi sao Học tập',
    category: 'EMBLEM',
    toneLabel: 'Biểu tượng',
    dataUrl: encodeSvgDataUrl(
      buildStudentEmblemSvg({
        bgFrom: '#EFF6FF',
        bgTo: '#DBEAFE',
        accent: '#1E3A8A',
        fg: '#1E3A8A',
        motif: 'star',
      }),
    ),
  },
  {
    id: 'student-emblem-compass',
    label: 'Huy hiệu La bàn Tri thức',
    category: 'EMBLEM',
    toneLabel: 'Biểu tượng',
    dataUrl: encodeSvgDataUrl(
      buildStudentEmblemSvg({
        bgFrom: '#F0FDFA',
        bgTo: '#CCFBF1',
        accent: '#0F766E',
        fg: '#115E59',
        motif: 'compass',
      }),
    ),
  },
];

const STUDENT_PRESET_MAP = new Map<string, StudentAvatarPreset>(
  STUDENT_AVATAR_PRESETS.map((p) => [p.id, p]),
);

export function getStudentAvatarPresetById(id?: string): StudentAvatarPreset | undefined {
  if (!id) return undefined;
  return STUDENT_PRESET_MAP.get(id);
}

export function pickDefaultPresetForStudent(
  student: Pick<Student, 'id' | 'fullName' | 'grade'>,
): StudentAvatarPreset {
  const name = (student.fullName || '').toLowerCase();
  const isLikelyGirl = /(thị|ngọc|anh|vy|nhi|linh|thảo|hương|trang|my|chi|hà|ngân|phương|yến|mai|như|thư|tâm|trâm|hân|uyên)/i.test(
    name,
  );
  if ((student.grade || 6) <= 5) {
    return isLikelyGirl
      ? STUDENT_PRESET_MAP.get('student-girl-rose')!
      : STUDENT_PRESET_MAP.get('student-boy-amber')!;
  }
  const hash = (student.id || student.fullName || 's')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  if (isLikelyGirl) {
    return hash % 2 === 0
      ? STUDENT_PRESET_MAP.get('student-girl-teal')!
      : STUDENT_PRESET_MAP.get('student-girl-navy')!;
  }
  return hash % 2 === 0
    ? STUDENT_PRESET_MAP.get('student-boy-navy')!
    : STUDENT_PRESET_MAP.get('student-boy-glasses')!;
}

export function isSafeStudentAvatarUrl(raw: unknown): raw is string {
  return isSafeTeacherAvatarUrl(raw);
}

export interface StudentAvatarPatch {
  hasChanges: boolean;
  avatarMode?: StudentAvatarMode;
  avatarUrl?: string;
  avatarPresetId?: string;
}

export function sanitizeStudentAvatarPatch(raw: Record<string, unknown>): StudentAvatarPatch {
  const hasMode = raw.avatarMode !== undefined;
  const hasUrl = raw.avatarUrl !== undefined;
  const hasPreset = raw.avatarPresetId !== undefined;
  if (!hasMode && !hasUrl && !hasPreset) return { hasChanges: false };

  const out: StudentAvatarPatch = { hasChanges: true };

  if (hasUrl) {
    const val = String(raw.avatarUrl || '').trim();
    if (!val) out.avatarUrl = undefined;
    else if (isSafeStudentAvatarUrl(val)) out.avatarUrl = val;
  }

  if (hasPreset) {
    const pid = String(raw.avatarPresetId || '').trim();
    out.avatarPresetId = STUDENT_PRESET_MAP.has(pid) ? pid : undefined;
  }

  if (hasMode) {
    const modeStr = String(raw.avatarMode || '').trim().toUpperCase();
    if (modeStr === 'CUSTOM' || modeStr === 'PRESET' || modeStr === 'HIDDEN') {
      out.avatarMode = modeStr;
    }
  }

  return out;
}

export function applyStudentAvatarPatch(student: Student, raw: Record<string, unknown>): boolean {
  const patch = sanitizeStudentAvatarPatch(raw);
  if (!patch.hasChanges) return false;

  if (raw.avatarUrl !== undefined) {
    student.avatarUrl = patch.avatarUrl;
  }
  if (raw.avatarPresetId !== undefined) {
    student.avatarPresetId = patch.avatarPresetId;
  }
  if (patch.avatarMode) {
    student.avatarMode = patch.avatarMode;
  }

  if (student.avatarMode === 'CUSTOM' && !isSafeStudentAvatarUrl(student.avatarUrl)) {
    student.avatarMode = 'PRESET';
  }
  if (student.avatarMode === 'PRESET' && !getStudentAvatarPresetById(student.avatarPresetId)) {
    student.avatarPresetId = pickDefaultPresetForStudent(student).id;
  }
  return true;
}

export interface ResolvedStudentAvatar {
  visible: boolean;
  mode: StudentAvatarMode;
  src: string | null;
  presetId?: string;
  presetLabel?: string;
  isCustom: boolean;
}

export function resolveStudentAvatarDisplay(
  student: Pick<Student, 'id' | 'fullName' | 'grade' | 'avatarMode' | 'avatarUrl' | 'avatarPresetId'>,
): ResolvedStudentAvatar {
  if (student.avatarMode === 'HIDDEN') {
    return {
      visible: false,
      mode: 'HIDDEN',
      src: null,
      isCustom: false,
    };
  }

  if (student.avatarMode === 'CUSTOM' && isSafeStudentAvatarUrl(student.avatarUrl)) {
    return {
      visible: true,
      mode: 'CUSTOM',
      src: student.avatarUrl,
      isCustom: true,
    };
  }

  if (student.avatarMode === 'PRESET') {
    const preset =
      getStudentAvatarPresetById(student.avatarPresetId) || pickDefaultPresetForStudent(student);
    return {
      visible: true,
      mode: 'PRESET',
      src: preset.dataUrl,
      presetId: preset.id,
      presetLabel: preset.label,
      isCustom: false,
    };
  }

  if (isSafeStudentAvatarUrl(student.avatarUrl)) {
    return {
      visible: true,
      mode: 'CUSTOM',
      src: student.avatarUrl,
      isCustom: true,
    };
  }

  const fallback =
    getStudentAvatarPresetById(student.avatarPresetId) || pickDefaultPresetForStudent(student);
  return {
    visible: true,
    mode: 'PRESET',
    src: fallback.dataUrl,
    presetId: fallback.id,
    presetLabel: fallback.label,
    isCustom: false,
  };
}

export function describeStudentAvatarState(
  student: Pick<Student, 'avatarMode' | 'avatarUrl' | 'avatarPresetId'>,
): string {
  if (student.avatarMode === 'HIDDEN') return 'Không hiển thị ảnh';
  if (student.avatarMode === 'CUSTOM' && student.avatarUrl) return 'Ảnh đại diện tải lên (1:1)';
  if (student.avatarMode === 'PRESET') {
    const preset = getStudentAvatarPresetById(student.avatarPresetId);
    return preset ? `Ảnh mẫu: ${preset.label}` : 'Ảnh mẫu học sinh';
  }
  if (student.avatarUrl) return 'Ảnh đại diện tải lên (1:1)';
  return 'Ảnh mẫu mặc định';
}
