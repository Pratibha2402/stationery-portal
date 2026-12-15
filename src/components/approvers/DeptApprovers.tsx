'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Snackbar, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import SearchSelect, { type Option } from '../SearchSelect';
import type { Result } from '@/lib/result';
import { fmtDate } from '../requests/common';

export type ApproverRow = { id: number; dept: string; deptName: string; empNo: number; name: string; grade: string; active: boolean; empActive: boolean; remarks: string; by: string; at: string | null };
type Props = {
  rows: ApproverRow[];
  add: (dept: string, empNo: number, remarks: string) => Promise<Result>;
  remove: (id: number, remarks: string) => Promise<Result>;
};

export default function DeptApprovers({ rows, add, remove }: Props) {
  const router = useRouter();
  const [dept, setDept] = useState<Option | null>(null);
  const [emp, setEmp] = useState<Option | null>(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [del, setDel] = useState<ApproverRow | null>(null);
  const [delRemarks, setDelRemarks] = useState('');

  async function doAdd() {
    setBusy(true); setError('');
    const r = await add(dept ? String(dept.id) : '', emp ? Number(emp.id) : 0, remarks).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    if (r.ok) { setMsg('Approver added'); setDept(null); setEmp(null); setRemarks(''); router.refresh(); } else setError(r.error);
  }
  async function doRemove() {
    if (!del) return;
    setBusy(true); setError('');
    const r = await remove(del.id, delRemarks).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    if (r.ok) { setDel(null); setDelRemarks(''); setMsg('Approver removed'); router.refresh(); } else setError(r.error);
  }

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h5">Department approvers</Typography>
        <Typography variant="body2" color="text.secondary">
          Requests are normally approved by officers of grade F or above in the same department, or in the requester&apos;s reporting line up to grade H. Name an extra approver here for departments where there is nobody, or to add someone else. The requester chooses one approver from this combined list. Anyone named here is treated as an HOD, so their own requests go straight to the admin.
        </Typography>
      </Box>
      <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
        <Stack sx={{ gap: 2 }}>
          {error && !del && <Alert severity="error">{error}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <SearchSelect label="Department" required endpoint="/api/lookups/departments" value={dept} onChange={setDept} />
            <SearchSelect label="Approver (employee)" required endpoint="/api/lookups/employees" value={emp} onChange={setEmp} />
          </Box>
          <TextField label="Remarks" required value={remarks} onChange={(e) => setRemarks(e.target.value)} helperText="Why is this person being named? (recorded)" slotProps={{ htmlInput: { maxLength: 400 } }} />
          <Box><Button variant="contained" startIcon={<PersonAddAlt1OutlinedIcon />} disabled={busy} onClick={doAdd}>{busy && !del ? 'Adding…' : 'Add approver'}</Button></Box>
        </Stack>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead><TableRow><TableCell>Department</TableCell><TableCell>Approver</TableCell><TableCell>Remarks</TableCell><TableCell>Added</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} sx={{ opacity: r.active ? 1 : 0.55 }}>
                <TableCell>{r.deptName} <Typography component="span" variant="caption" color="text.secondary">({r.dept})</Typography></TableCell>
                <TableCell>{r.name} <Typography component="span" variant="caption" color="text.secondary">({r.empNo}{r.grade ? `, ${r.grade}` : ''})</Typography></TableCell>
                <TableCell sx={{ maxWidth: 320 }}>{r.remarks}</TableCell>
                <TableCell>{r.by}<br /><Typography variant="caption" color="text.secondary">{fmtDate(r.at)}</Typography></TableCell>
                <TableCell>{r.active ? (r.empActive ? <Chip size="small" color="success" variant="outlined" label="Active" /> : <Chip size="small" color="error" label="Employee left" />) : <Chip size="small" label="Removed" />}</TableCell>
                <TableCell align="right">{r.active && <Button size="small" color="inherit" onClick={() => { setDel(r); setDelRemarks(''); setError(''); }}>Remove</Button>}</TableCell>
              </TableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={6}><Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>No extra approvers named yet.</Box></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={!!del} onClose={busy ? undefined : () => setDel(null)} fullWidth maxWidth="sm">
        <DialogTitle>Remove approver</DialogTitle>
        <DialogContent dividers>
          <Stack sx={{ gap: 2 }}>
            <Typography>{del?.name} will no longer be an approver for {del?.deptName}. Requests already assigned to them stay with them.</Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Remarks" required multiline minRows={2} value={delRemarks} onChange={(e) => setDelRemarks(e.target.value)} slotProps={{ htmlInput: { maxLength: 300 } }} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button color="inherit" onClick={() => setDel(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color="error" onClick={doRemove} disabled={busy}>{busy ? 'Removing…' : 'Remove'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!msg} autoHideDuration={5000} onClose={() => setMsg('')}><Alert severity="success" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
