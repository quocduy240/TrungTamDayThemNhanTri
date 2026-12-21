import {
  type WorkerRouteContext,
  SUPER_ADMIN_EMAIL,
  isBootstrappedAdminEmail,
  nowFormatted,
  getPolicy,
  appendAuditLog,
  sanitizeEmailList,
} from './routeContext.ts';
import firebaseConfig from '../../firebase-applet-config.json';
import { canStudentUsePersonalGmail, normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import { calculateTuitionBreakdown, getStudentsInFamily } from '../../src/lib/tuitionCalculator.ts';
import { applyGmailBulkMerge, createGmailAccessBackup, deleteD1RoleInvite, ensureDomainCollections, findD1RegisteredUser, findD1RoleInvite, isD1RegisteredUserBlocked, quickToggleGmailAccess, restoreGmailAccessBackup, updateD1RegisteredUser, upsertD1RegisteredUserOnLogin, upsertD1RoleInvite, type BulkMergeOperationInput } from '../../src/lib/domainMutations.ts';
import type { AuthUser, BillingCycle, FamilyProfile, TuitionRecord, UserRole } from '../../src/types.ts';
import { isWorkerRateLimited, signToken } from '../lib/security.ts';

export async function handleAuthBridgeAndRbacRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  if (method === 'POST' && pathname === '/api/v1/auth/firebase-bridge') {
    if (isWorkerRateLimited(request, 'firebase-bridge', 15, 5 * 60_000)) {
      return json({ error: 'Bạn đã gửi quá nhiều yêu cầu xác thực Gmail. Vui lòng thử lại sau vài phút.' }, 429);
    }
    const body = await readJson<{
      idToken?: string;
      requestedRole?: string;
      portalIntent?: string;
      studentId?: string;
    }>();
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    if (!idToken) return json({ error: 'Thiếu Firebase ID token.' }, 401);

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!lookupRes.ok) {
      return json({ error: 'Token Gmail Firebase không hợp lệ.' }, 401);
    }
    const lookupData = (await lookupRes.json()) as {
      users?: { localId: string; email?: string; emailVerified?: boolean; displayName?: string; photoUrl?: string }[];
    };
    const fb = lookupData.users?.[0];
    if (!fb || !fb.email || !fb.emailVerified) {
      return json({ error: 'Tài khoản Gmail chưa được xác minh.' }, 401);
    }

    const db = await loadState(env);
    const policy = getPolicy(db);
    const email = fb.email.toLowerCase();
    const portalIntent = String(body.portalIntent || 'AUTO').toUpperCase();
    const requestedStudentId = typeof body.studentId === 'string' ? body.studentId.trim() : '';

    if (isD1RegisteredUserBlocked(db, fb.localId, email, SUPER_ADMIN_EMAIL)) {
      return json(
        {
          error: `Tài khoản Gmail ${email} hiện đang bị tạm khóa bởi Quản trị viên. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.`,
        },
        403,
      );
    }

    const recordLoginProfile = (u: AuthUser) => {
      upsertD1RegisteredUserOnLogin(db, {
        uid: fb.localId,
        email,
        displayName: u.name || fb.displayName || email.split('@')[0],
        photoURL: fb.photoUrl,
        role: u.role,
        linkedStudentId: u.linkedStudentId,
        linkedStudentIds: u.linkedStudentIds,
        linkedTeacherId: u.linkedTeacherId,
      });
    };

    if (email === SUPER_ADMIN_EMAIL || isBootstrappedAdminEmail(email)) {
      const role: UserRole = email === SUPER_ADMIN_EMAIL ? 'SUPER_ADMIN' : 'ADMIN';
      const staffUser: AuthUser = {
        id: fb.localId,
        name: fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(staffUser);
      await saveState(env, db);
      const token = await signToken(staffUser, env);
      return json({ token, user: staffUser });
    }

    const registeredProfile = findD1RegisteredUser(db, fb.localId, email);
    const invitedRoleDoc = findD1RoleInvite(db, email);

    const staffInvitedRole =
      registeredProfile && (registeredProfile.role === 'ADMIN' || registeredProfile.role === 'MANAGER')
        ? registeredProfile.role
        : invitedRoleDoc && (invitedRoleDoc.role === 'ADMIN' || invitedRoleDoc.role === 'MANAGER')
          ? invitedRoleDoc.role
          : null;

    if (staffInvitedRole && portalIntent !== 'PARENT' && portalIntent !== 'STUDENT') {
      const staffUser: AuthUser = {
        id: fb.localId,
        name: invitedRoleDoc?.displayName || registeredProfile?.displayName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: staffInvitedRole,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(staffUser);
      await saveState(env, db);
      const token = await signToken(staffUser, env);
      return json({ token, user: staffUser });
    }

    const teacherMatch = db.teachers.find((t) => t.email && t.email.toLowerCase() === email);
    const teacherByInvite =
      !teacherMatch &&
      (registeredProfile?.role === 'TEACHER' || invitedRoleDoc?.role === 'TEACHER')
        ? db.teachers.find(
            (t) =>
              t.id === (registeredProfile?.linkedTeacherId || invitedRoleDoc?.linkedTeacherId),
          )
        : undefined;

    if (
      (teacherMatch || teacherByInvite || registeredProfile?.role === 'TEACHER' || invitedRoleDoc?.role === 'TEACHER') &&
      portalIntent !== 'PARENT' &&
      portalIntent !== 'STUDENT'
    ) {
      const matchedTeacher = teacherMatch || teacherByInvite;
      const teacherUser: AuthUser = {
        id: fb.localId,
        name: matchedTeacher?.name || invitedRoleDoc?.displayName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'TEACHER',
        linkedTeacherId: matchedTeacher?.id || registeredProfile?.linkedTeacherId || invitedRoleDoc?.linkedTeacherId,
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STAFF_GMAIL',
      };
      recordLoginProfile(teacherUser);
      await saveState(env, db);
      const token = await signToken(teacherUser, env);
      return json({ token, user: teacherUser });
    }

    const parentMatches = db.students.filter(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        Array.isArray(s.parentEmails) &&
        s.parentEmails.some((e) => e.toLowerCase() === email),
    );
    const studentMatch = db.students.find(
      (s) => s.studentEmail && s.studentEmail.toLowerCase() === email,
    );

    if (portalIntent === 'PARENT') {
      if (!policy.allowParentGmailLogin) {
        return json({ error: 'Đăng nhập Phụ huynh bằng Gmail đang tạm tắt bởi SuperAdmin. Vui lòng dùng SĐT + Mã PIN.' }, 403);
      }
      if (parentMatches.length === 0) {
        return json(
          { error: `Gmail ${email} chưa được đăng ký trong hồ sơ Phụ huynh tại Nhân Trí. Vui lòng nhắn Zalo ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
          403,
        );
      }
      const nowStr = nowFormatted();
      parentMatches.forEach((s) => {
        s.lastLoginAt = nowStr;
      });
      const parentUser: AuthUser = {
        id: fb.localId,
        name: parentMatches[0].parentName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'PARENT',
        linkedStudentId: parentMatches[0].id,
        linkedStudentIds: parentMatches.map((s) => s.id),
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'PARENT_GMAIL',
      };
      appendAuditLog(db, {
        actorEmail: email,
        actorRole: 'PARENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${parentUser.name} (${parentMatches.length} học sinh)`,
        detail: 'Phụ huynh đăng nhập bằng Gmail đã đăng ký.',
      });
      recordLoginProfile(parentUser);
      await saveState(env, db);
      const token = await signToken(parentUser, env);
      return json({ token, user: parentUser });
    }

    if (portalIntent === 'STUDENT') {
      if (studentMatch) {
        if (studentMatch.accessStatus === 'LOCKED') {
          return json({ error: `Tài khoản học sinh này đang bị tạm khóa. Vui lòng liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` }, 403);
        }
        if (!canStudentUsePersonalGmail(studentMatch, policy)) {
          return json(
            {
              error: `Học sinh Lớp ${studentMatch.grade} chưa đủ ngưỡng dùng Gmail cá nhân (áp dụng từ Lớp ${policy.minGradeForPersonalGmail} trở lên). Em hãy vào lớp bằng Mã số học sinh, SĐT/Gmail Phụ huynh, hoặc nhờ Quản trị viên bật ngoại lệ.`,
            },
            403,
          );
        }
        studentMatch.lastLoginAt = nowFormatted();
        const studentUser: AuthUser = {
          id: fb.localId,
          name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
          email,
          photoURL: fb.photoUrl,
          role: 'STUDENT',
          linkedStudentId: studentMatch.id,
          linkedStudentIds: [studentMatch.id],
          authProvider: 'GOOGLE_FIREBASE',
          loginChannel: 'STUDENT_GMAIL',
        };
        appendAuditLog(db, {
          actorEmail: email,
          actorRole: 'STUDENT',
          action: 'LOGIN_SUCCESS',
          targetLabel: `${studentMatch.fullName} (${studentMatch.centerClass})`,
          detail: `Học sinh vào lớp bằng Gmail cá nhân (Lớp ${studentMatch.grade}).`,
        });
        recordLoginProfile(studentUser);
        await saveState(env, db);
        const token = await signToken(studentUser, env);
        return json({ token, user: studentUser });
      }
      if (parentMatches.length > 0) {
        if (!policy.allowStudentParentGmailLogin) {
          return json({ error: 'Vào lớp bằng Gmail Phụ huynh đang tạm tắt. Em hãy dùng Mã số học sinh.' }, 403);
        }
        if (parentMatches.length > 1 && !requestedStudentId) {
          return json({
            requiresChildSelection: true,
            candidates: parentMatches.map((s) => ({
              id: s.id,
              code: s.code,
              fullName: s.fullName,
              centerClass: s.centerClass,
              grade: s.grade,
              school: s.school,
            })),
          });
        }
        const chosen = requestedStudentId
          ? parentMatches.find((s) => s.id === requestedStudentId) || parentMatches[0]
          : parentMatches[0];
        chosen.lastLoginAt = nowFormatted();
        const studentUser: AuthUser = {
          id: fb.localId,
          name: `${chosen.fullName} (${chosen.centerClass})`,
          email,
          photoURL: fb.photoUrl,
          role: 'STUDENT',
          linkedStudentId: chosen.id,
          linkedStudentIds: [chosen.id],
          authProvider: 'GOOGLE_FIREBASE',
          loginChannel: 'PARENT_GMAIL',
        };
        appendAuditLog(db, {
          actorEmail: email,
          actorRole: 'STUDENT',
          action: 'LOGIN_SUCCESS',
          targetLabel: `${chosen.fullName} (${chosen.centerClass})`,
          detail: 'Học sinh vào lớp thông qua Gmail Phụ huynh đã đăng ký.',
        });
        recordLoginProfile(studentUser);
        await saveState(env, db);
        const token = await signToken(studentUser, env);
        return json({ token, user: studentUser });
      }
      return json(
        { error: `Gmail ${email} chưa được liên kết với hồ sơ Học sinh hoặc Phụ huynh tại Nhân Trí. Liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
        403,
      );
    }

    if (parentMatches.length > 0) {
      const parentUser: AuthUser = {
        id: fb.localId,
        name: parentMatches[0].parentName || fb.displayName || email.split('@')[0],
        email,
        photoURL: fb.photoUrl,
        role: 'PARENT',
        linkedStudentId: parentMatches[0].id,
        linkedStudentIds: parentMatches.map((s) => s.id),
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'PARENT_GMAIL',
      };
      recordLoginProfile(parentUser);
      await saveState(env, db);
      const token = await signToken(parentUser, env);
      return json({ token, user: parentUser });
    }

    if (studentMatch && studentMatch.accessStatus !== 'LOCKED' && canStudentUsePersonalGmail(studentMatch, policy)) {
      const studentUser: AuthUser = {
        id: fb.localId,
        name: `${studentMatch.fullName} (${studentMatch.centerClass})`,
        email,
        photoURL: fb.photoUrl,
        role: 'STUDENT',
        linkedStudentId: studentMatch.id,
        linkedStudentIds: [studentMatch.id],
        authProvider: 'GOOGLE_FIREBASE',
        loginChannel: 'STUDENT_GMAIL',
      };
      recordLoginProfile(studentUser);
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      return json({ token, user: studentUser });
    }

    const fallbackRole: UserRole =
      registeredProfile?.role || invitedRoleDoc?.role || 'STUDENT';
    const fallbackLinkedStudentId =
      registeredProfile?.linkedStudentId || invitedRoleDoc?.linkedStudentId;
    const bridgedUser: AuthUser = {
      id: fb.localId,
      name: invitedRoleDoc?.displayName || registeredProfile?.displayName || fb.displayName || email.split('@')[0],
      email,
      photoURL: fb.photoUrl,
      role: fallbackRole,
      linkedStudentId: fallbackLinkedStudentId,
      linkedStudentIds: fallbackLinkedStudentId ? [fallbackLinkedStudentId] : undefined,
      authProvider: 'GOOGLE_FIREBASE',
      loginChannel: fallbackRole === 'PARENT' ? 'PARENT_GMAIL' : 'STUDENT_GMAIL',
    };
    recordLoginProfile(bridgedUser);
    await saveState(env, db);
    const token = await signToken(bridgedUser, env);
    return json({ token, user: bridgedUser });
  }

  // 8B. MULTI-CHILD FAMILY BILLING & 12-MONTH RECALCULATION (ADMIN+)
  if (method === 'POST' && pathname === '/api/v1/families') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const parentName = String(b.parentName || '').trim();
    const parentPhone = normalizePhoneVN(String(b.parentPhone || ''));
    if (parentName.length < 2 || parentPhone.length < 8) {
      return json({ error: 'Vui lòng nhập tên phụ huynh và SĐT hợp lệ.' }, 400);
    }
    const existing = db.families.find((f) => normalizePhoneVN(f.parentPhone) === parentPhone);
    if (existing) return json({ error: 'Hồ sơ gia đình cho SĐT này đã tồn tại.', family: existing }, 409);
    const family: FamilyProfile = {
      id: `fam-${Date.now()}`,
      parentName: parentName.slice(0, 120),
      parentPhone,
      parentEmails: sanitizeEmailList(b.parentEmails),
      siblingDiscountPercent: Math.max(0, Math.min(30, Number(b.siblingDiscountPercent) || 5)),
      defaultBillingCycle: b.defaultBillingCycle === 'ANNUAL_12M' ? 'ANNUAL_12M' : 'MONTHLY',
      note: b.note ? String(b.note).trim().slice(0, 300) : undefined,
    };
    db.families.unshift(family);
    db.students.forEach((s) => {
      if (normalizePhoneVN(s.parentPhone) === parentPhone) s.familyId = family.id;
    });
    await saveState(env, db);
    return json({ family }, 201);
  }

  const familyIdMatch = pathname.match(/^\/api\/v1\/families\/([^/]+)$/);
  if (method === 'PATCH' && familyIdMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const family = db.families.find((f) => f.id === familyIdMatch[1]);
    if (!family) return json({ error: 'Không tìm thấy hồ sơ gia đình.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.parentName === 'string' && b.parentName.trim().length >= 2) family.parentName = b.parentName.trim().slice(0, 120);
    if (b.parentEmails !== undefined) family.parentEmails = sanitizeEmailList(b.parentEmails);
    if (b.siblingDiscountPercent !== undefined) {
      family.siblingDiscountPercent = Math.max(0, Math.min(30, Number(b.siblingDiscountPercent) || 0));
    }
    if (b.defaultBillingCycle === 'MONTHLY' || b.defaultBillingCycle === 'ANNUAL_12M') {
      family.defaultBillingCycle = b.defaultBillingCycle;
    }
    if (typeof b.note === 'string') family.note = b.note.trim().slice(0, 300) || undefined;

    const updatedInvoices: TuitionRecord[] = [];
    if (b.recalculateInvoices) {
      const famStudents = getStudentsInFamily(family, db.students);
      const famStudentIds = new Set(famStudents.map((s) => s.id));
      const annualPct = Math.max(0, Math.min(30, Number(b.annualDiscountPercent) || 10));

      db.tuition.forEach((inv) => {
        if (!famStudentIds.has(inv.studentId) || inv.status === 'PAID') return;
        const oldMonths = inv.monthsCount && inv.monthsCount > 0 ? inv.monthsCount : 1;
        const baseMonthly = Math.round(inv.baseAmount / oldMonths);
        const boardingMonthly = Math.round(inv.boardingAmount / oldMonths);
        const shuttleMonthly = Math.round(inv.shuttleAmount / oldMonths);
        const cycle: BillingCycle = b.applyDefaultCycle ? family.defaultBillingCycle : inv.billingCycle || 'MONTHLY';
        const calc = calculateTuitionBreakdown({
          baseMonthly,
          boardingMonthly,
          shuttleMonthly,
          siblingDiscountPercent: family.siblingDiscountPercent,
          annualDiscountPercent: annualPct,
          billingCycle: cycle,
        });
        const notes: string[] = [];
        if (calc.siblingDiscountPercent > 0) notes.push(`-${calc.siblingDiscountPercent}% nhiều con`);
        if (calc.annualDiscountPercent > 0) notes.push(`-${calc.annualDiscountPercent}% đóng 12 tháng`);

        inv.familyId = family.id;
        inv.billingCycle = calc.billingCycle;
        inv.monthsCount = calc.monthsCount;
        inv.baseAmount = calc.baseAmount;
        inv.boardingAmount = calc.boardingAmount;
        inv.shuttleAmount = calc.shuttleAmount;
        inv.siblingDiscountPercent = calc.siblingDiscountPercent;
        inv.annualDiscountPercent = calc.annualDiscountPercent;
        inv.siblingDiscountAmount = calc.siblingDiscountAmount;
        inv.annualDiscountAmount = calc.annualDiscountAmount;
        inv.discountAmount = calc.discountAmount;
        inv.totalAmount = calc.totalAmount;
        inv.monthLabel =
          cycle === 'ANNUAL_12M'
            ? `Gói nguyên năm 12 tháng (${notes.join(' + ') || 'Chuẩn'})`
            : `Tháng 11/2026${notes.length ? ` (${notes.join(' + ')})` : ''}`;
        updatedInvoices.push(inv);
      });
    }
    await saveState(env, db);
    return json({ family, updatedInvoices });
  }


  // CLOUDFLARE D1-BACKED GMAIL RBAC DIRECTORY
  if (method === 'GET' && pathname === '/api/v1/rbac/directory') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    ensureDomainCollections(db);
    return json({
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  if (method === 'POST' && pathname === '/api/v1/rbac/invites') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = upsertD1RoleInvite(db, body, user!, isSuper);
    if (result.error) return json({ error: result.error }, 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_INVITE_UPSERT',
      targetLabel: `${result.invite!.email} (${result.invite!.role})`,
      detail: 'Cấp/cập nhật lời mời phân quyền Gmail trên CSDL D1.',
    });
    await saveState(env, db);
    return json({
      invite: result.invite,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  const delRbacInviteMatch = pathname.match(/^\/api\/v1\/rbac\/invites\/([^/]+)$/);
  if (method === 'DELETE' && delRbacInviteMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = deleteD1RoleInvite(db, decodeURIComponent(delRbacInviteMatch[1]), isSuper);
    if (result.error) return json({ error: result.error }, 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_INVITE_DELETE',
      targetLabel: result.email || '',
      detail: 'Thu hồi lời mời phân quyền Gmail trên CSDL D1.',
    });
    await saveState(env, db);
    return json({
      deleted: true,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }

  const patchRbacUserMatch = pathname.match(/^\/api\/v1\/rbac\/users\/([^/]+)$/);
  if (method === 'PATCH' && patchRbacUserMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const body = await readJson<Record<string, unknown>>();
    const isSuper = user!.role === 'SUPER_ADMIN';
    const result = updateD1RegisteredUser(
      db,
      decodeURIComponent(patchRbacUserMatch[1]),
      body,
      isSuper,
      SUPER_ADMIN_EMAIL,
    );
    if (result.error) return json({ error: result.error }, result.status || 400);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'RBAC_USER_UPDATE',
      targetLabel: `${result.user!.email} (${result.user!.role})`,
      detail: `Cập nhật tài khoản Gmail (active=${result.user!.active}).`,
    });
    await saveState(env, db);
    return json({
      user: result.user,
      users: db.registeredUsers || [],
      invites: db.roleInvites || [],
    });
  }


  // GMAIL PROVISIONING & BACKUPS
  if (method === 'POST' && pathname === '/api/v1/access/gmail-quick-toggle') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = quickToggleGmailAccess(db, b, user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ student: result.student });
  }

  if (method === 'POST' && pathname === '/api/v1/access/gmail-bulk-merge') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<BulkMergeOperationInput>();
    const summary = applyGmailBulkMerge(db, b, user!);
    await saveState(env, db);
    return json({ ...summary, gmailAccessBackups: db.gmailAccessBackups });
  }

  if (method === 'POST' && pathname === '/api/v1/access/gmail-backups') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const snapshot = createGmailAccessBackup(db, String(b.label || ''), user!);
    await saveState(env, db);
    return json({ snapshot, gmailAccessBackups: db.gmailAccessBackups }, 201);
  }

  const gbakRestoreMatch = pathname.match(/^\/api\/v1\/access\/gmail-backups\/([^/]+)\/restore$/);
  if (method === 'POST' && gbakRestoreMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const result = restoreGmailAccessBackup(db, gbakRestoreMatch[1], user!);
    if (result.error) return json({ error: result.error }, 404);
    await saveState(env, db);
    return json({ restoredCount: result.restoredCount, snapshot: result.snapshot });
  }


  return null;
}
