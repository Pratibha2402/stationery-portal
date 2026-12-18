'use client';
import { pageTitle } from '@/lib/ui';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Chip, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import { type GridColDef } from '@mui/x-data-grid';
import AppGrid from '../AppGrid';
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
  const columns: GridColDef<MailRow>[] = [
    { field: 'at', headerName: 'Queued', type: 'dateTime', minWidth: 170, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: (v: Date | null) => (v ? v.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '') },
    { field: 'event', headerName: 'Event', minWidth: 150, flex: 0.8 },
    { field: 'to', headerName: 'To', minWidth: 200, flex: 1 },
    { field: 'subject', headerName: 'Subject', minWidth: 260, flex: 1.6 },
    { field: 'status', headerName: 'Status', type: 'singleSelect', valueOptions: ['PENDING', 'SENT', 'FAILED'], minWidth: 140,
      renderCell: (p) => <Tooltip title={p.row.error || (p.row.sentAt ? `Sent ${fmtDate(p.row.sentAt)}` : '')}><Chip size="small" variant="outlined" color={COLOR[p.row.status as keyof typeof COLOR] ?? 'default'} label={p.row.attempts && p.row.status !== 'SENT' ? `${p.row.status} (${p.row.attempts})` : p.row.status} /></Tooltip> },
    { field: 'attempts', headerName: 'Attempts', type: 'number', width: 100 },
    { field: 'sentAt', headerName: 'Sent at', type: 'dateTime', minWidth: 170, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: (v: Date | null) => (v ? v.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '') },
    { field: 'error', headerName: 'Error', minWidth: 200, flex: 1, valueFormatter: (v: string) => v || '' },
    { field: 'actions', headerName: '', width: 90, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
      renderCell: (p) => (p.row.status === 'FAILED' ? <Button size="small" color="inherit" onClick={() => again(p.row.id)}>Retry</Button> : null) },
  ];
  async function again(id: number) { const r = await retry(id); setMsg(r.ok ? 'Retried' : r.error); router.refresh(); }
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="h5" sx={pageTitle}>Email log</Typography><Typography variant="body2" color="text.secondary">Every action in the portal queues an e-mail. This is the latest 100; use the column filters to narrow it down.</Typography></Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
        <Button variant="outlined" startIcon={<NotificationsActiveOutlinedIcon />} onClick={sendReminders} disabled={busy}>Send reminders now</Button>
        <Button variant="contained" startIcon={<SendOutlinedIcon />} onClick={send} disabled={busy || !smtp}>{busy ? 'Sending…' : `Send pending now (${pending})`}</Button>
        </Stack>
      </Stack>
      {!smtp && <Alert severity="warning" sx={{ mb: 2 }}>E-mail is not configured. Set <b>SMTP_HOST</b> (and SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM) in .env.local and restart. Until then e-mails wait here as Pending.</Alert>}
      <AppGrid rows={rows} columns={columns} csvName="email-log" emptyText="No e-mails yet." initialState={{ sorting: { sortModel: [{ field: 'at', sort: 'desc' }] }, columns: { columnVisibilityModel: { sentAt: false } } }} />
      <Snackbar open={!!msg} autoHideDuration={5000} onClose={() => setMsg('')}><Alert severity="info" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
