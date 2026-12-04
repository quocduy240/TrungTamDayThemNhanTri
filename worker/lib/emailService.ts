// Phase 2: Cloudflare Email Workers / Resend Transactional Email Engine for Trung Tâm Nhân Trí
import type { DatabaseState, Student } from '../../src/types.ts';
import type { WorkerEnv } from './types.ts';

export type EmailTemplateKind = 'SCORE_REPORT' | 'TUITION_RECEIPT' | 'ATTENDANCE_ALERT';

export interface EmailRenderOutput {
  subject: string;
  html: string;
  text: string;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: 'CLOUDFLARE_EMAIL_WORKER' | 'RESEND_API' | 'PREVIEW_OUTBOX';
  to: string;
  subject: string;
  timestamp: string;
  message: string;
  previewHtml: string;
}

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatVndSafe(val: number): string {
  return `${Math.round(Number(val || 0)).toLocaleString('vi-VN')} đ`;
}

export function buildCenterEmailTemplate(
  db: DatabaseState,
  student: Student,
  kind: EmailTemplateKind,
  customNote?: string,
): EmailRenderOutput {
  const brand = db.siteConfigOverrides?.centerName || 'Trung Tâm Dạy Thêm Học Thêm Nhân Trí';
  const hotline = db.siteConfigOverrides?.hotlineZalo || '0383 884 575 (Cô Mẫn)';
  const scores = (db.scores || []).filter((s) => s.studentId === student.id).slice(0, 8);
  const tuition = (db.tuition || []).filter((t) => t.studentId === student.id).slice(0, 3);
  const attendance = (db.attendance || []).filter((a) => a.studentId === student.id).slice(0, 8);

  const avgScore =
    scores.length > 0
      ? (scores.reduce((sum, s) => sum + Number(s.score || 0), 0) / scores.length).toFixed(2)
      : 'Chưa có';

  let subject = `[Nhân Trí] Thông báo học tập - ${student.fullName}`;
  let bodyContent = '';

  if (kind === 'SCORE_REPORT') {
    subject = `[Phiếu Báo Điểm GDPT 2018] ${student.fullName} (${student.centerClass})`;
    const rows = scores
      .map(
        (s) =>
          `<tr><td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(s.subject)}</td><td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(s.date)}</td><td style="padding:8px;border:1px solid #e2e8f0;font-weight:700;color:#1e3a8a;">${s.score}/${s.maxScore}</td><td style="padding:8px;border:1px solid #e2e8f0;">${escapeHtml(s.aiSummary || 'Đạt yêu cầu')}</td></tr>`,
      )
      .join('');
    bodyContent = `
      <h2 style="color:#1e3a8a;margin:0 0 12px;">PHIẾU BÁO ĐIỂM HỌC TẬP GDPT 2018</h2>
      <p style="margin:0 0 12px;">Kính gửi Quý Phụ huynh em <strong>${escapeHtml(student.fullName)}</strong> (Mã: ${escapeHtml(student.code)} · Lớp: ${escapeHtml(student.centerClass)}).</p>
      <p style="margin:0 0 16px;">Điểm trung bình gần nhất: <strong style="color:#047857;">${avgScore}/10</strong>.</p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
        <thead><tr style="background:#f1f5f9;"><th style="padding:8px;border:1px solid #e2e8f0;text-align:left;">Môn học</th><th style="padding:8px;border:1px solid #e2e8f0;text-align:left;">Ngày</th><th style="padding:8px;border:1px solid #e2e8f0;text-align:left;">Điểm</th><th style="padding:8px;border:1px solid #e2e8f0;text-align:left;">Nhận xét</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4" style="padding:10px;border:1px solid #e2e8f0;">Chưa có cột điểm mới trong kỳ này.</td></tr>'}</tbody>
      </table>`;
  } else if (kind === 'TUITION_RECEIPT') {
    const latest = tuition[0];
    subject = `[Biên Lai Học Phí VietQR] ${student.fullName} - ${latest?.monthLabel || 'Kỳ hiện tại'}`;
    bodyContent = `
      <h2 style="color:#1e3a8a;margin:0 0 12px;">THÔNG BÁO / BIÊN LAI HỌC PHÍ ĐIỆN TỬ</h2>
      <p style="margin:0 0 12px;">Học viên: <strong>${escapeHtml(student.fullName)}</strong> (${escapeHtml(student.code)} · ${escapeHtml(student.centerClass)}).</p>
      ${
        latest
          ? `<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;margin-bottom:16px;">
              <p style="margin:4px 0;">Kỳ học phí: <strong>${escapeHtml(latest.monthLabel)}</strong></p>
              <p style="margin:4px 0;">Tổng học phí: <strong>${formatVndSafe(latest.totalAmount)}</strong></p>
              <p style="margin:4px 0;">Đã thanh toán: <strong style="color:#047857;">${formatVndSafe(latest.paidAmount)}</strong></p>
              <p style="margin:4px 0;">Hạn đóng: ${escapeHtml(latest.dueDate)} · Trạng thái: <strong>${escapeHtml(latest.status)}</strong></p>
            </div>`
          : '<p>Hiện chưa có kỳ học phí nào cần thanh toán.</p>'
      }`;
  } else {
    subject = `[Thông Báo Chuyên Cần] ${student.fullName} (${student.centerClass})`;
    const attRows = attendance
      .map(
        (a) =>
          `<li><strong>${escapeHtml(a.date)}</strong> (${escapeHtml(a.shiftLabel)}): ${escapeHtml(a.status)}${a.note ? ` — ${escapeHtml(a.note)}` : ''}</li>`,
      )
      .join('');
    bodyContent = `
      <h2 style="color:#1e3a8a;margin:0 0 12px;">BÁO CÁO CHUYÊN CẦN HỌC VIÊN</h2>
      <p style="margin:0 0 12px;">Kính gửi Quý Phụ huynh em <strong>${escapeHtml(student.fullName)}</strong> (${escapeHtml(student.centerClass)}).</p>
      <ul style="padding-left:18px;line-height:1.7;">${attRows || '<li>Học sinh đi học đầy đủ, đúng giờ.</li>'}</ul>`;
  }

  const noteBlock = customNote?.trim()
    ? `<div style="margin-top:14px;padding:12px;background:#eff6ff;border-left:4px solid #1e3a8a;font-size:13px;"><strong>Lời nhắn từ giáo vụ:</strong> ${escapeHtml(customNote.trim())}</div>`
    : '';

  const html = `<!DOCTYPE html><html lang="vi"><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#1e3a8a;color:#ffffff;padding:18px 24px;">
        <div style="font-size:12px;opacity:0.85;letter-spacing:0.5px;">TRUNG TÂM DẠY THÊM HỌC THÊM</div>
        <div style="font-size:18px;font-weight:700;margin-top:2px;">${escapeHtml(brand)}</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.6;">
        ${bodyContent}
        ${noteBlock}
      </div>
      <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 24px;font-size:12px;color:#475569;">
        Hotline giáo vụ: ${escapeHtml(hotline)} · Cổng thông tin: https://daythemnhantri.com
      </div>
    </div>
  </body></html>`;

  const text = `${brand}\n${subject}\nHọc viên: ${student.fullName} (${student.code} - ${student.centerClass})\n${customNote || ''}\nHotline: ${hotline}`;

  return { subject, html, text };
}

export async function dispatchCenterEmail(
  env: WorkerEnv,
  toEmail: string,
  rendered: EmailRenderOutput,
): Promise<EmailDispatchResult> {
  const cleanTo = String(toEmail || '').trim().toLowerCase();
  const fromAddr = (env.EMAIL_FROM || 'giaovu@daythemnhantri.com').trim();
  const now = new Date().toISOString();

  if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('Địa chỉ email người nhận không hợp lệ.');
  }

  // 1. Resend API over Cloudflare Edge fetch (zero SMTP overhead)
  if (env.RESEND_API_KEY?.trim()) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [cleanTo],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Không thể gửi email qua Resend API (${res.status}): ${errText.slice(0, 120)}`);
    }
    return {
      sent: true,
      provider: 'RESEND_API',
      to: cleanTo,
      subject: rendered.subject,
      timestamp: now,
      message: `Đã gửi email thành công tới ${cleanTo} qua Resend Edge API.`,
      previewHtml: rendered.html,
    };
  }

  // 2. Cloudflare native Email Workers binding (when configured in wrangler.jsonc send_email)
  if (env.EMAIL_SENDER && typeof env.EMAIL_SENDER.send === 'function') {
    try {
      const mimeMessage = [
        `From: Trung Tam Nhan Tri <${fromAddr}>`,
        `To: ${cleanTo}`,
        `Subject: ${rendered.subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        '',
        rendered.html,
      ].join('\r\n');
      await env.EMAIL_SENDER.send({
        from: fromAddr,
        to: cleanTo,
        raw: mimeMessage,
      });
      return {
        sent: true,
        provider: 'CLOUDFLARE_EMAIL_WORKER',
        to: cleanTo,
        subject: rendered.subject,
        timestamp: now,
        message: `Đã gửi email thành công tới ${cleanTo} qua Cloudflare Email Workers.`,
        previewHtml: rendered.html,
      };
    } catch (err) {
      throw new Error(
        `Cloudflare Email Worker từ chối gửi: ${err instanceof Error ? err.message : 'Lỗi không xác định'}`,
      );
    }
  }

  // 3. Structured Preview Outbox mode (works immediately before Email Routing/Resend secret is bound)
  return {
    sent: false,
    provider: 'PREVIEW_OUTBOX',
    to: cleanTo,
    subject: rendered.subject,
    timestamp: now,
    message:
      'Đã tạo bản mẫu email hoàn chỉnh và lưu hàng đợi. Gắn secret RESEND_API_KEY hoặc binding send_email trên Cloudflare để kích hoạt gửi thư tự động ra ngoài.',
    previewHtml: rendered.html,
  };
}
