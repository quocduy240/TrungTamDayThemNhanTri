import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardList,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  PedagogicalNoteType,
  Student,
  StudentPedagogicalNote,
  Teacher,
  TimetableSlot,
} from '../types';
import { apiRequest } from '../lib/api';
import { studentBelongsToClass } from '../lib/timetableEngine';

interface TeacherPedagogicalPanelProps {
  currentUser: AuthUser;
  activeTeacher: Teacher;
  students: Student[];
  timetable: TimetableSlot[];
  pedagogicalNotes: StudentPedagogicalNote[];
  onRefresh: () => Promise<void>;
  onBanner: (banner: { type: 'success' | 'error' | 'info'; text: string }) => void;
}

const NOTE_TYPE_META: Record<
  PedagogicalNoteType,
  { label: string; border: string; bg: string; text: string; badge: string }
> = {
  PRAISE: {
    label: 'Khen thưởng · Khuyến khích',
    border: 'border-emerald-200',
    bg: 'bg-emerald-50/70',
    text: 'text-emerald-900',
    badge: 'bg-emerald-100 text-emerald-900',
  },
  CRITIQUE: {
    label: 'Phê bình · Nhắc nhở',
    border: 'border-rose-200',
    bg: 'bg-rose-50/70',
    text: 'text-rose-900',
    badge: 'bg-rose-100 text-rose-900',
  },
  REMEDIAL: {
    label: 'Đề xuất bổ túc (Chuyển GV Trả bài)',
    border: 'border-amber-300',
    bg: 'bg-amber-50/80',
    text: 'text-amber-950',
    badge: 'bg-amber-100 text-amber-900',
  },
};

export const TeacherPedagogicalPanel: React.FC<TeacherPedagogicalPanelProps> = ({
  currentUser,
  activeTeacher,
  students,
  timetable,
  pedagogicalNotes,
  onRefresh,
  onBanner,
}) => {
  const isManager = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'].includes(currentUser.role);
  const isTutorReview = activeTeacher.teacherGroup === 'TUTOR_REVIEW';

  // Classes assigned to this teacher (from Timetable + Homeroom links)
  const myClassNames = useMemo(() => {
    const set = new Set<string>();
    for (const sl of timetable) {
      if (sl.teacherId === activeTeacher.id && sl.status !== 'OFF' && sl.centerClass) {
        set.add(sl.centerClass);
      }
    }
    for (const st of students) {
      if (
        st.homeroomTeacherId === activeTeacher.id ||
        st.homeroomTeacher === activeTeacher.shortName ||
        st.homeroomTeacher === activeTeacher.name
      ) {
        if (st.centerClass) set.add(st.centerClass);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [timetable, students, activeTeacher]);

  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [noteType, setNoteType] = useState<PedagogicalNoteType>('REMEDIAL');
  const [priority, setPriority] = useState<'NORMAL' | 'HIGH'>('HIGH');
  const [subject, setSubject] = useState<string>(activeTeacher.subjects?.[0] || 'Toán');
  const [weakTopic, setWeakTopic] = useState('');
  const [remedialPlan, setRemedialPlan] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [followupDrafts, setFollowupDrafts] = useState<Record<string, string>>({});

  // Students belonging to this teacher's classes (fallback to all active students if teacher has no slots yet)
  const myStudents = useMemo(() => {
    const base =
      myClassNames.length > 0
        ? students.filter((st) => myClassNames.some((cls) => studentBelongsToClass(st, cls)))
        : students;
    return base.filter((st) => {
      if (selectedClass !== 'ALL' && !studentBelongsToClass(st, selectedClass)) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        return (
          st.fullName.toLowerCase().includes(q) ||
          st.code.toLowerCase().includes(q) ||
          st.centerClass.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, myClassNames, selectedClass, searchTerm]);

  const activeRemedialQueue = useMemo(() => {
    return pedagogicalNotes.filter((n) => {
      if (n.type !== 'REMEDIAL' || n.resolvedByTutor) return false;
      if (selectedClass !== 'ALL' && n.centerClass !== selectedClass) return false;
      if (!isManager && myClassNames.length > 0 && !myClassNames.includes(n.centerClass)) {
        return n.authorTeacherId === activeTeacher.id;
      }
      return true;
    });
  }, [pedagogicalNotes, selectedClass, isManager, myClassNames, activeTeacher.id]);

  const filteredHistoryNotes = useMemo(() => {
    return pedagogicalNotes.filter((n) => {
      if (selectedClass !== 'ALL' && n.centerClass !== selectedClass) return false;
      if (!isManager && myClassNames.length > 0) {
        return myClassNames.includes(n.centerClass) || n.authorTeacherId === activeTeacher.id;
      }
      return true;
    });
  }, [pedagogicalNotes, selectedClass, isManager, myClassNames, activeTeacher.id]);

  async function handleSubmitNote(e: React.FormEvent) {
    e.preventDefault();
    const targetId = selectedStudentId || myStudents[0]?.id;
    if (!targetId) {
      onBanner({ type: 'error', text: 'Vui lòng chọn học sinh cần ghi nhận xét / đề xuất bổ túc.' });
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/v1/pedagogical-notes', {
        method: 'POST',
        body: JSON.stringify({
          studentId: targetId,
          type: noteType,
          priority: noteType === 'PRAISE' ? 'NORMAL' : priority,
          subject: subject.trim() || 'Chung',
          weakTopic: noteType === 'REMEDIAL' ? weakTopic.trim() : undefined,
          remedialPlan: noteType === 'REMEDIAL' ? remedialPlan.trim() : undefined,
          content: content.trim(),
        }),
      });
      setContent('');
      setWeakTopic('');
      setRemedialPlan('');
      await onRefresh();
      onBanner({
        type: 'success',
        text:
          noteType === 'REMEDIAL'
            ? 'Đã gửi đề xuất bổ túc kiến thức! Giáo viên Trả kiểm bài và Quản lý đã nhận thông báo ngay cho giờ tự học kế tiếp.'
            : 'Đã lưu nhận xét học sinh thành công vào hồ sơ lớp.',
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không lưu được nhận xét học sinh.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResolveRemedial(noteId: string) {
    setResolvingId(noteId);
    try {
      await apiRequest(`/api/v1/pedagogical-notes/${noteId}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({
          tutorFollowupNote:
            followupDrafts[noteId]?.trim() || 'Đã kèm riêng và cho em làm lại dạng bài đạt yêu cầu.',
        }),
      });
      await onRefresh();
      onBanner({
        type: 'success',
        text: 'Đã xác nhận hỗ trợ bổ túc xong cho học sinh! GV Bộ môn và Admin sẽ thấy cập nhật này.',
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không cập nhật được trạng thái bổ túc.',
      });
    } finally {
      setResolvingId(null);
    }
  }

  async function handleDeleteNote(noteId: string) {
    try {
      await apiRequest(`/api/v1/pedagogical-notes/${noteId}`, { method: 'DELETE' });
      await onRefresh();
      onBanner({ type: 'info', text: 'Đã xóa ghi nhận nhận xét.' });
    } catch (err) {
      onBanner({ type: 'error', text: err instanceof Error ? err.message : 'Không xóa được ghi nhận.' });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Class Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-900" />
            <span>Lớp học phụ trách &amp; Bàn giao Bổ túc kiến thức</span>
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            {isTutorReview
              ? 'Xem ngay danh sách học sinh được GV Bộ môn gắn cờ cần kèm bù để hỗ trợ các em trong ca Trả kiểm bài gần nhất.'
              : 'Khen thưởng, phê bình hoặc đề xuất hướng bổ túc kiến thức còn yếu — tự động đồng bộ tới GV Trả kiểm bài & Admin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-slate-900"
          >
            <option value="ALL">
              Tất cả lớp phụ trách ({myClassNames.length || 'Toàn TT'})
            </option>
            {myClassNames.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên / mã HS..."
              className="pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white w-44"
            />
          </div>
        </div>
      </div>

      {/* Remedial Hand-off Queue (Highlighted for Tutor Review & Admin) */}
      {activeRemedialQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
              <BookOpenCheck className="w-4 h-4 text-amber-700" />
              <span>
                Hàng đợi Bổ túc cho GV Trả kiểm bài ({activeRemedialQueue.length} học sinh cần kèm ngay)
              </span>
            </h4>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {activeRemedialQueue.map((item) => (
              <div
                key={item.id}
                className="bg-white border border-amber-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-950">
                      {item.studentName}{' '}
                      <span className="text-xs font-mono-num text-slate-500">({item.studentCode})</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {item.centerClass} · Môn <strong>{item.subject}</strong> · Đề xuất bởi {item.authorName}
                    </div>
                  </div>
                  {item.priority === 'HIGH' && (
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-800 rounded">
                      Ưu tiên cao
                    </span>
                  )}
                </div>

                {item.weakTopic && (
                  <div className="text-xs text-rose-900 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                    <strong>Kiến thức còn yếu:</strong> {item.weakTopic}
                  </div>
                )}
                <p className="text-xs text-slate-800 leading-relaxed">{item.content}</p>
                {item.remedialPlan && (
                  <p className="text-xs text-blue-950 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                    <strong>Hướng kèm bù đề xuất:</strong> {item.remedialPlan}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={followupDrafts[item.id] || ''}
                    onChange={(e) =>
                      setFollowupDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Ghi kết quả kèm bù sau buổi tự học..."
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={resolvingId === item.id}
                    onClick={() => handleResolveRemedial(item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Đã kèm xong</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2-Column Main Area: Student Roster + Feedback Composer */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Roster of Students in Teacher's Classes */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              Danh sách học sinh phụ trách ({myStudents.length})
            </h4>
            <span className="text-[11px] text-slate-500">Bấm chọn HS để ghi nhận xét nhanh</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
            {myStudents.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                Chưa có học sinh nào khớp bộ lọc lớp phụ trách.
              </div>
            ) : (
              myStudents.map((st) => {
                const isSelected = (selectedStudentId || myStudents[0]?.id) === st.id;
                const openCount = pedagogicalNotes.filter(
                  (n) => n.studentId === st.id && n.type === 'REMEDIAL' && !n.resolvedByTutor,
                ).length;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStudentId(st.id)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition cursor-pointer ${
                      isSelected ? 'bg-blue-50/90 border-l-4 border-l-blue-900' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-950 truncate">
                        {st.fullName}{' '}
                        <span className="font-mono-num text-[11px] font-semibold text-slate-500">
                          · {st.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {st.centerClass} · {st.school} · PH: {st.parentName}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {openCount > 0 && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-900 rounded">
                          {openCount} cần bổ túc
                        </span>
                      )}
                      <span className="text-xs font-semibold text-blue-900">Chọn</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Pedagogical Feedback Composer */}
        <form
          onSubmit={handleSubmitNote}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h4 className="text-sm font-bold text-slate-950 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-900" />
              <span>Ghi Khen thưởng · Phê bình · Đề xuất Bổ túc</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Phiếu <strong>Đề xuất bổ túc</strong> sẽ hiển thị nổi bật ngay trên TKB Phụ của GV Trả kiểm bài và báo tới Admin.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Học sinh</label>
              <select
                value={selectedStudentId || myStudents[0]?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
              >
                {myStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} — {st.centerClass} ({st.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Môn học</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Toán, Anh văn, Lý..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* Type Selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'PRAISE', label: 'Khen thưởng', icon: Award },
                { id: 'CRITIQUE', label: 'Phê bình', icon: AlertTriangle },
                { id: 'REMEDIAL', label: 'Đề xuất bổ túc', icon: BookOpenCheck },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = noteType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNoteType(opt.id)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    active
                      ? opt.id === 'PRAISE'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : opt.id === 'CRITIQUE'
                          ? 'bg-rose-700 text-white border-rose-700'
                          : 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {noteType === 'REMEDIAL' && (
            <div className="grid sm:grid-cols-2 gap-3 bg-amber-50/70 border border-amber-200 rounded-xl p-3">
              <div>
                <label className="block text-[11px] font-bold text-amber-950 mb-1">
                  Lỗ hổng kiến thức cần củng cố
                </label>
                <input
                  type="text"
                  value={weakTopic}
                  onChange={(e) => setWeakTopic(e.target.value)}
                  placeholder="VD: Phân tích đa thức thành nhân tử, thì Hiện tại hoàn thành..."
                  className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-amber-950 mb-1">
                  Hướng kèm gợi ý cho GV Trả kiểm bài
                </label>
                <input
                  type="text"
                  value={remedialPlan}
                  onChange={(e) => setRemedialPlan(e.target.value)}
                  placeholder="VD: Cho làm lại 5 bài cơ bản trang 14, kiểm tra công thức..."
                  className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {noteType !== 'PRAISE' && (
            <div className="flex items-center gap-4 text-xs">
              <span className="font-semibold text-slate-700">Mức độ ưu tiên:</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="ped-priority"
                  checked={priority === 'HIGH'}
                  onChange={() => setPriority('HIGH')}
                />
                <span className="font-semibold text-rose-700">Cao (Báo ngay GV Trả bài &amp; Admin)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="ped-priority"
                  checked={priority === 'NORMAL'}
                  onChange={() => setPriority('NORMAL')}
                />
                <span>Bình thường</span>
              </label>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Nội dung chi tiết <span className="text-rose-600">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                noteType === 'PRAISE'
                  ? 'VD: Em phát biểu sôi nổi, giải đúng toàn bộ bài tập nâng cao trên lớp...'
                  : noteType === 'CRITIQUE'
                    ? 'VD: Chưa làm đủ bài tập về nhà, cần tập trung hơn trong giờ học...'
                    : 'VD: Em còn lúng túng phần tìm x có giá trị tuyệt đối, nhờ thầy cô Trả bài kèm riêng 15 phút buổi tới...'
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || myStudents.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Đang gửi...' : 'Lưu nhận xét & Đồng bộ ngay'}</span>
          </button>
        </form>
      </div>

      {/* History Log */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h4 className="text-sm font-bold text-slate-900">
            Lịch sử nhận xét &amp; phối hợp Bổ túc ({filteredHistoryNotes.length})
          </h4>
        </div>
        {filteredHistoryNotes.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 text-center">
            Chưa có nhận xét nào được ghi nhận cho các lớp này.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredHistoryNotes.slice(0, 25).map((note) => {
              const meta = NOTE_TYPE_META[note.type];
              return (
                <div key={note.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 text-[11px] font-bold rounded ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="text-sm font-bold text-slate-950">
                        {note.studentName} ({note.centerClass})
                      </span>
                      <span className="text-xs text-slate-500">· Môn {note.subject}</span>
                      {note.resolvedByTutor && (
                        <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                          Đã kèm bù xong ({note.resolvedByName})
                        </span>
                      )}
                    </div>
                    {note.weakTopic && (
                      <p className="text-xs text-rose-800 font-semibold">
                        Kiến thức cần củng cố: {note.weakTopic}
                      </p>
                    )}
                    <p className="text-xs text-slate-700 leading-relaxed">{note.content}</p>
                    {note.tutorFollowupNote && (
                      <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        <strong>Phản hồi GV Trả bài:</strong> {note.tutorFollowupNote}
                      </p>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Ghi bởi {note.authorName} · {new Date(note.createdAt).toLocaleString('vi-VN')}
                    </div>
                  </div>
                  {(isManager || note.authorTeacherId === activeTeacher.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Xóa ghi nhận"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
