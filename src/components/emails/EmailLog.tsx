'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Chip, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import type { Result } from '@/lib/result';
import { fmtDate } from '../requests/common';

export type MailRow = { id: number; event: string; to: string; subject: string; status: string; attempts: number; error: string; at: string | null; sentAt: string | null };
type Props = {
  rows: MailRow[]; smtp: boolean; pending: number;
  sendNow: () => Promise<Result & { sent?: number; failed?: number; note?: string }>;
  retry: (id: number) => Promise<Result>;
  remind: () => Promise<Result & { approvers?: number; admin?: boolean }>;
};
const COLOR = { SENT: 'success', PENDING: 'warning', FAILED: 'error' } as const;

export default function EmailLog({ rows, smtp, pending, sendNow, retry, remind }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function send() {
    setBusy(true);
    const r = await sendNow().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    setMsg(!r.ok ? r.error : 'note' in r && r.note ? `Not sent: ${r.note}` : `Sent ${'sent' in r ? r.sent : 0}, failed ${'failed' in r ? r.failed : 0}`);
    router.refresh();
  }
  async function sendReminders() {
    setBusy(true);
    const r = await remind().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    setMsg(!r.ok ? r.error : `Reminders queued: ${'approvers' in r ? r.approvers : 0} approver(s)${'admin' in r && r.admin ? ' and the admin summary' : ''}`);
    router.refresh();
  }
  async function again(id: number) { const r = await retry(id); setMsg(r.ok ? 'Retried' : r.error); router.refresh(); }
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="h5">Email log</Typography><Typography variant="body2" color="text.secondary">Every action in the portal queues an e-mail. This is the latest 100.</Typography></Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        <Button variant="outlined" startIcon={<NotificationsActiveOutlinedIcon />} onClick={sendReminders} disabled={busy}>Send reminders now</Button>
        <Button variant="contained" startIcon={<SendOutlinedIcon />} onClick={send} disabled={busy || !smtp}>{busy ? 'Sending…' : `Send pending now (${pending})`}</Button>
        </Stack>
      </Stack>
      {!smtp && <Alert severity="warning" sx={{ mb: 2 }}>E-mail is not configured. Set <b>SMTP_HOST</b> (and SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM) in .env.local and restart. Until then e-mails wait here as Pending.</Alert>}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead><TableRow><TableCell>Queued</TableCell><TableCell>Event</TableCell><TableCell>To</TableCell><TableCell>Subject</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.id}>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(m.at)}</TableCell><TableCell>{m.event}</TableCell><TableCell>{m.to}</TableCell><TableCell sx={{ maxWidth: 340 }}>{m.subject}</TableCell>
                <TableCell><Tooltip title={m.error || (m.sentAt ? `Sent ${fmtDate(m.sentAt)}` : '')}><Chip size="small" variant="outlined" color={COLOR[m.status as keyof typeof COLOR] ?? 'default'} label={m.attempts && m.status !== 'SENT' ? `${m.status} (${m.attempts})` : m.status} /></Tooltip></TableCell>
                <TableCell align="right">{m.status === 'FAILED' && <Button size="small" color="inherit" onClick={() => again(m.id)}>Retry</Button>}</TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={6}><Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>No e-mails yet.</Box></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Snackbar open={!!msg} autoHideDuration={5000} onClose={() => setMsg('')}><Alert severity="info" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
