import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Camera,
  GraduationCap,
  Layers,
} from 'lucide-react';
import type {
  SchoolScheduleItem,
  ScoreRecord,
  SiteConfig,
  Student,
  TimetableSlot,
  TimetableSpecialBlock,
} from '../types';
import {
  annotateSchoolScheduleConflicts,
  dayCodeToNumber,
  getPersonalSlotsForStudent,
  inferSessionAndPeriod,
  parseCenterSlotMinutes,
  parseTimeToMinutes,
  SCHOOL_DAYS,
} from '../lib/schoolTimetableUtils';
import { OfficialSchoolTimetablePanel } from './OfficialSchoolTimetablePanel';
import { ParentTimetableView } from './ParentTimetableView';
import { PersonalTimetableActionBar } from './PersonalTimetableActionBar';
import { StudentAvatarModal, StudentAvatarThumb } from './StudentAvatarEditor';
import { ModuleQuickGuideBar } from './ModuleQuickGuideBar';

interface UnifiedStudentScheduleHubProps {
  student: Student;
  allTimetableSlots: TimetableSlot[];
  specialBlocks?: TimetableSpecialBlock[];
  schoolSchedules: SchoolScheduleItem[];
  scores?: ScoreRecord[];
  siteConfig?: Partial<SiteConfig>;
  viewerRole: 'STUDENT' | 'PARENT' | 'STAFF';
  canEditProfile?: boolean;
  canEditSchoolTimetable?: boolean;
  onProfileOrScheduleSaved?: () => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

type HubTab = 'CENTER' | 'SCHOOL' | 'COMBINED';

interface CombinedTimelineEntry {
  id: string;
  source: 'CENTER' | 'SCHOOL';
  startMin: number;
  timeRange: string;
  title: string;
  subtitle: string;
  badgeText: string;
  conflictNote?: string;
}

export const UnifiedStudentScheduleHub: React.FC<UnifiedStudentScheduleHubProps> = ({
  student,
  allTimetableSlots,
  specialBlocks = [],
  schoolSchedules,
  scores = [],
  siteConfig,
  viewerRole,
  canEditProfile = true,
  canEditSchoolTimetable = true,
  onProfileOrScheduleSaved,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('CENTER');
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const personalCenterSlots = useMemo(
    () => getPersonalSlotsForStudent(student, allTimetableSlots),
    [student, allTimetableSlots],
  );

  const studentSchoolItems = useMemo(() => {
    const mine = (schoolSchedules || []).filter(
      (s) => s.studentId === student.id && s.kind !== 'EXAM',
    );
    return annotateSchoolScheduleConflicts(mine, personalCenterSlots);
  }, [schoolSchedules, student.id, personalCenterSlots]);

  const conflictCount = useMemo(
    () => studentSchoolItems.filter((it) => Boolean(it.conflictNote)).length,
    [studentSchoolItems],
  );

  const combinedByDay = useMemo(() => {
    return SCHOOL_DAYS.map((day) => {
      const entries: CombinedTimelineEntry[] = [];

      for (const sc of studentSchoolItems) {
        if (sc.dayOfWeek !== day.dayOfWeek) continue;
        const inf = inferSessionAndPeriod(sc);
        entries.push({
          id: `sch_${sc.id}`,
          source: 'SCHOOL',
          startMin: parseTimeToMinutes(sc.startTime) ?? 420,
          timeRange: `${sc.startTime}–${sc.endTime}`,
          title: sc.subject,
          subtitle: `${inf.session === 'SANG' ? 'Sáng' : 'Chiều'} · Tiết ${inf.lessonPeriod}${sc.note ? ` · ${sc.note}` : ''}`,
          badgeText: 'Trường chính khóa',
          conflictNote: sc.conflictNote,
        });
      }

      for (const sl of personalCenterSlots) {
        if (dayCodeToNumber(sl.day) !== day.dayOfWeek) continue;
        const range = parseCenterSlotMinutes(sl);
        const typeTag =
          sl.slotType === 'TRA_BAI'
            ? 'Trả kiểm bài'
            : sl.slotType === 'PHU_DAO'
              ? 'Phụ đạo'
              : sl.slotType === 'BU_THE_DUC'
                ? 'Bù Thể dục'
                : 'Lịch bộ môn';
        entries.push({
          id: `ctr_${sl.id}`,
          source: 'CENTER',
          startMin: range.start,
          timeRange: sl.timeRange,
          title: `${sl.subject}${sl.groupLabel ? ` (${sl.groupLabel})` : ''}`,
          subtitle: `${sl.centerClass} · P.${sl.room} · ${sl.teacherName} · ${typeTag}`,
          badgeText: 'Trung tâm Nhân Trí',
        });
      }

      entries.sort((a, b) => a.startMin - b.startMin);
      return { day, entries };
    });
  }, [studentSchoolItems, personalCenterSlots]);

  const ownerTitle = `Thời khóa biểu · ${student.fullName}`;
  const ownerSubtitle = [
    student.schoolClass ? `Lớp trường: ${student.schoolClass}` : null,
    `Lớp TT: ${student.centerClass}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4">
      {/* Student Profile & Class Distinction Strip + Export/Share Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <StudentAvatarThumb
            student={student}
            size="lg"
            onClick={canEditProfile ? () => setAvatarModalOpen(true) : undefined}
            title={canEditProfile ? 'Bấm để đổi ảnh đại diện & lớp tại trường' : student.fullName}
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
                {student.fullName}
              </h3>
              <span className="text-xs font-mono-num font-semibold text-slate-500">
                {student.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span>
                Lớp tại trường:{' '}
                <strong className="text-[#0F766E]">
                  {student.schoolClass || 'Chưa nhập'}
                </strong>
                {student.school ? ` (${student.school})` : ''}
              </span>
              <span className="text-slate-300">·</span>
              <span>
                Lớp tại trung tâm:{' '}
                <strong className="text-[#1E3A8A]">{student.centerClass}</strong>
              </span>
            </div>
            {canEditProfile && (
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1 pt-0.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Đổi ảnh đại diện &amp; Lớp tại trường</span>
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <PersonalTimetableActionBar
            ownerTitle={ownerTitle}
            ownerSubtitle={ownerSubtitle}
            roleLabel={
              viewerRole === 'PARENT'
                ? 'Cổng Phụ huynh Nhân Trí'
                : viewerRole === 'STUDENT'
                  ? 'Cổng Học sinh Nhân Trí'
                  : 'Hồ sơ Học vụ Nhân Trí'
            }
            fileBaseName={`TKB_${student.code}_${student.fullName.replace(/\s+/g, '_')}`}
            student={student}
            centerSlots={personalCenterSlots}
            schoolItems={studentSchoolItems}
            defaultScope={activeTab === 'SCHOOL' ? 'SCHOOL' : activeTab === 'COMBINED' ? 'BOTH' : 'CENTER'}
            siteConfig={siteConfig}
            onNotify={onNotify}
          />
        </div>
      </div>

      <ModuleQuickGuideBar
        guideId="unified-student-schedule"
        title="Quản lý TKB Trung tâm & Chính khóa ở trường"
        accent="emerald"
        steps={[
          {
            step: '01',
            label: 'Xem lịch học tại Nhân Trí',
            hint: 'Lịch tự lọc đúng lớp trung tâm, phòng học và giáo viên phụ trách.',
            actionLabel: activeTab !== 'CENTER' ? 'Mở TKB Trung tâm' : undefined,
            onAction: activeTab !== 'CENTER' ? () => setActiveTab('CENTER') : undefined,
          },
          {
            step: '02',
            label: 'Nhập TKB Chính khóa ở trường',
            hint: 'Điền 5 tiết Sáng/Chiều (T2–T7) để trung tâm và phụ huynh nắm lịch học ở trường.',
            actionLabel: activeTab !== 'SCHOOL' ? 'Nhập TKB Trường' : undefined,
            onAction: activeTab !== 'SCHOOL' ? () => setActiveTab('SCHOOL') : undefined,
          },
          {
            step: '03',
            label: 'Kiểm tra trùng giờ & Tải/Chia sẻ',
            hint: 'Xem gộp cả tuần để tránh trùng tiết, tải file Word/PDF hoặc chia sẻ qua Zalo.',
            actionLabel: activeTab !== 'COMBINED' ? 'Xem gộp cả tuần' : undefined,
            onAction: activeTab !== 'COMBINED' ? () => setActiveTab('COMBINED') : undefined,
          },
        ]}
      />

      {/* 3-Tab Segmented Switcher (Navy Center TKB | Emerald School TKB | Combined Weekly View) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('CENTER')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'CENTER'
              ? 'bg-[#1E3A8A] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span>TKB tại Trung tâm</span>
          <span
            className={`text-[11px] font-mono-num ${
              activeTab === 'CENTER' ? 'text-blue-200' : 'text-slate-500'
            }`}
          >
            ({personalCenterSlots.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SCHOOL')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'SCHOOL'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <GraduationCap className="w-4 h-4 shrink-0" />
          <span>TKB Chính khóa trường</span>
          <span
            className={`text-[11px] font-mono-num ${
              activeTab === 'SCHOOL' ? 'text-teal-100' : 'text-slate-500'
            }`}
          >
            ({studentSchoolItems.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('COMBINED')}
          className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'COMBINED'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Xem Gộp toàn tuần</span>
          {conflictCount > 0 && (
            <span
              className={`text-[11px] font-mono-num ${
                activeTab === 'COMBINED' ? 'text-amber-300' : 'text-amber-700'
              }`}
            >
              · ⚠{conflictCount}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Center Timetable (Navy #1E3A8A) */}
      {activeTab === 'CENTER' && (
        <ParentTimetableView
          slots={personalCenterSlots}
          specialBlocks={specialBlocks}
          student={student}
          scores={scores}
          title={`Thời khóa biểu tại Trung tâm Nhân Trí · ${student.fullName}`}
          subtitle={`Lớp trung tâm: ${student.centerClass} · Phòng mặc định: ${student.room}`}
          siteConfig={siteConfig}
          emptyMessage={`Chưa có ca học tại Trung tâm được xếp cho lớp ${student.centerClass}.`}
        />
      )}

      {/* Tab 2: Official School Timetable (Emerald #0F766E) */}
      {activeTab === 'SCHOOL' && (
        <OfficialSchoolTimetablePanel
          student={student}
          schoolSchedules={schoolSchedules}
          centerSlots={personalCenterSlots}
          canEdit={canEditSchoolTimetable}
          onSaved={async () => {
            await onProfileOrScheduleSaved?.();
          }}
          onNotify={onNotify}
        />
      )}

      {/* Tab 3: Combined Weekly Timeline (Merging School + Center chronologically) */}
      {activeTab === 'COMBINED' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F766E]" />
                Trường chính khóa ({studentSchoolItems.length} tiết)
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E3A8A]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#1E3A8A]" />
                Trung tâm Nhân Trí ({personalCenterSlots.length} ca)
              </span>
              {conflictCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  {conflictCount} tiết trùng giờ
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-500">Sắp xếp theo thứ tự thời gian từng ngày (T2–T7)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {combinedByDay.map(({ day, entries }) => (
              <div
                key={day.dayOfWeek}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#1E3A8A]" />
                    {day.label}
                  </span>
                  <span className="text-xs font-mono-num text-slate-500">
                    {entries.length} mục
                  </span>
                </div>
                {entries.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400">
                    Chưa có lịch trường hoặc lịch trung tâm trong {day.label}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {entries.map((item) => {
                      const isSchool = item.source === 'SCHOOL';
                      const hasConflict = Boolean(item.conflictNote);
                      return (
                        <div
                          key={item.id}
                          className={`p-3 space-y-1 ${
                            hasConflict
                              ? 'bg-amber-50/75'
                              : isSchool
                                ? 'bg-teal-50/35'
                                : 'bg-blue-50/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono-num font-bold text-slate-700">
                              {item.timeRange}
                            </span>
                            <span
                              className={`font-bold ${
                                isSchool ? 'text-[#0F766E]' : 'text-[#1E3A8A]'
                              }`}
                            >
                              {item.badgeText}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-950">{item.title}</div>
                          <div className="text-xs text-slate-600">{item.subtitle}</div>
                          {hasConflict && (
                            <div className="text-[11px] font-semibold text-amber-800 flex items-center gap-1 pt-0.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{item.conflictNote}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Avatar & School Class Modal */}
      <StudentAvatarModal
        student={student}
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        allowSchoolClassEdit={canEditProfile}
        onSaved={async () => {
          onNotify?.('Đã cập nhật ảnh đại diện và thông tin lớp tại trường.');
          await onProfileOrScheduleSaved?.();
        }}
      />
    </div>
  );
};
