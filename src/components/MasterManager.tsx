'use client';
import { pageTitle } from '@/lib/ui';
import { type GridColDef } from '@mui/x-data-grid';
import AppGrid from './AppGrid';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Paper, Snackbar,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import type { Result } from '@/lib/result';

export type Field = { name: string; label: string; required?: boolean; maxLength?: number; upper?: boolean };
export type MasterRow = { id: number; isActive: boolean; [key: string]: string | number | boolean };

type Props = {
  title: string;
  noun: string;                                   // "unit", "category"
  fields: Field[];
  rows: MasterRow[];
  create: (values: Record<string, string>) => Promise<Result>;
  update: (id: number, values: Record<string, string | boolean>) => Promise<Result>;
};

/** One reusable list + add/edit dialog + active switch. Masters are deactivated, never deleted. */
export default function MasterManager({ title, noun, fields, rows, create, update }: Props) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ row: MasterRow | null } | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);

  const openDialog = (row: MasterRow | null) => {
    setValues(Object.fromEntries(fields.map((f) => [f.name, row ? String(row[f.name] ?? '') : ''])));
    setDialog({ row });
  };

  async function run(action: () => Promise<Result>, success: string) {
    setBusy(true);
    const r = await action().catch(() => ({ ok: false, error: 'Could not reach the server.' }) as Result);
    setBusy(false);
    if (r.ok) { setMsg({ severity: 'success', text: success }); setDialog(null); router.refresh(); }
    else setMsg({ severity: 'error', text: r.error });
  }

  const save = () => {
    const row = dialog?.row;
    return row ? run(() => update(row.id, values), `${title} updated`) : run(() => create(values), `${title} added`);
  };

  const columns: GridColDef<MasterRow>[] = [
    ...fields.map((f): GridColDef<MasterRow> => ({ field: f.name, headerName: f.label, minWidth: 140, flex: 1 })),
    { field: 'isActive', headerName: 'Active', type: 'boolean', width: 110,
      renderCell: (p) => <Switch checked={p.row.isActive} disabled={busy} slotProps={{ input: { 'aria-label': `Active ${p.row.id}` } }} onChange={(e) => run(() => update(p.row.id, { isActive: e.target.checked }), e.target.checked ? 'Activated' : 'Deactivated')} /> },
    { field: 'actions', headerName: '', width: 70, sortable: false, filterable: false, disableColumnMenu: true, disableExport: true,
      renderCell: (p) => <IconButton size="small" onClick={() => openDialog(p.row)} aria-label="Edit"><EditIcon fontSize="small" /></IconButton> },
  ];
  return (
    <>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h5" sx={pageTitle}>{title}</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openDialog(null)}>Add {noun}</Button>
      </Stack>

      <AppGrid rows={rows} columns={columns} csvName={noun.toLowerCase()} emptyText="Nothing here yet." getRowClassName={(p) => (p.row.isActive ? '' : 'row-off')} sx={{ '& .row-off': { opacity: 0.55 } }} />

      <Dialog open={!!dialog} onClose={() => !busy && setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>{dialog?.row ? `Edit ${noun}` : `Add ${noun}`}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {fields.map((f) => (
              <TextField key={f.name} label={f.label} required={f.required} value={values[f.name] ?? ''}
                onChange={(e) => setValues({ ...values, [f.name]: f.upper ? e.target.value.toUpperCase() : e.target.value })}
                slotProps={{ htmlInput: { maxLength: f.maxLength } }} />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={!!msg} autoHideDuration={4000} onClose={() => setMsg(null)}>
        {msg ? <Alert severity={msg.severity} onClose={() => setMsg(null)} variant="filled">{msg.text}</Alert> : undefined}
      </Snackbar>
    </>
  );
}
