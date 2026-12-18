'use client';
import { pageTitle } from '@/lib/ui';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Autocomplete, Avatar, Badge, Box, Button, Chip, CircularProgress, IconButton, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import { apiUrl } from '@/lib/url';
import type { Outcome } from '@/lib/requests';
import { setFlash } from '@/lib/flash';

/** One requestable item as the card picker gets it. `availableQty` is only sent to admins: stock levels are confidential. */
type Card = { id: number; code: string; name: string; unit: string; categoryId: number | null; categoryName: string; hasImage: boolean; v: number; availableQty?: number };
type Cat = { id: number; label: string };
type Line = { item: Card; qty: string };
type Props = {
  requester: { name: string; empNo: number; dept: string; desig: string; grade: string };
  route: { auto: boolean; grade: string; approvers: { empNo: number; name: string; grade: string; desig: string; dept: string; source: string }[] };
  submit: (input: { lines: { itemId: number; qty: number }[]; purpose: string; approverEmpNo: number | null }) => Promise<Outcome<{ id: number; requestNo: string }>>;
};

const Tile = ({ label, value }: { label: string; value: string }) => (
  <Box sx={{ px: 2, py: 1.25, borderRadius: 2, bgcolor: 'action.hover', borderLeft: 3, borderColor: 'secondary.main', minWidth: 0 }}>
    <Typography variant="caption" sx={{ color: 'text.secondary', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 600 }}>{label}</Typography>
    <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{value || '—'}</Typography>
  </Box>
);
const Section = ({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) => (
  <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, mb: 2.5 }}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', mb: 2 }}>
      <Box sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>{n}</Box>
      <Box><Typography variant="subtitle1" sx={{ lineHeight: 1.2 }}>{title}</Typography>{hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}</Box>
    </Stack>
    {children}
  </Paper>
);

export default function RequestForm({ requester, route, submit }: Props) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [purpose, setPurpose] = useState('');
  const pool = route.approvers;
  const [approver, setApprover] = useState<(typeof pool)[number] | null>(pool.length === 1 ? pool[0]! : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // ---- card picker: server-side search + category chips
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<number | null>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => { fetch(apiUrl('/api/lookups/categories')).then((r) => (r.ok ? r.json() : [])).then(setCats).catch(() => setCats([])); }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ available: '1', cards: '1', q, ...(cat ? { categoryId: String(cat) } : {}) });
        const res = await fetch(apiUrl(`/api/lookups/items?${qs}`), { signal: ctrl.signal });
        setCards(res.ok ? ((await res.json()) as Card[]) : []);
      } catch (e) { if ((e as Error).name !== 'AbortError') setCards([]); } finally { if (!ctrl.signal.aborted) setLoading(false); }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, cat]);

  const inCart = useMemo(() => new Map(lines.map((l) => [l.item.id, l])), [lines]);
  const setQty = (id: number, qty: string) => setLines((ls) => ls.map((l) => (l.item.id === id ? { ...l, qty } : l)));
  const step = (id: number, d: number) => setLines((ls) => ls.map((l) => (l.item.id === id ? { ...l, qty: String(Math.max(1, Math.min(99999, (Number(l.qty) || 0) + d))) } : l)));
  const add = (item: Card) => setLines((ls) => (ls.some((l) => l.item.id === item.id) || ls.length >= 30 ? ls : [...ls, { item, qty: '1' }]));
  const remove = (id: number) => setLines((ls) => ls.filter((l) => l.item.id !== id));

  async function send() {
    setError('');
    if (!lines.length) return setError('Add at least one item to your request.');
    const out: { itemId: number; qty: number }[] = [];
    for (const l of lines) {
      if (!/^\d{1,5}$/.test(l.qty) || Number(l.qty) < 1) return setError(`${l.item.name}: enter a whole-number quantity (1 or more).`);
      out.push({ itemId: l.item.id, qty: Number(l.qty) });
    }
    if (!route.auto && pool.length && !approver) return setError('Select the HOD who should approve this request.');
    setBusy(true);
    const r = await submit({ lines: out, purpose, approverEmpNo: approver?.empNo ?? null }).catch(() => ({ ok: false, error: 'Could not reach the server.' }) as const);
    setBusy(false);
    if (r.ok) { setFlash(`Request ${r.requestNo} submitted. Email notifications have been queued.`); router.push(`/requests/${r.id}`); } else setError(r.error);
  }

  return (
    <>
      <Box sx={{ mb: 2.5 }}><Typography variant="h5" sx={pageTitle}>New stationery request</Typography>
        <Typography variant="body2" color="text.secondary">Check your details, choose the items, pick your HOD and submit.</Typography></Box>

      {route.auto && <Alert severity="info" sx={{ mb: 2.5 }}>{`As an HOD (grade ${route.grade || '-'} or a named approver) your request does not need HOD approval. It goes straight to the stationery admin.`}</Alert>}
      {!route.auto && pool.length === 0 && <Alert severity="warning" sx={{ mb: 2.5 }}>No HOD approver could be found for you. You can still submit; the stationery admin will be asked to act on it.</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2.5 }}>{error}</Alert>}

      <Section n={1} title="Requester" hint="From the employee master. These details cannot be changed here.">
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' } }}>
          <Tile label="Employee name" value={requester.name} />
          <Tile label="Emp no" value={String(requester.empNo)} />
          <Tile label="Department" value={requester.dept} />
          <Tile label="Designation" value={requester.desig} />
          <Tile label="Grade" value={requester.grade} />
        </Box>
      </Section>

      <Section n={2} title="Choose items" hint="Search or filter, then add what you need. Your selection appears in the request on the right.">
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 340px' }, alignItems: 'start' }}>
          <Box sx={{ minWidth: 0 }}>
            <TextField fullWidth placeholder="Search by item name or code" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mb: 1.5 }}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>, endAdornment: loading ? <CircularProgress size={18} /> : undefined }, htmlInput: { 'aria-label': 'Search items' } }} />
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mb: 2 }}>
              <Chip label="All" clickable onClick={() => setCat(null)} color={cat === null ? 'primary' : 'default'} variant={cat === null ? 'filled' : 'outlined'} />
              {cats.map((c) => <Chip key={c.id} label={c.label} clickable onClick={() => setCat(cat === c.id ? null : c.id)} color={cat === c.id ? 'primary' : 'default'} variant={cat === c.id ? 'filled' : 'outlined'} />)}
            </Stack>
            {!cards.length && !loading && <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>No items match. Only items that are in stock are listed.</Typography>}
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' } }}>
              {cards.map((it) => {
                const sel = inCart.get(it.id);
                return (
                  <Paper key={it.id} variant="outlined" sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25, borderColor: sel ? 'secondary.main' : 'divider', boxShadow: sel ? (t) => `0 0 0 2px ${t.palette.secondary.main}33` : 'none', transition: 'border-color .15s, box-shadow .15s' }}>
                    <Stack direction="row" sx={{ gap: 1.25, alignItems: 'center' }}>
                      <Avatar variant="rounded" src={it.hasImage ? apiUrl(`/api/items/${it.id}/image?v=${it.v}`) : undefined} sx={{ width: 44, height: 44, bgcolor: 'action.hover', color: 'text.secondary' }}><Inventory2OutlinedIcon /></Avatar>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.25 }}>{it.name}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{it.code}{it.categoryName ? ` · ${it.categoryName}` : ''}</Typography>
                      </Box>
                    </Stack>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      {/* Stock levels are confidential: only admins see the number. */}
                      {it.availableQty !== undefined ? <Chip size="small" color="success" variant="outlined" label={`${it.availableQty} ${it.unit}`} /> : <Chip size="small" color="success" variant="outlined" label="In stock" />}
                      {sel ? (
                        <Stack direction="row" sx={{ alignItems: 'center', border: 1, borderColor: 'secondary.main', borderRadius: 1.5, overflow: 'hidden' }}>
                          <IconButton size="small" aria-label={`Less ${it.name}`} onClick={() => (Number(sel.qty) <= 1 ? remove(it.id) : step(it.id, -1))}><RemoveIcon fontSize="small" /></IconButton>
                          <Typography sx={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{sel.qty}</Typography>
                          <IconButton size="small" aria-label={`More ${it.name}`} onClick={() => step(it.id, 1)}><AddIcon fontSize="small" /></IconButton>
                        </Stack>
                      ) : (
                        <Button size="small" variant="outlined" startIcon={<AddIcon />} disabled={lines.length >= 30} onClick={() => add(it)}>Add</Button>
                      )}
                    </Stack>
                  </Paper>
                );
              })}
            </Box>
          </Box>

          <Paper variant="outlined" sx={{ p: 2, bgcolor: 'action.hover', position: { lg: 'sticky' }, top: { lg: 80 } }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}><ShoppingCartOutlinedIcon fontSize="small" /><Typography variant="subtitle1">Your request</Typography></Stack>
              <Badge badgeContent={lines.length} color="secondary" showZero sx={{ mr: 1 }} />
            </Stack>
            {!lines.length && <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>Nothing added yet. Use Add on an item.</Typography>}
            {lines.map((l) => (
              <Stack key={l.item.id} direction="row" sx={{ gap: 1.25, alignItems: 'center', py: 1, borderTop: 1, borderColor: 'divider' }}>
                <Avatar variant="rounded" src={l.item.hasImage ? apiUrl(`/api/items/${l.item.id}/image?v=${l.item.v}`) : undefined} sx={{ width: 34, height: 34, bgcolor: 'background.paper', color: 'text.secondary' }}><Inventory2OutlinedIcon fontSize="small" /></Avatar>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>{l.item.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{l.item.code}</Typography>
                </Box>
                <TextField size="small" type="number" value={l.qty} onChange={(e) => setQty(l.item.id, e.target.value)} sx={{ width: 78 }}
                  slotProps={{ htmlInput: { min: 1, max: l.item.availableQty ?? 99999, 'aria-label': `Quantity of ${l.item.name}` } }} />
                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 28 }}>{l.item.unit}</Typography>
                <IconButton size="small" aria-label={`Remove ${l.item.name}`} onClick={() => remove(l.item.id)}><CloseIcon fontSize="small" /></IconButton>
              </Stack>
            ))}
          </Paper>
        </Box>
      </Section>

      {!route.auto && pool.length > 0 && (
        <Section n={3} title="HOD approver" hint="Choose one HOD. Only the person you choose can approve or reject this request.">
          <Autocomplete options={pool} value={approver} onChange={(_, v) => setApprover(v)} isOptionEqualToValue={(a, b) => a.empNo === b.empNo}
            getOptionLabel={(o) => `${o.name} (${o.empNo})`} noOptionsText="No matching approver"
            renderOption={(props, o) => (
              <li {...props} key={o.empNo}>
                <Box><Typography variant="body2">{o.name} <Typography component="span" variant="caption" color="text.secondary">({o.empNo})</Typography></Typography>
                  <Typography variant="caption" color="text.secondary">{[o.desig, o.dept, o.grade ? `Grade ${o.grade}` : ''].filter(Boolean).join(' · ')}</Typography></Box>
              </li>
            )}
            renderInput={(params) => <TextField {...params} label="HOD approver" required />} />
        </Section>
      )}

      <Section n={route.auto || pool.length === 0 ? 3 : 4} title="Remarks" hint="Optional. Say what the stationery is for.">
        <TextField label="Purpose / remarks (optional)" multiline minRows={2} fullWidth value={purpose} onChange={(e) => setPurpose(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
      </Section>

      <Stack direction="row" sx={{ gap: 1.5 }}>
        <Button variant="contained" size="large" onClick={send} disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</Button>
        <Button color="inherit" size="large" onClick={() => router.push('/requests')} disabled={busy}>Cancel</Button>
      </Stack>
    </>
  );
}
