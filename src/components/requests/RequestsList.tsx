'use client';
import ClickableRow from '@/components/ClickableRow';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Box, Button, Chip, FormControlLabel, InputAdornment, MenuItem, Paper, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { StatusChip, fmtDate, STATUS } from './common';

export type RequestRow = { id: number; no: string; status: string; requester: string; items: number; at: string | null; auto: boolean; attention: string };
type Props = {
  mode: 'mine' | 'approvals' | 'admin';
  title: string; subtitle: string;
  rows: RequestRow[]; total: number; page: number; pageSize: number;
  status: string; q: string; attention: boolean; tab?: 'pending' | 'decided'; hideStatus?: boolean;
};

export default function RequestsList({ mode, title, subtitle, rows, total, page, pageSize, status, q, attention, tab, hideStatus }: Props) {
  const router = useRouter(); const pathname = usePathname();
  const [, start] = useTransition();
  const [search, setSearch] = useState(q);

  const go = (n: { q?: string; status?: string; attention?: boolean; page?: number; tab?: string }) => {
    const sp = new URLSearchParams();
    const nq = n.q ?? search; const ns = n.status ?? status; const na = n.attention ?? attention; const nt = n.tab ?? tab;
    if (nq) sp.set('q', nq); if (ns && ns !== 'all') sp.set('status', ns); if (na) sp.set('attention', '1'); if (nt && nt !== 'pending') sp.set('tab', nt);
    if (n.page && n.page > 1) sp.set('page', String(n.page));
    start(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ''}`));
  };
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => go({ q: search, page: 1 }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const showStatus = !hideStatus && (mode !== 'approvals' || tab === 'decided');
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="h5">{title}</Typography><Typography variant="body2" color="text.secondary">{subtitle}</Typography></Box>
        {mode === 'mine' && <Button component={Link} href="/requests/new" variant="contained" startIcon={<AddIcon />}>New request</Button>}
      </Stack>

      {mode === 'approvals' && (
        <Tabs value={tab ?? 'pending'} onChange={(_, v) => go({ tab: v, page: 1 })} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="pending" label="Waiting for me" /><Tab value="decided" label="Decided by me" />
        </Tabs>
      )}

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: showStatus ? '2fr 1fr auto' : '1fr' } }}>
          <TextField placeholder="Search by request number" value={search} onChange={(e) => setSearch(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }, htmlInput: { maxLength: 30, 'aria-label': 'Search requests' } }} />
          {showStatus && (
            <TextField select label="Status" value={status} onChange={(e) => go({ status: e.target.value, page: 1 })}>
              <MenuItem value="all">All</MenuItem>
              {Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v.text}</MenuItem>)}
            </TextField>
          )}
          {mode === 'admin' && <FormControlLabel control={<Switch checked={attention} onChange={(e) => go({ attention: e.target.checked, page: 1 })} />} label="Needs attention" />}
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Request no.</TableCell><TableCell>Raised on</TableCell>{mode !== 'mine' && <TableCell>Requester</TableCell>}
              <TableCell align="right">Items</TableCell><TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <ClickableRow key={r.id} href={`/requests/${r.id}`} sx={{ '& td': { py: 1 } }}>
                <TableCell sx={{ fontWeight: 600 }}><Link href={`/requests/${r.id}`} style={{ color: 'inherit' }}>{r.no}</Link></TableCell>
                <TableCell>{fmtDate(r.at)}</TableCell>
                {mode !== 'mine' && <TableCell>{r.requester}</TableCell>}
                <TableCell align="right">{r.items}</TableCell>
                <TableCell>
                  <Stack direction="row" sx={{ gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
                    <StatusChip status={r.status} />
                    {r.auto && <Chip size="small" variant="outlined" label="Auto-approved" />}
                    {r.attention && <Chip size="small" color="error" icon={<WarningAmberOutlinedIcon />} label={r.attention} />}
                  </Stack>
                </TableCell>
              </ClickableRow>
            ))}
            {!rows.length && <TableRow><TableCell colSpan={5}><Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>Nothing to show.</Box></TableCell></TableRow>}
          </TableBody>
        </Table>
        <TablePagination component="div" count={total} page={page - 1} rowsPerPage={pageSize} rowsPerPageOptions={[pageSize]} onPageChange={(_, p) => go({ page: p + 1 })} />
      </TableContainer>
    </>
  );
}
