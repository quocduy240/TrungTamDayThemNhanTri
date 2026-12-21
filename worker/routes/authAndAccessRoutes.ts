import {
  type WorkerRouteContext,
  ADMIN_EMAIL,
  DEMO_ACCOUNTS,
  getAllowedStudentIds,
  nowFormatted,
  getPolicy,
  appendAuditLog,
  studentMatchesPhone,
  studentMatchesSecret,
} from './routeContext.ts';
import { maskPhoneVN, normalizePhoneVN } from '../../src/lib/identityPolicy.ts';
import type { AuthUser, UserRole } from '../../src/types.ts';
import { hashPasscode, isWorkerRateLimited, isWorkerRateLimitedDistributed, revokeToken, signToken, timingSafeEqual, timingSafeStringEqual, verifyPasscode } from '../lib/security.ts';

export async function handleAuthAndAccessRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // 2. AUTH ROUTES
  if (method === 'POST' && pathname === '/api/v1/auth/logout') {
    const header = request.headers.get('Authorization') || '';
    if (header.startsWith('Bearer ')) {
      await revokeToken(header.slice(7).trim(), env);
    }
    return json({ ok: true, revoked: true });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/role-session') {
    if (await isWorkerRateLimitedDistributed(request, env, 'role-session', 10, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử xác thực quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    if (db.productionMode !== false || env.ALLOW_DEMO_LOGIN === 'false' || !policy.allowDemoPreview) {
      return json(
        { error: 'Hệ thống đang vận hành chính thức trên Cloudflare (đã tắt hoàn toàn chế độ Demo/Mockdata). Vui lòng đăng nhập bằng Gmail, SĐT/PIN Phụ huynh hoặc Mã Học sinh.' },
        403,
      );
    }
    const body = await readJson<{ role?: string; passcode?: string }>();
    const role = String(body.role || '').toUpperCase() as UserRole;
    if (role === 'SUPER_ADMIN') {
      return json({ error: 'Tài khoản SuperAdmin bắt buộc xác thực bằng Gmail chính thức.' }, 403);
    }
    const account = DEMO_ACCOUNTS[role];
    if (!account) return json({ error: 'Vai trò không hợp lệ.' }, 400);

    // Require admin passcode verification for ALL privileged staff roles (ADMIN, MANAGER, TEACHER)
    if (role === 'ADMIN' || role === 'MANAGER' || role === 'TEACHER') {
      const envPass = env.ADMIN_PASSCODE?.trim();
      const submitted = typeof body.passcode === 'string' ? body.passcode : '';
      if (envPass) {
        if (!submitted || !(await timingSafeStringEqual(submitted, envPass))) {
          return json(
            {
              error: 'Vai trò nội bộ yêu cầu xác thực bằng Gmail hoặc nhập mật khẩu Quản trị viên.',
              requiresPasscode: true,
            },
            401,
          );
        }
      } else if (db.adminPasscodeHash) {
        const ok = submitted ? await verifyPasscode(submitted, db.adminPasscodeHash) : false;
        if (!ok) {
          return json({ error: 'Mật khẩu Quản trị viên không chính xác.', requiresPasscode: true }, 401);
        }
      } else {
        return json(
          {
            error: 'Hệ thống chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập bằng Gmail hoặc thiết lập mật khẩu Quản trị lần đầu.',
            requiresPasscode: true,
            needsAdminClaim: true,
          },
          401,
        );
      }
    }

    const demoUser: AuthUser = { ...account, loginChannel: 'DEMO' };
    const token = await signToken(demoUser, env);
    return json({ token, user: demoUser });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/parent-login') {
    if (isWorkerRateLimited(request, 'parent-login', 8, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    if (!policy.allowParentPhoneLogin) {
      return json(
        { error: 'Đăng nhập Phụ huynh bằng Số điện thoại hiện đang tạm tắt. Vui lòng đăng nhập bằng Gmail đã đăng ký.' },
        403,
      );
    }
    const b = await readJson<{ phone?: string; secret?: string }>();
    const normPhone = normalizePhoneVN(typeof b.phone === 'string' ? b.phone : '');
    const secret = typeof b.secret === 'string' ? b.secret.trim() : '';
    if (normPhone.length < 8) {
      return json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' }, 400);
    }
    if (policy.requireParentPinOrCode && secret.length < 4) {
      return json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh của con.' }, 400);
    }
    const matched = db.students.filter(
      (s) => s.accessStatus !== 'LOCKED' && studentMatchesPhone(s, normPhone),
    );
    const secretOk =
      matched.length > 0 &&
      (!policy.requireParentPinOrCode || matched.some((s) => studentMatchesSecret(s, secret)));

    if (!secretOk) {
      appendAuditLog(db, {
        actorEmail: maskPhoneVN(normPhone),
        actorRole: 'GUEST',
        action: 'LOGIN_DENIED',
        targetLabel: `Cổng Phụ huynh (${maskPhoneVN(normPhone)})`,
        detail: 'Sai SĐT / Mã PIN hoặc hồ sơ học sinh đang tạm khóa.',
      });
      await saveState(env, db);
      return json(
        { error: `Số điện thoại hoặc Mã PIN / Mã học sinh chưa chính xác, hoặc hồ sơ đang tạm khóa. Liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
        401,
      );
    }

    const primary = matched[0];
    const nowStr = nowFormatted();
    matched.forEach((s) => {
      s.lastLoginAt = nowStr;
    });
    const parentUser: AuthUser = {
      id: `par-${normPhone}`,
      name: primary.parentName || `Phụ huynh (${maskPhoneVN(normPhone)})`,
      email: primary.parentEmails?.[0] || `${maskPhoneVN(normPhone)} · Zalo`,
      role: 'PARENT',
      linkedStudentId: primary.id,
      linkedStudentIds: matched.map((s) => s.id),
      loginChannel: 'PARENT_PHONE',
    };
    appendAuditLog(db, {
      actorEmail: maskPhoneVN(normPhone),
      actorRole: 'PARENT',
      action: 'LOGIN_SUCCESS',
      targetLabel: `${parentUser.name} (${matched.length} học sinh)`,
      detail: `Đăng nhập Cổng Phụ huynh bằng SĐT + ${policy.requireParentPinOrCode ? 'PIN/Mã HS' : 'SĐT'}.`,
    });
    await saveState(env, db);
    const token = await signToken(parentUser, env);
    return json({ token, user: parentUser, matchedCount: matched.length });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/student-login') {
    if (isWorkerRateLimited(request, 'student-login', 10, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử vào lớp quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const db = await loadState(env);
    const policy = getPolicy(db);
    const b = await readJson<{
      method?: string;
      studentCode?: string;
      phoneLast4?: string;
      phone?: string;
      secret?: string;
      studentId?: string;
    }>();
    const loginMethod = String(b.method || 'STUDENT_CODE').toUpperCase();

    if (loginMethod === 'STUDENT_CODE') {
      if (!policy.allowStudentCodeLogin) {
        return json({ error: 'Đăng nhập bằng Mã số học sinh hiện đang tạm tắt. Vui lòng chọn phương thức khác.' }, 403);
      }
      const code = String(b.studentCode || '').trim().toUpperCase();
      const phoneLast4 = String(b.phoneLast4 || '').replace(/\D/g, '');
      if (code.length < 4) {
        return json({ error: 'Vui lòng nhập Mã số học sinh hợp lệ (VD: NT-6A1-01 hoặc NT6A1H).' }, 400);
      }
      const student = db.students.find(
        (s) =>
          s.code.trim().toUpperCase() === code ||
          (s.parentLinkCode && s.parentLinkCode.trim().toUpperCase() === code),
      );
      if (!student || student.accessStatus === 'LOCKED') {
        appendAuditLog(db, {
          actorEmail: code,
          actorRole: 'GUEST',
          action: 'LOGIN_DENIED',
          targetLabel: `Vào lớp bằng Mã HS (${code})`,
          detail: 'Không tìm thấy Mã HS hoặc tài khoản học sinh đang bị khóa.',
        });
        await saveState(env, db);
        return json(
          { error: `Mã số học sinh chưa chính xác hoặc hồ sơ đang tạm khóa. Vui lòng hỏi Giáo viên hoặc liên hệ ${db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)'}.` },
          401,
        );
      }
      if (policy.requirePhoneLast4ForStudentCode) {
        const p1 = normalizePhoneVN(student.parentPhone);
        const p2 = normalizePhoneVN(student.parentSecondaryPhone);
        const okLast4 = phoneLast4.length === 4 && (p1.endsWith(phoneLast4) || (p2.length >= 4 && p2.endsWith(phoneLast4)));
        if (!okLast4) {
          return json(
            { error: 'Vui lòng nhập đúng 4 số cuối điện thoại Phụ huynh để xác nhận vào lớp.', requiresPhoneLast4: true },
            401,
          );
        }
      }
      student.lastLoginAt = nowFormatted();
      const studentUser: AuthUser = {
        id: `stu-${student.id}`,
        name: `${student.fullName} (${student.centerClass})`,
        email: student.studentEmail || `${student.code.toLowerCase()}@student.daythemnhantri.com`,
        role: 'STUDENT',
        linkedStudentId: student.id,
        linkedStudentIds: [student.id],
        loginChannel: 'STUDENT_CODE',
      };
      appendAuditLog(db, {
        actorEmail: student.code,
        actorRole: 'STUDENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${student.fullName} (${student.centerClass})`,
        detail: 'Học sinh vào lớp bằng Mã số học sinh.',
      });
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      const { accessPin: _omitPin, ...safeStudent } = student;
      return json({ token, user: studentUser, student: safeStudent });
    }

    if (loginMethod === 'PARENT_PHONE') {
      if (!policy.allowStudentParentPhoneLogin) {
        return json({ error: 'Vào lớp bằng SĐT Phụ huynh hiện đang tạm tắt. Em hãy dùng Mã số học sinh hoặc Gmail.' }, 403);
      }
      const normPhone = normalizePhoneVN(typeof b.phone === 'string' ? b.phone : '');
      const secret = typeof b.secret === 'string' ? b.secret.trim() : '';
      const requestedStudentId = typeof b.studentId === 'string' ? b.studentId.trim() : '';
      if (normPhone.length < 8) {
        return json({ error: 'Vui lòng nhập số điện thoại Phụ huynh hợp lệ (10 chữ số).' }, 400);
      }
      if (policy.requireParentPinOrCode && secret.length < 4) {
        return json({ error: 'Vui lòng nhập Mã PIN gia đình hoặc Mã số học sinh.' }, 400);
      }
      const matched = db.students.filter(
        (s) => s.accessStatus !== 'LOCKED' && studentMatchesPhone(s, normPhone),
      );
      const secretOk =
        matched.length > 0 &&
        (!policy.requireParentPinOrCode || matched.some((s) => studentMatchesSecret(s, secret)));
      if (!secretOk) {
        return json({ error: 'SĐT Phụ huynh hoặc Mã PIN chưa chính xác, hoặc tài khoản học sinh đang tạm khóa.' }, 401);
      }
      if (matched.length > 1 && !requestedStudentId) {
        return json({
          requiresChildSelection: true,
          candidates: matched.map((s) => ({
            id: s.id,
            code: s.code,
            fullName: s.fullName,
            centerClass: s.centerClass,
            grade: s.grade,
            school: s.school,
          })),
        });
      }
      const chosen = requestedStudentId ? matched.find((s) => s.id === requestedStudentId) : matched[0];
      if (!chosen) return json({ error: 'Học sinh được chọn không khớp với SĐT phụ huynh này.' }, 400);
      chosen.lastLoginAt = nowFormatted();
      const studentUser: AuthUser = {
        id: `stu-${chosen.id}`,
        name: `${chosen.fullName} (${chosen.centerClass})`,
        email: chosen.studentEmail || `${chosen.code.toLowerCase()}@student.daythemnhantri.com`,
        role: 'STUDENT',
        linkedStudentId: chosen.id,
        linkedStudentIds: [chosen.id],
        loginChannel: 'PARENT_PHONE',
      };
      appendAuditLog(db, {
        actorEmail: maskPhoneVN(normPhone),
        actorRole: 'STUDENT',
        action: 'LOGIN_SUCCESS',
        targetLabel: `${chosen.fullName} (${chosen.centerClass})`,
        detail: 'Học sinh vào lớp bằng SĐT Phụ huynh đã xác thực.',
      });
      await saveState(env, db);
      const token = await signToken(studentUser, env);
      const { accessPin: _omitPin, ...safeStudent } = chosen;
      return json({ token, user: studentUser, student: safeStudent });
    }

    return json({ error: 'Phương thức vào lớp không hợp lệ.' }, 400);
  }

  if (method === 'POST' && pathname === '/api/v1/auth/admin-login') {
    if (await isWorkerRateLimitedDistributed(request, env, 'admin-login', 8, 10 * 60_000)) {
      return json({ error: 'Bạn đã thử mật khẩu quản trị quá nhiều lần. Vui lòng thử lại sau 10 phút.' }, 429);
    }
    const db = await loadState(env);
    const envPass = env.ADMIN_PASSCODE?.trim();
    const body = await readJson<{ passcode?: string }>();
    const submitted = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!envPass && !db.adminPasscodeHash) {
      return json(
        {
          error: 'Chưa thiết lập mật khẩu Quản trị viên. Vui lòng đăng nhập Gmail chính thức hoặc tạo mật khẩu quản trị lần đầu.',
          needsAdminClaim: true,
        },
        401,
      );
    }
    const valid = envPass
      ? Boolean(
          submitted &&
            timingSafeEqual(new TextEncoder().encode(submitted), new TextEncoder().encode(envPass)),
        )
      : Boolean(submitted && db.adminPasscodeHash && (await verifyPasscode(submitted, db.adminPasscodeHash)));
    if (!valid) {
      return json({ error: 'Mật khẩu Quản trị viên không chính xác.' }, 401);
    }
    const adminUser: AuthUser = {
      id: 'admin-local-ops',
      name: 'Admin Quản trị Vận hành',
      email: ADMIN_EMAIL,
      role: 'ADMIN',
      authProvider: 'LOCAL_SESSION',
      loginChannel: 'STAFF_GMAIL',
    };
    appendAuditLog(db, {
      actorEmail: adminUser.email,
      actorRole: 'ADMIN',
      action: 'LOGIN_SUCCESS',
      targetLabel: 'Quản trị CMS (Mật khẩu nội bộ)',
      detail: 'Đăng nhập quản trị chính thức bằng mật khẩu Quản trị viên.',
    });
    await saveState(env, db);
    const token = await signToken(adminUser, env);
    return json({ token, user: adminUser });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/admin-claim') {
    if (await isWorkerRateLimitedDistributed(request, env, 'admin-claim', 6, 15 * 60_000)) {
      return json({ error: 'Thử quá nhiều lần. Vui lòng thử lại sau 15 phút.' }, 429);
    }
    if (env.ADMIN_PASSCODE?.trim()) {
      return json({ error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường ADMIN_PASSCODE.' }, 409);
    }
    const db = await loadState(env);
    if (db.adminPasscodeHash) {
      return json({ error: 'Mật khẩu quản trị đã được thiết lập trước đó.' }, 409);
    }
    const body = await readJson<{ passcode?: string }>();
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 6) {
      return json({ error: 'Mật khẩu quản trị cần tối thiểu 6 ký tự.' }, 400);
    }
    db.adminPasscodeHash = await hashPasscode(passcode);
    const adminUser: AuthUser = {
      id: 'admin-local-ops',
      name: 'Admin Quản trị Vận hành',
      email: ADMIN_EMAIL,
      role: 'ADMIN',
      authProvider: 'LOCAL_SESSION',
      loginChannel: 'STAFF_GMAIL',
    };
    await saveState(env, db);
    const token = await signToken(adminUser, env);
    return json({ token, user: adminUser, claimed: true });
  }

  if (method === 'POST' && pathname === '/api/v1/auth/link-student') {
    const denied = requireRole();
    if (denied) return denied;
    if (isWorkerRateLimited(request, 'link-student', 8, 5 * 60_000)) {
      return json({ error: 'Bạn đã thử liên kết học sinh quá nhiều lần. Vui lòng thử lại sau 5 phút.' }, 429);
    }
    const b = await readJson<{ linkCode?: string; verifySecret?: string; pin?: string; phoneLast4?: string }>();
    const code = String(b.linkCode || '').trim().toUpperCase();
    const verifySecret = String(b.verifySecret || b.pin || b.phoneLast4 || '').trim().toUpperCase();
    if (!code || code.length < 4) {
      return json({ error: 'Vui lòng nhập Mã liên kết Phụ huynh hợp lệ (VD: NT7A1T).' }, 400);
    }
    const db = await loadState(env);
    const student = db.students.find(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        ((s.parentLinkCode && s.parentLinkCode.toUpperCase() === code) || s.code.toUpperCase() === code),
    );
    if (!student) {
      return json({ error: 'Không tìm thấy học sinh khớp với mã liên kết này hoặc hồ sơ đang tạm khóa.' }, 404);
    }
    const isStaffCaller =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    const userEmailLower = (user!.email || '').toLowerCase();
    const emailPreRegistered =
      Boolean(userEmailLower) &&
      ((student.parentEmails || []).some((e) => e.toLowerCase() === userEmailLower) ||
        (student.studentEmail && student.studentEmail.toLowerCase() === userEmailLower));
    if (!isStaffCaller && !emailPreRegistered) {
      const digits4 = verifySecret.replace(/\D/g, '');
      const p1 = normalizePhoneVN(student.parentPhone);
      const p2 = normalizePhoneVN(student.parentSecondaryPhone);
      const matchesPin = Boolean(student.accessPin && verifySecret === student.accessPin.trim().toUpperCase());
      const matchesPhoneLast4 =
        digits4.length === 4 && (p1.endsWith(digits4) || (p2.length >= 4 && p2.endsWith(digits4)));
      if (!matchesPin && !matchesPhoneLast4) {
        return json(
          {
            error: 'Để bảo mật hồ sơ con, vui lòng nhập kèm Mã PIN gia đình hoặc 4 số cuối SĐT Phụ huynh đã đăng ký.',
            requiresVerification: true,
          },
          401,
        );
      }
    }
    const mergedIds = Array.from(new Set([...getAllowedStudentIds(user), student.id]));
    const updatedUser: AuthUser = {
      ...user!,
      linkedStudentId: user!.linkedStudentId || student.id,
      linkedStudentIds: mergedIds,
    };
    const token = await signToken(updatedUser, env);
    const { accessPin: _omitPin, ...safeStudent } = student;
    return json({ token, user: updatedUser, student: safeStudent });
  }

  if (method === 'GET' && pathname === '/api/v1/auth/me') {
    const denied = requireRole();
    if (denied) return denied;
    return json({ user });
  }


  return null;
}
