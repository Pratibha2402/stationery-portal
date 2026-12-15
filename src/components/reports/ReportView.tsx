'use client';
import { useState, useTransition } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Alert, Autocomplete, Box, Button, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Typography } from '@mui/material';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { REPORTS, type ReportData, type ReportFilters, type ReportType } from '@/lib/reportMeta';
import { STATUS } from '../requests/common';

type Dept = { id: string; label: string };

export default function ReportView({ type, filters, data }: { type: ReportType; filters: ReportFilters; data: ReportData }) {
  const router = useRouter(); const pathname = usePathname(); const [, start] = useTransition();
  const meta = REPORTS[type];
  const [f, setF] = useState(filters);
  const [depts, setDepts] = useState<Dept[]>([]);
  const [dept, setDept] = useState<Dept | null>(filters.dept ? { id: filters.dept, label: filters.dept } : null);

  const qs = (t: ReportType, x: ReportFilters) => {
    const sp = new URLSearchParams({ type: t });
    if (meta && REPORTS[t].dates) { if (x.from) sp.set('from', x.from); if (x.to) sp.set('to', x.to); }
    if (REPORTS[t].status && x.status) sp.set('status', x.status);
    if (REPORTS[t].dept && x.dept) sp.set('dept', x.dept);
    return sp;
  };
  const apply = (t: ReportType = type, x: ReportFilters = f) => start(() => router.replace(`${pathname}?${qs(t, x)}`));
  async function findDept(q: string) {
    const r = await fetch(`/api/lookups/departments?q=${encodeURIComponent(q)}`).then((x) => (x.ok ? x.json() : [])).catch(() => []);
    setDepts(r);
  }
  const bad = f.from && f.to && f.from > f.to;

  return (
    <>
      <Typography variant="h5">Reports</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{meta.note}</Typography>
      <Tabs value={type} onChange={(_, v: ReportType) => apply(v)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        {(Object.keys(REPORTS) as ReportType[]).map((k) => <Tab key={k} value={k} label={REPORTS[k].title} />)}
      </Tabs>

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 2, alignItems: 'center', gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr) auto' } }}>
          {meta.dates ? <>
            <TextField type="date" label="From" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" label="To" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          </> : <Box sx={{ gridColumn: { md: 'span 2' }, color: 'text.secondary', fontSize: 14 }}>Shows the position as of now. Dates do not apply.</Box>}
          {meta.status ? (
            <TextField select label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <MenuItem value="">All</MenuItem>
              {Object.entries(STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v.text}</MenuItem>)}
            </TextField>
          ) : <Box />}
          {meta.dept ? (
            <Autocomplete options={depts} value={dept} filterOptions={(x) => x} isOptionEqualToValue={(a, b) => a.id === b.id} noOptionsText="Type to search departments"
              onInputChange={(_, v, reason) => { if (reason === 'input' && v.length >= 1) void findDept(v); }}
              onChange={(_, v) => { setDept(v); setF({ ...f, dept: v?.id ?? '' }); }}
              renderInput={(p) => <TextField {...p} label="Requester department" />} />
          ) : <Box />}
          <Stack direction="row" sx={{ gap: 1 }}>
            <Button variant="contained" onClick={() => apply()} disabled={!!bad}>Show</Button>
            <Button variant="outlined" startIcon={<FileDownloadOutlinedIcon />} component="a" href={`/api/reports/${type}?${qs(type, f)}`} disabled={!!bad}>Excel</Button>
          </Stack>
        </Box>
        {bad && <Alert severity="warning" sx={{ mt: 1.5 }}>The From date is after the To date.</Alert>}
      </Paper>

      <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: '60vh' }}>
        <Table size="small" stickyHeader>
          <TableHead><TableRow>{data.columns.map((c) => <TableCell key={c} sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {data.rows.map((r, i) => (
              <TableRow key={i} hover>{r.map((v, j) => <TableCell key={j} align={typeof v === 'number' ? 'right' : 'left'} sx={{ whiteSpace: j < 3 ? 'nowrap' : 'normal' }}>{v}</TableCell>)}</TableRow>
            ))}
            {!data.rows.length && <TableRow><TableCell colSpan={data.columns.length}><Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>No data for these filters.</Box></TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        {data.rows.length} row(s){data.truncated ? ' shown. More exist: narrow the dates or download the Excel file.' : ''}
      </Typography>
    </>
  );
}
