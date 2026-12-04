import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  EyeOff,
  FolderOpen,
  GraduationCap,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Student, StudentAvatarMode } from '../types';
import { apiRequest, uploadMediaImage } from '../lib/api';
import {
  compressAndCropSquareAvatar,
  pickDefaultPresetForStudent,
  resolveStudentAvatarDisplay,
  STUDENT_AVATAR_PRESETS,
} from '../lib/studentAvatarLibrary';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { ResponsiveSheet } from './ResponsiveUiKit';

export interface StudentAvatarValue {
  avatarMode?: StudentAvatarMode;
  avatarUrl?: string;
  avatarPresetId?: string;
}

interface StudentAvatarThumbProps {
  student: Pick<Student, 'id' | 'fullName' | 'grade' | 'avatarMode' | 'avatarUrl' | 'avatarPresetId'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  title?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<StudentAvatarThumbProps['size']>, string> = {
  xs: 'w-8 h-8 rounded-lg text-[11px]',
  sm: 'w-10 h-10 rounded-xl text-xs',
  md: 'w-12 h-12 rounded-xl text-sm',
  lg: 'w-16 h-16 rounded-2xl text-base',
};

function getInitials(name: string): string {
  const parts = String(name || 'HS').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const StudentAvatarThumb: React.FC<StudentAvatarThumbProps> = ({
  student,
  size = 'sm',
  onClick,
  title,
  className = '',
}) => {
  const [broken, setBroken] = useState(false);
  const resolved = useMemo(
    () => resolveStudentAvatarDisplay(student),
    [student.id, student.fullName, student.grade, student.avatarMode, student.avatarUrl, student.avatarPresetId],
  );

  useEffect(() => {
    setBroken(false);
  }, [resolved.src]);

  const sizeClass = SIZE_CLASSES[size];
  const inner =
    resolved.visible && resolved.src && !broken ? (
      <img
        src={resolved.src}
        alt={`Ảnh đại diện ${student.fullName}`}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="w-full h-full object-cover"
      />
    ) : (
      <span className="font-bold text-[#1E3A8A] select-none">{getInitials(student.fullName)}</span>
    );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title || `Đổi ảnh đại diện · ${student.fullName}`}
        className={`relative aspect-square shrink-0 overflow-hidden border border-slate-200 bg-blue-50 flex items-center justify-center group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/40 ${sizeClass} ${className}`}
      >
        {inner}
        <span className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/40 transition-colors flex items-center justify-center">
          <Camera className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
        </span>
      </button>
    );
  }

  return (
    <div
      title={title || student.fullName}
      className={`aspect-square shrink-0 overflow-hidden border border-slate-200 bg-blue-50 flex items-center justify-center ${sizeClass} ${className}`}
    >
      {inner}
    </div>
  );
};

interface StudentAvatarEditorProps {
  studentHint: Pick<Student, 'id' | 'fullName' | 'grade'>;
  value: StudentAvatarValue;
  onChange: (next: StudentAvatarValue) => void;
  disabled?: boolean;
  compact?: boolean;
}

interface CompressionInfo {
  originalKB: number;
  compressedKB: number;
  savingsPercent: number;
  dimensions: string;
  format: string;
}

export const StudentAvatarEditor: React.FC<StudentAvatarEditorProps> = ({
  studentHint,
  value,
  onChange,
  disabled = false,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [driveOpen, setDriveOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [compressionInfo, setCompressionInfo] = useState<CompressionInfo | null>(null);
  const [imgBroken, setImgBroken] = useState(false);

  const resolved = useMemo(
    () =>
      resolveStudentAvatarDisplay({
        id: studentHint.id,
        fullName: studentHint.fullName,
        grade: studentHint.grade,
        avatarMode: value.avatarMode,
        avatarUrl: value.avatarUrl,
        avatarPresetId: value.avatarPresetId,
      }),
    [studentHint.id, studentHint.fullName, studentHint.grade, value.avatarMode, value.avatarUrl, value.avatarPresetId],
  );

  const activeMode: StudentAvatarMode = value.avatarMode || resolved.mode;
  const activePresetId =
    value.avatarPresetId || resolved.presetId || pickDefaultPresetForStudent(studentHint).id;

  const processAndUpload = async (source: File | string, originalName?: string) => {
    setErrorMsg(null);
    setUploading(true);
    try {
      const compressed = await compressAndCropSquareAvatar(source, {
        size: 400,
        maxKB: 85,
        originalName,
      });
      const uploaded = await uploadMediaImage(
        compressed.dataUrl,
        compressed.mimeType,
        compressed.fileName,
      );
      setImgBroken(false);
      setCompressionInfo({
        originalKB: Math.max(1, Math.round(compressed.originalBytes / 1024)),
        compressedKB: Math.max(1, Math.round(compressed.compressedBytes / 1024)),
        savingsPercent: compressed.savingsPercent,
        dimensions: `${compressed.width}×${compressed.height}px`,
        format: compressed.mimeType === 'image/webp' ? 'WebP' : 'JPEG',
      });
      onChange({
        avatarMode: 'CUSTOM',
        avatarUrl: uploaded.url,
        avatarPresetId: value.avatarPresetId,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể nén và tải ảnh đại diện học sinh lên máy chủ.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processAndUpload(file, file.name);
  };

  const handleSelectMode = (nextMode: StudentAvatarMode) => {
    if (disabled) return;
    setErrorMsg(null);
    if (nextMode === 'HIDDEN') {
      onChange({
        avatarMode: 'HIDDEN',
        avatarUrl: value.avatarUrl,
        avatarPresetId: value.avatarPresetId,
      });
      return;
    }
    if (nextMode === 'PRESET') {
      onChange({
        avatarMode: 'PRESET',
        avatarUrl: value.avatarUrl,
        avatarPresetId: activePresetId,
      });
      return;
    }
    onChange({
      avatarMode: 'CUSTOM',
      avatarUrl: value.avatarUrl,
      avatarPresetId: value.avatarPresetId,
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="shrink-0 flex flex-col items-center gap-1.5">
          <div
            className={`${
              compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28'
            } aspect-square rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center relative`}
          >
            {resolved.visible && resolved.src && !imgBroken ? (
              <img
                src={resolved.src}
                alt={`Ảnh đại diện ${studentHint.fullName || 'học sinh'}`}
                referrerPolicy="no-referrer"
                onError={() => setImgBroken(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 px-2 text-center bg-slate-100/70">
                <EyeOff className="w-5 h-5 mb-1 text-slate-400" />
                <span className="text-[10px] font-semibold leading-tight text-slate-500">
                  Không hiện ảnh
                </span>
              </div>
            )}
            {uploading && (
              <div className="absolute inset-0 bg-slate-950/55 flex flex-col items-center justify-center text-white">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-[10px] font-semibold mt-1">Đang nén 1:1</span>
              </div>
            )}
          </div>
          <span className="text-[11px] font-medium text-slate-500">Khung vuông 1:1</span>
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-900">
              Ảnh đại diện Học sinh (tỉ lệ vuông 1:1)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Chọn ảnh mẫu có sẵn, tải lên từ máy tính/điện thoại hoặc lấy từ Google Drive. Hệ thống tự động cắt vuông 400×400px nhẹ dung lượng.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSelectMode('CUSTOM')}
              className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                activeMode === 'CUSTOM'
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ảnh tải lên</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSelectMode('PRESET')}
              className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                activeMode === 'PRESET'
                  ? 'bg-[#1E3A8A] text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ảnh mẫu</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSelectMode('HIDDEN')}
              className={`min-h-[44px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                activeMode === 'HIDDEN'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Ẩn ảnh</span>
            </button>
          </div>

          {activeMode === 'CUSTOM' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Tải từ máy tính / điện thoại
                </button>
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => setDriveOpen(true)}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-blue-700" />
                  Chọn từ Google Drive
                </button>
                {value.avatarUrl && !disabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompressionInfo(null);
                      onChange({
                        avatarMode: 'PRESET',
                        avatarUrl: '',
                        avatarPresetId: activePresetId,
                      });
                    }}
                    className="min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    Gỡ ảnh
                  </button>
                )}
              </div>

              {compressionInfo && (
                <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 font-mono-num">
                  Đã tối ưu 1:1 ({compressionInfo.dimensions} · {compressionInfo.format}):{' '}
                  <strong>
                    {compressionInfo.originalKB} KB → {compressionInfo.compressedKB} KB
                  </strong>
                  {compressionInfo.savingsPercent > 0 ? ` (giảm ${compressionInfo.savingsPercent}%)` : ''}.
                </div>
              )}

              {!value.avatarUrl && !uploading && (
                <p className="text-[11px] text-amber-700">
                  Chưa có ảnh tải lên. Hãy chọn ảnh từ thiết bị/Google Drive, hoặc chuyển sang tab{' '}
                  <strong>Ảnh mẫu</strong> / <strong>Ẩn ảnh</strong>.
                </p>
              )}
            </div>
          )}

          {activeMode === 'PRESET' && (
            <div className="grid grid-cols-4 gap-2">
              {STUDENT_AVATAR_PRESETS.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={disabled}
                    title={preset.label}
                    onClick={() => {
                      setImgBroken(false);
                      onChange({
                        avatarMode: 'PRESET',
                        avatarUrl: value.avatarUrl,
                        avatarPresetId: preset.id,
                      });
                    }}
                    className={`group relative rounded-xl overflow-hidden border transition p-0.5 bg-white cursor-pointer disabled:opacity-50 ${
                      selected
                        ? 'border-[#1E3A8A] ring-2 ring-[#1E3A8A]/30'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <div className="aspect-square w-full rounded-lg overflow-hidden bg-slate-50">
                      <img
                        src={preset.dataUrl}
                        alt={preset.label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="text-[10px] font-medium text-slate-600 truncate px-1 py-1 text-center">
                      {preset.toneLabel}
                    </div>
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeMode === 'HIDDEN' && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 leading-relaxed">
              Hồ sơ học sinh sẽ hiển thị ký hiệu viết tắt họ tên gọn gàng và{' '}
              <strong className="text-slate-900">không hiển thị ảnh đại diện</strong>.
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}
        </div>
      </div>

      <GoogleDrivePickerModal
        open={driveOpen}
        mode="IMAGES"
        title={`Chọn ảnh đại diện 1:1 cho ${studentHint.fullName}`}
        onClose={() => setDriveOpen(false)}
        onSelectImage={(dataUrl, fileName) => {
          setDriveOpen(false);
          void processAndUpload(dataUrl, fileName);
        }}
      />
    </div>
  );
};

interface StudentAvatarModalProps {
  student: Student | null;
  open: boolean;
  onClose: () => void;
  onSaved: (updated: Student) => Promise<void> | void;
  allowSchoolClassEdit?: boolean;
}

export const StudentAvatarModal: React.FC<StudentAvatarModalProps> = ({
  student,
  open,
  onClose,
  onSaved,
  allowSchoolClassEdit = true,
}) => {
  const [draft, setDraft] = useState<StudentAvatarValue>({});
  const [schoolClass, setSchoolClass] = useState('');
  const [school, setSchool] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!student || !open) return;
    setDraft({
      avatarMode: student.avatarMode,
      avatarUrl: student.avatarUrl,
      avatarPresetId: student.avatarPresetId,
    });
    setSchoolClass(student.schoolClass || '');
    setSchool(student.school || '');
    setErrorMsg(null);
  }, [student?.id, student?.avatarMode, student?.avatarUrl, student?.avatarPresetId, student?.schoolClass, student?.school, open]);

  if (!student) return null;

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const normalizedMode: StudentAvatarMode =
        draft.avatarMode === 'CUSTOM' && !draft.avatarUrl
          ? 'PRESET'
          : draft.avatarMode || (draft.avatarUrl ? 'CUSTOM' : 'PRESET');
      const payload: Record<string, unknown> = {
        avatarMode: normalizedMode,
        avatarUrl: draft.avatarUrl || '',
        avatarPresetId: draft.avatarPresetId || '',
      };
      if (allowSchoolClassEdit) {
        if (schoolClass.trim()) payload.schoolClass = schoolClass.trim();
        if (school.trim()) payload.school = school.trim();
      }
      const res = await apiRequest<{ student: Student }>(
        `/api/v1/students/${encodeURIComponent(student.id)}/self-profile`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
      await onSaved(res.student);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cập nhật hồ sơ học sinh.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      maxWidthClass="sm:max-w-xl"
      kicker={`${student.code} · Lớp TT ${student.centerClass}`}
      title={`Cập nhật ảnh & thông tin học sinh · ${student.fullName}`}
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Lưu thay đổi
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <StudentAvatarEditor
          studentHint={{ id: student.id, fullName: student.fullName, grade: student.grade }}
          value={draft}
          onChange={setDraft}
        />

        {allowSchoolClassEdit && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <GraduationCap className="w-4 h-4 text-[#0F766E]" />
              <span>Thông tin Lớp tại trường (Chính khóa)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lớp tại trường
                </label>
                <input
                  type="text"
                  value={schoolClass}
                  onChange={(e) => setSchoolClass(e.target.value)}
                  placeholder="VD: 8A2, 10A1, 5B..."
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trường đang học
                </label>
                <input
                  type="text"
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder="VD: THCS Nguyễn Trãi, THPT Thoại Ngọc Hầu..."
                  className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Lớp tại trung tâm hiện tại: <strong className="text-[#1E3A8A]">{student.centerClass}</strong> (do Trung tâm phân lớp và sắp xếp thời khóa biểu).
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {errorMsg}
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
};
