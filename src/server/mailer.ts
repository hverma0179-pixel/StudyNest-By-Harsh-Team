import nodemailer from 'nodemailer';
import { selectSmtpProviderConfig } from '../shared/study-utils.ts';

export interface EmailDeliveryResult {
  status: 'sent' | 'logged' | 'failed';
  provider: 'brevo' | 'resend' | 'fallback-log';
  errorMessage?: string;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildTestResultEmailHtml(params: {
  studentName: string;
  chapterTitle: string;
  topic: string;
  board: string;
  studentClass: number;
  score: number;
  maxScore: number;
  percentage: number;
  correctCount: number;
  totalQuestions: number;
  topicBreakdown: Array<{ topic: string; correct: number; total: number; accuracyPercent: number }>;
}): string {
  const safeName = escapeHtml(params.studentName || 'Student');
  const safeTitle = escapeHtml(params.chapterTitle);
  const safeTopic = escapeHtml(params.topic || 'All Topics');
  const safeBoard = escapeHtml(params.board);

  const topicRows = params.topicBreakdown
    .map(
      (t) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #ECF5F3;color:#0F2927;font-size:13px;">${escapeHtml(t.topic)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ECF5F3;color:#0F2927;font-size:13px;text-align:right;font-family:monospace;">${t.correct}/${t.total}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #ECF5F3;color:#0D7366;font-size:13px;text-align:right;font-weight:600;font-family:monospace;">${t.accuracyPercent}%</td>
        </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background-color:#F6FAF9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0F2927;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D5E4E0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0D7366;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">StudyNest</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">Timed Test Scorecard</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;color:#0F2927;">Hi ${safeName},</p>
        <p style="margin:0 0 20px;font-size:14px;color:#4A6562;line-height:1.5;">
          Here is your automatic result summary for <strong>${safeTitle}</strong> (${safeTopic} · Class ${params.studentClass} ${safeBoard}).
        </p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F6FAF9;border:1px solid #D5E4E0;border-radius:10px;margin-bottom:20px;">
          <tr>
            <td style="padding:16px;text-align:center;border-right:1px solid #D5E4E0;">
              <div style="font-size:11px;color:#4A6562;text-transform:uppercase;letter-spacing:0.04em;">Marks</div>
              <div style="font-size:22px;font-weight:700;color:#0F2927;font-family:monospace;margin-top:4px;">${params.score} / ${params.maxScore}</div>
            </td>
            <td style="padding:16px;text-align:center;border-right:1px solid #D5E4E0;">
              <div style="font-size:11px;color:#4A6562;text-transform:uppercase;letter-spacing:0.04em;">Percentage</div>
              <div style="font-size:22px;font-weight:700;color:#0D7366;font-family:monospace;margin-top:4px;">${params.percentage}%</div>
            </td>
            <td style="padding:16px;text-align:center;">
              <div style="font-size:11px;color:#4A6562;text-transform:uppercase;letter-spacing:0.04em;">Correct</div>
              <div style="font-size:22px;font-weight:700;color:#059669;font-family:monospace;margin-top:4px;">${params.correctCount} / ${params.totalQuestions}</div>
            </td>
          </tr>
        </table>

        ${
          topicRows
            ? `<div style="font-size:13px;font-weight:600;color:#0F2927;margin-bottom:8px;">Topic Breakdown</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #ECF5F3;border-radius:8px;overflow:hidden;">
          <thead>
            <tr style="background:#ECF5F3;">
              <th style="padding:8px 12px;text-align:left;font-size:11px;color:#4A6562;font-weight:600;">Topic</th>
              <th style="padding:8px 12px;text-align:right;font-size:11px;color:#4A6562;font-weight:600;">Correct</th>
              <th style="padding:8px 12px;text-align:right;font-size:11px;color:#4A6562;font-weight:600;">Accuracy</th>
            </tr>
          </thead>
          <tbody>${topicRows}</tbody>
        </table>`
            : ''
        }

        <p style="margin:20px 0 0;font-size:12px;color:#4A6562;line-height:1.5;">
          Keep revising daily in StudyNest. You can change your automatic email preference anytime inside Account Settings.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendStudyEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDeliveryResult> {
  const cfg = selectSmtpProviderConfig(process.env);
  if (cfg.provider === 'fallback-log' || !cfg.host || !cfg.port || !cfg.user || !cfg.pass || !cfg.fromEmail) {
    return {
      status: 'logged',
      provider: 'fallback-log',
      errorMessage: 'Brevo/Resend SMTP secrets are not configured on the server; logged safely instead.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: Boolean(cfg.secure),
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });

    await transporter.sendMail({
      from: `"${cfg.fromName.replace(/"/g, '')}" <${cfg.fromEmail}>`,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    return {
      status: 'sent',
      provider: cfg.provider,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'SMTP delivery failed';
    console.warn(`[StudyNest Mailer] ${cfg.provider} failed:`, message);
    return {
      status: 'failed',
      provider: cfg.provider,
      errorMessage: message.slice(0, 240),
    };
  }
}
