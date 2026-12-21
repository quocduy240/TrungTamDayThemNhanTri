import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  todayIso,
  getPolicy,
} from './routeContext.ts';
import { normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { isGradePublished, sanitizeLevelVisibility } from '../../src/lib/gradeLevelConfig.ts';
import { sanitizeSubjectCatalog } from '../../src/lib/subjectCatalog.ts';
import { studentBelongsToClass } from '../../src/lib/timetableEngine.ts';
import { findFamilyForStudent } from '../../src/lib/tuitionCalculator.ts';
import { getVietnamClock } from '../../src/lib/quickClassEngine.ts';
import { ensureDefaultChecklistsForStudent, getTodayIsoDate } from '../../src/lib/upgradeWorkflowEngine.ts';
import { ensureInitialSchoolScoresForStudent } from '../../src/lib/schoolGradebookEngine.ts';
import { getPersonalSlotsForStudent, getPersonalSlotsForTeacher, mergeCenterClassCatalog } from '../../src/lib/schoolTimetableUtils.ts';
import { reconcileReviewGroupsFromState } from '../../src/lib/reviewGroupsEngine.ts';
import { getOrBuildUserNotificationPref } from '../../src/lib/reminderDispatcher.ts';
import { sanitizeSchoolCatalog } from '../../src/lib/schoolCatalog.ts';
import { projectCommunityPostsForViewer } from '../../src/lib/domainMutations.ts';
import { ensureSystemPrintTemplates } from '../../src/lib/workspaceIntegrity.ts';
import { ensureDefaultReusableBlocks } from '../../src/lib/contentStudioEngine.ts';
import { buildDynamicTokensPayload, DEFAULT_PRICING_RULES, resolveDynamicTokens } from '../../src/lib/dynamicTokensEngine.ts';
import { mergeWithMaster60Articles } from '../../src/lib/masterArticlesCatalog.ts';
import { mergeWorkspaceLeadsWithD1 } from '../lib/unifiedLeadsRoutes.ts';

export async function handleWorkspaceProjectionRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { method, pathname, env, user, requireRole, json, loadState } = c;

  // 3. WORKSPACE (STRICT ROLE-SCOPED PROJECTION & FINANCE ISOLATION)
  if (method === 'GET' && pathname === '/api/v1/workspace') {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const isAdminUser = user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN';
    const isManagerUser = isAdminUser || user!.role === 'MANAGER';
    const isTeacherUser = user!.role === 'TEACHER';
    const isStaff = isManagerUser || isTeacherUser;
    const allowedIds = new Set(getAllowedStudentIds(user));

    if (user!.role === 'PARENT') {
      const seedStudents = db.students.filter((s) => allowedIds.has(s.id));
      const phones = new Set(
        seedStudents.map((s) => normalizePhoneVN(s.parentPhone)).filter((p) => p.length >= 8),
      );
      const emails = new Set<string>();
      if (user!.email && user!.email.includes('@')) emails.add(user!.email.toLowerCase());
      seedStudents.forEach((s) => (s.parentEmails || []).forEach((e) => emails.add(e.toLowerCase())));
      db.students.forEach((s) => {
        if (s.accessStatus === 'LOCKED') return;
        const pMatch = phones.has(normalizePhoneVN(s.parentPhone));
        const eMatch = (s.parentEmails || []).some((e) => emails.has(e.toLowerCase()));
        if (pMatch || eMatch) allowedIds.add(s.id);
      });
    }

    const rawScopedStudents = isStaff ? db.students : db.students.filter((s) => allowedIds.has(s.id));
    const scopedStudents = isManagerUser
      ? rawScopedStudents
      : rawScopedStudents.map((s) => ({
          ...s,
          accessPin: undefined,
          accessNote: undefined,
        }));
    const linkedTeacherObj =
      isTeacherUser && user!.linkedTeacherId
        ? db.teachers.find((t) => t.id === user!.linkedTeacherId)
        : undefined;
    const timetable = isManagerUser
      ? db.timetable
      : isTeacherUser
        ? linkedTeacherObj
          ? getPersonalSlotsForTeacher(linkedTeacherObj, db.timetable)
          : db.timetable.filter((sl) => !user!.linkedTeacherId || sl.teacherId === user!.linkedTeacherId)
        : db.timetable.filter((sl) =>
            scopedStudents.some((st) => getPersonalSlotsForStudent(st, [sl]).length > 0),
          );

    const tuition = isAdminUser
      ? db.tuition
      : user!.role === 'PARENT' || user!.role === 'STUDENT'
        ? db.tuition.filter((t) => allowedIds.has(t.studentId))
        : [];

    const families = isAdminUser
      ? db.families
      : user!.role === 'PARENT'
        ? db.families.filter((f) => scopedStudents.some((st) => findFamilyForStudent(st, [f]) !== undefined))
        : [];

    const teacherLeaves = isManagerUser
      ? db.teacherLeaves
      : isTeacherUser
        ? db.teacherLeaves.filter((l) => l.teacherId === user!.linkedTeacherId)
        : [];

    const teachers = isManagerUser
      ? db.teachers
      : db.teachers.map((t) =>
          isTeacherUser && t.id === user!.linkedTeacherId ? t : { ...t, phone: '', email: undefined },
        );

    const todayVn = getVietnamClock().isoDate;
    const scopedCheckins = (db.classCheckins || []).filter((c) => {
      if (c.date !== todayVn) return false;
      if (isStaff) return true;
      return c.actorId === user!.id || (user!.linkedStudentId && c.actorId === user!.linkedStudentId);
    });

    return json({
      user,
      campuses: db.campuses || [],
      centerClasses: mergeCenterClassCatalog(db.centerClasses, db.students, db.timetable),
      reviewGroups: (() => {
        const allGroups = reconcileReviewGroupsFromState(
          db.reviewGroups,
          db.timetable,
          db.students,
          db.centerClasses,
        );
        if (isStaff) return allGroups;
        return allGroups
          .filter((g) => g.studentIds.some((sid) => allowedIds.has(sid)))
          .map((g) => ({
            ...g,
            studentIds: g.studentIds.filter((sid) => allowedIds.has(sid)),
          }));
      })(),
      rooms: db.rooms,
      teachers,
      teacherLeaves,
      families,
      students: scopedStudents,
      archivedStudents: isManagerUser ? (db.archivedStudents || []) : [],
      archivedTeachers: isManagerUser ? (db.archivedTeachers || []) : [],
      timetable,
      scores: isStaff ? db.scores : db.scores.filter((sc) => allowedIds.has(sc.studentId)),
      attendance: isStaff ? db.attendance : db.attendance.filter((a) => allowedIds.has(a.studentId)),
      tuition,
      expenses: isAdminUser ? db.expenses : [],
      exams: isStaff
        ? db.exams
        : db.exams.filter((ex) => isGradePublished(ex.grade, db.levelVisibility)),
      tickets: isStaff
        ? db.tickets
        : db.tickets.filter(
            (t) => t.authorUid === user!.id || (!t.authorUid && t.authorName === user!.name),
          ),
      notifications: db.notifications.filter(
        (n) =>
          n.targetRole === 'ALL' ||
          n.targetRole === user!.role ||
          isAdminUser ||
          (user!.role === 'MANAGER' && n.targetRole === 'MANAGER'),
      ),
      authPolicy: getPolicy(db),
      levelVisibility: sanitizeLevelVisibility(db.levelVisibility),
      subjectCatalog: sanitizeSubjectCatalog(db.subjectCatalog, [
        ...db.teachers.flatMap((t) => (t.teacherGroup === 'SUBJECT' ? t.subjects || [] : [])),
        ...db.timetable.filter((s) => s.slotType === 'MAIN').map((s) => s.subject),
      ]),
      auditLogs: isAdminUser ? (db.auditLogs || []) : [],
      socialChannels: db.socialChannels || [],
      socialPosts: isManagerUser ? (db.socialPosts || []) : (db.socialPosts || []).filter((p) => p.visible),
      editorialArticles: (() => {
        const merged = mergeWithMaster60Articles(db.editorialArticles);
        if (isManagerUser) return merged;
        const wsTokens = buildDynamicTokensPayload(db);
        return merged
          .filter((a) => a.status === 'PUBLISHED')
          .map((a) => ({
            ...a,
            title: resolveDynamicTokens(a.title, wsTokens, false),
            excerpt: resolveDynamicTokens(a.excerpt, wsTokens, false),
            contentHtml: resolveDynamicTokens(a.contentHtml, wsTokens, true),
          }));
      })(),
      courses: db.courses || [],
      pricingRules: db.pricingRules || DEFAULT_PRICING_RULES,
      dynamicTokens: buildDynamicTokensPayload(db),
      lessonPreps: isStaff
        ? (db.lessonPreps || [])
        : (db.lessonPreps || []).filter((p) => p.isPublished),
      reusableBlocks: isManagerUser ? ensureDefaultReusableBlocks(db.reusableBlocks) : [],
      promoBanners: isManagerUser
        ? (db.promoBanners || [])
        : (db.promoBanners || []).filter((b) => b.active),
      timetableSpecialBlocks: isManagerUser
        ? (db.timetableSpecialBlocks || [])
        : (db.timetableSpecialBlocks || []).filter((b) => b.active),
      notificationConfig: isAdminUser ? db.notificationConfig : undefined,
      myNotificationPref: getOrBuildUserNotificationPref(db, user!),
      classCheckins: scopedCheckins,
      reminderDispatchLogs: isAdminUser ? (db.reminderDispatchLogs || []) : [],
      printTemplates: isStaff ? ensureSystemPrintTemplates(db.printTemplates) : [],
      progressReports: isStaff
        ? (db.progressReports || [])
        : (db.progressReports || []).filter((r) => allowedIds.has(r.studentId)),
      homeworkAssignments: isStaff
        ? (db.homeworkAssignments || [])
        : (db.homeworkAssignments || []).filter((hw) =>
            scopedStudents.some((st) => studentBelongsToClass(st, hw.centerClass)),
          ),
      pedagogicalNotes: isStaff
        ? (db.pedagogicalNotes || [])
        : (db.pedagogicalNotes || []).filter((n) => allowedIds.has(n.studentId)),
      teacherResources: isStaff
        ? (db.teacherResources || [])
        : (db.teacherResources || [])
            .filter((r) => r.status === 'PUBLISHED')
            .map((r) => ({ ...r, contributorEmail: undefined })),
      communityPosts: projectCommunityPostsForViewer(db, user!),
      communityModerationConfig: isManagerUser ? db.communityModerationConfig : undefined,
      gmailAccessBackups: isAdminUser ? (db.gmailAccessBackups || []) : [],
      timetableUpdatedAt: db.timetableUpdatedAt || new Date().toISOString(),
      timetableVersion: db.timetableVersion || 1,
      stateVersion: db.stateVersion || 1,
      trialLeads: isManagerUser ? await mergeWorkspaceLeadsWithD1(env, db.trialLeads || []) : [],
      makeupRequests: isStaff
        ? (db.makeupRequests || [])
        : (db.makeupRequests || []).filter((m) => allowedIds.has(m.studentId)),
      studyChecklists: (() => {
        const todayIso = getTodayIsoDate();
        if (!isStaff && scopedStudents.length > 0) {
          for (const st of scopedStudents.slice(0, 4)) {
            ensureDefaultChecklistsForStudent(db, st.id, todayIso);
          }
        }
        return isStaff
          ? (db.studyChecklists || [])
          : (db.studyChecklists || []).filter((c) => allowedIds.has(c.studentId));
      })(),
      schoolScores: (() => {
        const existing = db.schoolScores || [];
        if (isStaff) return existing;
        const scoped = existing.filter((s) => allowedIds.has(s.studentId));
        if (scoped.length > 0) return scoped;
        return scopedStudents.slice(0, 4).flatMap((st) => ensureInitialSchoolScoresForStudent(db, st));
      })(),
      centerPracticeScores: isStaff
        ? (db.centerPracticeScores || [])
        : (db.centerPracticeScores || []).filter((c) => allowedIds.has(c.studentId)),
      schoolScoreAuditLogs: isStaff
        ? (db.schoolScoreAuditLogs || []).slice(0, 250)
        : (db.schoolScoreAuditLogs || [])
            .filter((l) => allowedIds.has(l.studentId))
            .slice(0, 60),
      gradebookUploadSessions: isStaff
        ? (db.gradebookUploadSessions || []).slice(0, 150)
        : (db.gradebookUploadSessions || [])
            .filter((s) => allowedIds.has(s.studentId))
            .slice(0, 40),
      interventionAlerts: isStaff
        ? (db.interventionAlerts || []).slice(0, 200)
        : (db.interventionAlerts || [])
            .filter((a) => allowedIds.has(a.studentId))
            .slice(0, 40),
      pendingGradebookUploads: isStaff
        ? (db.pendingGradebookUploads || []).slice(0, 100)
        : (db.pendingGradebookUploads || [])
            .filter((p) => allowedIds.has(p.studentId))
            .slice(0, 20),
      schools: sanitizeSchoolCatalog(db.schools),
      examArchives: isStaff
        ? (db.examArchives || []).slice(0, 250)
        : (db.examArchives || [])
            .filter((a) => allowedIds.has(a.studentId))
            .slice(0, 80)
            .map((a) => ({
              ...a,
              folderPath: '',
              csvContent: undefined,
              imageHash: undefined,
              aiConfidence: undefined,
            })),
      scoreAuditLogs: isStaff ? (db.scoreAuditLogs || []).slice(0, 200) : [],
      timetableChanges: (() => {
        if (isManagerUser) return (db.timetableChanges || []).slice(0, 60);
        if (isTeacherUser && user!.linkedTeacherId) {
          return (db.timetableChanges || [])
            .filter((ev) => ev.affectedTeacherIds.includes(user!.linkedTeacherId!))
            .slice(0, 40);
        }
        const myClasses = new Set(
          (db.students || [])
            .filter((s) => allowedIds.has(s.id))
            .map((s) => String(s.centerClass || '').toLowerCase()),
        );
        return (db.timetableChanges || [])
          .filter((ev) => {
            const c1 = String(ev.after?.centerClass || '').toLowerCase();
            const c2 = String(ev.before?.centerClass || '').toLowerCase();
            return (c1 && myClasses.has(c1)) || (c2 && myClasses.has(c2));
          })
          .slice(0, 30);
      })(),
      timetableChangeAcks: isStaff
        ? (db.timetableChangeAcks || []).slice(0, 300)
        : (db.timetableChangeAcks || []).filter((a) => a.userId === user!.id).slice(0, 60),
      schoolSchedules: isStaff
        ? (db.schoolSchedules || []).slice(0, 250)
        : (db.schoolSchedules || []).filter((s) => allowedIds.has(s.studentId)).slice(0, 80),
      classExamAssignments: (() => {
        if (isStaff) return (db.classExamAssignments || []).slice(0, 120);
        const myClasses = new Set(
          (db.students || [])
            .filter((s) => allowedIds.has(s.id))
            .map((s) => String(s.centerClass || '').toLowerCase()),
        );
        return (db.classExamAssignments || [])
          .filter((a) => myClasses.has(String(a.targetClass || '').toLowerCase()))
          .map((a) => ({
            ...a,
            submissions: (a.submissions || []).filter((sub) => allowedIds.has(sub.studentId)),
          }))
          .slice(0, 40);
      })(),
    });
  }


  return null;
}
