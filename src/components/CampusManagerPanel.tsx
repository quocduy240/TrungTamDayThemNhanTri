import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, Plus, Power, Trash2 } from 'lucide-react';
import type { CampusInfo, Room } from '../types';
import { apiRequest } from '../lib/api';
import { getCampusCatalog, resolveCampusFromRoom } from '../lib/timetableEngine';

interface CampusManagerPanelProps {
  campuses?: CampusInfo[];
  rooms: Room[];
  onRefresh: () => Promise<void>;
}

export const CampusManagerPanel: React.FC<CampusManagerPanelProps> = ({
  campuses,
  rooms,
  onRefresh,
}) => {
  const catalog = useMemo(() => getCampusCatalog(campuses, true), [campuses]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const suggestedCode = useMemo(() => {
    let n = catalog.length + 1;
    while (catalog.some((c) => c.code === `CS${n}`)) n++;
    return `CS${n}`;
  }, [catalog]);

  const handleCreateCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const targetCode = (code.trim() || suggestedCode).toUpperCase();
      const targetName = name.trim() || `Cơ sở ${targetCode.replace(/^CS/i, '')}`;
      await apiRequest('/api/v1/campuses', {
        method: 'POST',
        body: JSON.stringify({
          code: targetCode,
          name: targetName,
          address: address.trim(),
        }),
      });
      setCode('');
      setName('');
      setAddress('');
      setMessage(`Đã thêm ${targetName} (${targetCode}) thành công — có thể tạo phòng học và gán giáo viên ngay!`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm cơ sở mới.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (c: CampusInfo) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/v1/campuses/${encodeURIComponent(c.code)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !c.active }),
      });
      setMessage(`Đã chuyển ${c.name} (${c.code}) sang trạng thái ${!c.active ? 'Đang hoạt động' : 'Tạm ngưng'}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái cơ sở.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCampus = async (c: CampusInfo) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/v1/campuses/${encodeURIComponent(c.code)}`, {
        method: 'DELETE',
      });
      setMessage(`Đã xóa ${c.name} (${c.code}).`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa cơ sở.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-950 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-900" />
            <span>Quản lý Danh sách Cơ sở Trung tâm (CS1, CS2, mở rộng CS3...)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Thêm cơ sở mới sẽ tự động đồng bộ vào bộ chọn Phòng học, Hồ sơ Giáo viên (Ma trận 4 chiều) và AI Xếp TKB tự động.
          </p>
        </div>
        <span className="text-xs font-bold text-blue-900 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg tabular-nums">
          {catalog.filter((c) => c.active).length} cơ sở đang mở
        </span>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {catalog.map((c) => {
          const roomCount = rooms.filter((r) => resolveCampusFromRoom(r, undefined, catalog) === c.code).length;
          return (
            <div
              key={c.code}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${
                c.active ? 'border-slate-200 bg-slate-50/60' : 'border-slate-200 bg-slate-100/80 opacity-75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono-num font-bold text-blue-900 bg-blue-100/80 px-2 py-0.5 rounded">
                    {c.code}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                    {roomCount} phòng học
                  </span>
                </div>
                <div className="text-sm font-bold text-slate-950 mt-1.5">{c.name}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {c.address || 'Chưa nhập địa chỉ'}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleActive(c)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                    c.active ? 'text-emerald-700 hover:underline' : 'text-amber-700 hover:underline'
                  }`}
                >
                  <Power className="w-3 h-3" />
                  <span>{c.active ? 'Đang hoạt động' : 'Đang tạm ngưng'}</span>
                </button>
                {c.code !== 'CS1' && roomCount === 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteCampus(c)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Xóa</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Campus Inline Form */}
      <form
        onSubmit={handleCreateCampus}
        className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
      >
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Mã cơ sở</label>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={suggestedCode}
            className="w-full h-9 px-2.5 text-xs font-mono-num uppercase border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên cơ sở mới *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`VD: Cơ sở ${suggestedCode.replace(/^CS/, '')}`}
            className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Địa chỉ / Khu vực</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="VD: 120 Nguyễn Trãi (Gần THPT)"
            className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="w-full h-9 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm {code || suggestedCode}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
