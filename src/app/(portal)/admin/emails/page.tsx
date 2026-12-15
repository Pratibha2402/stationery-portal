import EmailLog from '@/components/emails/EmailLog';
import { requireUserPage } from '@/lib/auth';
import { EmailOutbox } from '@/models';
import { retryEmail, sendPendingNow, sendRemindersNow } from './actions';

export const instant = false;

export default async function EmailsPage() {
  await requireUserPage('ADMIN');
  const [rows, pending] = await Promise.all([EmailOutbox.findAll({ order: [['emailId', 'DESC']], limit: 100 }), EmailOutbox.count({ where: { status: 'PENDING' } })]);
  return (
    <EmailLog smtp={!!process.env.SMTP_HOST} pending={pending} sendNow={sendPendingNow} retry={retryEmail} remind={sendRemindersNow}
      rows={rows.map((m) => ({ id: m.emailId, event: m.eventType, to: m.toEmail, subject: m.subject, status: m.status, attempts: m.attempts, error: m.lastError ?? '', at: m.createdAt ? new Date(m.createdAt).toISOString() : null, sentAt: m.sentAt ? new Date(m.sentAt).toISOString() : null }))} />
  );
}
