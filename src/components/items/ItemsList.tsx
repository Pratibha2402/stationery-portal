'use client';
import { pageTitle } from '@/lib/ui';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Avatar, Box, Button, Chip, Snackbar, Stack, Typography } from '@mui/material';
import { type GridColDef } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import AppGrid from '../AppGrid';
import ItemFormDialog from './ItemFormDialog';
import { createItemAction, nextCodeAction, updateItemAction } from '@/app/(portal)/admin/items/actions';
import { apiUrl } from '@/lib/url';

export type ItemRow = { id: number; code: string; name: string; category: string; unit: string; qty: number; reorder: number; active: boolean; hasImage: boolean; v: number; updated: string | null };

export function StockChip({ qty, reorder }: { qty: number; reorder: number }) {
  if (qty === 0) return <Chip size="small" color="error" variant="outlined" label="Out of stock" />;
  if (qty <= reorder) return <Chip size="small" color="warning" variant="outlined" label="Low stock" />;
  return <Chip size="small" color="success" variant="outlined" label="In stock" />;
}
const stockOf = (r: ItemRow) => (r.qty === 0 ? 'Out of stock' : r.qty <= r.reorder ? 'Low stock' : 'In stock');
const IST = { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' } as const;

type Row = ItemRow & { stock: string; state: string };

export default function ItemsList({ rows, total, capped }: { rows: ItemRow[]; total: number; capped: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');
  const data = useMemo<Row[]>(() => rows.map((r) => ({ ...r, stock: stockOf(r), state: r.active ? 'Active' : 'Inactive' })), [rows]);
  const categories = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean))].sort(), [rows]);
  const units = useMemo(() => [...new Set(rows.map((r) => r.unit).filter(Boolean))].sort(), [rows]);

  const columns = useMemo<GridColDef<Row>[]>(() => [
    {
      field: 'image', headerName: '', width: 64, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
      renderCell: (p) => (
        <Avatar variant="rounded" src={p.row.hasImage ? apiUrl(`/api/items/${p.row.id}/image?v=${p.row.v}`) : undefined} sx={{ width: 36, height: 36, bgcolor: 'action.hover', color: 'text.secondary' }}>
          <Inventory2OutlinedIcon fontSize="small" />
        </Avatar>
      ),
    },
    { field: 'code', headerName: 'Code', minWidth: 120, flex: 0.7, renderCell: (p) => <Link href={`/admin/items/${p.row.id}`} style={{ color: 'inherit', fontFamily: 'monospace', fontWeight: 600 }}>{p.value as string}</Link> },
    { field: 'name', headerName: 'Item', minWidth: 200, flex: 1.6 },
    { field: 'category', headerName: 'Category', type: 'singleSelect', valueOptions: categories, minWidth: 160, flex: 1, valueFormatter: (v: string) => v || '—' },
    { field: 'unit', headerName: 'Unit', type: 'singleSelect', valueOptions: units, width: 90 },
    { field: 'qty', headerName: 'Available', type: 'number', width: 110, align: 'right', headerAlign: 'right', renderCell: (p) => <b>{p.value as number}</b> },
    { field: 'reorder', headerName: 'Reorder level', type: 'number', width: 130, align: 'right', headerAlign: 'right' },
    { field: 'stock', headerName: 'Stock', type: 'singleSelect', valueOptions: ['In stock', 'Low stock', 'Out of stock'], minWidth: 130, renderCell: (p) => <StockChip qty={p.row.qty} reorder={p.row.reorder} /> },
    { field: 'state', headerName: 'Status', type: 'singleSelect', valueOptions: ['Active', 'Inactive'], width: 110 },
    { field: 'updated', headerName: 'Last updated', type: 'dateTime', minWidth: 170, valueGetter: (v: string | null) => (v ? new Date(v) : null), valueFormatter: (v: Date | null) => (v ? v.toLocaleString('en-IN', IST) : '') },
  ], [categories, units]);

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h5" sx={pageTitle}>Items</Typography>
          <Typography variant="body2" color="text.secondary">Stationery repository: stock, PO batches, images and history</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add item</Button>
      </Stack>
      {capped && <Alert severity="info" sx={{ mb: 1.5 }}>Showing the first {rows.length} of {total} items.</Alert>}

      <AppGrid rows={data} columns={columns} rowHref={(r) => `/admin/items/${r.id}`} csvName="items" emptyText="No items yet. Add an item or use Bulk upload."
        getRowClassName={(p) => (p.row.active ? '' : 'row-inactive')} sx={{ '& .row-inactive': { opacity: 0.6 } }}
        initialState={{ sorting: { sortModel: [{ field: 'code', sort: 'asc' }] }, columns: { columnVisibilityModel: { reorder: false, updated: false } } }} />

      <ItemFormDialog open={adding} item={null} onClose={() => setAdding(false)} create={createItemAction} update={updateItemAction} nextCode={nextCodeAction}
        onDone={(m) => { setAdding(false); setMsg(m); router.refresh(); }} />
      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg('')}><Alert severity="success" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
