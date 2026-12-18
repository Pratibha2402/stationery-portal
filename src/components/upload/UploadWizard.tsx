'use client';
import { pageTitle } from '@/lib/ui';
import { type GridColDef } from '@mui/x-data-grid';
import AppGrid from '../AppGrid';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert, Box, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import FilePicker from '../items/FilePicker';
import type { CheckOutcome } from '@/lib/upload';
import { apiUrl } from '@/lib/url';

export type RecentUpload = { id: number; file: string; by: string; at: string | null; total: number; status: string; failed: number };
type Props = {
  recent: RecentUpload[];
  check: (fd: FormData) => Promise<CheckOutcome>;
  run: (uploadId: number) => Promise<{ ok: true; imported: number; newItems: number } | { ok: false; error: string }>;
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '');
const STATUS_COLOR = { COMMITTED: 'success', VALIDATED: 'info', FAILED: 'error' } as const;

const uploadCols: GridColDef<RecentUpload>[] = [
  { field: 'id', headerName: '#', type: 'number', width: 80 },
  { field: 'file', headerName: 'File', minWidth: 200, flex: 1.2 },
  { field: 'by', headerName: 'By', minWidth: 140, flex: 0.8 },
  { field: 'at', headerName: 'When', type: 'dateTime', minWidth: 170, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: (v: Date | null) => (v ? v.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '') },
  { field: 'total', headerName: 'Rows', type: 'number', width: 90 },
  { field: 'status', headerName: 'Status', type: 'singleSelect', valueOptions: ['VALIDATED', 'FAILED', 'IMPORTED'], minWidth: 190,
    renderCell: (p) => <Chip size="small" label={p.row.status === 'VALIDATED' ? 'Not imported' : p.row.status === 'FAILED' ? `${p.row.failed} row(s) with errors` : 'Imported'} color={STATUS_COLOR[p.row.status as keyof typeof STATUS_COLOR] ?? 'default'} variant="outlined" /> },
  { field: 'actions', headerName: '', width: 100, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
    renderCell: (p) => (p.row.status === 'FAILED'
      ? <Button size="small" color="inherit" href={apiUrl(`/api/uploads/${p.row.id}/errors`)}>Errors</Button>
      : <Button size="small" color="inherit" href={apiUrl(`/api/uploads/${p.row.id}/file`)}>File</Button>) },
];

export default function UploadWizard({ recent, check, run }: Props) {
  const router = useRouter();
  const [file, setFile] = useState<File[]>([]);
  const [defaultPo, setDefaultPo] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [out, setOut] = useState<Extract<CheckOutcome, { ok: true }> | null>(null);
  const [done, setDone] = useState<{ imported: number; newItems: number } | null>(null);

  async function doCheck() {
    setBusy(true); setError(''); setOut(null); setDone(null);
    const fd = new FormData();
    if (file[0]) fd.set('file', file[0]);
    fd.set('defaultPo', defaultPo); fd.set('remarks', remarks);
    const r = await check(fd).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as CheckOutcome);
    setBusy(false);
    if (!r.ok) setError(r.error); else { setOut(r); router.refresh(); }
  }
  async function doImport() {
    if (!out) return;
    setBusy(true); setError('');
    const r = await run(out.uploadId).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as const);
    setBusy(false);
    if (r.ok) { setDone({ imported: r.imported, newItems: r.newItems }); setOut(null); setFile([]); setRemarks(''); setDefaultPo(''); router.refresh(); }
    else setError(r.error);
  }

  return (
    <>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h5" sx={pageTitle}>Bulk upload</Typography>
        <Typography variant="body2" color="text.secondary">Add many items and stock receipts from one Excel file. The whole file is checked first; nothing is saved until you confirm.</Typography>
      </Box>

      <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
        <Stack sx={{ gap: 2.5 }}>
          <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip label="1" size="small" color="primary" />
            <Typography sx={{ fontWeight: 600 }}>Download the template</Typography>
            <Button size="small" variant="outlined" startIcon={<DownloadIcon />} href={apiUrl('/api/items/template')}>Excel template</Button>
            <Typography variant="caption" color="text.secondary">Units and categories in the drop-downs come from the portal.</Typography>
          </Stack>
          <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
            <Chip label="2" size="small" color="primary" />
            <Typography sx={{ fontWeight: 600 }}>Choose the filled file and check it</Typography>
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
          {done && (
            <Alert icon={<CheckCircleOutlineIcon />} severity="success" action={<Button component={Link} href="/admin/items" size="small" color="inherit">View items</Button>}>
              Imported {done.imported} row(s){done.newItems ? `, including ${done.newItems} new item(s)` : ''}.
            </Alert>
          )}
          <FilePicker label="Choose Excel file" files={file} onChange={(f) => { setFile(f); setOut(null); }} accept=".xlsx" hint=".xlsx only, up to 5 MB and 1000 rows" />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 2fr' } }}>
            <TextField label="Default PO number (optional)" value={defaultPo} onChange={(e) => setDefaultPo(e.target.value)} helperText="Used for rows that have no PO number" slotProps={{ htmlInput: { maxLength: 50 } }} />
            <TextField label="Remarks" required value={remarks} onChange={(e) => setRemarks(e.target.value)} helperText="Why is this file being uploaded? Saved in the history of every item it touches." slotProps={{ htmlInput: { maxLength: 500 } }} />
          </Box>
          <Box><Button variant="contained" startIcon={<UploadFileOutlinedIcon />} disabled={busy || !file.length} onClick={doCheck}>{busy && !out ? 'Checking…' : 'Check file'}</Button></Box>
        </Stack>
      </Paper>

      {out && !out.valid && (
        <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
          <Alert severity="error" sx={{ mb: 2 }} action={<Button size="small" color="inherit" startIcon={<DownloadIcon />} href={apiUrl(`/api/uploads/${out.uploadId}/errors`)}>Error report</Button>}>
            {out.errorCount} problem(s) found in {out.total} row(s). Nothing was imported. Fix the file and check it again.
          </Alert>
          <TableContainer sx={{ maxHeight: 360 }}>
            <Table size="small" stickyHeader>
              <TableHead><TableRow><TableCell>Excel row</TableCell><TableCell>Column</TableCell><TableCell>Problem</TableCell></TableRow></TableHead>
              <TableBody>{out.errors.map((e, i) => <TableRow key={i}><TableCell>{e.row}</TableCell><TableCell>{e.column ?? ''}</TableCell><TableCell>{e.message}</TableCell></TableRow>)}</TableBody>
            </Table>
          </TableContainer>
          {out.errorCount > out.errors.length && <Typography variant="caption" color="text.secondary">Showing the first {out.errors.length}. Download the error report for the rest.</Typography>}
        </Paper>
      )}

      {out?.valid && (
        <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
          <Alert severity="success" sx={{ mb: 2 }}>
            File is valid: {out.total} row(s), {out.summary.newItems} new item(s), {out.summary.stockRows} stock receipt(s) for existing items, total quantity {out.summary.totalQty}.
          </Alert>
          <TableContainer sx={{ maxHeight: 360 }}>
            <Table size="small" stickyHeader>
              <TableHead><TableRow><TableCell>Row</TableCell><TableCell>Action</TableCell><TableCell>Code</TableCell><TableCell>Item</TableCell><TableCell align="right">Qty</TableCell><TableCell>Unit</TableCell><TableCell>PO</TableCell><TableCell>Received</TableCell></TableRow></TableHead>
              <TableBody>
                {out.preview.map((p) => (
                  <TableRow key={p.row}>
                    <TableCell>{p.row}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" color={p.kind === 'NEW' ? 'secondary' : 'primary'} label={p.kind === 'NEW' ? 'New item' : 'Add stock'} /></TableCell>
                    <TableCell sx={{ fontFamily: 'monospace' }}>{p.code}</TableCell><TableCell>{p.name}</TableCell>
                    <TableCell align="right">{p.qty}</TableCell><TableCell>{p.unit}</TableCell><TableCell>{p.po || '—'}</TableCell><TableCell>{p.date}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {out.total > out.preview.length && <Typography variant="caption" color="text.secondary">Showing the first {out.preview.length} rows.</Typography>}
          <Stack direction="row" sx={{ gap: 1.5, mt: 2 }}>
            <Button variant="contained" color="secondary" onClick={doImport} disabled={busy}>{busy ? 'Importing…' : `Confirm and import ${out.total} row(s)`}</Button>
            <Button color="inherit" onClick={() => setOut(null)} disabled={busy}>Cancel</Button>
          </Stack>
        </Paper>
      )}

      <Typography variant="subtitle1" sx={{ mb: 1 }}>Recent uploads</Typography>
      <AppGrid rows={recent} columns={uploadCols} csvName="uploads" emptyText="No uploads yet." initialState={{ sorting: { sortModel: [{ field: 'id', sort: 'desc' }] } }} />
    </>
  );
}
