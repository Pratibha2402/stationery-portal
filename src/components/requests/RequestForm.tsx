'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Autocomplete, Box, Button, IconButton, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import SearchSelect, { type Option } from '../SearchSelect';
import type { Outcome } from '@/lib/requests';

type Line = { key: number; item: Option | null; qty: string };
type Props = {
  route: { auto: boolean; grade: string; approvers: { empNo: number; name: string; grade: string; desig: string; dept: string; source: string }[] };
  submit: (input: { lines: { itemId: number; qty: number }[]; purpose: string; approverEmpNo: number | null }) => Promise<Outcome<{ id: number; requestNo: string }>>;
};

export default function RequestForm({ route, submit }: Props) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([{ key: 1, item: null, qty: '1' }]);
  const [purpose, setPurpose] = useState('');
  const pool = route.approvers;
  const [approver, setApprover] = useState<(typeof pool)[number] | null>(pool.length === 1 ? pool[0]! : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function send() {
    setError('');
    const out: { itemId: number; qty: number }[] = [];
    for (const l of lines) {
      if (!l.item) return setError('Select an item on every row, or remove the empty row.');
      if (!/^\d{1,5}$/.test(l.qty) || Number(l.qty) < 1) return setError('Enter a whole-number quantity (1 or more) on every row.');
      const avail = Number(l.item.availableQty);
      if (Number(l.qty) > avail) return setError(`${l.item.label.split(' (')[0]}: only ${avail} available.`);
      out.push({ itemId: Number(l.item.id), qty: Number(l.qty) });
    }
    if (!route.auto && pool.length && !approver) return setError('Select the HOD who should approve this request.');
    setBusy(true);
    const r = await submit({ lines: out, purpose, approverEmpNo: approver?.empNo ?? null }).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as const);
    setBusy(false);
    if (r.ok) router.push(`/requests/${r.id}`); else setError(r.error);
  }

  return (
    <>
      <Box sx={{ mb: 2.5 }}><Typography variant="h5">New stationery request</Typography>
        <Typography variant="body2" color="text.secondary">Only items that are in stock can be requested.</Typography></Box>

      {route.auto && <Alert severity="info" sx={{ mb: 2.5 }}>{`As an HOD (grade ${route.grade || '-'} or a named approver) your request does not need HOD approval. It goes straight to the stationery admin.`}</Alert>}
      {!route.auto && pool.length === 0 && <Alert severity="warning" sx={{ mb: 2.5 }}>No HOD approver could be found for you. You can still submit; the stationery admin will be asked to act on it.</Alert>}

      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Stack sx={{ gap: 2 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {lines.map((l, i) => {
            const unit = String(l.item?.unit ?? '');
            return (
              <Box key={l.key} sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '3fr 1fr auto' }, alignItems: 'start' }}>
                <SearchSelect label={`Item ${i + 1}`} endpoint="/api/lookups/items" params={{ available: '1' }} value={l.item} onChange={(o) => set(l.key, { item: o })} />
                <TextField label={unit ? `Quantity (${unit})` : 'Quantity'} type="number" value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })}
                  slotProps={{ htmlInput: { min: 1, max: l.item ? Number(l.item.availableQty) : 99999 } }}
                  helperText={l.item ? `Available: ${l.item.availableQty} ${unit}` : ' '} />
                <Tooltip title="Remove row"><span><IconButton aria-label="Remove row" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} sx={{ mt: 0.5 }}><DeleteOutlinedIcon /></IconButton></span></Tooltip>
              </Box>
            );
          })}
          {!route.auto && pool.length > 0 && (
            <Autocomplete options={pool} value={approver} onChange={(_, v) => setApprover(v)} isOptionEqualToValue={(a, b) => a.empNo === b.empNo}
              getOptionLabel={(o) => `${o.name} (${o.empNo})`} noOptionsText="No matching approver"
              renderOption={(props, o) => (
                <li {...props} key={o.empNo}>
                  <Box><Typography variant="body2">{o.name} <Typography component="span" variant="caption" color="text.secondary">({o.empNo})</Typography></Typography>
                    <Typography variant="caption" color="text.secondary">{[o.desig, o.dept, o.grade ? `Grade ${o.grade}` : ''].filter(Boolean).join(' · ')}</Typography></Box>
                </li>
              )}
              renderInput={(params) => <TextField {...params} label="HOD approver" required helperText="Choose one HOD. Only the person you choose can approve or reject this request." />} />
          )}
          <Box><Button startIcon={<AddIcon />} color="inherit" disabled={lines.length >= 30} onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, item: null, qty: '1' }])}>Add another item</Button></Box>
          <TextField label="Purpose (optional)" multiline minRows={2} value={purpose} onChange={(e) => setPurpose(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <Stack direction="row" sx={{ gap: 1.5 }}>
            <Button variant="contained" onClick={send} disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</Button>
            <Button color="inherit" onClick={() => router.push('/requests')} disabled={busy}>Cancel</Button>
          </Stack>
        </Stack>
      </Paper>
    </>
  );
}
