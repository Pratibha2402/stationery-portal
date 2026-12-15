'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Alert, Avatar, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Stack, Switch, TextField, Typography,
} from '@mui/material';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import SearchSelect, { type Option } from '../SearchSelect';
import FilePicker from './FilePicker';
import type { Result } from '@/lib/result';
import { apiUrl } from '@/lib/url';

export type ItemFormValues = {
  id: number; code: string; name: string; description: string; category: Option | null; unit: Option | null;
  reorder: number; active: boolean; hasImage: boolean; hasStock: boolean; v: number;
};

type Props = {
  open: boolean;
  item: ItemFormValues | null;                 // null = add a new item
  onClose: () => void;
  onDone: (message: string) => void;
  create: (fd: FormData) => Promise<Result>;
  update: (id: number, fd: FormData) => Promise<Result>;
  nextCode: (categoryId: number | null) => Promise<string>;
};

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function ItemFormDialog({ open, item, onClose, onDone, create, update, nextCode }: Props) {
  const isNew = !item;
  const [code, setCode] = useState('');
  const codeTouched = useRef(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Option | null>(null);
  const [unit, setUnit] = useState<Option | null>(null);
  const [reorder, setReorder] = useState('0');
  const [active, setActive] = useState(true);
  const [openingQty, setOpeningQty] = useState('0');
  const [poNo, setPoNo] = useState('');
  const [receivedDate, setReceivedDate] = useState(today());
  const [remarks, setRemarks] = useState('');
  const [image, setImage] = useState<File[]>([]);
  const [docs, setDocs] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);

  // Reset the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setCode(item?.code ?? ''); codeTouched.current = false; setName(item?.name ?? ''); setDescription(item?.description ?? '');
    setCategory(item?.category ?? null); setUnit(item?.unit ?? null); setReorder(String(item?.reorder ?? 0)); setActive(item?.active ?? true);
    setOpeningQty('0'); setPoNo(''); setReceivedDate(today()); setRemarks(''); setImage([]); setDocs([]); setError('');
    if (!item) nextCode(null).then(setCode).catch(() => {});
  }, [open, item, nextCode]);

  useEffect(() => {
    if (!image[0]) { setPreview(null); return; }
    const url = URL.createObjectURL(image[0]);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const pickCategory = (c: Option | null) => {
    setCategory(c);
    if (isNew && !codeTouched.current) nextCode(c ? Number(c.id) : null).then(setCode).catch(() => {});
  };

  async function submit() {
    setBusy(true); setError('');
    const fd = new FormData();
    fd.set('itemName', name); fd.set('description', description); fd.set('unitId', unit ? String(unit.id) : '');
    fd.set('categoryId', category ? String(category.id) : ''); fd.set('reorderLevel', reorder); fd.set('remarks', remarks);
    if (isNew) { fd.set('itemCode', code); fd.set('openingQty', openingQty); fd.set('poNo', poNo); fd.set('receivedDate', receivedDate); }
    else fd.set('isActive', active ? '1' : '0');
    if (image[0]) fd.set('image', image[0]);
    docs.forEach((f) => fd.append('files', f));
    const r = await (item ? update(item.id, fd) : create(fd)).catch(() => ({ ok: false, error: 'Could not reach the server. If you attached large files, try fewer or smaller files.' }) as Result);
    setBusy(false);
    if (r.ok) { onDone(item ? 'Item updated' : 'Item added'); return; }
    setError(r.error);
    if (isNew && /already exists/i.test(r.error)) nextCode(category ? Number(category.id) : null).then((c) => { setCode(c); codeTouched.current = false; });
  }

  const currentImage = item?.hasImage ? apiUrl(`/api/items/${item.id}/image?v=${item.v}`) : undefined;

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{isNew ? 'Add item' : `Edit item ${item.code}`}</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2.5 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
            <SearchSelect label="Category" endpoint="/api/lookups/categories" value={category} onChange={pickCategory} helperText="Decides the code prefix, e.g. PEN-0001" />
            <TextField label="Item code" required value={code} disabled={!isNew}
              onChange={(e) => { codeTouched.current = true; setCode(e.target.value.toUpperCase()); }}
              helperText={isNew ? 'Suggested automatically. You can change it before saving.' : 'The code cannot be changed.'}
              slotProps={{ htmlInput: { maxLength: 30 } }} />
            <TextField label="Item name" required value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} />
            <SearchSelect label="Unit" required endpoint="/api/lookups/units" value={unit} onChange={setUnit} disabled={!isNew && item.hasStock}
              helperText={!isNew && item.hasStock ? 'Locked: stock has already been received' : undefined} />
            <TextField label="Description" multiline minRows={2} value={description} onChange={(e) => setDescription(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} sx={{ gridColumn: { md: '1 / -1' } }} />
            <TextField label="Reorder level" type="number" value={reorder} onChange={(e) => setReorder(e.target.value)} slotProps={{ htmlInput: { min: 0, max: 9999999 } }} helperText="Marked as Low stock at or below this quantity" />
            {!isNew && <FormControlLabel control={<Switch checked={active} onChange={(e) => setActive(e.target.checked)} />} label={active ? 'Active (can be requested)' : 'Inactive (hidden from requests)'} />}
          </Box>

          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Item image</Typography>
            <Stack direction="row" sx={{ gap: 2, alignItems: 'center' }}>
              <Avatar variant="rounded" src={preview ?? currentImage} sx={{ width: 72, height: 72, bgcolor: 'action.hover', color: 'text.secondary' }}><ImageOutlinedIcon /></Avatar>
              <FilePicker label={item?.hasImage || preview ? 'Replace image' : 'Choose image'} files={image} onChange={setImage} accept=".png,.jpg,.jpeg,.webp" hint="PNG, JPG or WEBP, up to 2 MB" />
            </Stack>
          </Box>

          {isNew && (
            <>
              <Divider />
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Opening stock (optional)</Typography>
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
                  <TextField label="Quantity" type="number" value={openingQty} onChange={(e) => setOpeningQty(e.target.value)} slotProps={{ htmlInput: { min: 0, max: 9999999 } }} />
                  <TextField label="PO number" value={poNo} required={Number(openingQty) > 0} onChange={(e) => setPoNo(e.target.value)} disabled={!(Number(openingQty) > 0)} slotProps={{ htmlInput: { maxLength: 50 } }} />
                  <TextField label="Received date" type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} disabled={!(Number(openingQty) > 0)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today() } }} />
                </Box>
              </Box>
            </>
          )}

          <Divider />
          <TextField label="Remarks" required multiline minRows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)}
            helperText={isNew ? 'Why is this item being added? (recorded in the history)' : 'What did you change and why? (recorded in the history)'} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <FilePicker label="Attach files" multiple files={docs} onChange={setDocs} accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.docx,.doc,.csv" hint="PO copy, invoice, approval … up to 5 files, 5 MB each" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button color="inherit" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add item' : 'Save changes'}</Button>
      </DialogActions>
    </Dialog>
  );
}
