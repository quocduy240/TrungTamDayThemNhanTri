import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CanonicalCourseKey, CourseCategory, CoursePackage, EducationLevel } from '../types';
import {
  createCoursePackage,
  deleteCoursePackage,
  formatVnd,
  restoreDefaultCoursePackages,
  updateCoursePackage,
  uploadMediaImage,
} from '../lib/api';
import { sanitizeSafeUrl } from '../lib/contentStudioEngine';

interface CoursePackagesCrudManagerProps {
  courses: CoursePackage[];
  onSaved: () => Promise<void>;
  onNotice?: (msg: string) => void;
  compactHeader?: boolean;
}

interface CourseEditorForm {
  id?: string;
  courseKey: CanonicalCourseKey | '';
  category: CourseCategory;
  level: EducationLevel;
  title: string;
  titleEn: string;
  grades: string;
  billingModel: CoursePackage['billingModel'];
  monthlyPrice: number;
  unitLabel: string;
  maxGroupSize: number;
  annualDiscountPercent: number;
  boardingAddonPrice: number;
  shuttleAddonPrice: number;
  subjects: string[];
  highlights: string[];
  highlightsEn: string[];
  imageUrl: string;
  badgeNote: string;
  teacherSummary: string;
  ctaLabel: string;
  sortOrder: number;
  isActive: boolean;
}

const CANONICAL_KEY_OPTIONS: Array<{ value: CanonicalCourseKey | ''; label: string }> = [
  { value: '', label: 'Tự do (gói mở rộng — dùng biến {{courses.<id>.price}})' },
  { value: 'primary_skills', label: 'primary_skills — Tiểu học Kỹ năng sống (TT29)' },
  { value: 'thcs_full', label: 'thcs_full — THCS Trọn gói (Lớp 6–9)' },
  { value: 'thpt_subject', label: 'thpt_subject — THPT Theo môn (Lớp 10–12)' },
  { value: 'software_coding', label: 'software_coding — Lập trình Phần mềm (STEM)' },
  { value: 'arduino_robotics', label: 'arduino_robotics — Arduino & Robotics (STEM)' },
  { value: 'video_creator', label: 'video_creator — Sáng tạo Video Số (STEM)' },
  { value: 'advanced_it', label: 'advanced_it — Tin học Nâng cao (STEM)' },
];

const BUILTIN_IMAGE_PRESETS: Array<{ url: string; label: string }> = [
  { url: '/assets/activities/primary_tutoring.jpg', label: 'Tiểu học kèm sát' },
  { url: '/assets/aistudio/IMG_9559_62d21d91.webp', label: 'Lớp học THCS Nhân Trí' },
  { url: '/assets/aistudio/IMG_9567_b3861143.webp', label: 'Luyện thi THPT & ĐGNL' },
  { url: '/assets/stem/software_coding.jpg', label: 'STEM Lập trình Phần mềm' },
  { url: '/assets/stem/arduino_robotics.jpg', label: 'STEM Arduino & Robotics' },
  { url: '/assets/stem/video_creator.jpg', label: 'STEM Sản xuất Video' },
  { url: '/assets/stem/advanced_it_library.jpg', label: 'STEM Tin học Nâng cao' },
  { url: '/assets/activities/classroom_review.jpg', label: 'Trả bài & Soạn bài' },
  { url: '/assets/activities/math_geometry.jpg', label: 'Toán Hình học' },
  { url: '/assets/activities/english_speaking.jpg', label: 'Tiếng Anh giao tiếp' },
  { url: '/assets/activities/science_workshop.jpg', label: 'Khoa học Thực nghiệm' },
  { url: '/assets/activities/exam_prep.jpg', label: 'Phòng luyện đề thi' },
];

function createEmptyCourseForm(nextSortOrder: number): CourseEditorForm {
  return {
    courseKey: '',
    category: 'STEM_DOC_BAN',
    level: 'CAP_2',
    title: '',
    titleEn: '',
    grades: 'Lớp 4 – Lớp 12',
    billingModel: 'TUTORING',
    monthlyPrice: 800000,
    unitLabel: '/ tháng',
    maxGroupSize: 7,
    annualDiscountPercent: 10,
    boardingAddonPrice: 0,
    shuttleAddonPrice: 0,
    subjects: ['Nội dung thực hành nền tảng theo dự án'],
    highlights: [
      'Nhóm nhỏ tối đa 6–7 học sinh, giáo viên kèm sát từng cá nhân',
      'Báo cáo tiến độ định kỳ qua Cổng Phụ huynh Nhân Trí',
    ],
    highlightsEn: [],
    imageUrl: '/assets/stem/software_coding.jpg',
    badgeNote: '',
    teacherSummary: '',
    ctaLabel: 'Đăng ký học thử & Tính học phí',
    sortOrder: nextSortOrder,
    isActive: true,
  };
}

function courseToEditorForm(c: CoursePackage, fallbackOrder: number): CourseEditorForm {
  return {
    id: c.id,
    courseKey: c.courseKey || '',
    category: c.category === 'STEM_DOC_BAN' ? 'STEM_DOC_BAN' : 'VAN_HOA',
    level: c.level || 'CAP_2',
    title: c.title || '',
    titleEn: c.titleEn || '',
    grades: c.grades || '',
    billingModel: c.billingModel || 'TUTORING',
    monthlyPrice: Number(c.monthlyPrice) || 0,
    unitLabel: c.unitLabel || (c.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng'),
    maxGroupSize: Number(c.maxGroupSize) || 7,
    annualDiscountPercent: Number(c.annualDiscountPercent ?? 10),
    boardingAddonPrice: Number(c.boardingAddonPrice || 0),
    shuttleAddonPrice: Number(c.shuttleAddonPrice || 0),
    subjects: Array.isArray(c.subjects) && c.subjects.length > 0 ? [...c.subjects] : [''],
    highlights: Array.isArray(c.highlights) && c.highlights.length > 0 ? [...c.highlights] : [''],
    highlightsEn: Array.isArray(c.highlightsEn) ? [...c.highlightsEn] : [],
    imageUrl: c.imageUrl || '/assets/activities/classroom_review.jpg',
    badgeNote: c.badgeNote || '',
    teacherSummary: c.teacherSummary || '',
    ctaLabel: c.ctaLabel || '',
    sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : fallbackOrder,
    isActive: c.isActive !== false,
  };
}

function readFileAsCompressedDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải là ảnh hợp lệ.'));
      img.onload = () => {
        const maxW = 1280;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        resolve({ dataUrl, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const LEVEL_LABELS: Record<EducationLevel, string> = {
  CAP_1: 'Cấp 1 (Tiểu học)',
  CAP_2: 'Cấp 2 (THCS)',
  CAP_3: 'Cấp 3 (THPT)',
};

const BILLING_LABELS: Record<CoursePackage['billingModel'], string> = {
  ALL_IN_ONE: 'Trọn gói (All-in-one)',
  TUTORING: 'Kèm sát / Thực hành',
  PER_SUBJECT: 'Tính theo từng môn',
};

export const CoursePackagesCrudManager: React.FC<CoursePackagesCrudManagerProps> = ({
  courses,
  onSaved,
  onNotice,
  compactHeader = false,
}) => {
  const [filterTab, setFilterTab] = useState<'ALL' | 'VAN_HOA' | 'STEM_DOC_BAN' | 'HIDDEN'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingForm, setEditingForm] = useState<CourseEditorForm | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [showEnglishSection, setShowEnglishSection] = useState(false);
  const [showImagePresets, setShowImagePresets] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sortedCourses = useMemo(
    () =>
      [...courses].sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
      ),
    [courses],
  );

  const counts = useMemo(() => {
    const vanHoa = sortedCourses.filter((c) => c.category !== 'STEM_DOC_BAN').length;
    const stem = sortedCourses.filter((c) => c.category === 'STEM_DOC_BAN').length;
    const hidden = sortedCourses.filter((c) => c.isActive === false).length;
    return { total: sortedCourses.length, vanHoa, stem, hidden };
  }, [sortedCourses]);

  const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedCourses.filter((c) => {
      if (filterTab === 'VAN_HOA' && c.category === 'STEM_DOC_BAN') return false;
      if (filterTab === 'STEM_DOC_BAN' && c.category !== 'STEM_DOC_BAN') return false;
      if (filterTab === 'HIDDEN' && c.isActive !== false) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.grades.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.courseKey || '').toLowerCase().includes(q) ||
        c.subjects.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [sortedCourses, filterTab, searchTerm]);

  function notify(type: 'ok' | 'err', text: string) {
    setFeedback({ type, text });
    if (type === 'ok') onNotice?.(text);
  }

  function openCreateModal() {
    const nextOrder = sortedCourses.reduce((m, c, idx) => Math.max(m, c.sortOrder ?? idx + 1), 0) + 1;
    setEditingForm(createEmptyCourseForm(nextOrder));
    setIsCreating(true);
    setShowEnglishSection(false);
    setShowImagePresets(false);
    setFeedback(null);
  }

  function openEditModal(course: CoursePackage, idx: number) {
    setEditingForm(courseToEditorForm(course, idx + 1));
    setIsCreating(false);
    setShowEnglishSection(false);
    setShowImagePresets(false);
    setFeedback(null);
  }

  async function handleQuickToggleActive(course: CoursePackage) {
    setBusyId(course.id);
    setFeedback(null);
    try {
      const nextActive = course.isActive === false;
      await updateCoursePackage(course.id, { isActive: nextActive });
      await onSaved();
      notify(
        'ok',
        nextActive
          ? `Đã bật hiển thị công khai gói "${course.title}" trên Trang chủ.`
          : `Đã tạm ẩn gói "${course.title}" khỏi Trang chủ (dữ liệu vẫn được giữ trong CMS).`,
      );
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể đổi trạng thái hiển thị.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDuplicateCourse(course: CoursePackage) {
    setBusyId(course.id);
    setFeedback(null);
    try {
      const nextOrder = sortedCourses.reduce((m, c, idx) => Math.max(m, c.sortOrder ?? idx + 1), 0) + 1;
      await createCoursePackage({
        category: course.category || 'VAN_HOA',
        level: course.level,
        title: `${course.title} (Bản sao)`,
        titleEn: course.titleEn ? `${course.titleEn} (Copy)` : `${course.title} (Copy)`,
        grades: course.grades,
        billingModel: course.billingModel,
        monthlyPrice: course.monthlyPrice,
        unitLabel: course.unitLabel,
        maxGroupSize: course.maxGroupSize,
        annualDiscountPercent: course.annualDiscountPercent,
        boardingAddonPrice: course.boardingAddonPrice,
        shuttleAddonPrice: course.shuttleAddonPrice,
        subjects: [...(course.subjects || [])],
        highlights: [...(course.highlights || [])],
        highlightsEn: [...(course.highlightsEn || [])],
        imageUrl: course.imageUrl,
        badgeNote: course.badgeNote,
        teacherSummary: course.teacherSummary,
        ctaLabel: course.ctaLabel,
        sortOrder: nextOrder,
        isActive: false,
      });
      await onSaved();
      notify('ok', `Đã nhân bản gói "${course.title}" (đang ở trạng thái Tạm ẩn để bạn chỉnh sửa trước khi công khai).`);
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể nhân bản gói khóa học.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete(course: CoursePackage) {
    setBusyId(course.id);
    setFeedback(null);
    try {
      await deleteCoursePackage(course.id);
      setConfirmDeleteId(null);
      await onSaved();
      notify('ok', `Đã xóa gói khóa học "${course.title}" và đồng bộ lại Biến số động KV.`);
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể xóa gói khóa học.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestoreDefaults() {
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await restoreDefaultCoursePackages();
      await onSaved();
      if (res.restoredCount > 0) {
        notify('ok', `Đã khôi phục ${res.restoredCount} gói khóa học mặc định bị thiếu (các gói hiện có không bị ghi đè).`);
      } else {
        notify('ok', 'Tất cả 7 gói khóa học mặc định (3 Văn hóa & 4 STEM Độc bản) đều đã có mặt đầy đủ.');
      }
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể khôi phục gói mặc định.');
    } finally {
      setRestoring(false);
    }
  }

  async function handleUploadImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editingForm) return;
    setUploadingImage(true);
    setFeedback(null);
    try {
      const { dataUrl, mimeType } = await readFileAsCompressedDataUrl(file);
      const uploaded = await uploadMediaImage(
        dataUrl,
        mimeType,
        `course-${Date.now()}.jpg`,
      );
      setEditingForm((prev) => (prev ? { ...prev, imageUrl: uploaded.url } : prev));
      notify('ok', 'Đã tải ảnh bìa lên kho lưu trữ Trung tâm thành công.');
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!editingForm) return;
    if (editingForm.title.trim().length < 3) {
      notify('err', 'Vui lòng nhập Tên gói khóa học (tối thiểu 3 ký tự).');
      return;
    }

    const cleanedSubjects = editingForm.subjects.map((s) => s.trim()).filter(Boolean);
    const cleanedHighlights = editingForm.highlights.map((s) => s.trim()).filter(Boolean);
    const cleanedHighlightsEn = editingForm.highlightsEn.map((s) => s.trim()).filter(Boolean);

    setSavingForm(true);
    setFeedback(null);
    try {
      const payload = {
        courseKey: editingForm.courseKey || undefined,
        category: editingForm.category,
        level: editingForm.level,
        title: editingForm.title.trim(),
        titleEn: editingForm.titleEn.trim() || editingForm.title.trim(),
        grades: editingForm.grades.trim() || 'Lớp 1 – Lớp 12',
        billingModel: editingForm.billingModel,
        monthlyPrice: Math.max(0, Math.round(Number(editingForm.monthlyPrice) || 0)),
        unitLabel: editingForm.unitLabel.trim() || '/ tháng',
        maxGroupSize: Math.max(1, Math.min(40, Math.round(Number(editingForm.maxGroupSize) || 7))),
        annualDiscountPercent: Math.max(0, Math.min(60, Number(editingForm.annualDiscountPercent) || 0)),
        boardingAddonPrice: editingForm.boardingAddonPrice > 0 ? Math.round(editingForm.boardingAddonPrice) : null,
        shuttleAddonPrice: editingForm.shuttleAddonPrice > 0 ? Math.round(editingForm.shuttleAddonPrice) : null,
        subjects: cleanedSubjects,
        highlights: cleanedHighlights,
        highlightsEn: cleanedHighlightsEn,
        imageUrl: editingForm.imageUrl.trim() || '/assets/activities/classroom_review.jpg',
        badgeNote: editingForm.badgeNote.trim(),
        teacherSummary: editingForm.teacherSummary.trim(),
        ctaLabel: editingForm.ctaLabel.trim(),
        sortOrder: Math.round(Number(editingForm.sortOrder) || 1),
        isActive: editingForm.isActive,
      };

      if (isCreating || !editingForm.id) {
        await createCoursePackage({
          ...payload,
          boardingAddonPrice: payload.boardingAddonPrice ?? undefined,
          shuttleAddonPrice: payload.shuttleAddonPrice ?? undefined,
        });
        notify('ok', `Đã tạo mới gói khóa học "${payload.title}" và cập nhật tức thì lên Trang chủ.`);
      } else {
        await updateCoursePackage(editingForm.id, {
          ...payload,
          courseKey: editingForm.courseKey || null,
        });
        notify('ok', `Đã cập nhật toàn bộ thông tin gói "${payload.title}" & đồng bộ Biến số động KV.`);
      }

      setEditingForm(null);
      setIsCreating(false);
      await onSaved();
    } catch (err: unknown) {
      notify('err', err instanceof Error ? err.message : 'Không thể lưu gói khóa học.');
    } finally {
      setSavingForm(false);
    }
  }

  function updateListItem(
    field: 'subjects' | 'highlights' | 'highlightsEn',
    index: number,
    value: string,
  ) {
    setEditingForm((prev) => {
      if (!prev) return prev;
      const next = [...prev[field]];
      next[index] = value;
      return { ...prev, [field]: next };
    });
  }

  function addListItem(field: 'subjects' | 'highlights' | 'highlightsEn') {
    setEditingForm((prev) => (prev ? { ...prev, [field]: [...prev[field], ''] } : prev));
  }

  function removeListItem(field: 'subjects' | 'highlights' | 'highlightsEn', index: number) {
    setEditingForm((prev) => {
      if (!prev) return prev;
      const next = prev[field].filter((_, i) => i !== index);
      return { ...prev, [field]: next.length > 0 ? next : field === 'highlightsEn' ? [] : [''] };
    });
  }

  function moveListItem(
    field: 'subjects' | 'highlights' | 'highlightsEn',
    index: number,
    dir: -1 | 1,
  ) {
    setEditingForm((prev) => {
      if (!prev) return prev;
      const target = index + dir;
      if (target < 0 || target >= prev[field].length) return prev;
      const next = [...prev[field]];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, [field]: next };
    });
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900">
            {counts.vanHoa} Cấp học Văn hóa (Thông tư 29 &amp; GDPT 2018) · {counts.stem} Khóa Công nghệ STEM Độc bản
          </p>
          <h2 className={`${compactHeader ? 'text-base' : 'text-lg'} font-extrabold text-slate-950 mt-0.5`}>
            Quản lý chi tiết Các gói khóa học tại Trung Tâm Nhân Trí (CRUD Toàn phần)
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Thêm mới, chỉnh sửa chi tiết mọi trường thông tin (tên gói, khối lớp, ảnh bìa, học phí, phụ thu bán trú/đưa rước, ưu đãi năm, nội dung môn học, điểm nổi bật, đội ngũ phụ trách, thứ tự hiển thị), ẩn/hiện hoặc xóa — đồng bộ tức thì lên Trang chủ, Dự toán 30s và 60 Bài viết.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={restoring}
            onClick={() => void handleRestoreDefaults()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${restoring ? 'animate-spin' : ''}`} />
            <span>Khôi phục gói mặc định</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm gói khóa học mới</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'ok' && <Sparkles className="w-4 h-4 shrink-0 text-emerald-700" />}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-current opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Đóng thông báo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          {(
            [
              { id: 'ALL', label: `Tất cả (${counts.total})` },
              { id: 'VAN_HOA', label: `Văn hóa (${counts.vanHoa})` },
              { id: 'STEM_DOC_BAN', label: `STEM Độc bản (${counts.stem})` },
              { id: 'HIDDEN', label: `Đang ẩn (${counts.hidden})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên gói, khối lớp, môn..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Course Cards Grid */}
      {filteredCourses.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-2">
          <p className="text-sm font-bold text-slate-700">Chưa có gói khóa học nào phù hợp bộ lọc hiện tại.</p>
          <p className="text-xs text-slate-500">
            Bạn có thể đổi bộ lọc, bấm &ldquo;Thêm gói khóa học mới&rdquo; hoặc &ldquo;Khôi phục gói mặc định&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredCourses.map((course, idx) => {
            const isStem = course.category === 'STEM_DOC_BAN';
            const isHidden = course.isActive === false;
            const isBusy = busyId === course.id;
            const isConfirmingDel = confirmDeleteId === course.id;

            return (
              <div
                key={course.id}
                className={`rounded-2xl border transition-all overflow-hidden flex flex-col justify-between ${
                  isHidden
                    ? 'border-slate-200 bg-slate-50/90 opacity-85'
                    : isStem
                      ? 'border-blue-200 bg-white'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="p-4 space-y-3">
                  {/* Top Row: Thumbnail + Core Info */}
                  <div className="flex gap-3.5">
                    <div className="relative w-24 sm:w-28 aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0 self-start">
                      <img
                        src={sanitizeSafeUrl(course.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                        alt={course.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = '/assets/activities/classroom_review.jpg';
                        }}
                      />
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-bold font-mono-num">
                        #{course.sortOrder ?? idx + 1}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className={isStem ? 'text-blue-900' : 'text-amber-800'}>
                          {isStem ? 'STEM Độc bản' : 'Văn hóa 3 Cấp'}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600">{LEVEL_LABELS[course.level]}</span>
                        <span className="text-slate-300">·</span>
                        <span className={isHidden ? 'text-rose-700' : 'text-emerald-700'}>
                          {isHidden ? 'Đang ẩn' : 'Đang hiển thị'}
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-slate-950 leading-snug line-clamp-2">
                        {course.title}
                      </h3>

                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">{course.grades}</span>
                        <span> · Nhóm tối đa </span>
                        <strong className="font-mono-num text-slate-900">{course.maxGroupSize || 7} HS</strong>
                        <span> · Ưu đãi năm </span>
                        <strong className="font-mono-num text-emerald-800">-{course.annualDiscountPercent ?? 10}%</strong>
                      </p>
                    </div>
                  </div>

                  {/* Pricing & Addons Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Học phí chuẩn
                      </span>
                      <span className="font-mono-num font-extrabold text-blue-950">
                        {formatVnd(course.monthlyPrice)}
                      </span>{' '}
                      <span className="text-[11px] text-slate-600">
                        {course.unitLabel || (course.billingModel === 'PER_SUBJECT' ? '/ môn / tháng' : '/ tháng')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Bán trú / Đưa rước
                      </span>
                      <span className="font-mono-num font-semibold text-slate-800">
                        {course.boardingAddonPrice ? `+${formatVnd(course.boardingAddonPrice)}` : 'Không'}
                        {' · '}
                        {course.shuttleAddonPrice ? `+${formatVnd(course.shuttleAddonPrice)}` : 'Không'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Biến số KV &amp; Mô hình
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-blue-900 truncate block">
                        {course.courseKey || course.id}
                      </span>
                    </div>
                  </div>

                  {/* Content Preview */}
                  <div className="space-y-1 text-xs text-slate-600">
                    <p className="line-clamp-2">
                      <strong className="text-slate-800">Nội dung ({course.subjects.length}):</strong>{' '}
                      {course.subjects.length > 0 ? course.subjects.join(' · ') : 'Chưa nhập'}
                    </p>
                    <p className="line-clamp-2">
                      <strong className="text-slate-800">Điểm nổi bật ({course.highlights.length}):</strong>{' '}
                      {course.highlights.length > 0 ? course.highlights[0] : 'Chưa nhập'}
                      {course.highlights.length > 1 ? ` (+${course.highlights.length - 1} mục)` : ''}
                    </p>
                    {course.teacherSummary && (
                      <p className="truncate">
                        <strong className="text-slate-800">GV phụ trách tùy chỉnh:</strong> {course.teacherSummary}
                      </p>
                    )}
                    {course.badgeNote && (
                      <p className="truncate text-blue-900">
                        <strong>Ghi chú dưới giá:</strong> {course.badgeNote}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="px-4 py-3 bg-slate-50/80 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(course, idx)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Sửa chi tiết</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleQuickToggleActive(course)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {isHidden ? <Eye className="w-3.5 h-3.5 text-emerald-700" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                      <span>{isHidden ? 'Bật hiện' : 'Tạm ẩn'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDuplicateCourse(course)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Nhân bản</span>
                    </button>
                  </div>

                  {isConfirmingDel ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmDelete(course)}
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Xác nhận xóa</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(course.id)}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* FULL DETAILED CRUD MODAL */}
      {editingForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isCreating ? 'Thêm gói khóa học mới' : 'Chỉnh sửa chi tiết gói khóa học'}
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Sticky Modal Header */}
            <div className="px-5 py-4 bg-slate-950 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {isCreating ? 'Tạo mới gói khóa học' : `Chỉnh sửa chi tiết · ID: ${editingForm.id}`}
                </p>
                <h3 className="text-base sm:text-lg font-extrabold truncate">
                  {editingForm.title.trim() || 'Gói khóa học mới tại Trung Tâm Nhân Trí'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingForm(null);
                  setIsCreating(false);
                }}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Đóng cửa sổ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {/* Live Mini Preview Strip */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-40 aspect-[16/10] rounded-lg overflow-hidden bg-slate-200 border border-slate-200 shrink-0">
                  <img
                    src={sanitizeSafeUrl(editingForm.imageUrl, true) || '/assets/activities/classroom_review.jpg'}
                    alt="Xem trước ảnh bìa"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.src = '/assets/activities/classroom_review.jpg';
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-bold text-blue-900">
                    {editingForm.category === 'STEM_DOC_BAN' ? 'Công nghệ STEM Độc bản' : editingForm.grades || 'Khối lớp'}
                    {' · '}
                    {editingForm.category === 'STEM_DOC_BAN'
                      ? editingForm.grades || 'Lớp 4 – Lớp 12'
                      : `Nhóm tối đa ${editingForm.maxGroupSize} HS`}
                    {editingForm.annualDiscountPercent > 0 ? ` · Ưu đãi năm -${editingForm.annualDiscountPercent}%` : ''}
                  </p>
                  <p className="text-sm font-extrabold text-slate-950">
                    {editingForm.title.trim() || '(Chưa nhập tên gói khóa học)'}
                  </p>
                  <p className="text-base font-extrabold font-mono-num text-blue-950">
                    {formatVnd(editingForm.monthlyPrice)}{' '}
                    <span className="text-xs font-medium text-slate-500">{editingForm.unitLabel}</span>
                  </p>
                  {(editingForm.boardingAddonPrice > 0 || editingForm.shuttleAddonPrice > 0) && (
                    <p className="text-xs text-slate-600 font-mono-num">
                      {editingForm.boardingAddonPrice > 0 && `Bán trú cơm nước: +${formatVnd(editingForm.boardingAddonPrice)}`}
                      {editingForm.boardingAddonPrice > 0 && editingForm.shuttleAddonPrice > 0 ? ' · ' : ''}
                      {editingForm.shuttleAddonPrice > 0 && `Đưa rước: +${formatVnd(editingForm.shuttleAddonPrice)}`}
                    </p>
                  )}
                  {editingForm.badgeNote && (
                    <p className="text-xs font-medium text-blue-800">{editingForm.badgeNote}</p>
                  )}
                </div>
              </div>

              {/* Section 1: Basic Info & Classification */}
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1.5">
                  1. Thông tin chung &amp; Phân loại hiển thị
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block md:col-span-2">
                    <span className="text-xs font-bold text-slate-700">
                      Tên gói khóa học (Tiếng Việt) <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={180}
                      value={editingForm.title}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, title: e.target.value } : f))}
                      placeholder="VD: Cấp 2 — Trọn gói GDPT 2018 & Luyện thi Tuyển sinh Lớp 10"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-950"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Tên gói Tiếng Anh (tùy chọn)</span>
                    <input
                      type="text"
                      maxLength={180}
                      value={editingForm.titleEn}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, titleEn: e.target.value } : f))}
                      placeholder="VD: Software Coding & Algorithmic Thinking"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">
                      Đối tượng khối lớp hiển thị <span className="text-rose-600">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={editingForm.grades}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, grades: e.target.value } : f))}
                      placeholder="VD: Lớp 6 · Lớp 7 · Lớp 8 · Lớp 9 hoặc Lớp 4 – Lớp 12"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Phân nhóm khóa học</span>
                    <select
                      value={editingForm.category}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, category: e.target.value as CourseCategory } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="VAN_HOA">Văn hóa 3 Cấp (Thông tư 29 &amp; GDPT 2018)</option>
                      <option value="STEM_DOC_BAN">Công nghệ STEM Độc bản Nhân Trí</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Cấp học tương ứng</span>
                    <select
                      value={editingForm.level}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, level: e.target.value as EducationLevel } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="CAP_1">Cấp 1 — Tiểu học (Khối 1–5)</option>
                      <option value="CAP_2">Cấp 2 — THCS (Khối 6–9)</option>
                      <option value="CAP_3">Cấp 3 — THPT (Khối 10–12)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Liên kết Biến số động KV (60 Bài viết)</span>
                    <select
                      value={editingForm.courseKey}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, courseKey: e.target.value as CanonicalCourseKey | '' } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      {CANONICAL_KEY_OPTIONS.map((opt) => (
                        <option key={opt.value || 'custom'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-3 items-end">
                    <label className="block">
                      <span className="text-xs font-bold text-slate-700">Thứ tự hiển thị</span>
                      <input
                        type="number"
                        min={-100}
                        max={999}
                        value={editingForm.sortOrder}
                        onChange={(e) =>
                          setEditingForm((f) => (f ? { ...f, sortOrder: Number(e.target.value) || 1 } : f))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
                      />
                    </label>

                    <label className="inline-flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer min-h-[38px]">
                      <input
                        type="checkbox"
                        checked={editingForm.isActive}
                        onChange={(e) =>
                          setEditingForm((f) => (f ? { ...f, isActive: e.target.checked } : f))
                        }
                        className="w-4 h-4 accent-blue-900 rounded"
                      />
                      <span className="text-xs font-bold text-slate-800">Hiển thị công khai</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Section 2: Pricing, Group Size & Add-ons */}
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1.5">
                  2. Học phí, Đơn vị tính, Sĩ số &amp; Dịch vụ Phụ thu
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Học phí chuẩn (VNĐ)</span>
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      step={50000}
                      value={editingForm.monthlyPrice}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, monthlyPrice: Math.max(0, Number(e.target.value) || 0) } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold font-mono-num text-blue-950"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Đơn vị tính</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={editingForm.unitLabel}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, unitLabel: e.target.value } : f))}
                      placeholder="/ tháng hoặc / môn / tháng"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Mô hình tính phí</span>
                    <select
                      value={editingForm.billingModel}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f
                            ? { ...f, billingModel: e.target.value as CoursePackage['billingModel'] }
                            : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {Object.entries(BILLING_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Sĩ số tối đa / nhóm (HS)</span>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={editingForm.maxGroupSize}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, maxGroupSize: Math.max(1, Math.min(40, Number(e.target.value) || 7)) } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Ưu đãi đóng 12 tháng (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      step={0.5}
                      value={editingForm.annualDiscountPercent}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f
                            ? {
                                ...f,
                                annualDiscountPercent: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                              }
                            : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono-num text-emerald-800"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Phụ thu Bán trú (0 = không hiện)</span>
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      step={50000}
                      value={editingForm.boardingAddonPrice}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, boardingAddonPrice: Math.max(0, Number(e.target.value) || 0) } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Phụ thu Đưa rước (0 = không hiện)</span>
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      step={50000}
                      value={editingForm.shuttleAddonPrice}
                      onChange={(e) =>
                        setEditingForm((f) =>
                          f ? { ...f, shuttleAddonPrice: Math.max(0, Number(e.target.value) || 0) } : f,
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold font-mono-num text-slate-900"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="text-xs font-bold text-slate-700">
                      Ghi chú nổi bật dưới học phí (tùy chọn)
                    </span>
                    <input
                      type="text"
                      maxLength={180}
                      value={editingForm.badgeNote}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, badgeNote: e.target.value } : f))}
                      placeholder="VD: Nhóm tối đa 7 HS · Có sản phẩm lưu Digital Portfolio"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </label>
                </div>
              </div>

              {/* Section 3: Cover Image */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    3. Ảnh bìa gói khóa học (Tỷ lệ 16:10)
                  </h4>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadImageFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingImage ? 'Đang tải...' : 'Tải ảnh từ máy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowImagePresets((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{showImagePresets ? 'Ẩn thư viện ảnh' : 'Chọn từ thư viện Trung tâm'}</span>
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-600">Đường dẫn ảnh (URL hoặc /assets/...)</span>
                  <input
                    type="text"
                    maxLength={500}
                    value={editingForm.imageUrl}
                    onChange={(e) => setEditingForm((f) => (f ? { ...f, imageUrl: e.target.value } : f))}
                    placeholder="/assets/stem/software_coding.jpg"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-800"
                  />
                </label>

                {showImagePresets && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2 pt-1">
                    {BUILTIN_IMAGE_PRESETS.map((preset) => {
                      const selected = editingForm.imageUrl === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => setEditingForm((f) => (f ? { ...f, imageUrl: preset.url } : f))}
                          className={`group rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                            selected
                              ? 'border-blue-700 ring-2 ring-blue-700/30'
                              : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                            <img
                              src={preset.url}
                              alt={preset.label}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <p className="px-1.5 py-1 text-[10px] font-semibold text-slate-700 truncate">
                            {preset.label}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 4: Subjects / Curriculum */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    4. Danh sách Môn học / Nội dung đào tạo ({editingForm.subjects.filter((s) => s.trim()).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => addListItem('subjects')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm nội dung</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {editingForm.subjects.map((item, idx) => (
                    <div key={`subj-${idx}`} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={220}
                        value={item}
                        onChange={(e) => updateListItem('subjects', idx, e.target.value)}
                        placeholder={`Nội dung / môn học #${idx + 1}`}
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => moveListItem('subjects', idx, -1)}
                        disabled={idx === 0}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        aria-label="Chuyển lên"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveListItem('subjects', idx, 1)}
                        disabled={idx === editingForm.subjects.length - 1}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        aria-label="Chuyển xuống"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeListItem('subjects', idx)}
                        className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Xóa dòng"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 5: Highlights (Vietnamese) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    5. Điểm nổi bật hiển thị trên thẻ ({editingForm.highlights.filter((s) => s.trim()).length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => addListItem('highlights')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm điểm nổi bật</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {editingForm.highlights.map((item, idx) => (
                    <div key={`hl-${idx}`} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={360}
                        value={item}
                        onChange={(e) => updateListItem('highlights', idx, e.target.value)}
                        placeholder={`Điểm nổi bật #${idx + 1}`}
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => moveListItem('highlights', idx, -1)}
                        disabled={idx === 0}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        aria-label="Chuyển lên"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveListItem('highlights', idx, 1)}
                        disabled={idx === editingForm.highlights.length - 1}
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        aria-label="Chuyển xuống"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeListItem('highlights', idx)}
                        className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Xóa dòng"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 6: Custom Teacher Summary & CTA Button */}
              <div className="space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1.5">
                  6. Đội ngũ phụ trách &amp; Nút hành động (Tùy chỉnh)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">
                      Đội ngũ phụ trách hiển thị (để trống = tự ghép GV thật)
                    </span>
                    <input
                      type="text"
                      maxLength={240}
                      value={editingForm.teacherSummary}
                      onChange={(e) =>
                        setEditingForm((f) => (f ? { ...f, teacherSummary: e.target.value } : f))
                      }
                      placeholder="VD: Cô Mẫn (Toán) · Thầy Đặng (Vật Lý) · Cô Nhung (Ngữ Văn)"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">
                      Nhãn nút đăng ký (mặc định: Đăng ký học thử &amp; Tính học phí)
                    </span>
                    <input
                      type="text"
                      maxLength={80}
                      value={editingForm.ctaLabel}
                      onChange={(e) => setEditingForm((f) => (f ? { ...f, ctaLabel: e.target.value } : f))}
                      placeholder="Đăng ký học thử & Tính học phí"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </label>
                </div>

                {/* Collapsible English Highlights */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowEnglishSection((v) => !v)}
                    className="text-xs font-bold text-blue-900 hover:underline cursor-pointer"
                  >
                    {showEnglishSection
                      ? '▾ Ẩn danh sách Điểm nổi bật Tiếng Anh'
                      : `▸ Mở rộng Điểm nổi bật Tiếng Anh (${editingForm.highlightsEn.filter((s) => s.trim()).length} mục)`}
                  </button>

                  {showEnglishSection && (
                    <div className="mt-2.5 space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                      {editingForm.highlightsEn.map((item, idx) => (
                        <div key={`hlen-${idx}`} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={360}
                            value={item}
                            onChange={(e) => updateListItem('highlightsEn', idx, e.target.value)}
                            placeholder={`English highlight #${idx + 1}`}
                            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => removeListItem('highlightsEn', idx)}
                            className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label="Xóa dòng"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addListItem('highlightsEn')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm dòng Tiếng Anh</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <p className="text-[11px] text-slate-500">
                Mọi thay đổi sẽ tự động cập nhật lên Trang chủ, Dự toán 30s và KV Biến số động.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => {
                    setEditingForm(null);
                    setIsCreating(false);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="min-h-[40px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  {savingForm ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>
                    {savingForm
                      ? 'Đang lưu...'
                      : isCreating
                        ? 'Tạo gói khóa học'
                        : 'Lưu toàn bộ thay đổi'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
