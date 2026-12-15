'use client';
import ClickableRow from '@/components/ClickableRow';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Alert, Avatar, Box, Button, Chip, InputAdornment, MenuItem, Paper, Snackbar, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import SearchSelect, { type Option } from '../SearchSelect';
import ItemFormDialog from './ItemFormDialog';
import { createItemAction, nextCodeAction, updateItemAction } from '@/app/(portal)/admin/items/actions';
import { apiUrl } from '@/lib/url';

export type ItemRow = { id: number; code: string; name: string; category: string; unit: string; qty: number; reorder: number; active: boolean; hasImage: boolean; v: number };
type Props = {
  rows: ItemRow[]; total: number; page: number; pageSize: number;
  q: string; status: string; category: Option | null;
};

export function StockChip({ qty, reorder }: { qty: number; reorder: number }) {
  if (qty === 0) return <Chip size="small" color="error" variant="outlined" label="Out of stock" />;
  if (qty <= reorder) return <Chip size="small" color="warning" variant="outlined" label="Low stock" />;
  return <Chip size="small" color="success" variant="outlined" label="In stock" />;
}

export default function ItemsList({ rows, total, page, pageSize, q, status, category }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const [search, setSearch] = useState(q);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');

  const go = (next: { q?: string; status?: string; category?: Option | null; page?: number }) => {
    const sp = new URLSearchParams();
    const nq = next.q ?? search; const ns = next.status ?? status;
    const nc = next.category === undefined ? category : next.category;
    if (nq) sp.set('q', nq); if (ns && ns !== 'all') sp.set('status', ns); if (nc) sp.set('category', String(nc.id)); if (next.page && next.page > 1) sp.set('page', String(next.page));
    startTransition(() => router.replace(`${pathname}${sp.size ? `?${sp}` : ''}`));
  };

  useEffect(() => {                                    // debounce typing in the search box
    if (search === q) return;
    const t = setTimeout(() => go({ q: search, page: 1 }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2.5, gap: 2, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h5">Items</Typography>
          <Typography variant="body2" color="text.secondary">Stationery repository: stock, PO batches, images and history</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAdding(true)}>Add item</Button>
      </Stack>

      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1.5fr 1fr' } }}>
          <TextField placeholder="Search by code or name" value={search} onChange={(e) => setSearch(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }, htmlInput: { maxLength: 50, 'aria-label': 'Search items' } }} />
          <SearchSelect label="Category" endpoint="/api/lookups/categories" value={category} onChange={(c) => go({ category: c, page: 1 })} />
          <TextField select label="Status" value={status} onChange={(e) => go({ status: e.target.value, page: 1 })}>
            <MenuItem value="all">All</MenuItem><MenuItem value="active">Active</MenuItem><MenuItem value="inactive">Inactive</MenuItem>
            <MenuItem value="low">Low stock</MenuItem><MenuItem value="out">Out of stock</MenuItem>
          </TextField>
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell width={56} /><TableCell>Code</TableCell><TableCell>Item</TableCell><TableCell>Category</TableCell>
              <TableCell align="right">Available</TableCell><TableCell>Stock</TableCell><TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <ClickableRow key={r.id} href={`/admin/items/${r.id}`} sx={{ opacity: r.active ? 1 : 0.6, '& td': { py: 1 } }}>
                <TableCell>
                  <Avatar variant="rounded" src={r.hasImage ? apiUrl(`/api/items/${r.id}/image?v=${r.v}`) : undefined} sx={{ width: 36, height: 36, bgcolor: 'action.hover', color: 'text.secondary' }}>
                    <Inventory2OutlinedIcon fontSize="small" />
                  </Avatar>
                </TableCell>
                <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
                  <Link href={`/admin/items/${r.id}`} style={{ color: 'inherit' }}>{r.code}</Link>
                </TableCell>
                <TableCell>{r.name}</TableCell>
                <TableCell>{r.category || '—'}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600 }}>{r.qty} <Typography component="span" variant="caption" color="text.secondary">{r.unit}</Typography></TableCell>
                <TableCell><StockChip qty={r.qty} reorder={r.reorder} /></TableCell>
                <TableCell>{r.active ? 'Active' : 'Inactive'}</TableCell>
              </ClickableRow>
            ))}
            {!rows.length && (
              <TableRow><TableCell colSpan={7}><Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>No items match. Try clearing the filters or add a new item.</Box></TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination component="div" count={total} page={page - 1} rowsPerPage={pageSize} rowsPerPageOptions={[pageSize]}
          onPageChange={(_, p) => go({ page: p + 1 })} />
      </TableContainer>

      <ItemFormDialog open={adding} item={null} onClose={() => setAdding(false)} create={createItemAction} update={updateItemAction} nextCode={nextCodeAction}
        onDone={(m) => { setAdding(false); setMsg(m); router.refresh(); }} />
      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg('')}><Alert severity="success" variant="filled" onClose={() => setMsg('')}>{msg}</Alert></Snackbar>
    </>
  );
}
