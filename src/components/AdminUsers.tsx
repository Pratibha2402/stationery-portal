'use client';
import { pageTitle } from '@/lib/ui';
import { type GridColDef } from '@mui/x-data-grid';
import AppGrid from './AppGrid';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Button, IconButton, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import SearchSelect, { type Option } from './SearchSelect';
import type { Result } from '@/lib/result';

export type AdminRow = { roleId: number; empNo: string; name: string; dept: string; grade: string; isMe: boolean };

type Props = {
  rows: AdminRow[];
  add: (empNo: number) => Promise<Result>;
  remove: (roleId: number) => Promise<Result>;
};

export default function AdminUsers({ rows, add, remove }: Props) {
  const router = useRouter();
  const [pick, setPick] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);

  async function run(action: () => Promise<Result>, success: string, after?: () => void) {
    setBusy(true);
    const r = await action().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    if (r.ok) { setMsg({ severity: 'success', text: success }); after?.(); router.refresh(); }
    else setMsg({ severity: 'error', text: r.error });
  }

  const columns: GridColDef<AdminRow>[] = [
    { field: 'empNo', headerName: 'Emp no', width: 120 },
    { field: 'name', headerName: 'Name', minWidth: 200, flex: 1 },
    { field: 'dept', headerName: 'Department', minWidth: 180, flex: 1 },
    { field: 'grade', headerName: 'Grade', width: 100 },
    { field: 'actions', headerName: '', width: 80, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
      renderCell: (p) => (
        <IconButton size="small" aria-label={`Remove ${p.row.name}`} disabled={busy || p.row.isMe} title={p.row.isMe ? 'You cannot remove yourself' : 'Remove admin access'}
          onClick={() => window.confirm(`Remove admin access for ${p.row.name}?`) && run(() => remove(p.row.roleId), 'Admin removed')}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      ) },
  ];
  return (
    <>
      <Typography variant="h5" sx={{ ...pageTitle, mb: 2 }}>Admin users</Typography>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'flex-start' } }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <SearchSelect label="Search employee by name or number" endpoint="/api/lookups/employees"
              value={pick} onChange={setPick} minChars={2} />
          </div>
          <Button variant="contained" size="large" disabled={!pick || busy}
            onClick={() => pick && run(() => add(Number(pick.id)), 'Admin added', () => setPick(null))}>
            Make admin
          </Button>
        </Stack>
      </Paper>

      <AppGrid rows={rows} columns={columns} getRowId={(r) => r.roleId} csvName="admins" emptyText="No direct admins." />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Lists people given admin directly. Anyone who is admin through their department role is not shown here.
      </Typography>

      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg(null)}>
        {msg ? <Alert severity={msg.severity} onClose={() => setMsg(null)} variant="filled">{msg.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
