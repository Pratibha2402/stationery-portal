import { timingSafeEqual } from 'node:crypto';
import { flushOutbox } from '@/lib/mail';
import { sendReminders } from '@/lib/reminders';

/**
 * For a scheduler (Windows Task Scheduler / cron) once a day (for example 09:00) to send the reminder e-mails:
 *   curl -X POST -H "x-mail-key: <MAIL_FLUSH_KEY>" https://your-host/stationery-portal/api/mail/reminders
 * Disabled (404) unless MAIL_FLUSH_KEY is set. This path must be reachable without the central session
 * (the proxy exempts it) but is protected by the shared key.
 */
export async function POST(req: Request) {
  const key = process.env.MAIL_FLUSH_KEY;
  if (!key || key.length < 16) return new Response('Not found', { status: 404 });
  const given = Buffer.from(req.headers.get('x-mail-key') ?? ''); const want = Buffer.from(key);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return new Response('Unauthorized', { status: 401 });
  const r = await sendReminders();
  await flushOutbox(50);
  return Response.json(r);
}
