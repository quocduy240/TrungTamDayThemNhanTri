import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { Teacher, TeacherAvatarMode } from '../types';
import { apiRequest, uploadMediaImage } from '../lib/api';
import {
  compressAndCropSquareAvatar,
  pickDefaultPresetForTeacher,
  resolveTeacherAvatarDisplay,
  TEACHER_AVATAR_PRESETS,
} from '../lib/teacherAvatarLibrary';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

export interface TeacherAvatarValue {
  avatarMode?: TeacherAvatarMode;
  avatarUrl?: string;
  avatarPresetId?: string;
}

interface TeacherAvatarEditorProps {
  teacherHint: Pick<Teacher, 'id' | 'name' | 'shortName'>;
  value: TeacherAvatarValue;
  onChange: (next: TeacherAvatarValue) => void;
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

export const TeacherAvatarEditor: React.FC<TeacherAvatarEditorProps> = ({
  teacherHint,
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
      resolveTeacherAvatarDisplay({
        id: teacherHint.id,
        name: teacherHint.name,
        shortName: teacherHint.shortName,
        avatarMode: value.avatarMode,
        avatarUrl: value.avatarUrl,
        avatarPresetId: value.avatarPresetId,
      }),
    [teacherHint.id, teacherHint.name, teacherHint.shortName, value.avatarMode, value.avatarUrl, value.avatarPresetId],
  );

  const activeMode: TeacherAvatarMode = value.avatarMode || resolved.mode;
  const activePresetId =
    value.avatarPresetId || resolved.presetId || pickDefaultPresetForTeacher(teacherHint).id;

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
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nén và tải ảnh đại diện lên máy chủ.');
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

  const handleSelectMode = (nextMode: TeacherAvatarMode) => {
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
    // Switching to CUSTOM tab
    onChange({
      avatarMode: value.avatarUrl ? 'CUSTOM' : 'CUSTOM',
      avatarUrl: value.avatarUrl,
      avatarPresetId: value.avatarPresetId,
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        {/* Live 1:1 Square Preview */}
        <div className="shrink-0 flex flex-col items-center gap-1.5">
          <div
            className={`${
              compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28'
            } aspect-square rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center relative`}
          >
            {resolved.visible && resolved.src && !imgBroken ? (
              <img
                src={resolved.src}
                alt={`Ảnh đại diện ${teacherHint.name || 'giáo viên'}`}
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

        {/* Mode Switcher + Active Controls */}
        <div className="flex-1 min-w-0 space-y-3">
          <div>
            <div className="text-xs font-bold text-slate-900">
              Ảnh đại diện Giáo viên ngoài trang chủ (tỉ lệ 1:1)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Tự động cắt vuông 1:1, thu gọn 400×400px và nén nhẹ dung lượng trước khi lưu.
            </p>
          </div>

          {/* 3-Mode Segmented Controls */}
          <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
            <button
              type="button"
              disabled={disabled}
              onClick={() => handleSelectMode('CUSTOM')}
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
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
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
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
              className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                activeMode === 'HIDDEN'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Không hiện ảnh</span>
            </button>
          </div>

          {/* Mode 1: Upload from Computer or Google Drive */}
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
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Tải từ máy tính
                </button>
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => setDriveOpen(true)}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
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
                    className="min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    Gỡ ảnh
                  </button>
                )}
              </div>

              {compressionInfo && (
                <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 tabular-nums">
                  Đã tối ưu 1:1 ({compressionInfo.dimensions} · {compressionInfo.format}):{' '}
                  <strong>{compressionInfo.originalKB} KB → {compressionInfo.compressedKB} KB</strong>
                  {compressionInfo.savingsPercent > 0 ? ` (giảm ${compressionInfo.savingsPercent}%)` : ''}.
                </div>
              )}

              {!value.avatarUrl && !uploading && (
                <p className="text-[11px] text-amber-700">
                  Chưa có ảnh tải lên. Hãy chọn ảnh từ máy tính/Google Drive, hoặc chuyển sang tab <strong>Ảnh mẫu</strong> / <strong>Không hiện ảnh</strong>.
                </p>
              )}
            </div>
          )}

          {/* Mode 2: Built-in Preset Library */}
          {activeMode === 'PRESET' && (
            <div className="grid grid-cols-4 gap-2">
              {TEACHER_AVATAR_PRESETS.map((preset) => {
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

          {/* Mode 3: Hidden */}
          {activeMode === 'HIDDEN' && (
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-600 leading-relaxed">
              Thẻ giáo viên ngoài trang chủ sẽ hiển thị gọn dạng chữ (họ tên, học vị, môn phụ trách) và{' '}
              <strong className="text-slate-900">không hiển thị khung ảnh đại diện</strong>.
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
        title={`Chọn ảnh đại diện 1:1 cho ${teacherHint.shortName || teacherHint.name}`}
        onClose={() => setDriveOpen(false)}
        onSelectImage={(dataUrl, fileName) => {
          setDriveOpen(false);
          void processAndUpload(dataUrl, fileName);
        }}
      />
    </div>
  );
};

interface TeacherAvatarQuickModalProps {
  teacher: Teacher | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export const TeacherAvatarQuickModal: React.FC<TeacherAvatarQuickModalProps> = ({
  teacher,
  onClose,
  onSaved,
}) => {
  const [draft, setDraft] = useState<TeacherAvatarValue>(() => ({
    avatarMode: teacher?.avatarMode,
    avatarUrl: teacher?.avatarUrl,
    avatarPresetId: teacher?.avatarPresetId,
  }));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  React.useEffect(() => {
    if (!teacher) return;
    setDraft({
      avatarMode: teacher.avatarMode,
      avatarUrl: teacher.avatarUrl,
      avatarPresetId: teacher.avatarPresetId,
    });
    setErrorMsg(null);
  }, [teacher?.id, teacher?.avatarMode, teacher?.avatarUrl, teacher?.avatarPresetId]);

  if (!teacher) return null;

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const normalizedMode: TeacherAvatarMode =
        draft.avatarMode === 'CUSTOM' && !draft.avatarUrl
          ? 'PRESET'
          : draft.avatarMode || (draft.avatarUrl ? 'CUSTOM' : 'PRESET');
      await apiRequest(`/api/v1/teachers/${teacher.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          avatarMode: normalizedMode,
          avatarUrl: draft.avatarUrl || '',
          avatarPresetId: draft.avatarPresetId || '',
        }),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu ảnh đại diện giáo viên.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-950 truncate">
                Ảnh đại diện 1:1 · {teacher.name}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {teacher.shortName} · {teacher.degree}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <TeacherAvatarEditor
            teacherHint={{ id: teacher.id, name: teacher.name, shortName: teacher.shortName }}
            value={draft}
            onChange={setDraft}
          />
          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            Lưu ảnh đại diện
          </button>
        </div>
      </div>
    </div>
  );
};
