'use client';
import { pageTitle } from '@/lib/ui';
import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Alert, Avatar, Box, Button, Chip, FormControlLabel, Stack, Switch, Tab, Tabs, Typography } from '@mui/material';
import { type GridColDef } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import AppGrid from '../AppGrid';
import { StatusChip, STATUS } from './common';

export type RequestRow = {
  id: number; no: string; status: string; requester: string; dept: string; approver: string; items: number;
  at: string | null; updated: string | null; auto: boolean; attention: string;
};
type Props = {
  mode: 'mine' | 'approvals' | 'admin';
  title: string; subtitle: string;
  rows: RequestRow[]; capped: boolean; total: number;
  attention?: boolean; tab?: 'pending' | 'decided';
};
const IST = { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' } as const;
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const when = (v: unknown) => (v instanceof Date ? v.toLocaleString('en-IN', IST) : '');

export default function RequestsList({ mode, title, subtitle, rows, capped, total, attention = false, tab }: Props) {
  const router = useRouter(); const pathname = usePathname(); const [, start] = useTransition();
  const [onlyAttention, setOnlyAttention] = useState(attention);
  const [pill, setPill] = useState('ALL');
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length };
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);
  const shown = useMemo(() => {
    const base = mode === 'admin' && onlyAttention ? rows.filter((r) => r.attention) : rows;
    return pill === 'ALL' ? base : base.filter((r) => r.status === pill);
  }, [rows, mode, onlyAttention, pill]);

  const columns = useMemo<GridColDef<RequestRow>[]>(() => {
    const c: GridColDef<RequestRow>[] = [
      { field: 'no', headerName: 'Request no.', minWidth: 150, flex: 0.9, renderCell: (p) => <Link href={`/requests/${p.row.id}`} style={{ color: 'inherit', fontWeight: 700 }}>{p.value as string}</Link> },
      { field: 'at', headerName: 'Raised on', type: 'dateTime', minWidth: 170, flex: 0.9, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: when },
    ];
    if (mode !== 'mine') c.push({ field: 'requester', headerName: 'Requester', minWidth: 190, flex: 1, renderCell: (p) => (<Stack direction="row" sx={{ gap: 1.25, alignItems: 'center' }}><Avatar sx={{ width: 28, height: 28, fontSize: 12, bgcolor: 'primary.main' }}>{initials(String(p.value ?? ''))}</Avatar><span>{p.value as string}</span></Stack>) }, { field: 'dept', headerName: 'Department', minWidth: 150, flex: 0.9 });
    if (mode !== 'approvals') c.push({ field: 'approver', headerName: 'HOD approver', minWidth: 160, flex: 0.9, valueFormatter: (v: string) => v || '—' });
    c.push({ field: 'items', headerName: 'Items', type: 'number', width: 100, align: 'center', headerAlign: 'center', renderCell: (p) => <Chip size="small" variant="outlined" icon={<Inventory2OutlinedIcon />} label={p.value as number} /> });
    c.push({
      field: 'status', headerName: 'Status', type: 'singleSelect', minWidth: 200, flex: 1,
      valueOptions: Object.entries(STATUS).map(([value, v]) => ({ value, label: v.text })),
      renderCell: (p) => (
        <Stack direction="row" sx={{ gap: 0.75, alignItems: 'center', flexWrap: 'wrap', py: 0.5 }}>
          <StatusChip status={p.row.status} />
          {p.row.auto && <Chip size="small" variant="outlined" label="Auto-approved" />}
          {p.row.attention && <Chip size="small" color="error" icon={<WarningAmberOutlinedIcon />} label={p.row.attention} />}
        </Stack>
      ),
    });
    c.push({ field: 'updated', headerName: 'Last updated', type: 'dateTime', minWidth: 170, flex: 0.9, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: when });
    c.push({ field: 'go', headerName: '', width: 48, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true, renderCell: () => <ChevronRightIcon className="row-go" fontSize="small" sx={{ color: 'text.disabled', opacity: 0.5, transition: 'all .15s' }} /> });
    return c;
  }, [mode]);

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box><Typography variant="h5" sx={pageTitle}>{title}</Typography><Typography variant="body2" color="text.secondary">{subtitle}</Typography></Box>
        {mode === 'mine' && <Button component={Link} href="/requests/new" variant="contained" startIcon={<AddIcon />}>New request</Button>}
      </Stack>

      {mode === 'approvals' && (
        <Tabs value={tab ?? 'pending'} onChange={(_, v) => start(() => router.replace(v === 'pending' ? pathname : `${pathname}?tab=${v}`))} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="pending" label="Waiting for me" /><Tab value="decided" label="Decided by me" />
        </Tabs>
      )}
      {mode === 'admin' && <FormControlLabel sx={{ mb: 1 }} control={<Switch checked={onlyAttention} onChange={(e) => setOnlyAttention(e.target.checked)} />} label="Needs attention only" />}
      {capped && <Alert severity="info" sx={{ mb: 1.5 }}>Showing the newest {rows.length} of {total} requests. Use Reports for the full history.</Alert>}

      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
        {[['ALL', 'All'], ...Object.entries(STATUS).map(([k, v]) => [k, v.text])].filter(([k]) => k === 'ALL' || counts[k!]).map(([k, label]) => (
          <Chip key={k} clickable onClick={() => setPill(k!)} color={pill === k ? 'primary' : 'default'} variant={pill === k ? 'filled' : 'outlined'}
            label={`${label} · ${counts[k!] ?? 0}`} sx={{ fontWeight: 600 }} />
        ))}
      </Stack>

      <AppGrid rows={shown} columns={columns} rowHref={(r) => `/requests/${r.id}`} csvName={title.toLowerCase().replace(/\s+/g, '-')} emptyText="No requests to show."
        initialState={{ sorting: { sortModel: [{ field: 'at', sort: 'desc' }] }, columns: { columnVisibilityModel: { updated: false, dept: false } } }} />
    </>
  );
}
