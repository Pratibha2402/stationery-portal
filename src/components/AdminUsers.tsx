'use client';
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

  return (
    <>
      <Typography variant="h5" sx={{ mb: 2 }}>Admin users</Typography>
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

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Emp no</TableCell><TableCell>Name</TableCell><TableCell>Department</TableCell><TableCell>Grade</TableCell>
              <TableCell align="right" />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.roleId} hover>
                <TableCell>{r.empNo}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.dept}</TableCell><TableCell>{r.grade}</TableCell>
                <TableCell align="right">
                  <IconButton size="small" aria-label={`Remove ${r.name}`} disabled={busy || r.isMe}
                    title={r.isMe ? 'You cannot remove yourself' : 'Remove admin access'}
                    onClick={() => window.confirm(`Remove admin access for ${r.name}?`) && run(() => remove(r.roleId), 'Admin removed')}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        Lists people given admin directly. Anyone who is admin through their department role is not shown here.
      </Typography>

      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {msg ? <Alert severity={msg.severity} onClose={() => setMsg(null)} variant="filled">{msg.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
