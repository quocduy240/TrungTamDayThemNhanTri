import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  Lightbulb,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  AuthUser,
  NationalExam,
  SiteConfig,
  Teacher,
  TeacherResourceCategory,
  TeacherResourceContribution,
} from '../types';
import { apiRequest } from '../lib/api';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import type { DriveFileItem } from '../lib/googleDriveClient';

interface TeacherLibraryPanelProps {
  currentUser: AuthUser;
  activeTeacher: Teacher;
  resources: TeacherResourceContribution[];
  exams: NationalExam[];
  onRefresh: () => Promise<void>;
  onBanner: (banner: { type: 'success' | 'error' | 'info'; text: string }) => void;
}

const CATEGORY_LABELS: Record<TeacherResourceCategory, string> = {
  EXAM_PAPER: 'Đề thi & Bài kiểm tra',
  WORKSHEET: 'Phiếu bài tập luyện tập',
  LECTURE_SLIDE: 'Giáo án / Slide bài giảng',
  REMEDIAL_GUIDE: 'Tài liệu bổ túc kiến thức',
  OTHER: 'Tài liệu tham khảo khác',
};

export const TeacherLibraryPanel: React.FC<TeacherLibraryPanelProps> = ({
  currentUser,
  activeTeacher,
  resources,
  exams,
  onRefresh,
  onBanner,
}) => {
  const isManager = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role);
  const [driveOpen, setDriveOpen] = useState(false);
  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [form, setForm] = useState({
    title: '',
    category: 'EXAM_PAPER' as TeacherResourceCategory,
    subject: activeTeacher.subjects?.[0] || 'Toán',
    grade: 9,
    centerClass: '',
    description: '',
    sourceType: 'LINK' as TeacherResourceContribution['sourceType'],
    fileUrl: '',
    driveFileId: '',
    mimeType: '',
  });
  const [saving, setSaving] = useState(false);

  const filteredResources = useMemo(
    () => resources.filter((r) => filterCat === 'ALL' || r.category === filterCat),
    [resources, filterCat],
  );

  function handleSelectFromDrive(item: DriveFileItem) {
    const driveUrl = item.webViewLink || `https://drive.google.com/file/d/${item.id}/view`;
    setForm((prev) => ({
      ...prev,
      title: prev.title || item.name.replace(/\.[^.]+$/, ''),
      sourceType: 'GOOGLE_DRIVE',
      fileUrl: driveUrl,
      driveFileId: item.id,
      mimeType: item.mimeType,
    }));
    onBanner({
      type: 'success',
      text: `Đã gắn tệp "${item.name}" từ Google Drive cá nhân! Chọn chuyên mục và bấm Đóng góp vào Thư viện.`,
    });
  }

  async function handleSubmitResource(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.fileUrl.trim()) {
      onBanner({ type: 'error', text: 'Vui lòng nhập tiêu đề và chọn tệp Google Drive hoặc dán đường dẫn tài liệu.' });
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/v1/teacher-resources', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          title: form.title.trim(),
          subject: form.subject.trim() || 'Chung',
          fileUrl: form.fileUrl.trim(),
        }),
      });
      setForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        fileUrl: '',
        driveFileId: '',
        mimeType: '',
        sourceType: 'LINK',
      }));
      await onRefresh();
      onBanner({
        type: 'success',
        text: 'Đã gửi tài liệu / đề kiểm tra vào Kho Thư viện Trung tâm Nhân Trí thành công!',
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không gửi được tài liệu.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiRequest(`/api/v1/teacher-resources/${id}`, { method: 'DELETE' });
      await onRefresh();
      onBanner({ type: 'info', text: 'Đã gỡ tài liệu khỏi thư viện.' });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Không xóa được tài liệu.' });
    }
  }

  return (
    <div className="space-y-6">
      {/* Contribution Form + Direct Google Drive Connect */}
      <form
        onSubmit={handleSubmitResource}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <FilePlus2 className="w-5 h-5 text-blue-900" />
              <span>Đóng góp Tài liệu, Đề thi &amp; Bài kiểm tra từ Google Drive</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Kết nối trực tiếp tài khoản Google Drive cá nhân để chọn đề thi, phiếu bài tập hoặc dán liên kết vào đúng chuyên mục.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDriveOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4 text-amber-300" />
            <span>Kết nối Google Drive của tôi</span>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Tên tài liệu / Đề kiểm tra <span className="text-rose-600">*</span>
            </label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="VD: Đề ôn tập giữa kỳ 1 Toán 9 — Hệ phương trình"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Chuyên mục</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as TeacherResourceCategory })}
              className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Môn học</label>
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Khối</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: Number(e.target.value) })}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-xl bg-white"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((g) => (
                  <option key={g} value={g}>
                    Khối {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Liên kết tệp Google Drive / Tài liệu <span className="text-rose-600">*</span>
            </label>
            <input
              required
              value={form.fileUrl}
              onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
              placeholder="Bấm 'Kết nối Google Drive' hoặc dán link https://drive.google.com/..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Ghi chú hướng dẫn</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="VD: Dùng cho lớp 9A1 ôn tập 45 phút, có đáp án chi tiết trang cuối"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang lưu...' : 'Gửi vào Kho Thư viện Trung tâm'}</span>
          </button>
        </div>
      </form>

      {/* Center Library List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-900" />
            <span>Kho Tài liệu Giáo viên đóng góp ({filteredResources.length})</span>
          </h4>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Tất cả chuyên mục</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {filteredResources.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            Chưa có tài liệu đóng góp trong chuyên mục này. Hãy kết nối Google Drive ở trên để chia sẻ đề thi &amp; tài liệu đầu tiên!
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredResources.map((res) => (
              <div key={res.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-blue-50 text-blue-900 rounded">
                      {CATEGORY_LABELS[res.category]}
                    </span>
                    <span className="text-sm font-bold text-slate-950">{res.title}</span>
                    {res.sourceType === 'GOOGLE_DRIVE' && (
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-800 rounded">
                        Google Drive
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    Môn <strong>{res.subject}</strong>
                    {res.grade ? ` · Khối ${res.grade}` : ''} · Đóng góp bởi{' '}
                    <strong>{res.contributorName}</strong> · {new Date(res.createdAt).toLocaleDateString('vi-VN')}
                  </p>
                  {res.description && <p className="text-xs text-slate-500">{res.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={res.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-900 hover:text-white text-slate-800 text-xs font-semibold transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Mở tài liệu</span>
                  </a>
                  {(isManager || res.contributorTeacherId === activeTeacher.id) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(res.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Existing Center Exam Bank Summary */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
          Ngân hàng Đề thi trực tuyến GDPT 2018 hiện có tại Trung tâm ({exams.length} bộ đề)
        </h4>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {exams.slice(0, 9).map((ex) => (
            <div key={ex.id} className="bg-white border border-slate-200 rounded-xl p-3 text-xs">
              <div className="font-bold text-slate-900 line-clamp-1">{ex.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Khối {ex.grade} · {ex.subject} · {ex.durationMinutes} phút · {ex.questions.length} câu
              </div>
            </div>
          ))}
        </div>
      </div>

      <GoogleDrivePickerModal
        open={driveOpen}
        mode="ALL"
        title="Chọn đề thi / tài liệu từ Google Drive cá nhân"
        onSelectDriveItem={handleSelectFromDrive}
        onClose={() => setDriveOpen(false)}
      />
    </div>
  );
};

interface TeacherProposalsPanelProps {
  currentUser: AuthUser;
  siteConfig?: Partial<SiteConfig>;
  onRefresh: () => Promise<void>;
  onBanner: (banner: { type: 'success' | 'error' | 'info'; text: string }) => void;
}

export const TeacherProposalsPanel: React.FC<TeacherProposalsPanelProps> = ({
  currentUser,
  siteConfig,
  onRefresh,
  onBanner,
}) => {
  const [category, setCategory] = useState<'FEATURE_IDEA' | 'TEACHING_PROPOSAL' | 'URGENT_NOTICE'>('FEATURE_IDEA');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const hotline = siteConfig?.hotlineZalo || '0383 884 575 (Cô Mẫn)';
  const zaloUrl = siteConfig?.zaloUrl || 'https://zalo.me/0383884575';
  const adminEmail = siteConfig?.contactEmail || 'trungtamnhantri.lxag@gmail.com';
  const cleanTel = hotline.replace(/[^\d+]/g, '');

  async function handleSubmitProposal(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      const prefix =
        category === 'FEATURE_IDEA'
          ? '[Góp ý nâng cấp Website]'
          : category === 'URGENT_NOTICE'
            ? '[Thông báo nhanh đến Quản lý]'
            : '[Đề xuất chuyên môn / học vụ]';
      await apiRequest('/api/v1/tickets', {
        method: 'POST',
        body: JSON.stringify({
          type: category === 'URGENT_NOTICE' ? 'SCHEDULE_CHANGE' : 'FEEDBACK',
          subject: `${prefix} ${title.trim() || `Từ ${currentUser.name}`}`,
          message: message.trim(),
        }),
      });
      setTitle('');
      setMessage('');
      await onRefresh();
      onBanner({
        type: 'success',
        text: 'Đã gửi đề xuất / thông báo nhanh trực tiếp đến Ban Quản lý & Admin Trung tâm Nhân Trí!',
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không gửi được đề xuất.',
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Direct Manager / Admin Contact Card */}
      <div className="lg:col-span-5 bg-blue-950 text-white rounded-2xl p-6 space-y-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
            Đường dây nóng nội bộ Giáo viên
          </span>
          <h3 className="text-lg font-extrabold mt-1">Liên hệ trực tiếp Quản lý &amp; Admin</h3>
          <p className="text-xs text-blue-200 mt-1 leading-relaxed">
            Khi cần xử lý gấp lịch dạy, sự cố lớp học, xin đổi phòng hoặc trao đổi học sinh cần hỗ trợ đặc biệt, thầy cô liên hệ ngay:
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <div className="bg-white/10 rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-blue-200 text-[11px]">Hotline Quản lý (Cô Mẫn)</div>
              <div className="font-mono-num text-sm font-bold text-white mt-0.5">{hotline}</div>
            </div>
            {cleanTel && (
              <a
                href={`tel:${cleanTel}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-blue-950 font-bold hover:bg-blue-50"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Gọi ngay</span>
              </a>
            )}
          </div>

          <div className="bg-white/10 rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-blue-200 text-[11px]">Zalo Quản lý cấp trên</div>
              <div className="text-sm font-bold text-white mt-0.5">Nhắn tin trực tiếp qua Zalo</div>
            </div>
            <a
              href={zaloUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-400 text-slate-950 font-bold hover:bg-sky-300"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Mở Zalo</span>
            </a>
          </div>

          <div className="bg-white/10 rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-blue-200 text-[11px]">Gmail Ban Quản trị &amp; Kỹ thuật</div>
              <div className="text-xs font-bold text-white truncate mt-0.5">{adminEmail}</div>
            </div>
            <a
              href={`mailto:${adminEmail}?subject=${encodeURIComponent(`[GV Nhân Trí] Trao đổi từ ${currentUser.name}`)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Gửi Gmail</span>
            </a>
          </div>
        </div>
      </div>

      {/* Proposal & Website Improvement Form */}
      <form
        onSubmit={handleSubmitProposal}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
      >
        <div>
          <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <Lightbulb className="w-5 h-5 text-amber-600" />
            <span>Gửi Đề xuất, Thông báo nhanh &amp; Góp ý nâng cấp Website</span>
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Mọi ý tưởng hay giúp giảng dạy thuận tiện hơn hoặc cải thiện tính năng website sẽ được gửi thẳng tới hộp thư Admin &amp; SuperAdmin.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-2">
          {(
            [
              { id: 'URGENT_NOTICE', label: 'Thông báo nhanh Admin' },
              { id: 'TEACHING_PROPOSAL', label: 'Đề xuất học vụ / lớp học' },
              { id: 'FEATURE_IDEA', label: 'Góp ý nâng cấp Website' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCategory(opt.id)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                category === opt.id
                  ? 'bg-blue-900 text-white border-blue-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Tiêu đề ngắn gọn</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Đề xuất thêm bộ đề luyện thi HK2 hoặc hỗ trợ máy chiếu Phòng 3..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            Nội dung chi tiết <span className="text-rose-600">*</span>
          </label>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Mô tả chi tiết tình huống, đề xuất giải pháp cho học sinh hoặc tính năng thầy cô muốn nâng cấp trên website..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>{sending ? 'Đang gửi tới Admin...' : 'Gửi ngay cho Quản lý & Admin'}</span>
        </button>
      </form>
    </div>
  );
};
