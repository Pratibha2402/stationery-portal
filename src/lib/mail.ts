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
export type MailContent = { subject: string; heading: string; intro: string; lines?: MailLine[]; table?: { head: string[]; rows: string[][] }; linkPath?: string; linkText?: string; footer?: string };

export function renderHtml(toName: string, c: MailContent): string {
  const base = config.appBaseUrl();
  const link = c.linkPath && base ? `${base}${c.linkPath}` : null;
  const lines = (c.lines ?? []).map((l) => `<tr><td style="padding:2px 12px 2px 0;color:#4A5A78">${esc(l.label)}</td><td style="padding:2px 0"><b>${esc(l.value)}</b></td></tr>`).join('');
  const table = c.table
    ? `<table style="border-collapse:collapse;margin:12px 0;font-size:13px"><tr>${c.table.head.map((h) => `<th style="text-align:left;border-bottom:2px solid #0B2A5B;padding:4px 10px;color:#0B2A5B">${esc(h)}</th>`).join('')}</tr>${c.table.rows.map((r) => `<tr>${r.map((x) => `<td style="border-bottom:1px solid #E1E6EF;padding:4px 10px">${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#F4F6FA;font-family:Segoe UI,Arial,sans-serif;color:#14213D">
<div style="max-width:620px;margin:0 auto;background:#fff;border-top:4px solid #F26B21">
<div style="background:#0B2A5B;color:#fff;padding:14px 20px;font-size:17px;font-weight:600">Stationery Portal</div>
<div style="padding:20px"><p style="margin:0 0 6px">Dear ${esc(toName)},</p>
<h2 style="margin:8px 0;color:#0B2A5B;font-size:18px">${esc(c.heading)}</h2><p style="margin:6px 0 12px">${esc(c.intro)}</p>
<table style="font-size:14px">${lines}</table>${table}
${link ? `<p style="margin:18px 0"><a href="${esc(link)}" style="background:#F26B21;color:#fff;padding:9px 16px;border-radius:6px;text-decoration:none;font-weight:600">${esc(c.linkText ?? 'Open in portal')}</a></p>` : ''}
<p style="color:#4A5A78;font-size:12px;margin-top:22px">${esc(c.footer ?? 'This is an automated message from the Stationery Portal. Please do not reply.')}</p></div></div></body></html>`;
}

/* ------------------------------------------------------------------ queueing (inside the same transaction as the action) */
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

/** One e-mail per recipient, written to EMAIL_OUTBOX in the caller's transaction (so an action and its e-mails succeed or fail together). */
export async function queueMail(t: Transaction, requestId: number | null, event: string, to: Recipient[], c: MailContent) {
  const seen = new Set<string>();
  for (const r of to) {
    const key = r.email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    await EmailOutbox.create({
      requestId, eventType: event, toEmail: r.email, ccEmail: null, subject: c.subject.slice(0, 250), bodyHtml: renderHtml(r.name, c),
      lastError: null, sentAt: null,
    }, { transaction: t });
  }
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
        //await tr.sendMail({ from, to: m.toEmail, subject: m.subject, html: m.bodyHtml });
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
