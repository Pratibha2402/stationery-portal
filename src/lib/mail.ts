import nodemailer from 'nodemailer';
import { Op, type Transaction } from 'sequelize';
import { config } from './config';
import { usernameVariants } from './identity';
import { EmailOutbox, EmployeeMaster, Role } from '@/models';

/* ------------------------------------------------------------------ helpers */
/** HTML-escape every dynamic value that goes into an e-mail (OWASP: injection into markup). */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const EMAIL_RE = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]+$/;

export type MailLine = { label: string; value: string };
export type MailTone = 'success' | 'pending' | 'danger' | 'info' | 'neutral';
/** Where the request is in the flow. `stage` is the step in progress (1 Submitted, 2 HOD approval, 3 Admin issue, 4 Issued, 5 all done). */
export type MailProgress = { stage: 1 | 2 | 3 | 4 | 5; skipHod?: boolean };
export type MailContent = {
  subject: string; heading: string; intro: string; lines?: MailLine[]; table?: { head: string[]; rows: string[][] }; linkPath?: string; linkText?: string; footer?: string;
  /** Colour of the banner at the top: green = good news, amber = action needed, red = rejected, blue = for information, grey = closed. */
  tone?: MailTone; /** Small upper-case label in the banner, e.g. "ISSUED". */ badge?: string; /** Shows the four-step tracker (pending and approved mails). */ progress?: MailProgress;
};

const TONES: Record<MailTone, { bg: string; line: string; accent: string; text: string; icon: string }> = {
  success: { bg: '#E8F6EE', line: '#CBE9D7', accent: '#1E8E4E', text: '#14472B', icon: '&#10003;' },
  pending: { bg: '#FFF6E5', line: '#F5DDA8', accent: '#D98200', text: '#5C3A00', icon: '!' },
  danger: { bg: '#FDECEC', line: '#F5C6C6', accent: '#C62828', text: '#6B1414', icon: '&#10005;' },
  info: { bg: '#EAF1FB', line: '#C9D9F0', accent: '#0B2A5B', text: '#0B2A5B', icon: 'i' },
  neutral: { bg: '#F1F3F7', line: '#DCE1EA', accent: '#6B778C', text: '#2F3B52', icon: '&ndash;' },
};

/** The Submitted > HOD approval > Admin issue > Issued tracker. Table based so Outlook renders it. */
function progressHtml(p: MailProgress): string {
  const steps = ['Submitted', 'HOD approval', 'Admin issue', 'Issued'];
  const cells = steps.map((label, i) => {
    const n = i + 1;
    const skipped = n === 2 && p.skipHod;
    const done = skipped ? false : n < p.stage || p.stage === 5;
    const current = !skipped && n === p.stage;
    const bg = skipped ? '#E1E6EF' : done ? '#0B2A5B' : current ? '#F26B21' : '#E1E6EF';
    const fg = done || current ? '#ffffff' : '#8793AA';
    const mark = skipped ? '&ndash;' : done ? '&#10003;' : String(n);
    const color = current ? '#C2500F' : done ? '#0B2A5B' : '#8793AA';
    const sub = skipped ? '<div style="font-size:12px;color:#8793AA">Not required</div>' : '';
    return `<td align="center" width="25%" style="padding:0 2px"><div style="width:36px;height:36px;margin:0 auto;border-radius:18px;background:${bg};color:${fg};font-size:15px;line-height:36px;text-align:center;font-weight:700">${mark}</div><div style="font-size:13px;margin-top:8px;color:${color};${current ? 'font-weight:700' : ''}">${label}</div>${sub}</td>`;
  }).join('');
  return `<tr><td style="padding:22px 40px 4px"><table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>${cells}</tr></table></td></tr>`;
}

export function renderHtml(toName: string, c: MailContent): string {
  const base = config.appBaseUrl();
  const link = c.linkPath && base ? `${base}${c.linkPath}` : null;
  const tone = TONES[c.tone ?? 'info'];
  const lines = (c.lines ?? []).map((l) => `<tr><td valign="top" style="padding:5px 24px 5px 0;color:#4A5A78;font-size:15px;white-space:nowrap">${esc(l.label)}</td><td valign="top" style="padding:5px 0;font-size:15px"><b>${esc(l.value)}</b></td></tr>`).join('');
  const table = c.table
    ? `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="border:1px solid #DDE3EE;border-collapse:separate;font-size:15px"><tr>${c.table.head.map((h) => `<th align="left" style="background:#F1F4FA;border-bottom:1px solid #DDE3EE;padding:12px 16px;color:#0B2A5B;font-size:13px;letter-spacing:.3px">${esc(h)}</th>`).join('')}</tr>${c.table.rows.map((r, ri) => `<tr>${r.map((x) => `<td style="border-bottom:${ri === c.table!.rows.length - 1 ? '0' : '1px solid #EEF1F6'};padding:12px 16px">${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`
    : '';
  const banner = `<tr><td style="background:${tone.bg};border-bottom:1px solid ${tone.line};padding:30px 40px"><table cellpadding="0" cellspacing="0" role="presentation"><tr><td valign="middle" width="56"><div style="width:48px;height:48px;border-radius:24px;background:${tone.accent};color:#ffffff;font-size:24px;font-weight:700;line-height:48px;text-align:center">${tone.icon}</div></td><td valign="middle" style="padding-left:16px">${c.badge ? `<div style="font-size:13px;font-weight:700;letter-spacing:1.2px;color:${tone.accent}">${esc(c.badge.toUpperCase())}</div>` : ''}<div style="font-size:24px;font-weight:700;color:${tone.text};line-height:1.3">${esc(c.heading)}</div></td></tr></table></td></tr>`;
  return `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff;font-family:Segoe UI,Arial,sans-serif;color:#14213D">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="width:100%;background:#ffffff">
<tr><td style="background:#0B2A5B;padding:24px 40px;color:#ffffff;font-size:22px;font-weight:600;letter-spacing:.3px">Stationery Portal</td></tr>
<tr><td style="height:5px;line-height:5px;font-size:0;background:#F26B21">&nbsp;</td></tr>
${banner}
<tr><td style="padding:32px 40px 6px;font-size:16px;line-height:1.7">Dear ${esc(toName)},<br><span style="display:block;margin-top:12px">${esc(c.intro)}</span></td></tr>
${c.progress ? progressHtml(c.progress) : ''}
${lines ? `<tr><td style="padding:22px 40px 6px"><table cellpadding="0" cellspacing="0" role="presentation">${lines}</table></td></tr>` : ''}
${table ? `<tr><td style="padding:18px 40px 6px">${table}</td></tr>` : ''}
${link ? `<tr><td style="padding:28px 40px 8px"><a href="${esc(link)}" style="display:inline-block;background:#F26B21;color:#ffffff;padding:14px 32px;border-radius:6px;font-size:16px;font-weight:600;text-decoration:none">${esc(c.linkText ?? 'Open in portal')}</a></td></tr>` : ''}
<tr><td style="padding:30px 40px 32px;font-size:15px;line-height:1.7">Regards,<br><b>Stationery Portal</b></td></tr>
<tr><td style="padding:20px 40px;background:#0B2A5B;color:#B8C4DC;font-size:13px">${esc(c.footer ?? 'This is an automated message from the Stationery Portal. Please do not reply to it.')}</td></tr>
</table></body></html>`;
}

export type Recipient = { empNo: number; name: string; email: string };

export async function recipientsFor(empNos: number[], t?: Transaction): Promise<Recipient[]> {
  const ids = [...new Set(empNos)];
  if (!ids.length) return [];
  const emps = await EmployeeMaster.findAll({ where: { empNo: { [Op.in]: ids } }, transaction: t });
  return emps.filter((e) => e.email && EMAIL_RE.test(e.email.trim())).map((e) => ({ empNo: e.empNo, name: e.name ?? String(e.empNo), email: e.email!.trim() }));
}

/** Every employee holding the stationery-admin role (directly, or through their department). Active employees only. */
export async function adminRecipients(t?: Transaction): Promise<Recipient[]> {
  const roles = await Role.findAll({ where: { roleName: config.adminRole() }, transaction: t });
  const out = new Map<number, EmployeeMaster>();
  for (const r of roles) {
    if (r.actorType === 'user') {
      const ems = await EmployeeMaster.findAll({ where: { username: { [Op.in]: usernameVariants(r.actor) } }, transaction: t });
      ems.forEach((e) => out.set(e.empNo, e));
    } else if (r.actorType === 'department') {
      const ems = await EmployeeMaster.findAll({ where: { departmentCodeUnique: r.actor }, transaction: t });
      ems.forEach((e) => out.set(e.empNo, e));
    }
  }
  return [...out.values()]
    .filter((e) => e.isEmployee === 1 && (e.rndStatus ?? '').toUpperCase() === 'ACTIVE' && e.email && EMAIL_RE.test(e.email.trim()))
    .map((e) => ({ empNo: e.empNo, name: e.name ?? String(e.empNo), email: e.email!.trim() }));
}

/**
 * Writes e-mails to EMAIL_OUTBOX in the caller's transaction (so an action and its e-mails succeed or fail together).
 *  - Default: one e-mail per recipient, each greeted by name (used for admin notices and reminders).
 *  - `opts.together`: ONE e-mail addressed to all of `to`, with `opts.cc` on copy. Used where the rules say "only one mail".
 *    Anyone who is already in To is dropped from CC, and each address appears once. If nobody in To has a usable address,
 *    the CC list is promoted to To so the mail is not lost.
 */
export async function queueMail(t: Transaction, requestId: number | null, event: string, to: Recipient[], c: MailContent, opts: { together?: boolean; cc?: Recipient[] } = {}) {
  if (!opts.together && !opts.cc?.length) {
    const seen = new Set<string>();
    for (const r of to) {
      const key = r.email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      await EmailOutbox.create({ requestId, eventType: event, toEmail: r.email, ccEmail: null, subject: c.subject.slice(0, 250), bodyHtml: renderHtml(r.name, c), lastError: null, sentAt: null }, { transaction: t });
    }
    return;
  }
  const seen = new Set<string>();
  const uniq = (list: Recipient[]) => list.filter((r) => { const k = r.email.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  let toList = uniq(to);
  let ccList = uniq(opts.cc ?? []);
  if (!toList.length) { toList = ccList; ccList = []; }
  if (!toList.length) return;
  const greet = toList.length === 1 ? toList[0].name : 'Sir/Madam';
  await EmailOutbox.create({
    requestId, eventType: event, toEmail: toList.map((r) => r.email).join(', ').slice(0, 2000), ccEmail: ccList.length ? ccList.map((r) => r.email).join(', ').slice(0, 2000) : null,
    subject: c.subject.slice(0, 250), bodyHtml: renderHtml(greet, c), lastError: null, sentAt: null,
  }, { transaction: t });
}

/* ------------------------------------------------------------------ sending */
let running = false;
const MAX_ATTEMPTS = 5;

function transport() {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT ?? 25);
  return nodemailer.createTransport({
    host, port, secure: String(process.env.SMTP_SECURE ?? 'false') === 'true',
    ...(process.env.SMTP_USER ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' } } : {}),
    tls: { rejectUnauthorized: String(process.env.SMTP_REJECT_UNAUTHORIZED ?? 'true') !== 'false' },
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
}

/** Sends pending e-mails (oldest first). Safe to call often; only one run at a time per server process. */
export async function flushOutbox(limit = 25): Promise<{ sent: number; failed: number; skipped?: string }> {
  if (running) return { sent: 0, failed: 0, skipped: 'already running' };
  const tr = transport();
  if (!tr) return { sent: 0, failed: 0, skipped: 'SMTP_HOST is not set' };
  running = true;
  let sent = 0; let failed = 0;
  try {
    const rows = await EmailOutbox.findAll({ where: { status: 'PENDING', nextAttemptAt: { [Op.lte]: new Date() } }, order: [['emailId', 'ASC']], limit });
    const from = process.env.MAIL_FROM ?? 'Stationery Portal <no-reply@localhost>';
    for (const m of rows) {
      try {
        await tr.sendMail({ from, to: m.toEmail, ...(m.ccEmail ? { cc: m.ccEmail } : {}), subject: m.subject, html: m.bodyHtml });
        await m.update({ status: 'SENT', sentAt: new Date(), attempts: m.attempts + 1, lastError: null });
        sent++;
      } catch (e) {
        const attempts = m.attempts + 1;
        const wait = Math.min(24 * 60, 5 * 2 ** attempts);        // minutes: 10, 20, 40 ...
        await m.update({
          attempts, status: attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING', lastError: String((e as Error).message ?? e).slice(0, 900),
          nextAttemptAt: new Date(Date.now() + wait * 60_000),
        });
        failed++;
      }
    }
  } finally { running = false; }
  return { sent, failed };
}
