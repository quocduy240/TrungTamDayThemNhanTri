import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  School as SchoolIcon,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { SCHOOL_LEVEL_META, sanitizeSchoolCatalog } from '../lib/schoolCatalog';
import type { SchoolInfo, SchoolLevel, Student } from '../types';

interface SchoolManagerPanelProps {
  schools: SchoolInfo[];
  students: Student[];
  onRefresh: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

const LEVELS: SchoolLevel[] = ['TIEU_HOC', 'THCS', 'THPT'];

export const SchoolManagerPanel: React.FC<SchoolManagerPanelProps> = ({
  schools,
  students,
  onRefresh,
  onNotify,
}) => {
  const catalog = useMemo(() => sanitizeSchoolCatalog(schools), [schools]);
  const [activeLevel, setActiveLevel] = useState<SchoolLevel>('THCS');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add form state
  const [newName, setNewName] = useState('');
  const [newDistrict, setNewDistrict] = useState('TP. Long Xuyên');
  const [newAddress, setNewAddress] = useState('');
  const [adding, setAdding] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editLevel, setEditLevel] = useState<SchoolLevel>('THCS');
  const [editDistrict, setEditDistrict] = useState('');
  const [editAddress, setEditAddress] = useState('');

  const studentCountsBySchool = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((st) => {
      if (st.status !== 'ACTIVE') return;
      const key = (st.school || '').trim().toLowerCase();
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [students]);

  const countsByLevel = useMemo(() => {
    const res: Record<SchoolLevel, number> = { TIEU_HOC: 0, THCS: 0, THPT: 0 };
    catalog.forEach((sc) => {
      res[sc.level] = (res[sc.level] || 0) + 1;
    });
    return res;
  }, [catalog]);

  const filteredSchools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((sc) => {
      if (sc.level !== activeLevel) return false;
      if (!q) return true;
      return (
        sc.name.toLowerCase().includes(q) ||
        (sc.district || '').toLowerCase().includes(q) ||
        (sc.address || '').toLowerCase().includes(q)
      );
    });
  }, [catalog, activeLevel, query]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (cleanName.length < 3) {
      setErrorMsg('Vui lòng nhập tên trường học hợp lệ (ít nhất 3 ký tự).');
      return;
    }
    setAdding(true);
    setErrorMsg('');
    try {
      await apiRequest('/api/v1/schools', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          level: activeLevel,
          district: newDistrict.trim() || 'TP. Long Xuyên',
          address: newAddress.trim() || undefined,
          active: true,
        }),
      });
      setNewName('');
      setNewAddress('');
      await onRefresh();
      onNotify?.(`Đã thêm trường "${cleanName}" vào danh mục ${SCHOOL_LEVEL_META[activeLevel].shortLabel}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm trường mới.');
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (sc: SchoolInfo) => {
    setEditingId(sc.id);
    setEditName(sc.name);
    setEditLevel(sc.level);
    setEditDistrict(sc.district || 'TP. Long Xuyên');
    setEditAddress(sc.address || '');
    setConfirmDeleteId(null);
    setErrorMsg('');
  };

  const handleSaveEdit = async (schoolId: string) => {
    if (editName.trim().length < 3) {
      setErrorMsg('Tên trường học phải có ít nhất 3 ký tự.');
      return;
    }
    setBusyId(schoolId);
    setErrorMsg('');
    try {
      await apiRequest(`/api/v1/schools/${encodeURIComponent(schoolId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          level: editLevel,
          district: editDistrict.trim() || 'TP. Long Xuyên',
          address: editAddress.trim() || '',
        }),
      });
      setEditingId(null);
      await onRefresh();
      onNotify?.('Đã cập nhật thông tin trường học và đồng bộ hồ sơ học sinh.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trường học.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (sc: SchoolInfo) => {
    setBusyId(sc.id);
    setErrorMsg('');
    try {
      await apiRequest(`/api/v1/schools/${encodeURIComponent(sc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !sc.active }),
      });
      await onRefresh();
      onNotify?.(sc.active ? `Đã tạm ẩn trường "${sc.name}".` : `Đã bật hiển thị trường "${sc.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thay đổi trạng thái trường.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (sc: SchoolInfo) => {
    setBusyId(sc.id);
    setErrorMsg('');
    try {
      await apiRequest(`/api/v1/schools/${encodeURIComponent(sc.id)}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      await onRefresh();
      onNotify?.(`Đã xóa trường "${sc.name}" khỏi danh mục.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa trường học.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-brand-blue font-bold text-lg">
            <SchoolIcon className="w-5 h-5" />
            <h3>Quản lý Danh mục Trường học theo Cấp</h3>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục trường Cấp 1, Cấp 2, Cấp 3 dùng chung cho hồ sơ học sinh và biểu mẫu đăng ký tuyển sinh.
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-bold text-slate-900 tabular-nums">{catalog.length}</div>
          <div className="text-xs text-slate-500">Tổng số trường đang quản lý</div>
        </div>
      </div>

      {/* Level Switch Tabs */}
      <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 gap-1">
          {LEVELS.map((lvl) => {
            const meta = SCHOOL_LEVEL_META[lvl];
            const active = activeLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setActiveLevel(lvl);
                  setEditingId(null);
                  setConfirmDeleteId(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-all min-h-[40px] flex items-center gap-2 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{meta.shortLabel}</span>
                <span className="text-xs text-slate-500 font-medium tabular-nums">
                  {countsByLevel[lvl]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Tìm trường ${SCHOOL_LEVEL_META[activeLevel].shortLabel}...`}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
          />
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="p-1 text-rose-500 hover:text-rose-800"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Add School Form */}
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Tên trường mới ({SCHOOL_LEVEL_META[activeLevel].label})
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={
                activeLevel === 'TIEU_HOC'
                  ? 'VD: Tiểu học Nguyễn Du'
                  : activeLevel === 'THCS'
                    ? 'VD: THCS Lý Thường Kiệt'
                    : 'VD: THPT Long Xuyên'
              }
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Khu vực / TP</label>
            <input
              type="text"
              value={newDistrict}
              onChange={(e) => setNewDistrict(e.target.value)}
              placeholder="TP. Long Xuyên"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Địa chỉ (tuỳ chọn)</label>
            <input
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="Phường / Đường"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-blue/25"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-brand-blue text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              {adding ? 'Đang lưu...' : 'Thêm trường'}
            </button>
          </div>
        </form>

        {/* Schools List Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Tên trường học</th>
                <th className="px-4 py-3 font-semibold">Khu vực & Địa chỉ</th>
                <th className="px-4 py-3 font-semibold text-center">Học sinh đang học</th>
                <th className="px-4 py-3 font-semibold text-center">Trạng thái</th>
                <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSchools.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Chưa có trường nào khớp tìm kiếm trong nhóm {SCHOOL_LEVEL_META[activeLevel].label}.
                  </td>
                </tr>
              ) : (
                filteredSchools.map((sc) => {
                  const linkedCount = studentCountsBySchool.get(sc.name.trim().toLowerCase()) || 0;
                  const isEditing = editingId === sc.id;
                  const isBusy = busyId === sc.id;
                  const isConfirmingDel = confirmDeleteId === sc.id;

                  return (
                    <tr key={sc.id} className={!sc.active ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/60'}>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="w-full px-3 py-1.5 text-sm border border-brand-blue/40 rounded-lg bg-white"
                            />
                            <select
                              value={editLevel}
                              onChange={(e) => setEditLevel(e.target.value as SchoolLevel)}
                              className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                            >
                              {LEVELS.map((l) => (
                                <option key={l} value={l}>
                                  {SCHOOL_LEVEL_META[l].label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2.5">
                            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="font-semibold text-slate-900">{sc.name}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-600">
                        {isEditing ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editDistrict}
                              onChange={(e) => setEditDistrict(e.target.value)}
                              placeholder="Khu vực"
                              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                            <input
                              type="text"
                              value={editAddress}
                              onChange={(e) => setEditAddress(e.target.value)}
                              placeholder="Địa chỉ"
                              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="text-slate-700">{sc.district || 'TP. Long Xuyên'}</div>
                            {sc.address && <div className="text-xs text-slate-400">{sc.address}</div>}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-slate-800 tabular-nums">{linkedCount}</span>
                      </td>

                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-block text-xs font-semibold ${
                            sc.active ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {sc.active ? 'Đang hiển thị' : 'Đang ẩn'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveEdit(sc.id)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> Lưu
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-100"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : isConfirmingDel ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(sc)}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                            >
                              Xác nhận xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => startEdit(sc)}
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-brand-blue"
                              title="Chỉnh sửa tên trường"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleActive(sc)}
                              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-amber-700"
                              title={sc.active ? 'Tạm ẩn khỏi danh sách chọn' : 'Bật hiển thị lại'}
                            >
                              {sc.active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || linkedCount > 0}
                              onClick={() => setConfirmDeleteId(sc.id)}
                              className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 disabled:hover:bg-transparent"
                              title={
                                linkedCount > 0
                                  ? `Còn ${linkedCount} học sinh thuộc trường này — hãy dùng Tạm ẩn hoặc đổi trường HS trước`
                                  : 'Xóa trường khỏi danh mục'
                              }
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
