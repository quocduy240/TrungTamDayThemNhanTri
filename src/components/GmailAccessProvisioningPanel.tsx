import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  GitCompare,
  History,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import type {
  FamilyProfile,
  GmailAccessBackupSnapshot,
  Student,
} from '../types';
import { apiRequest } from '../lib/api';
import {
  buildGmailMergePlan,
  parseGmailProvisionInput,
  type GmailMergeCandidate,
} from '../lib/gmailAccessMergeEngine';
import { neutralizeSpreadsheetCell } from '../lib/securityGuards';

interface GmailAccessProvisioningPanelProps {
  students: Student[];
  families: FamilyProfile[];
  backups: GmailAccessBackupSnapshot[];
  onRefresh: () => Promise<void>;
}

type SubView = 'BY_GRADE' | 'BULK_IMPORT' | 'BACKUPS';

export const GmailAccessProvisioningPanel: React.FC<GmailAccessProvisioningPanelProps> = ({
  students,
  families,
  backups,
  onRefresh,
}) => {
  const [view, setView] = useState<SubView>('BY_GRADE');
  const [gradeFilter, setGradeFilter] = useState<number | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick inline edit drafts per student
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<string, { studentEmail: string; parentEmails: string }>
  >({});

  // Bulk import & diff-review state
  const [rawPaste, setRawPaste] = useState('');
  const [candidates, setCandidates] = useState<GmailMergeCandidate[]>([]);
  const [committingMerge, setCommittingMerge] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Backup state
  const [backupLabel, setBackupLabel] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);

  const groupedByGrade = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = students.filter((s) => {
      if (gradeFilter !== 'ALL' && s.grade !== gradeFilter) return false;
      if (q) {
        const hay = `${s.fullName} ${s.code} ${s.centerClass} ${s.studentEmail || ''} ${(s.parentEmails || []).join(' ')} ${s.parentPhone}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
    const map = new Map<number, Student[]>();
    for (const s of filtered) {
      map.set(s.grade, [...(map.get(s.grade) || []), s]);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [students, gradeFilter, search]);

  const availableGrades = useMemo(
    () => Array.from(new Set(students.map((s) => s.grade))).sort((a, b) => a - b),
    [students],
  );

  async function handleQuickSaveGmail(st: Student, nextStatus?: Student['accessStatus']) {
    const draft = inlineDrafts[st.id] || {
      studentEmail: st.studentEmail || '',
      parentEmails: (st.parentEmails || []).join(', '),
    };
    setBusyId(st.id);
    setBanner(null);
    try {
      await apiRequest('/api/v1/access/gmail-quick-toggle', {
        method: 'POST',
        body: JSON.stringify({
          studentId: st.id,
          studentEmail: draft.studentEmail.trim().toLowerCase(),
          parentEmails: draft.parentEmails,
          allowPersonalGmailOverride: Boolean(draft.studentEmail.trim()),
          accessStatus: nextStatus || st.accessStatus || 'ACTIVE',
        }),
      });
      await onRefresh();
      setBanner({
        type: 'success',
        text: `Đã cập nhật phân quyền Gmail cho ${st.fullName} (${st.centerClass}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không cập nhật được quyền Gmail.',
      });
    } finally {
      setBusyId(null);
    }
  }

  function handleAnalyzeText(text: string) {
    const rows = parseGmailProvisionInput(text);
    if (rows.length === 0) {
      setBanner({
        type: 'error',
        text: 'Không nhận diện được dòng dữ liệu hợp lệ. Hãy dán bảng gồm: Họ tên HS, Lớp, Gmail HS, Gmail PH, SĐT PH.',
      });
      return;
    }
    const plan = buildGmailMergePlan(rows, students, families);
    setCandidates(plan.candidates);
    setBanner({
      type: 'info',
      text: `Đã phân tích ${plan.totalRows} dòng: ${plan.matchedCount} HS khớp hồ sơ cũ (ưu tiên giữ dữ liệu gốc), ${plan.newStudentCount} HS mới, ${plan.autoLinkedParentsCount} tự động khớp Phụ huynh ↔ Học sinh.`,
    });
  }

  async function handleUploadSpreadsheet(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBanner(null);
    try {
      const ext = file.name.toLowerCase();
      if (ext.endsWith('.csv') || ext.endsWith('.tsv') || ext.endsWith('.txt')) {
        const text = await file.text();
        setRawPaste(text);
        handleAnalyzeText(text);
      } else {
        const XLSX = await import('xlsx');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
        const rows = parseGmailProvisionInput(jsonRows);
        const plan = buildGmailMergePlan(rows, students, families);
        setCandidates(plan.candidates);
        setBanner({
          type: 'info',
          text: `Đã đọc ${plan.totalRows} dòng từ file Excel "${file.name}". Kiểm tra bản so sánh Dữ liệu cũ vs Mới bên dưới và chọn các trường cần duyệt.`,
        });
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không đọc được file danh sách Gmail.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function toggleDiffApply(candId: string, field: string) {
    setCandidates((prev) =>
      prev.map((c) =>
        c.id !== candId
          ? c
          : {
              ...c,
              diffs: c.diffs.map((d) => (d.field === field ? { ...d, apply: !d.apply } : d)),
            },
      ),
    );
  }

  function toggleApproveNew(candId: string) {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candId ? { ...c, approveCreateNew: !c.approveCreateNew } : c)),
    );
  }

  async function handleCommitBulkMerge() {
    const updates = candidates
      .filter((c) => c.matchStatus === 'MATCHED_EXISTING' && c.matchedStudentId)
      .map((c) => {
        const patch: Record<string, unknown> = {};
        for (const d of c.diffs) {
          if (!d.apply) continue;
          if (d.field === 'parentEmails') {
            patch.parentEmails = d.incomingValue
              .split(/[\s,;]+/)
              .map((x) => x.trim().toLowerCase())
              .filter(Boolean);
          } else {
            patch[d.field] = d.incomingValue;
          }
        }
        return { studentId: c.matchedStudentId!, patch };
      })
      .filter((u) => Object.keys(u.patch).length > 0);

    const creates = candidates
      .filter((c) => c.matchStatus === 'NEW_STUDENT' && c.approveCreateNew)
      .map((c) => ({
        fullName: c.incoming.fullName,
        centerClass: c.incoming.centerClass,
        grade: c.incoming.grade,
        studentPhone: c.incoming.studentPhone,
        studentEmail: c.incoming.studentEmail,
        parentName: c.incoming.parentName,
        parentPhone: c.incoming.parentPhone,
        parentZalo: c.incoming.parentZalo,
        parentEmails: c.incoming.parentEmails,
        familyId: c.detectedFamilyId,
      }));

    if (updates.length === 0 && creates.length === 0) {
      setBanner({ type: 'error', text: 'Chưa có trường dữ liệu mới hoặc học sinh mới nào được tích duyệt.' });
      return;
    }

    setCommittingMerge(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ updatedCount: number; createdCount: number; autoBackupId: string }>(
        '/api/v1/access/gmail-bulk-merge',
        {
          method: 'POST',
          body: JSON.stringify({ updates, creates }),
        },
      );
      setCandidates([]);
      setRawPaste('');
      await onRefresh();
      setBanner({
        type: 'success',
        text: `Đồng bộ thành công: Cập nhật ${res.updatedCount} hồ sơ cũ (bảo toàn dữ liệu gốc), thêm mới ${res.createdCount} hồ sơ. Đã tự lưu bản Backup an toàn (${res.autoBackupId}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Lỗi khi áp dụng đồng bộ phân quyền Gmail.',
      });
    } finally {
      setCommittingMerge(false);
    }
  }

  async function handleCreateBackup() {
    setBackupBusy(true);
    setBanner(null);
    try {
      await apiRequest('/api/v1/access/gmail-backups', {
        method: 'POST',
        body: JSON.stringify({
          label: backupLabel.trim() || `Backup định kỳ phân quyền Gmail (${new Date().toLocaleDateString('vi-VN')})`,
        }),
      });
      setBackupLabel('');
      await onRefresh();
      setBanner({
        type: 'success',
        text: 'Đã lưu bản Backup toàn bộ danh sách phân quyền Gmail Học sinh & Phụ huynh!',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Không tạo được bản Backup.' });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestoreBackup(snapshot: GmailAccessBackupSnapshot) {
    setBackupBusy(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ restoredCount: number }>(
        `/api/v1/access/gmail-backups/${snapshot.id}/restore`,
        { method: 'POST' },
      );
      await onRefresh();
      setBanner({
        type: 'success',
        text: `Đã khôi phục quyền truy cập Gmail cho ${res.restoredCount} học sinh từ bản Backup "${snapshot.label}".`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Không khôi phục được bản Backup.' });
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleExportBackupExcel(snapshot?: GmailAccessBackupSnapshot) {
    const XLSX = await import('xlsx');
    const rows = (snapshot
      ? snapshot.entries
      : students.map((s) => ({
          studentCode: s.code,
          fullName: s.fullName,
          grade: s.grade,
          centerClass: s.centerClass,
          studentPhone: s.studentPhone || '',
          studentEmail: s.studentEmail || '',
          parentName: s.parentName,
          parentPhone: s.parentPhone,
          parentZalo: s.parentZalo,
          parentEmails: s.parentEmails || [],
          accessStatus: s.accessStatus || 'ACTIVE',
        }))
    ).map((r) => ({
      'Mã HS': neutralizeSpreadsheetCell(r.studentCode),
      'Họ tên Học sinh': neutralizeSpreadsheetCell(r.fullName),
      'Khối': r.grade,
      'Lớp Trung tâm': neutralizeSpreadsheetCell(r.centerClass),
      'SĐT Học sinh': neutralizeSpreadsheetCell(r.studentPhone || ''),
      'Gmail Học sinh': neutralizeSpreadsheetCell(r.studentEmail || ''),
      'Tên Phụ huynh': neutralizeSpreadsheetCell(r.parentName),
      'SĐT Phụ huynh': neutralizeSpreadsheetCell(r.parentPhone),
      'Zalo Phụ huynh': neutralizeSpreadsheetCell(r.parentZalo),
      'Gmail Phụ huynh': neutralizeSpreadsheetCell((r.parentEmails || []).join(', ')),
      'Trạng thái quyền': neutralizeSpreadsheetCell(r.accessStatus || 'ACTIVE'),
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PhanQuyenGmail');
    XLSX.writeFile(
      wb,
      `NhanTri-Backup-PhanQuyen-Gmail-${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-blue-900" />
              <span>Trung tâm Cấp quyền qua Gmail · Phân theo Khối &amp; So sánh Xét duyệt</span>
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Cấp quyền nhanh 1 chạm theo từng Khối lớp (Khối 1–12), nhập đồng loạt tự khớp Phụ huynh ↔ Học sinh (giữ nguyên dữ liệu gốc, hiển thị diff chờ Admin duyệt) và lưu Backup định kỳ.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleExportBackupExcel()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Xuất Excel danh sách Gmail hiện tại</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'BY_GRADE', label: '1. Cấp quyền nhanh theo Khối (1–12)', icon: Users },
              { id: 'BULK_IMPORT', label: '2. Import đồng loạt & So sánh duyệt', icon: GitCompare },
              { id: 'BACKUPS', label: `3. Sao lưu định kỳ (${backups.length})`, icon: DatabaseBackup },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  view === tab.id
                    ? 'bg-blue-900 text-white border-blue-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-blue-50 border-blue-200 text-blue-950'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold cursor-pointer">
            Đóng
          </button>
        </div>
      )}

      {/* VIEW 1: GRADE-GROUPED QUICK ACCESS TOGGLE */}
      {view === 'BY_GRADE' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGradeFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  gradeFilter === 'ALL' ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Tất cả Khối ({students.length})
              </button>
              {availableGrades.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    gradeFilter === g ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Khối {g}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên HS, lớp, Gmail, SĐT..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56"
              />
            </div>
          </div>

          {groupedByGrade.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Chưa có học sinh nào phù hợp bộ lọc. Hãy thêm học sinh hoặc dùng mục "2. Import đồng loạt & So sánh duyệt".
            </div>
          ) : (
            groupedByGrade.map(([grade, list]) => (
              <div key={grade} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Khối {grade} ({list.length} học sinh)
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-600">
                    {list.filter((s) => s.studentEmail || (s.parentEmails && s.parentEmails.length > 0)).length}/{list.length} đã gắn Gmail
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 bg-white">
                        <th className="py-2.5 px-3 font-semibold">Học sinh &amp; Lớp</th>
                        <th className="py-2.5 px-3 font-semibold">Gmail Học sinh (Đăng nhập trực tiếp)</th>
                        <th className="py-2.5 px-3 font-semibold">Phụ huynh &amp; Gmail Phụ huynh</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Cấp quyền nhanh</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {list.map((st) => {
                        const draft = inlineDrafts[st.id] || {
                          studentEmail: st.studentEmail || '',
                          parentEmails: (st.parentEmails || []).join(', '),
                        };
                        const isLocked = st.accessStatus === 'LOCKED';
                        return (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-slate-950">{st.fullName}</div>
                              <div className="text-[11px] text-slate-500">
                                {st.centerClass} · <span className="font-mono-num">{st.code}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 min-w-[200px]">
                              <input
                                type="email"
                                value={draft.studentEmail}
                                onChange={(e) =>
                                  setInlineDrafts((prev) => ({
                                    ...prev,
                                    [st.id]: { ...draft, studentEmail: e.target.value },
                                  }))
                                }
                                placeholder="hocsinh@gmail.com..."
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </td>
                            <td className="py-2.5 px-3 min-w-[230px]">
                              <div className="text-[11px] text-slate-600 mb-1">
                                {st.parentName} · <span className="font-mono-num">{st.parentPhone}</span>
                              </div>
                              <input
                                type="text"
                                value={draft.parentEmails}
                                onChange={(e) =>
                                  setInlineDrafts((prev) => ({
                                    ...prev,
                                    [st.id]: { ...draft, parentEmails: e.target.value },
                                  }))
                                }
                                placeholder="phuhuynh@gmail.com..."
                                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === st.id}
                                  onClick={() => handleQuickSaveGmail(st, 'ACTIVE')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  <span>Lưu &amp; Cấp</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === st.id}
                                  onClick={() => handleQuickSaveGmail(st, isLocked ? 'ACTIVE' : 'LOCKED')}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold cursor-pointer border ${
                                    isLocked
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                      : 'bg-rose-50 border-rose-200 text-rose-800'
                                  }`}
                                >
                                  {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                  <span>{isLocked ? 'Mở lại' : 'Thu hồi'}</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW 2: BULK IMPORT + AUTO PARENT LINK + NON-DESTRUCTIVE DIFF REVIEW */}
      {view === 'BULK_IMPORT' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-950">
                  Nhập danh sách Học sinh + Lớp + Gmail HS / Gmail Phụ huynh
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Tự động nhận diện liên kết Phụ huynh ↔ Học sinh (kể cả anh chị em chung SĐT/Gmail). Bản ghi trùng ưu tiên giữ dữ liệu cũ trong DB, chỉ đề xuất bổ sung trường mới chờ Admin tích duyệt!
                </p>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.txt"
                  onChange={handleUploadSpreadsheet}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Tải file Excel / CSV</span>
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              placeholder={`Dán trực tiếp từ Excel / Google Sheets (có thể có hoặc không có dòng tiêu đề):\nHọ tên HS, Lớp, Gmail HS, Gmail Phụ huynh, SĐT Phụ huynh, Tên Phụ huynh\nNguyễn Minh Khang, Lớp 7A1, khang.7a1@gmail.com, hung.ph@gmail.com, 0947123456, Anh Hùng`}
              className="w-full px-3 py-2.5 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-blue-900"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleAnalyzeText(rawPaste)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <GitCompare className="w-4 h-4" />
                <span>Phân tích &amp; Tạo Bản so sánh xét duyệt</span>
              </button>
            </div>
          </div>

          {/* Diff Review Table */}
          {candidates.length > 0 && (
            <div className="bg-white border-2 border-blue-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-blue-50 border-b border-blue-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold text-blue-950 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-900" />
                    <span>Bản so sánh dữ liệu chờ Admin xét duyệt ({candidates.length} dòng)</span>
                  </h4>
                  <p className="text-[11px] text-blue-900/80 mt-0.5">
                    Trường mới (ô cũ trống) được gợi ý chọn sẵn; trường đã có dữ liệu trong DB được mặc định <strong>GIỮ NGUYÊN</strong> trừ khi Admin chủ động tích ghi đè.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={committingMerge}
                  onClick={handleCommitBulkMerge}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{committingMerge ? 'Đang đồng bộ...' : 'Duyệt & Áp dụng các mục đã chọn'}</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {candidates.map((cand) => (
                  <div key={cand.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                            cand.matchStatus === 'MATCHED_EXISTING'
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {cand.matchStatus === 'MATCHED_EXISTING'
                            ? `TRÙNG HỒ SƠ CŨ (${cand.matchedStudentCode})`
                            : 'HỌC SINH MỚI'}
                        </span>
                        <strong className="text-slate-950">{cand.incoming.fullName}</strong>
                        <span className="text-slate-500">
                          {cand.incoming.centerClass || cand.matchedClass || ''}
                        </span>
                      </div>
                      {cand.matchStatus === 'NEW_STUDENT' && (
                        <label className="inline-flex items-center gap-1.5 font-bold text-emerald-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cand.approveCreateNew}
                            onChange={() => toggleApproveNew(cand.id)}
                          />
                          <span>Duyệt tạo hồ sơ HS mới</span>
                        </label>
                      )}
                    </div>

                    {cand.autoParentLinkNote && (
                      <div className="text-[11px] font-semibold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1.5">
                        Liên kết tự động Phụ huynh ↔ Học sinh: {cand.autoParentLinkNote}
                      </div>
                    )}

                    {cand.matchStatus === 'MATCHED_EXISTING' ? (
                      cand.diffs.length === 0 ? (
                        <div className="text-[11px] text-slate-500 italic">
                          Không phát hiện trường dữ liệu mới — giữ nguyên 100% bản ghi hiện tại trong DB.
                        </div>
                      ) : (
                        <div className="grid sm:grid-cols-2 gap-2">
                          {cand.diffs.map((diff) => (
                            <label
                              key={diff.field}
                              className={`flex items-start gap-2 p-2.5 rounded-xl border cursor-pointer ${
                                diff.isAdditive
                                  ? 'bg-emerald-50/60 border-emerald-200'
                                  : 'bg-amber-50/70 border-amber-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={diff.apply}
                                onChange={() => toggleDiffApply(cand.id, diff.field)}
                                className="mt-0.5 rounded"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900">
                                  {diff.label}{' '}
                                  <span className="text-[10px] font-semibold">
                                    ({diff.isAdditive ? 'Trường mới phát hiện' : 'Khác DB cũ — ưu tiên giữ cũ'})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-600 mt-0.5">
                                  DB cũ: <strong>{diff.existingValue || '(Trống)'}</strong> → Mới:{' '}
                                  <strong className="text-blue-900">{diff.incomingValue}</strong>
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2.5">
                        Gmail HS: <strong>{cand.incoming.studentEmail || '—'}</strong> · Gmail PH:{' '}
                        <strong>{cand.incoming.parentEmails.join(', ') || '—'}</strong> · SĐT PH:{' '}
                        <strong>{cand.incoming.parentPhone || '—'}</strong>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: PERIODIC ACCESS BACKUPS */}
      {view === 'BACKUPS' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Tên bản sao lưu định kỳ (VD: Backup phân quyền Gmail đầu học kỳ 2)..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
            <button
              type="button"
              disabled={backupBusy}
              onClick={handleCreateBackup}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <DatabaseBackup className="w-4 h-4" />
              <span>{backupBusy ? 'Đang lưu...' : 'Lưu bản Backup ngay'}</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
              <History className="w-4 h-4 text-blue-900" />
              <h4 className="text-sm font-bold text-slate-900">
                Lịch sử bản sao lưu phân quyền Gmail ({backups.length}/25 gần nhất)
              </h4>
            </div>
            {backups.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                Chưa có bản sao lưu nào. Hệ thống cũng tự động tạo bản sao lưu an toàn trước mỗi lần Import đồng loạt!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {backups.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-950">{snap.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {new Date(snap.createdAt).toLocaleString('vi-VN')} · Lưu bởi {snap.createdBy} ·{' '}
                        <strong>{snap.totalStudents}</strong> học sinh ·{' '}
                        <strong>{snap.totalLinkedGmails}</strong> Gmail liên kết
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExportBackupExcel(snap)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-800 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải Excel</span>
                      </button>
                      <button
                        type="button"
                        disabled={backupBusy}
                        onClick={() => handleRestoreBackup(snap)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Khôi phục</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
