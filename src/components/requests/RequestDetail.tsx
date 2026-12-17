'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert, Autocomplete, Avatar, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Paper, Snackbar, Stack, Step, StepLabel, Stepper, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import BlockIcon from '@mui/icons-material/Block';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import { apiUrl } from '@/lib/url';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import type { RequestView, Outcome } from '@/lib/requests';
import { StatusChip, fmtDate } from './common';
import BackButton from '../BackButton';
import { takeFlash } from '@/lib/flash';

export type Can = { cancel: boolean; decide: boolean; adminDecide: boolean; adminCancel: boolean; reassign: boolean; issue: boolean; adminReject: boolean };
type PoolOpt = { empNo: number; label: string };
type Act = (...a: never[]) => Promise<Outcome<object>>;
type Props = {
  view: RequestView; can: Can; isAdmin: boolean;
  cancel: (id: number, remarks: string) => Promise<Outcome<object>>;
  decide: (id: number, decision: string, remarks: string) => Promise<Outcome<object>>;
  reassign: (id: number, approverEmpNo: number) => Promise<Outcome<object>>;
  pool: PoolOpt[];
  issue: (id: number, lines: { itemId: number; qty: number }[], remarks: string) => Promise<Outcome<{ issued: number }>>;
  adminReject: (id: number, reason: string) => Promise<Outcome<object>>;
};


const Fact = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="caption" sx={{ color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 600 }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 500, mt: 0.25, overflowWrap: 'anywhere' }}>{value || '—'}</Typography>
  </Box>
);

function progress(status: string, auto: boolean) {
  const steps = auto ? ['Submitted', 'Admin issue', 'Issued'] : ['Submitted', 'HOD approval', 'Admin issue', 'Issued'];
  const last = steps.length - 1;
  let active = 0; let error = -1; let label = '';
  if (status === 'PENDING_HOD') active = 1;
  else if (status === 'PENDING_ADMIN') active = last - 1;
  else if (status === 'ISSUED') active = last + 1;
  else if (status === 'REJECTED_HOD') { active = 1; error = 1; label = 'Rejected'; }
  else if (status === 'REJECTED_ADMIN') { active = last - 1; error = last - 1; label = 'Rejected'; }
  else if (status === 'CANCELLED') { active = status === 'CANCELLED' ? 1 : 0; error = Math.min(active, last); label = 'Cancelled'; }
  return { steps, active, error, label };
}

const ACTION: Record<string, string> = {
  SUBMIT: 'Submitted', AUTO_APPROVE: 'Auto-approved (HOD)', HOD_APPROVE: 'Approved by HOD', HOD_REJECT: 'Rejected by HOD', ADMIN_ISSUE: 'Issued', ADMIN_REJECT: 'Rejected by admin',
  CANCEL: 'Cancelled by requester', ADMIN_HOD_APPROVE: 'Approved by admin on behalf of HOD', ADMIN_HOD_REJECT: 'Rejected by admin on behalf of HOD', ADMIN_CANCEL: 'Cancelled by admin', APPROVER_ADDED: 'Approver changed',
};
const SOURCE: Record<string, string> = { DEPT: 'Same department', HIERARCHY: 'Reporting hierarchy', TABLE: 'Named by admin' };

type Dlg = null | { kind: 'approve' | 'reject' | 'cancel' | 'adminApprove' | 'adminReject' | 'adminCancel' | 'issue' | 'finalReject' };
const DLG: Record<string, { title: string; text: string; label: string; required: boolean; color: 'primary' | 'error' | 'secondary'; button: string }> = {
  approve: { title: 'Approve request', text: 'The request will go to the stationery admin for issue.', label: 'Remarks (optional)', required: false, color: 'primary', button: 'Approve' },
  reject: { title: 'Reject request', text: 'The request will be closed and the requester told.', label: 'Reason for rejecting', required: true, color: 'error', button: 'Reject' },
  cancel: { title: 'Cancel request', text: 'The request will be closed. This cannot be undone.', label: 'Remarks (optional)', required: false, color: 'error', button: 'Cancel request' },
  adminApprove: { title: 'Approve on behalf of the HOD', text: 'Nobody who can approve is available. Your name will be recorded as acting for the HOD.', label: 'Remarks (required)', required: true, color: 'primary', button: 'Approve on behalf' },
  adminReject: { title: 'Reject on behalf of the HOD', text: 'Nobody who can approve is available. Your name will be recorded.', label: 'Reason (required)', required: true, color: 'error', button: 'Reject on behalf' },
  issue: { title: 'Issue stock', text: 'Stock will be deducted from the oldest PO batches first and the requester will be told.', label: 'Remarks', required: false, color: 'primary', button: 'Issue stock' },
  finalReject: { title: 'Reject request', text: 'The request will be closed and the requester told. No stock is deducted.', label: 'Reason for rejecting', required: true, color: 'error', button: 'Reject' },
  adminCancel: { title: 'Cancel this request', text: 'The request will be closed and kept in the history for audit.', label: 'Remarks (required)', required: true, color: 'error', button: 'Cancel request' },
};

export default function RequestDetail({ view, can, isAdmin, cancel, decide, reassign, pool, issue, adminReject }: Props) {
  const router = useRouter();
  const [dlg, setDlg] = useState<Dlg>(null);
  const [remarks, setRemarks] = useState('');
  const [qtys, setQtys] = useState<Record<number, string>>(() => Object.fromEntries(view.lines.map((l) => [l.itemId, String(Math.max(0, Math.min(l.qty, l.available)))])));
  const [pick, setPick] = useState<PoolOpt | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { const f = takeFlash(); if (f) setMsg(f); }, []);
  const r = view.req;

  async function run(fn: () => Promise<Outcome<object>>, done: string) {
    setBusy(true); setError('');
    const res = await fn().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as const);
    setBusy(false);
    if (res.ok) { setDlg(null); setPickOpen(false); setRemarks(''); setMsg(`${done}. Email notifications have been queued.`); router.refresh(); } else setError(res.error);
  }
  const confirm = () => {
    if (!dlg) return;
    const k = dlg.kind; const needs = DLG[k]!.required;
    if (k === 'issue') {
      const out: { itemId: number; qty: number }[] = [];
      let reduced = false;
      for (const l of view.lines) {
        const v = qtys[l.itemId] ?? '';
        if (!/^\d{1,5}$/.test(v)) return setError(`${l.code}: enter a whole number (0 or more).`);
        const n = Number(v);
        if (n > l.qty) return setError(`${l.code}: cannot issue more than requested (${l.qty}).`);
        if (n > l.available) return setError(`${l.code}: only ${l.available} in stock.`);
        if (n < l.qty) reduced = true;
        out.push({ itemId: l.itemId, qty: n });
      }
      if (out.every((o) => o.qty === 0)) return setError('Nothing to issue. Use Reject instead.');
      if (reduced && remarks.trim().length < 3) return setError('Please explain in remarks why fewer items are being issued.');
      return run(() => issue(r.id, out, remarks), 'Stock issued');
    }
    if (k === 'finalReject') { if (remarks.trim().length < 3) return setError('Please enter at least 3 characters.'); return run(() => adminReject(r.id, remarks), 'Request rejected'); }
    if (needs && remarks.trim().length < 3) return setError('Please enter at least 3 characters.');
    if (k === 'approve' || k === 'adminApprove') return run(() => decide(r.id, 'APPROVE', remarks), 'Request approved');
    if (k === 'reject' || k === 'adminReject') return run(() => decide(r.id, 'REJECT', remarks), 'Request rejected');
    return run(() => cancel(r.id, remarks), 'Request cancelled');
  };
  const d = dlg ? DLG[dlg.kind]! : null;
  const open = (kind: NonNullable<Dlg>['kind']) => { setRemarks(''); setError(''); setDlg({ kind }); };
  const canAct = can.cancel || can.decide || can.adminDecide || can.adminCancel || can.reassign || can.issue || can.adminReject;

  return (
    <>
      <BackButton fallback={can.decide ? '/approvals' : can.issue || can.adminDecide ? '/admin/requests' : '/requests'} />
      <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
          <Box sx={{ flex: 1, minWidth: 280 }}>
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="h5">{r.no}</Typography><StatusChip status={r.status} />{r.auto && <Chip size="small" variant="outlined" label="Auto-approved" />}
            </Stack>
            {(() => {
              const pr = progress(r.status, !!r.auto);
              return (
                <Stepper activeStep={pr.active} alternativeLabel sx={{ mt: 2.5, mb: 0.5, maxWidth: 620 }}>
                  {pr.steps.map((label, i) => (
                    <Step key={label} completed={i < pr.active && i !== pr.error}>
                      <StepLabel error={i === pr.error} optional={i === pr.error ? <Typography variant="caption" color="error">{pr.label}</Typography> : undefined}>{label}</StepLabel>
                    </Step>
                  ))}
                </Stepper>
              );
            })()}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2.5, mt: 3 }}>
              <Fact label="Requester" value={r.requester.name} />
              <Fact label="Designation" value={[r.requester.desig, r.requester.grade ? `Grade ${r.requester.grade}` : ''].filter(Boolean).join(' · ')} />
              <Fact label="Department" value={r.requester.dept} />
              <Fact label="Raised on" value={fmtDate(r.createdAt)} />
              <Fact label="Items" value={`${view.lines.length} item${view.lines.length === 1 ? '' : 's'}`} />
              <Fact label="HOD approver" value={view.approvers.filter((x) => x.active).map((x) => x.name).join(', ') || (r.auto ? 'Not needed' : '')} />
              {r.purpose && <Box sx={{ gridColumn: { xs: '1 / -1', md: 'span 2' } }}><Fact label="Purpose" value={r.purpose} /></Box>}
              {r.closeReason && <Box sx={{ gridColumn: { xs: '1 / -1', md: 'span 2' } }}><Fact label="Reason" value={r.closeReason} /></Box>}
            </Box>
          </Box>
          {canAct && (
            <Stack direction="row" sx={{ gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              {can.decide && <><Button variant="contained" startIcon={<CheckIcon />} onClick={() => open('approve')}>Approve</Button><Button variant="outlined" color="error" startIcon={<CloseIcon />} onClick={() => open('reject')}>Reject</Button></>}
              {can.adminDecide && <><Button variant="contained" color="secondary" startIcon={<CheckIcon />} onClick={() => open('adminApprove')}>Approve for HOD</Button><Button variant="outlined" color="error" startIcon={<CloseIcon />} onClick={() => open('adminReject')}>Reject for HOD</Button></>}
              {can.issue && <Button variant="contained" startIcon={<CheckIcon />} onClick={() => open('issue')}>Issue stock</Button>}
              {can.adminReject && <Button variant="outlined" color="error" startIcon={<CloseIcon />} onClick={() => open('finalReject')}>Reject</Button>}
              {can.cancel && <Button variant="outlined" color="error" startIcon={<BlockIcon />} onClick={() => open('cancel')}>Cancel request</Button>}
              {can.adminCancel && <Button variant="outlined" color="error" startIcon={<BlockIcon />} onClick={() => open('adminCancel')}>Cancel (admin)</Button>}
              {can.reassign && <Button color="inherit" startIcon={<SwapHorizIcon />} disabled={busy} onClick={() => { setPick(null); setError(''); setPickOpen(true); }}>Change approver</Button>}
            </Stack>
          )}
        </Stack>
        {isAdmin && view.requesterGone && ['PENDING_HOD', 'PENDING_ADMIN'].includes(r.status) && <Alert severity="warning" sx={{ mt: 2 }}>The requester is no longer an active employee. You can cancel this request.</Alert>}
        {isAdmin && view.stuck && <Alert severity="warning" sx={{ mt: 2 }}>No active approver is left for this request. The selected approver is no longer available. Use Change approver to pick someone else (you can first name one under <Link href="/admin/approvers">Dept approvers</Link>), or approve / reject / cancel it yourself.</Alert>}
        {isAdmin && r.status === 'PENDING_ADMIN' && !can.issue && !view.requesterGone && <Alert severity="info" sx={{ mt: 2 }}>This is your own request, so another admin must issue it.</Alert>}
        {can.issue && view.lines.some((l) => l.available < l.qty) && <Alert severity="warning" sx={{ mt: 2 }}>Some items have less stock than requested. Lower the quantity to issue, or reject the request.</Alert>}
      </Paper>

      <Paper variant="outlined" sx={{ mb: 2.5, overflow: 'hidden', borderRadius: 2 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 2.5, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
          <Typography variant="subtitle1">Items</Typography>
          <Chip size="small" label={`${view.lines.length} item${view.lines.length === 1 ? '' : 's'}`} sx={{ fontWeight: 700, bgcolor: 'action.selected', color: 'primary.main' }} />
        </Stack>
        <TableContainer>
          <Table sx={{
            '& th': { fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, color: 'primary.main', bgcolor: 'action.hover', py: 1.25, whiteSpace: 'nowrap' },
            '& td': { py: 1.25 },
            '& tbody tr:nth-of-type(even) td': { bgcolor: 'action.hover' },
            '& tbody tr:last-of-type td': { borderBottom: 0 },
          }}>
            <TableHead><TableRow><TableCell>Code</TableCell><TableCell>Item</TableCell><TableCell align="center">Requested</TableCell><TableCell align="center">Approved</TableCell><TableCell>Unit</TableCell>{isAdmin && <TableCell align="center">In stock now</TableCell>}{can.issue && <TableCell align="center" sx={{ width: 150 }}>Issue qty</TableCell>}{r.status === 'ISSUED' && <TableCell>Issued from PO</TableCell>}</TableRow></TableHead>
            <TableBody>
              {view.lines.map((l) => (
                <TableRow key={l.itemId}>
                  <TableCell sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>{l.code}</TableCell>
                  <TableCell>
                    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
                      <Avatar variant="rounded" src={l.hasImage ? apiUrl(`/api/items/${l.itemId}/image?v=${l.v}`) : undefined} sx={{ width: 40, height: 40, bgcolor: 'action.selected', color: 'text.secondary' }}><Inventory2OutlinedIcon fontSize="small" /></Avatar>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{l.name}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell align="center"><Chip size="small" label={l.qty} sx={{ minWidth: 44, fontWeight: 700, bgcolor: 'action.selected', color: 'primary.main' }} /></TableCell>
                  <TableCell align="center">{l.approved === null ? <Chip size="small" label="—" sx={{ minWidth: 44 }} /> : <Chip size="small" color="success" variant="outlined" label={l.approved} sx={{ minWidth: 44, fontWeight: 700 }} />}</TableCell>
                  <TableCell>{l.unit}</TableCell>
                  {isAdmin && <TableCell align="center"><Chip size="small" color={l.available < l.qty ? 'error' : 'success'} variant="outlined" label={l.available} sx={{ minWidth: 44, fontWeight: 700 }} /></TableCell>}
                  {can.issue && (
                    <TableCell align="center">
                      <TextField size="small" type="number" value={qtys[l.itemId] ?? ''} onChange={(e) => setQtys((q) => ({ ...q, [l.itemId]: e.target.value }))}
                        slotProps={{ htmlInput: { min: 0, max: Math.min(l.qty, l.available), 'aria-label': `Issue quantity for ${l.code}`, style: { textAlign: 'center', fontWeight: 700 } } }} sx={{ width: 100 }} />
                    </TableCell>
                  )}
                  {r.status === 'ISSUED' && <TableCell>{view.issued.filter((x) => x.itemId === l.itemId).map((x) => <Chip key={`${x.po}-${x.qty}`} size="small" variant="outlined" label={`${x.po} × ${x.qty}`} sx={{ mr: 0.5, fontFamily: 'monospace' }} />)}{!view.issued.some((x) => x.itemId === l.itemId) && '—'}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Stack direction="row" sx={{ justifyContent: 'space-between', px: 2.5, py: 1.5, bgcolor: 'action.hover', borderTop: 1, borderColor: 'divider', fontWeight: 600 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Total lines: {view.lines.length}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Total quantity requested: {view.lines.reduce((n, l) => n + l.qty, 0)}</Typography>
        </Stack>
      </Paper>

      {view.approvers.length > 0 && (
        <>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>HOD approver</Typography>
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mb: 2.5 }}>
            {view.approvers.map((a) => (
              <Chip key={a.empNo} variant="outlined" color={a.active ? 'default' : 'error'} label={`${a.name}${a.grade ? ` · ${a.grade}` : ''} · ${SOURCE[a.source] ?? a.source}${a.active ? '' : ' · inactive'}`}
                sx={a.active ? undefined : { textDecoration: 'line-through' }} />
            ))}
          </Stack>
        </>
      )}

      <Typography variant="subtitle1" sx={{ mb: 1.5 }}>Activity</Typography>
      <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
        <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {view.history.map((h, i) => {
            const bad = h.action.includes('REJECT') || h.action.includes('CANCEL');
            const good = h.action.includes('APPROVE') || h.action === 'ADMIN_ISSUE';
            const col = bad ? 'error.main' : good ? 'success.main' : 'primary.main';
            return (
              <Box component="li" key={h.id} sx={{ display: 'flex', gap: 2, position: 'relative', pb: i === view.history.length - 1 ? 0 : 2.5 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <Box sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: col, mt: 0.6, flexShrink: 0, boxShadow: (t) => `0 0 0 4px ${t.palette.background.paper}` }} />
                  {i !== view.history.length - 1 && <Box sx={{ width: 2, flex: 1, bgcolor: 'divider', mt: 0.5 }} />}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{ACTION[h.action] ?? h.action}</Typography>
                  <Typography variant="caption" color="text.secondary">{h.by} · {fmtDate(h.at)}</Typography>
                  {h.remarks && <Typography variant="body2" sx={{ mt: 0.5, p: 1, bgcolor: 'action.hover', borderRadius: 1, borderLeft: 3, borderColor: col }}>{h.remarks}</Typography>}
                </Box>
              </Box>
            );
          })}
        </Box>
      </Paper>

      <Dialog open={!!dlg} onClose={busy ? undefined : () => setDlg(null)} fullWidth maxWidth="sm">
        <DialogTitle>{d?.title}</DialogTitle>
        <DialogContent dividers>
          <Stack sx={{ gap: 2 }}>
            <DialogContentText>{d?.text}</DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label={d?.label} required={d?.required} multiline minRows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button color="inherit" onClick={() => setDlg(null)} disabled={busy}>Close</Button>
          <Button variant="contained" color={d?.color ?? 'primary'} onClick={confirm} disabled={busy}>{busy ? 'Saving…' : d?.button}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={pickOpen} onClose={busy ? undefined : () => setPickOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Change approver</DialogTitle>
        <DialogContent dividers>
          <Stack sx={{ gap: 2 }}>
            <DialogContentText>The selected approver is no longer available. Choose another allowed approver for this request.</DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
            {pool.length === 0 && <Alert severity="warning">No other approver is available. Name one under Dept approvers first.</Alert>}
            <Autocomplete options={pool} value={pick} onChange={(_, v) => setPick(v)} isOptionEqualToValue={(a, b) => a.empNo === b.empNo} renderInput={(p) => <TextField {...p} label="New approver" required />} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button color="inherit" onClick={() => setPickOpen(false)} disabled={busy}>Close</Button>
          <Button variant="contained" disabled={busy || !pick} onClick={() => run(() => reassign(r.id, pick!.empNo), 'Approver changed')}>{busy ? 'Saving…' : 'Change approver'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg('')}><Alert severity="success" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
