'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Alert, Avatar, Box, Button, Chip, Link as MuiLink, Paper, Snackbar, Stack, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import AddIcon from '@mui/icons-material/Add';
import TuneIcon from '@mui/icons-material/Tune';
import DownloadIcon from '@mui/icons-material/Download';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import ItemFormDialog, { type ItemFormValues } from './ItemFormDialog';
import { AddStockDialog, AdjustBatchDialog, DeleteItemDialog, type BatchRow } from './StockDialogs';
import { StockChip } from './ItemsList';
import {
  addStockAction, adjustBatchAction, createItemAction, deleteItemAction, nextCodeAction, updateItemAction,
} from '@/app/(portal)/admin/items/actions';
import { apiUrl } from '@/lib/url';

type Batch = { id: number; poNo: string; received: number; remaining: number; date: string; source: string; remarks: string };
type Audit = { id: number; uploadId: number | null; action: string; poNo: string | null; remarks: string; oldValues: string | null; newValues: string | null; by: number; at: string | null; files: { id: number; name: string; size: number }[] };
type Item = { id: number; code: string; name: string; description: string; categoryId: number | null; categoryName: string; unitId: number; unitLabel: string; unitCode: string; qty: number; reorder: number; active: boolean; hasImage: boolean; v: number };

const ACTION_LABEL: Record<string, { text: string; color: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'info' }> = {
  ITEM_ADD: { text: 'Item added', color: 'success' }, ITEM_UPDATE: { text: 'Item updated', color: 'primary' }, ITEM_DELETE: { text: 'Item deleted', color: 'error' },
  STOCK_ADD: { text: 'Stock added', color: 'info' }, STOCK_ADJUST: { text: 'Stock adjusted', color: 'warning' }, BULK_UPLOAD: { text: 'Bulk upload', color: 'info' },
};
const FIELD_LABEL: Record<string, string> = {
  itemName: 'Name', description: 'Description', categoryId: 'Category', unitId: 'Unit', category: 'Category', unit: 'Unit', reorderLevel: 'Reorder level', isActive: 'Active', image: 'Image',
  qty: 'Quantity', receivedDate: 'Received', balance: 'Stock after', remaining: 'Remaining', openingQty: 'Opening qty', itemCode: 'Code',
};
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '');

function changes(a: Audit): string[] {
  try {
    const o = a.oldValues ? (JSON.parse(a.oldValues) as Record<string, unknown>) : {};
    const n = a.newValues ? (JSON.parse(a.newValues) as Record<string, unknown>) : {};
    return Object.keys(n).filter((k) => FIELD_LABEL[k] && k !== 'itemCode').map((k) => {
      const show = (v: unknown) => (k === 'isActive' ? (v === 1 ? 'Yes' : 'No') : String(v === '' || v == null ? '—' : v));
      return k in o ? `${FIELD_LABEL[k]}: ${show(o[k])} → ${show(n[k])}` : `${FIELD_LABEL[k]}: ${show(n[k])}`;
    });
  } catch { return []; }
}

export default function ItemDetail({ item, batches, audits, names, categoryOption }: {
  item: Item; batches: Batch[]; audits: Audit[]; names: Record<string, string>; categoryOption: { id: number; label: string } | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [adjusting, setAdjusting] = useState<BatchRow | null>(null);
  const [msg, setMsg] = useState('');
  const done = (m: string) => { setEditing(false); setAdding(false); setAdjusting(null); setMsg(m); router.refresh(); };

  const form: ItemFormValues = {
    id: item.id, code: item.code, name: item.name, description: item.description, category: categoryOption,
    unit: { id: item.unitId, label: item.unitLabel }, reorder: item.reorder, active: item.active, hasImage: item.hasImage, hasStock: batches.length > 0, v: item.v,
  };
  const label = `${item.code} · ${item.name}`;

  return (
    <>
      <Button component={Link} href="/admin/items" color="inherit" size="small" startIcon={<ArrowBackIcon />} sx={{ mb: 1.5 }}>All items</Button>

      <Paper variant="outlined" sx={{ p: 2.5, mb: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2.5, alignItems: { sm: 'center' } }}>
          <Avatar variant="rounded" src={item.hasImage ? apiUrl(`/api/items/${item.id}/image?v=${item.v}`) : undefined} sx={{ width: 96, height: 96, bgcolor: 'action.hover', color: 'text.secondary' }}>
            <Inventory2OutlinedIcon fontSize="large" />
          </Avatar>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="h5">{item.name}</Typography>
              <Chip size="small" label={item.active ? 'Active' : 'Inactive'} color={item.active ? 'primary' : 'default'} variant="outlined" />
              <StockChip qty={item.qty} reorder={item.reorder} />
            </Stack>
            <Typography sx={{ fontFamily: 'monospace', fontWeight: 600 }} color="text.secondary">{item.code}</Typography>
            {item.description && <Typography variant="body2" sx={{ mt: 0.5 }}>{item.description}</Typography>}
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {item.categoryName || 'No category'} · Unit {item.unitLabel} · Reorder level {item.reorder}
            </Typography>
          </Box>
          <Box sx={{ textAlign: { sm: 'right' } }}>
            <Typography variant="h4" sx={{ color: 'primary.main' }}>{item.qty}</Typography>
            <Typography variant="caption" color="text.secondary">available ({item.unitCode})</Typography>
            <Stack direction="row" sx={{ gap: 1, mt: 1.5, justifyContent: { sm: 'flex-end' } }}>
              <Button size="small" variant="outlined" startIcon={<EditOutlinedIcon />} onClick={() => setEditing(true)}>Edit</Button>
              <Button size="small" variant="outlined" color="error" startIcon={<DeleteOutlinedIcon />} onClick={() => setDeleting(true)}>Delete</Button>
            </Stack>
          </Box>
        </Stack>
      </Paper>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label={`Stock by PO (${batches.length})`} /><Tab label={`History (${audits.length})`} />
      </Tabs>

      {tab === 0 && (
        <>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Typography variant="body2" color="text.secondary">Requests are issued from the oldest batch first.</Typography>
            <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add stock</Button>
          </Stack>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead><TableRow><TableCell>PO number</TableCell><TableCell>Received on</TableCell><TableCell align="right">Received</TableCell><TableCell align="right">Remaining</TableCell><TableCell>Source</TableCell><TableCell>Remarks</TableCell><TableCell /></TableRow></TableHead>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{b.poNo}</TableCell><TableCell>{b.date}</TableCell>
                    <TableCell align="right">{b.received}</TableCell><TableCell align="right" sx={{ fontWeight: 600 }}>{b.remaining}</TableCell>
                    <TableCell>{b.source === 'UPLOAD' ? 'Excel upload' : 'Manual'}</TableCell><TableCell sx={{ maxWidth: 280 }}>{b.remarks}</TableCell>
                    <TableCell align="right"><Button size="small" color="inherit" startIcon={<TuneIcon />} onClick={() => setAdjusting({ id: b.id, poNo: b.poNo, received: b.received, remaining: b.remaining })}>Adjust</Button></TableCell>
                  </TableRow>
                ))}
                {!batches.length && <TableRow><TableCell colSpan={7}><Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>No stock received yet.</Box></TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      {tab === 1 && (
        <Stack sx={{ gap: 1.5 }}>
          {audits.map((a) => {
            const meta = ACTION_LABEL[a.action] ?? { text: a.action, color: 'default' as const };
            const ch = changes(a);
            return (
              <Paper key={a.id} variant="outlined" sx={{ p: 2 }}>
                <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
                  <Chip size="small" label={meta.text} color={meta.color} />
                  {a.poNo && <Chip size="small" variant="outlined" label={`PO ${a.poNo}`} />}
                  <Typography variant="caption" color="text.secondary">{names[String(a.by)] ?? `Emp ${a.by}`} · {fmt(a.at)}</Typography>
                </Stack>
                <Typography variant="body2">{a.remarks}</Typography>
                {ch.length > 0 && <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, color: 'text.secondary', fontSize: 13 }}>{ch.map((c) => <li key={c}>{c}</li>)}</Box>}
                {a.uploadId && (
                  <MuiLink href={apiUrl(`/api/uploads/${a.uploadId}/file`)} underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 13, mt: 1, mr: 2 }}>
                    <DownloadIcon fontSize="inherit" />Excel upload #{a.uploadId}
                  </MuiLink>
                )}
                {a.files.length > 0 && (
                  <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
                    {a.files.map((f) => (
                      <MuiLink key={f.id} href={apiUrl(`/api/files/${f.id}`)} underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontSize: 13 }}>
                        <DownloadIcon fontSize="inherit" />{f.name}
                      </MuiLink>
                    ))}
                  </Stack>
                )}
              </Paper>
            );
          })}
          {!audits.length && <Typography color="text.secondary">No history yet.</Typography>}
        </Stack>
      )}

      <ItemFormDialog open={editing} item={form} onClose={() => setEditing(false)} create={createItemAction} update={updateItemAction} nextCode={nextCodeAction} onDone={done} />
      <AddStockDialog open={adding} itemId={item.id} itemLabel={label} unit={item.unitCode} onClose={() => setAdding(false)} onDone={done} addStock={addStockAction} />
      <AdjustBatchDialog batch={adjusting} onClose={() => setAdjusting(null)} onDone={done} adjust={adjustBatchAction} />
      <DeleteItemDialog open={deleting} itemId={item.id} itemLabel={label} qty={item.qty} onClose={() => setDeleting(false)} del={deleteItemAction}
        onDone={() => { setDeleting(false); router.replace('/admin/items'); router.refresh(); }} />
      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg('')}><Alert severity="success" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
