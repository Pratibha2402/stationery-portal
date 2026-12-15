'use client';
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, TextField } from '@mui/material';
import FilePicker from './FilePicker';
import type { Result } from '@/lib/result';

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const DOC_ACCEPT = '.pdf,.png,.jpg,.jpeg,.xlsx,.xls,.docx,.doc,.csv';

function useSubmit(onDone: (m: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<Result>, message: string) {
    setBusy(true); setError('');
    const r = await fn().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    if (r.ok) onDone(message); else setError(r.error);
  }
  return { busy, error, setError, run };
}

export function AddStockDialog({ open, itemId, itemLabel, unit, onClose, onDone, addStock }: {
  open: boolean; itemId: number; itemLabel: string; unit: string; onClose: () => void; onDone: (m: string) => void;
  addStock: (itemId: number, fd: FormData) => Promise<Result>;
}) {
  const [poNo, setPoNo] = useState(''); const [qty, setQty] = useState(''); const [date, setDate] = useState(today());
  const [remarks, setRemarks] = useState(''); const [docs, setDocs] = useState<File[]>([]);
  const { busy, error, setError, run } = useSubmit(onDone);
  useEffect(() => { if (open) { setPoNo(''); setQty(''); setDate(today()); setRemarks(''); setDocs([]); setError(''); } }, [open, setError]);
  const submit = () => {
    const fd = new FormData();
    fd.set('poNo', poNo); fd.set('qty', qty); fd.set('receivedDate', date); fd.set('remarks', remarks);
    docs.forEach((f) => fd.append('files', f));
    return run(() => addStock(itemId, fd), 'Stock added');
  };
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Add stock</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2 }}>
          <DialogContentText>{itemLabel}. Each receipt is saved as its own PO batch; requests are issued from the oldest batch first.</DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
            <TextField label="PO number" required value={poNo} onChange={(e) => setPoNo(e.target.value)} slotProps={{ htmlInput: { maxLength: 50 } }} />
            <TextField label={`Quantity (${unit})`} required type="number" value={qty} onChange={(e) => setQty(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 9999999 } }} />
            <TextField label="Received date" type="date" value={date} onChange={(e) => setDate(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today() } }} />
          </Box>
          <TextField label="Remarks" required multiline minRows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <FilePicker label="Attach files" multiple files={docs} onChange={setDocs} accept={DOC_ACCEPT} hint="PO copy, challan … up to 5 files, 5 MB each" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Add stock'}</Button>
      </DialogActions>
    </Dialog>
  );
}

export type BatchRow = { id: number; poNo: string; received: number; remaining: number };

export function AdjustBatchDialog({ batch, onClose, onDone, adjust }: {
  batch: BatchRow | null; onClose: () => void; onDone: (m: string) => void; adjust: (batchId: number, fd: FormData) => Promise<Result>;
}) {
  const [value, setValue] = useState(''); const [remarks, setRemarks] = useState(''); const [docs, setDocs] = useState<File[]>([]);
  const { busy, error, setError, run } = useSubmit(onDone);
  useEffect(() => { if (batch) { setValue(String(batch.remaining)); setRemarks(''); setDocs([]); setError(''); } }, [batch, setError]);
  const submit = () => {
    if (!batch) return;
    const fd = new FormData();
    fd.set('newRemaining', value); fd.set('remarks', remarks);
    docs.forEach((f) => fd.append('files', f));
    return run(() => adjust(batch.id, fd), 'Stock adjusted');
  };
  return (
    <Dialog open={!!batch} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Adjust batch {batch?.poNo}</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2 }}>
          <DialogContentText>
            Received {batch?.received}, currently {batch?.remaining} left. Use this for damage, loss or a recount. To record <em>extra</em> stock, add a new PO batch instead.
          </DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Correct remaining quantity" type="number" required value={value} onChange={(e) => setValue(e.target.value)} slotProps={{ htmlInput: { min: 0, max: batch?.received } }} />
          <TextField label="Remarks" required multiline minRows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} helperText="Why is the quantity being corrected?" slotProps={{ htmlInput: { maxLength: 500 } }} />
          <FilePicker label="Attach files" multiple files={docs} onChange={setDocs} accept={DOC_ACCEPT} hint="Survey report, approval … optional" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save adjustment'}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function DeleteItemDialog({ open, itemId, itemLabel, qty, onClose, onDone, del }: {
  open: boolean; itemId: number; itemLabel: string; qty: number; onClose: () => void; onDone: (m: string) => void;
  del: (itemId: number, remarks: string) => Promise<Result>;
}) {
  const [remarks, setRemarks] = useState('');
  const { busy, error, setError, run } = useSubmit(onDone);
  useEffect(() => { if (open) { setRemarks(''); setError(''); } }, [open, setError]);
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Delete item</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2 }}>
          <DialogContentText>
            {itemLabel} will be removed from the list and from new requests. Its history is kept for audit.
            {qty > 0 ? ` It still has ${qty} in stock.` : ''}
          </DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Remarks" required multiline minRows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} helperText="Why is this item being deleted?" slotProps={{ htmlInput: { maxLength: 500 } }} />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => del(itemId, remarks), 'Item deleted')}>{busy ? 'Deleting…' : 'Delete item'}</Button>
      </DialogActions>
    </Dialog>
  );
}
