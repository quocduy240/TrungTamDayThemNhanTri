import {
  type WorkerRouteContext,
  getAllowedStudentIds,
  nowFormatted,
  todayIso,
  appendAuditLog,
} from './routeContext.ts';
import { studentBelongsToClass } from '../../src/lib/timetableEngine.ts';
import { computeQuickClassSnapshot, getVietnamClock } from '../../src/lib/quickClassEngine.ts';
import { ensureSystemPrintTemplates } from '../../src/lib/workspaceIntegrity.ts';
import type { ClassCheckInRecord, FeedbackTicket, PrintTemplate, PrintTemplateBlocks, PrintTemplateEntityType, PrintTemplateGroupBy, PrintTemplatePreset, TuitionRecord } from '../../src/types.ts';
import { convertTicketToStudentAndTuition, generateMonthlyTuitionBatch, type ConvertTicketInput } from '../../src/lib/operationsEngine.ts';
import { computeRetentionRadar, ensureReceiptOnTuition, generateProgressReportsBatch, reconcileBankTransactions, type BankTransactionInput } from '../../src/lib/lifecycleEngine.ts';
import { isWorkerRateLimited } from '../lib/security.ts';

export async function handleTuitionAndReportsRoutes(c: WorkerRouteContext): Promise<Response | null> {
  const { request, method, pathname, url, env, user, requireRole, readJson, json, loadState, saveState } = c;

  // 8. TUITION & REMINDERS (Admin-verified PAID only + Parent Transfer Confirmation)
  const payMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/pay$/);
  if (method === 'PATCH' && payMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === payMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu học phí.' }, 404);
    const b = await readJson<{ paymentMethod?: TuitionRecord['paymentMethod'] }>();
    rec.paidAmount = rec.totalAmount;
    rec.status = 'PAID';
    rec.paymentMethod = b.paymentMethod || 'VIETQR';
    rec.paidAt = todayIso();
    ensureReceiptOnTuition(db, rec);
    const rawPayVer = request.headers.get('x-expected-version');
    const expectedPayVersion =
      rawPayVer && Number.isInteger(Number(rawPayVer)) && Number(rawPayVer) > 0
        ? Number(rawPayVer)
        : undefined;
    const nextVersion = await saveState(env, db, expectedPayVersion);
    return json({ tuition: rec, stateVersion: nextVersion });
  }

  if (method === 'POST' && pathname === '/api/v1/tuition/generate-monthly') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    const result = generateMonthlyTuitionBatch(
      db,
      {
        monthLabel: String(b.monthLabel || ''),
        dueDate: typeof b.dueDate === 'string' ? b.dueDate : undefined,
        annualDiscountPercent:
          b.annualDiscountPercent !== undefined ? Number(b.annualDiscountPercent) : undefined,
        classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
      },
      { email: user!.email, role: user!.role },
    );
    if (result.createdCount > 0) {
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion }, 201);
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }


  const convertTicketMatch = pathname.match(/^\/api\/v1\/tickets\/([^/]+)\/convert-to-student$/);
  if (method === 'POST' && convertTicketMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<ConvertTicketInput & { expectedVersion?: number }>();
    const rawVer = request.headers.get('x-expected-version') ?? b.expectedVersion;
    const expectedVer =
      rawVer !== undefined && rawVer !== null && rawVer !== '' && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0
        ? Number(rawVer)
        : undefined;
    try {
      const result = convertTicketToStudentAndTuition(
        db,
        convertTicketMatch[1],
        b,
        { email: user!.email, role: user!.role },
      );
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion }, 201);
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Không thể chuyển đổi hồ sơ ghi danh.' },
        400,
      );
    }
  }

  const transferConfirmMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/confirm-transfer$/);
  if (method === 'POST' && transferConfirmMatch) {
    const denied = requireRole();
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === transferConfirmMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu học phí.' }, 404);
    const isStaff =
      user!.role === 'SUPER_ADMIN' || user!.role === 'ADMIN' || user!.role === 'MANAGER' || user!.role === 'TEACHER';
    if (!isStaff && !getAllowedStudentIds(user).includes(rec.studentId)) {
      return json({ error: 'Không có quyền gửi xác nhận cho phiếu học phí này.' }, 403);
    }
    const b = await readJson<{ paymentMethod?: string; note?: string }>();
    const rawMethod = String(b.paymentMethod || 'VIETQR').toUpperCase();
    const methodLabel = ['VIETQR', 'MOMO', 'ZALOPAY', 'CASH'].includes(rawMethod) ? rawMethod : 'VIETQR';
    const note = String(b.note || '').trim().slice(0, 300);
    const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
    db.tickets.unshift({
      id: `tk-pay-${Date.now()}`,
      authorUid: user!.id,
      createdAt: nowFormatted(),
      authorName: user!.name,
      authorRole: user!.role,
      category: 'TUITION',
      subject: `Báo đã chuyển khoản học phí (${methodLabel}) — ${rec.studentName}`,
      message: `Phụ huynh báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ cho kỳ ${rec.monthLabel} (${rec.centerClass}) qua ${methodLabel}.${note ? ` Ghi chú: ${note}` : ''} Vui lòng đối soát.`,
      status: 'OPEN',
    });
    db.notifications.unshift({
      id: `ntf-${Date.now()}`,
      createdAt: nowFormatted(),
      title: `Chờ đối soát học phí · ${rec.studentName}`,
      body: `${user!.name} vừa báo đã chuyển ${remaining.toLocaleString('vi-VN')}đ qua ${methodLabel}.`,
      channel: 'APP',
      targetRole: 'ADMIN',
      read: false,
    });
    await saveState(env, db);
    return json({ submitted: true, message: 'Đã gửi thông báo đã chuyển khoản tới Ban Học vụ để đối soát.' });
  }

  const remindMatch = pathname.match(/^\/api\/v1\/tuition\/([^/]+)\/remind$/);
  if (method === 'POST' && remindMatch) {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const rec = db.tuition.find((t) => t.id === remindMatch[1]);
    if (!rec) return json({ error: 'Không tìm thấy phiếu công nợ.' }, 404);
    rec.remindersSent += 1;
    const remaining = rec.totalAmount - rec.paidAmount;
    await saveState(env, db);
    return json({
      tuition: rec,
      reminderMessage: `Trung Tâm Nhân Trí kính báo học phí ${rec.monthLabel} của em ${rec.studentName} (${rec.centerClass}) còn ${remaining.toLocaleString('vi-VN')}đ.`,
    });
  }


  // 10. TICKETS, NOTIFICATIONS & CLOUDFLARE SCHEMA
  if (method === 'POST' && pathname === '/api/v1/tickets') {
    if (isWorkerRateLimited(request, 'tickets', 15, 60_000)) {
      return json({ error: 'Bạn gửi quá nhiều yêu cầu. Vui lòng thử lại sau 1 phút.' }, 429);
    }
    const b = await readJson<Record<string, unknown>>();
    const authorName = String(b.authorName || '').trim().slice(0, 120);
    const message = String(b.message || '').trim().slice(0, 1000);
    if (!authorName || !message) return json({ error: 'Vui lòng nhập họ tên và nội dung.' }, 400);
    const validCategories: FeedbackTicket['category'][] = ['CONSULTATION', 'FEEDBACK', 'SCHEDULE_CHANGE', 'TUITION'];
    const rawCat = String(b.category || 'FEEDBACK').toUpperCase() as FeedbackTicket['category'];
    const db = await loadState(env);
    const ticket: FeedbackTicket = {
      id: `tk-${Date.now()}`,
      authorUid: user?.id,
      createdAt: nowFormatted(),
      authorName,
      authorRole: user?.role || 'GUEST',
      phone: b.phone ? String(b.phone).trim().slice(0, 30) : undefined,
      category: validCategories.includes(rawCat) ? rawCat : 'FEEDBACK',
      subject: String(b.subject || 'Yêu cầu hỗ trợ').trim().slice(0, 180) || 'Yêu cầu hỗ trợ',
      message,
      status: 'OPEN',
    };
    db.tickets.unshift(ticket);
    await saveState(env, db);
    return json({ ticket }, 201);
  }

  const ticketReplyMatch = pathname.match(/^\/api\/v1\/tickets\/([^/]+)\/reply$/);
  if (method === 'PATCH' && ticketReplyMatch) {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const ticket = db.tickets.find((t) => t.id === ticketReplyMatch[1]);
    if (!ticket) return json({ error: 'Không tìm thấy yêu cầu.' }, 404);
    const b = await readJson<{ reply?: string }>();
    const replyText = String(b.reply || '').trim().slice(0, 1000);
    if (!replyText) return json({ error: 'Vui lòng nhập nội dung phản hồi.' }, 400);
    ticket.reply = replyText;
    ticket.status = 'RESOLVED';
    await saveState(env, db);
    return json({ ticket });
  }


  // 10b. QUICK CLASS JUMP ("VÀO LỚP NHANH")
  if (method === 'GET' && pathname === '/api/v1/quick-class/lookup') {
    if (isWorkerRateLimited(request, 'quick-lookup', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const rawCode = String(url.searchParams.get('code') || '').trim().toUpperCase();
    if (rawCode.length < 3) {
      return json({ error: 'Vui lòng nhập Mã số học sinh (VD: NT-6A1-01 hoặc NT6A1H).' }, 400);
    }
    const db = await loadState(env);
    const student = db.students.find(
      (s) =>
        s.accessStatus !== 'LOCKED' &&
        (s.code.trim().toUpperCase() === rawCode ||
          (s.parentLinkCode && s.parentLinkCode.trim().toUpperCase() === rawCode)),
    );
    if (!student) {
      return json({ error: 'Không tìm thấy Mã học sinh phù hợp. Vui lòng kiểm tra lại thẻ học viên hoặc hỏi Giáo viên.' }, 404);
    }
    const snapshot = computeQuickClassSnapshot(db.timetable, { role: 'STUDENT', students: [student] });
    const nameParts = student.fullName.trim().split(/\s+/);
    const studentShortName = nameParts.length >= 2 ? nameParts.slice(-2).join(' ') : student.fullName;
    return json({
      studentCode: student.code,
      studentShortName,
      centerClass: student.centerClass,
      grade: student.grade,
      snapshot,
    });
  }

  if (method === 'POST' && pathname === '/api/v1/quick-class/checkin') {
    const denied = requireRole();
    if (denied) return denied;
    const b = await readJson<{ slotId?: string }>();
    const slotId = String(b.slotId || '').trim();
    if (!slotId) return json({ error: 'Thiếu mã ca học để xác nhận vào lớp.' }, 400);
    const db = await loadState(env);
    const slot = db.timetable.find((s) => s.id === slotId);
    if (!slot) return json({ error: 'Không tìm thấy ca học này trong Thời khóa biểu.' }, 404);
    if (slot.status === 'OFF') {
      return json({ error: 'Ca học này hiện đang ở trạng thái Nghỉ / Tạm hoãn.' }, 400);
    }
    if (!Array.isArray(db.classCheckins)) db.classCheckins = [];
    const clock = getVietnamClock();
    if (user!.role === 'STUDENT') {
      const student = db.students.find((s) => s.id === user!.linkedStudentId);
      if (!student) {
        return json({ error: 'Tài khoản chưa liên kết hồ sơ học sinh hợp lệ.' }, 403);
      }
      const inClass = studentBelongsToClass(student, slot.centerClass);
      const inGroup = !slot.studentIds?.length || slot.studentIds.includes(student.id);
      if (!inClass || !inGroup) {
        return json({ error: 'Bạn không thuộc lớp hoặc nhóm học của ca này.' }, 403);
      }
      if (slot.day !== clock.day) {
        return json({ error: 'Chỉ có thể xác nhận vào lớp cho ca học diễn ra trong ngày hôm nay.' }, 400);
      }
    }
    const actorId =
      user!.role === 'STUDENT' && user!.linkedStudentId
        ? user!.linkedStudentId
        : user!.role === 'TEACHER' && user!.linkedTeacherId
          ? user!.linkedTeacherId
          : user!.id;
    const existing = db.classCheckins.find(
      (c) => c.date === clock.isoDate && c.slotId === slot.id && c.actorId === actorId,
    );
    if (existing) return json({ checkin: existing, alreadyCheckedIn: true });

    const record: ClassCheckInRecord = {
      id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: clock.isoDate,
      slotId: slot.id,
      actorRole: user!.role === 'STUDENT' ? 'STUDENT' : 'TEACHER',
      actorId,
      actorName: user!.name,
      centerClass: slot.centerClass,
      room: slot.room,
      checkedInAt: nowFormatted(),
    };
    db.classCheckins.unshift(record);
    if (db.classCheckins.length > 300) db.classCheckins = db.classCheckins.slice(0, 300);

    if (user!.role === 'STUDENT' && user!.linkedStudentId) {
      const st = db.students.find((s) => s.id === user!.linkedStudentId);
      if (st) {
        const shiftLabel = `${slot.period === 'SANG' ? 'Sáng' : slot.period === 'CHIEU' ? 'Chiều' : 'Tối'} ${slot.shift === 'CA_1' ? 'Ca 1' : 'Ca 2'} (${slot.timeRange})`;
        const alreadyAtt = db.attendance.find(
          (a) => a.date === clock.isoDate && a.studentId === st.id && a.shiftLabel === shiftLabel,
        );
        if (!alreadyAtt) {
          db.attendance.unshift({
            id: `att-chk-${Date.now()}`,
            date: clock.isoDate,
            studentId: st.id,
            studentName: st.fullName,
            centerClass: st.centerClass,
            shiftLabel,
            status: 'PRESENT',
            note: `Học sinh tự check-in Vào lớp nhanh · ${slot.room} (${slot.subject})`,
            parentNotified: true,
          });
        }
      }
    }
    await saveState(env, db);
    return json({ checkin: record, alreadyCheckedIn: false }, 201);
  }


  // CENTER-STANDARD CUSTOM PRINT TEMPLATES CRUD
  const sanitizeWorkerPrintBlocks = (raw: unknown, fallback?: PrintTemplateBlocks): PrintTemplateBlocks => {
    const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const sigs = Array.isArray(b.signatureLabels)
      ? b.signatureLabels.map((s) => String(s || '').trim().slice(0, 60)).filter(Boolean).slice(0, 4)
      : fallback?.signatureLabels || ['Giáo viên phụ trách', 'Quản lý học vụ'];
    return {
      showLogoHeader: typeof b.showLogoHeader === 'boolean' ? b.showLogoHeader : fallback?.showLogoHeader ?? true,
      showWatermark: typeof b.showWatermark === 'boolean' ? b.showWatermark : fallback?.showWatermark ?? true,
      showFilterSummary: typeof b.showFilterSummary === 'boolean' ? b.showFilterSummary : fallback?.showFilterSummary ?? true,
      showRowNumbers: typeof b.showRowNumbers === 'boolean' ? b.showRowNumbers : fallback?.showRowNumbers ?? true,
      showSummaryStats: typeof b.showSummaryStats === 'boolean' ? b.showSummaryStats : fallback?.showSummaryStats ?? true,
      showSignatures: typeof b.showSignatures === 'boolean' ? b.showSignatures : fallback?.showSignatures ?? true,
      signatureLabels: sigs.length > 0 ? sigs : ['Giáo viên phụ trách', 'Quản lý học vụ'],
    };
  };

  if (method === 'GET' && pathname === '/api/v1/print-templates') {
    const denied = requireRole(['MANAGER', 'TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    return json({ templates: ensureSystemPrintTemplates(db.printTemplates) });
  }

  if (method === 'POST' && pathname === '/api/v1/print-templates') {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const b = await readJson<Record<string, unknown>>();
    const name = String(b.name || '').trim().slice(0, 120);
    if (name.length < 2) return json({ error: 'Vui lòng nhập tên Mẫu in (tối thiểu 2 ký tự).' }, 400);
    const entityType: PrintTemplateEntityType = b.entityType === 'TEACHERS' ? 'TEACHERS' : 'STUDENTS';
    const presetBase: PrintTemplatePreset =
      b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' ? b.presetBase : 'CUSTOM';
    const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
    const groupBy: PrintTemplateGroupBy = validGroupBys.includes(b.groupBy as PrintTemplateGroupBy)
      ? (b.groupBy as PrintTemplateGroupBy)
      : 'NONE';
    const columns = Array.isArray(b.columns)
      ? b.columns.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 16)
      : [];
    if (columns.length === 0) return json({ error: 'Vui lòng chọn ít nhất 1 cột hiển thị cho Mẫu in.' }, 400);
    const extraBlankColumns = Array.isArray(b.extraBlankColumns)
      ? b.extraBlankColumns.map((c) => String(c || '').trim().slice(0, 40)).filter(Boolean).slice(0, 4)
      : [];
    const template: PrintTemplate = {
      id: `tpl-custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      description: String(b.description || '').trim().slice(0, 240) || undefined,
      entityType,
      presetBase,
      customTitle:
        String(b.customTitle || '').trim().slice(0, 140) ||
        (entityType === 'TEACHERS' ? 'DANH SÁCH GIÁO VIÊN TRUNG TÂM' : 'DANH SÁCH HỌC SINH TRUNG TÂM'),
      orientation: b.orientation === 'landscape' ? 'landscape' : 'portrait',
      fontSize: b.fontSize === 'sm' || b.fontSize === 'lg' ? b.fontSize : 'md',
      groupBy,
      columns,
      extraBlankColumns,
      blocks: sanitizeWorkerPrintBlocks(b.blocks),
      isSystemDefault: false,
      createdBy: user!.email || user!.name,
      updatedBy: user!.email || user!.name,
      updatedAt: new Date().toISOString(),
    };
    db.printTemplates.push(template);
    appendAuditLog(db, {
      actorEmail: user!.email,
      actorRole: user!.role,
      action: 'PRINT_TEMPLATE_CREATE',
      targetLabel: `${template.name} (${template.entityType})`,
      detail: `Tạo mẫu in tùy biến gồm ${template.columns.length} cột, khổ ${template.orientation}.`,
    });
    await saveState(env, db);
    return json({ template, templates: db.printTemplates }, 201);
  }

  const printTplMatch = pathname.match(/^\/api\/v1\/print-templates\/([^/]+)$/);
  if (method === 'PATCH' && printTplMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const template = db.printTemplates.find((t) => t.id === printTplMatch[1]);
    if (!template) return json({ error: 'Không tìm thấy mẫu in này.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (typeof b.name === 'string' && b.name.trim().length >= 2) template.name = b.name.trim().slice(0, 120);
    if (typeof b.description === 'string') template.description = b.description.trim().slice(0, 240) || undefined;
    if (typeof b.customTitle === 'string' && b.customTitle.trim()) template.customTitle = b.customTitle.trim().slice(0, 140);
    if (b.presetBase === 'SIMPLE' || b.presetBase === 'FULL' || b.presetBase === 'CUSTOM') template.presetBase = b.presetBase;
    if (b.orientation === 'portrait' || b.orientation === 'landscape') template.orientation = b.orientation;
    if (b.fontSize === 'sm' || b.fontSize === 'md' || b.fontSize === 'lg') template.fontSize = b.fontSize;
    const validGroupBys: PrintTemplateGroupBy[] = ['NONE', 'CLASS', 'GRADE', 'LEVEL', 'TEACHER_GROUP', 'STATUS'];
    if (validGroupBys.includes(b.groupBy as PrintTemplateGroupBy)) {
      template.groupBy = b.groupBy as PrintTemplateGroupBy;
    }
    if (Array.isArray(b.columns)) {
      const cleaned = b.columns.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 16);
      if (cleaned.length > 0) template.columns = cleaned;
    }
    if (Array.isArray(b.extraBlankColumns)) {
      template.extraBlankColumns = b.extraBlankColumns
        .map((c) => String(c || '').trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 4);
    }
    if (b.blocks) template.blocks = sanitizeWorkerPrintBlocks(b.blocks, template.blocks);
    template.updatedBy = user!.email || user!.name;
    template.updatedAt = new Date().toISOString();
    await saveState(env, db);
    return json({ template, templates: db.printTemplates });
  }

  if (method === 'DELETE' && printTplMatch) {
    const denied = requireRole(['MANAGER']);
    if (denied) return denied;
    const db = await loadState(env);
    db.printTemplates = ensureSystemPrintTemplates(db.printTemplates);
    const template = db.printTemplates.find((t) => t.id === printTplMatch[1]);
    if (!template) return json({ error: 'Không tìm thấy mẫu in này.' }, 404);
    if (template.isSystemDefault) {
      return json({ error: 'Không thể xóa Mẫu in chuẩn mặc định của Trung tâm.' }, 400);
    }
    db.printTemplates = db.printTemplates.filter((t) => t.id !== template.id);
    await saveState(env, db);
    return json({ deleted: true, templates: db.printTemplates });
  }


  // ============================================================
  // PHASE 5-7: SỔ LIÊN LẠC, CẢNH BÁO SỚM, BÀI TẬP TRẢ BÀI,
  // ĐỐI SOÁT SAO KÊ, LÊN LỚP CUỐI NĂM, AUTO-BACKUP R2 & PHÂN TRANG
  // ============================================================

  if (method === 'POST' && pathname === '/api/v1/reports/generate-batch') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<Record<string, unknown>>();
    const result = generateProgressReportsBatch(
      db,
      {
        periodLabel: String(b.periodLabel || ''),
        classFilter: typeof b.classFilter === 'string' ? b.classFilter : undefined,
        studentIds: Array.isArray(b.studentIds) ? b.studentIds.map(String) : undefined,
        defaultQuickTags: Array.isArray(b.defaultQuickTags) ? b.defaultQuickTags.map(String) : undefined,
        defaultComment: typeof b.defaultComment === 'string' ? b.defaultComment : undefined,
      },
      { email: user!.email, role: user!.role },
    );
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ ...result, stateVersion: nextVersion }, 201);
  }

  const rptPatchMatch = pathname.match(/^\/api\/v1\/reports\/([^/]+)$/);
  if (method === 'PATCH' && rptPatchMatch) {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const rpt = (db.progressReports || []).find((r) => r.id === rptPatchMatch[1]);
    if (!rpt) return json({ error: 'Không tìm thấy Sổ Liên Lạc cần cập nhật.' }, 404);
    const b = await readJson<Record<string, unknown>>();
    if (Array.isArray(b.quickTags)) {
      rpt.quickTags = b.quickTags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8);
    }
    if (typeof b.teacherComment === 'string') {
      rpt.teacherComment = b.teacherComment.trim().slice(0, 1000);
    }
    const rawVer = request.headers.get('x-expected-version');
    const expectedVer =
      rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
    const nextVersion = await saveState(env, db, expectedVer);
    return json({ report: rpt, stateVersion: nextVersion });
  }

  const publicReportMatch = pathname.match(/^\/api\/v1\/public\/report\/([^/]+)$/);
  if (method === 'GET' && publicReportMatch) {
    if (isWorkerRateLimited(request, 'public-report', 30, 60_000)) {
      return json({ error: 'Bạn truy cập Sổ Liên Lạc quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const token = decodeURIComponent(publicReportMatch[1]).trim();
    if (!/^ntr_[a-zA-Z0-9]{8,40}$/.test(token)) {
      return json({ error: 'Mã liên kết Sổ Liên Lạc không hợp lệ.' }, 400);
    }
    const db = await loadState(env);
    const rpt = (db.progressReports || []).find((r) => r.shareToken === token);
    if (!rpt) return json({ error: 'Không tìm thấy Sổ Liên Lạc hoặc liên kết đã hết hạn.' }, 404);
    rpt.parentViewedAt = new Date().toISOString();
    rpt.parentViewCount = (rpt.parentViewCount || 0) + 1;
    await saveState(env, db);
    return json({
      report: {
        id: rpt.id,
        studentName: rpt.studentName,
        studentCode: rpt.studentCode,
        centerClass: rpt.centerClass,
        periodLabel: rpt.periodLabel,
        attendancePresent: rpt.attendancePresent,
        attendanceLate: rpt.attendanceLate,
        attendanceAbsent: rpt.attendanceAbsent,
        avgScore: rpt.avgScore,
        scoreTrendDelta: rpt.scoreTrendDelta,
        quickTags: rpt.quickTags,
        teacherComment: rpt.teacherComment,
        homeworkSummary: rpt.homeworkSummary,
        tuitionStatusLabel: rpt.tuitionStatusLabel,
        createdAt: rpt.createdAt,
        parentViewedAt: rpt.parentViewedAt,
        parentViewCount: rpt.parentViewCount,
      },
    });
  }

  if (method === 'GET' && pathname === '/api/v1/analytics/retention-radar') {
    const denied = requireRole(['TEACHER']);
    if (denied) return denied;
    const db = await loadState(env);
    const items = computeRetentionRadar(db);
    return json({
      items,
      highRiskCount: items.filter((i) => i.riskLevel === 'HIGH').length,
      mediumRiskCount: items.filter((i) => i.riskLevel === 'MEDIUM').length,
    });
  }


  if (method === 'POST' && pathname === '/api/v1/tuition/reconcile-statement') {
    const denied = requireRole(['ADMIN']);
    if (denied) return denied;
    const db = await loadState(env);
    const b = await readJson<{ transactions?: BankTransactionInput[] }>();
    const rawTx = Array.isArray(b.transactions) ? b.transactions : [];
    if (rawTx.length === 0) {
      return json({ error: 'Vui lòng cung cấp danh sách giao dịch sao kê hợp lệ.' }, 400);
    }
    const result = reconcileBankTransactions(db, rawTx.slice(0, 500), {
      email: user!.email,
      role: user!.role,
    });
    if (result.matchedCount > 0) {
      const rawVer = request.headers.get('x-expected-version');
      const expectedVer =
        rawVer && Number.isInteger(Number(rawVer)) && Number(rawVer) > 0 ? Number(rawVer) : undefined;
      const nextVersion = await saveState(env, db, expectedVer);
      return json({ ...result, stateVersion: nextVersion });
    }
    return json({ ...result, stateVersion: db.stateVersion || 1 });
  }


  const publicReceiptMatch = pathname.match(/^\/api\/v1\/public\/receipt\/([^/]+)$/);
  if (method === 'GET' && publicReceiptMatch) {
    if (isWorkerRateLimited(request, 'public-receipt', 30, 60_000)) {
      return json({ error: 'Bạn tra cứu biên lai quá nhanh. Vui lòng thử lại sau ít giây.' }, 429);
    }
    const token = decodeURIComponent(publicReceiptMatch[1]).trim();
    if (!/^ntrc_[a-zA-Z0-9]{8,40}$/.test(token)) {
      return json({ error: 'Mã xác thực biên lai không hợp lệ.' }, 400);
    }
    const db = await loadState(env);
    const rec = (db.tuition || []).find((t) => t.receiptVerifyToken === token);
    if (!rec) return json({ error: 'Không tìm thấy biên lai điện tử tương ứng.' }, 404);
    const st = db.students.find((s) => s.id === rec.studentId);
    return json({
      receipt: {
        receiptCode: rec.receiptCode || 'BL-NHANTRI',
        studentCode: st?.code || 'NT',
        studentName: rec.studentName,
        centerClass: rec.centerClass,
        monthLabel: rec.monthLabel,
        totalAmount: rec.totalAmount,
        paidAmount: rec.paidAmount,
        paymentMethod: rec.paymentMethod || 'VIETQR',
        paidAt: rec.paidAt || todayIso(),
        status: rec.status,
        verified: rec.status === 'PAID',
      },
    });
  }


  return null;
}
