import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { CampusInfo, Room } from '../types';
import { apiRequest } from '../lib/api';
import { getCampusCatalog, resolveCampusFromRoom } from '../lib/timetableEngine';
import { resolveCampusMapUrl } from '../lib/campusLocationUtils';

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
  const [mapUrl, setMapUrl] = useState('');
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ name: '', address: '', mapUrl: '' });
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
          mapUrl: mapUrl.trim(),
        }),
      });
      setCode('');
      setName('');
      setAddress('');
      setMapUrl('');
      setMessage(
        `Đã thêm ${targetName} (${targetCode}) kèm liên kết Google Maps — đồng bộ ngay vào chân trang và phòng học!`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm cơ sở mới.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditCampus = async (targetCode: string) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/v1/campuses/${encodeURIComponent(targetCode)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editDraft.name.trim(),
          address: editDraft.address.trim(),
          mapUrl: editDraft.mapUrl.trim(),
        }),
      });
      setEditingCode(null);
      setMessage(`Đã cập nhật thông tin & link Google Maps cho cơ sở ${targetCode}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật cơ sở.');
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
      setMessage(
        `Đã chuyển ${c.name} (${c.code}) sang trạng thái ${!c.active ? 'Đang hoạt động' : 'Tạm ngưng'}.`,
      );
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
            <span>Quản lý Danh sách Cơ sở &amp; Link Google Maps (CS1, CS2, mở rộng CS3...)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mỗi cơ sở hỗ trợ cấu hình địa chỉ và liên kết Google Maps riêng, đồng bộ tự động ra chân trang Frontend và bộ chọn Phòng học.
          </p>
        </div>
        <span className="text-xs font-bold text-blue-900 tabular-nums">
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
          const roomCount = rooms.filter(
            (r) => resolveCampusFromRoom(r, undefined, catalog) === c.code,
          ).length;
          const isEditing = editingCode === c.code;
          const resolvedMap = resolveCampusMapUrl(`${c.name}: ${c.address || ''}`, c.mapUrl);

          return (
            <div
              key={c.code}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                c.active
                  ? 'border-slate-200 bg-slate-50/60'
                  : 'border-slate-200 bg-slate-100/80 opacity-75'
              }`}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono-num font-bold text-blue-900">{c.code}</span>
                    <button
                      type="button"
                      onClick={() => setEditingCode(null)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Hủy sửa"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editDraft.name}
                    onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Tên cơ sở"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={editDraft.address}
                    onChange={(e) => setEditDraft((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Địa chỉ chi tiết"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="url"
                    value={editDraft.mapUrl}
                    onChange={(e) => setEditDraft((p) => ({ ...p, mapUrl: e.target.value }))}
                    placeholder="Link Google Maps (https://maps.app.goo.gl/...)"
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-lg font-mono-num"
                  />
                  <div className="flex justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingCode(null)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-md cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveEditCampus(c.code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>Lưu</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-num font-bold text-blue-900">
                        {c.code}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                        {roomCount} phòng học
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-950 mt-1">{c.name}</div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {c.address || 'Chưa nhập địa chỉ'}
                    </div>
                    <a
                      href={resolvedMap}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span>{c.mapUrl ? 'Link Google Maps riêng' : 'Mở Google Maps theo địa chỉ'}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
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
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditingCode(c.code);
                          setEditDraft({
                            name: c.name,
                            address: c.address || '',
                            mapUrl: c.mapUrl || '',
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-900 hover:underline cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Sửa &amp; Maps</span>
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
                </>
              )}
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
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tên cơ sở *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`Cơ sở ${suggestedCode.replace(/^CS/, '')}`}
            className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Địa chỉ chi tiết</label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="VD: 120 Nguyễn Trãi, P. Long Xuyên"
            className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Link Google Maps</label>
          <input
            type="url"
            value={mapUrl}
            onChange={(e) => setMapUrl(e.target.value)}
            placeholder="https://maps.app.goo.gl/..."
            className="w-full h-9 px-2.5 text-xs font-mono-num border border-slate-300 rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy || !name.trim()}
            className="w-full h-9 px-3 rounded-lg bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm {code || suggestedCode}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
