'use client';
import { pageTitle } from '@/lib/ui';
import { type GridColDef } from '@mui/x-data-grid';
import AppGrid from '../AppGrid';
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
  const columns: GridColDef<ApproverRow>[] = [
    { field: 'deptName', headerName: 'Department', minWidth: 200, flex: 1, renderCell: (p) => <span>{p.row.deptName} <Typography component="span" variant="caption" color="text.secondary">({p.row.dept})</Typography></span> },
    { field: 'name', headerName: 'Approver', minWidth: 200, flex: 1, renderCell: (p) => <span>{p.row.name} <Typography component="span" variant="caption" color="text.secondary">({p.row.empNo}{p.row.grade ? `, ${p.row.grade}` : ''})</Typography></span> },
    { field: 'remarks', headerName: 'Remarks', minWidth: 220, flex: 1.4 },
    { field: 'by', headerName: 'Added by', minWidth: 150, flex: 0.8 },
    { field: 'at', headerName: 'Added on', type: 'dateTime', minWidth: 170, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: (v: Date | null) => (v ? v.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '') },
    { field: 'state', headerName: 'Status', type: 'singleSelect', valueOptions: ['Active', 'Employee left', 'Removed'], minWidth: 140,
      valueGetter: (_v, r) => (r.active ? (r.empActive ? 'Active' : 'Employee left') : 'Removed'),
      renderCell: (p) => (p.row.active ? (p.row.empActive ? <Chip size="small" color="success" variant="outlined" label="Active" /> : <Chip size="small" color="error" label="Employee left" />) : <Chip size="small" label="Removed" />) },
    { field: 'actions', headerName: '', width: 100, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
      renderCell: (p) => (p.row.active ? <Button size="small" color="inherit" onClick={() => { setDel(p.row); setDelRemarks(''); setError(''); }}>Remove</Button> : null) },
  ];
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
        <Typography variant="h5" sx={pageTitle}>Department approvers</Typography>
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

      <AppGrid rows={rows} columns={columns} csvName="dept-approvers" emptyText="No extra approvers named yet." getRowClassName={(p) => (p.row.active ? '' : 'row-off')} sx={{ '& .row-off': { opacity: 0.55 } }}
        initialState={{ sorting: { sortModel: [{ field: 'deptName', sort: 'asc' }] } }} />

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
