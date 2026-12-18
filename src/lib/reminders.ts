import { Op } from 'sequelize';
import { approversOf } from './approvers';
import { adminRecipients, queueMail, recipientsFor } from './mail';
import { EmailOutbox, EmployeeMaster, StationeryRequest, sequelize } from '@/models';
import { STATUS_TEXT } from './requests';

const DAY = 86_400_000;
const REMINDER_AFTER_DAYS = () => { const n = Number(process.env.REMINDER_AFTER_DAYS ?? 2); return Number.isInteger(n) && n >= 1 && n <= 60 ? n : 2; };

/**
 * Module 8: reminders for requests that wait too long.
 *  - Waiting for HOD approval longer than REMINDER_AFTER_DAYS (default 2): the selected approver is reminded.
 *  - Waiting for the admin to issue longer than that: all admins get ONE summary mail.
 * Never more than one reminder per request (and one admin summary) per 24 hours. Run it from a scheduler
 * (POST /api/mail/reminders with the x-mail-key header) or from the "Send reminders now" button on the Email log page.
 */
export async function sendReminders(): Promise<{ approverReminders: number; adminSummary: boolean }> {
  const cutoff = new Date(Date.now() - REMINDER_AFTER_DAYS() * DAY);
  const since = new Date(Date.now() - DAY);
  return sequelize.transaction(async (t) => {
    const recent = await EmailOutbox.findAll({ where: { eventType: 'REMINDER', createdAt: { [Op.gte]: since } }, transaction: t });
    const doneRequests = new Set(recent.map((m) => m.requestId).filter((x): x is number => x !== null));
    const adminDone = recent.some((m) => m.requestId === null);

    const waitingHod = await StationeryRequest.findAll({ where: { status: 'PENDING_HOD', updatedAt: { [Op.lte]: cutoff } }, order: [['requestId', 'ASC']], transaction: t });
    let approverReminders = 0;
    for (const r of waitingHod.slice(0, 200)) {
      if (doneRequests.has(r.requestId)) continue;
      const who = (await approversOf(r.requestId, t)).filter((a) => a.active).map((a) => a.empNo);
      if (!who.length) continue; // nobody to remind: it shows up under "Needs attention" for the admin
      const requester = await EmployeeMaster.findByPk(r.requesterEmpNo, { transaction: t });
      const days = Math.max(1, Math.floor((Date.now() - r.updatedAt.getTime()) / DAY));
      await queueMail(t, r.requestId, 'REMINDER', await recipientsFor(who, t), {
        subject: `[Stationery] Reminder: approval pending - ${r.requestNo}`, heading: 'Reminder: request pending your approval', intro: `This is a gentle reminder that the request below has been pending your approval for ${days} day(s). You are requested to kindly take action on it at the earliest.`, tone: 'pending', badge: 'Reminder', progress: { stage: 2 },
        lines: [{ label: 'Request no.', value: r.requestNo }, { label: 'Requested by', value: `${requester?.name ?? r.requesterEmpNo} (${r.requesterEmpNo})` }],
        linkPath: `/requests/${r.requestId}`, linkText: 'Review request',
      });
      approverReminders++;
    }

    let adminSummary = false;
    const waitingAdmin = await StationeryRequest.findAll({ where: { status: 'PENDING_ADMIN', updatedAt: { [Op.lte]: cutoff } }, order: [['requestId', 'ASC']], transaction: t });
    if (waitingAdmin.length && !adminDone) {
      const to = await adminRecipients(t);
      if (to.length) {
        await queueMail(t, null, 'REMINDER', to, {
          subject: `[Stationery] Reminder: ${waitingAdmin.length} request(s) waiting to be issued`, heading: 'Requests pending for issue', intro: `The requests listed below have been pending with the Stationery Admin for ${REMINDER_AFTER_DAYS()} day(s) or more. You are requested to kindly review and issue them at the earliest.`, tone: 'pending', badge: 'Reminder',
          table: { head: ['Request no.', 'Status', 'Waiting since'], rows: waitingAdmin.slice(0, 50).map((r) => [r.requestNo, STATUS_TEXT[r.status] ?? r.status, r.updatedAt.toISOString().slice(0, 10)]) },
          linkPath: '/admin/issue', linkText: 'Open issue queue',
        });
        adminSummary = true;
      }
    }
    return { approverReminders, adminSummary };
  });
}
