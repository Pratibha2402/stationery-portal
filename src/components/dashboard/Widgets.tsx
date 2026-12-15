import Link from 'next/link';
import { Box, Paper, Typography } from '@mui/material';

export type Tone = 'navy' | 'orange' | 'red' | 'green';
const COLOR: Record<Tone, string> = { navy: 'primary.main', orange: 'secondary.main', red: 'error.main', green: 'success.main' };

/** One number tile. Clickable when `href` is given. */
export function Stat({ label, value, tone = 'navy', href, hint }: { label: string; value: number | string; tone?: Tone; href?: string; hint?: string }) {
  const body = (
    <Paper variant="outlined" sx={{ p: 2, height: '100%', borderLeft: 4, borderLeftColor: COLOR[tone], transition: 'box-shadow .15s', ...(href ? { '&:hover': { boxShadow: 2 } } : {}) }}>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>{label}</Typography>
      <Typography sx={{ fontSize: 30, fontWeight: 700, lineHeight: 1.2, color: COLOR[tone] }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
  return href ? <Link href={href} style={{ textDecoration: 'none', color: 'inherit' }}>{body}</Link> : body;
}

/** Small bar chart in plain HTML/CSS (no chart library). Up to two series per label. */
export function Bars({ title, labels, series }: { title: string; labels: string[]; series: { name: string; tone: Tone; values: number[] }[] }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{title}</Typography>
      <Box role="img" aria-label={`${title}: ${labels.map((l, i) => `${l} ${series.map((s) => `${s.name} ${s.values[i]}`).join(', ')}`).join('; ')}`}
        sx={{ display: 'grid', gridTemplateColumns: `repeat(${labels.length}, 1fr)`, gap: 1.5, alignItems: 'end', height: 150 }}>
        {labels.map((l, i) => (
          <Box key={l} sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'flex-end', justifyContent: 'center', flexGrow: 1 }}>
              {series.map((s) => (
                <Box key={s.name} title={`${s.name}: ${s.values[i]}`} sx={{ width: '38%', maxWidth: 28, height: `${Math.max(2, ((s.values[i] ?? 0) / max) * 100)}%`, bgcolor: COLOR[s.tone], borderRadius: '3px 3px 0 0', position: 'relative' }}>
                  <Typography component="span" sx={{ position: 'absolute', top: -16, left: 0, right: 0, textAlign: 'center', fontSize: 10, color: 'text.secondary' }}>{s.values[i]}</Typography>
                </Box>
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', mt: 0.5 }}>{l}</Typography>
          </Box>
        ))}
      </Box>
      {series.length > 1 && (
        <Box sx={{ display: 'flex', gap: 2, mt: 1.5 }}>
          {series.map((s) => <Box key={s.name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Box sx={{ width: 10, height: 10, bgcolor: COLOR[s.tone], borderRadius: 0.5 }} /><Typography variant="caption">{s.name}</Typography></Box>)}
        </Box>
      )}
    </Paper>
  );
}

/** Horizontal ranking bars (top items). */
export function Ranking({ title, rows, empty }: { title: string; rows: { name: string; qty: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.qty));
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1.5 }}>{title}</Typography>
      {!rows.length && <Typography variant="body2" color="text.secondary">{empty}</Typography>}
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.25 }}>
        {rows.map((r) => (
          <li key={r.name}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}><Typography variant="body2" noWrap>{r.name}</Typography><Typography variant="body2" sx={{ fontWeight: 600 }}>{r.qty}</Typography></Box>
            <Box sx={{ height: 6, bgcolor: 'action.hover', borderRadius: 3, mt: 0.5 }}><Box sx={{ height: 6, width: `${(r.qty / max) * 100}%`, bgcolor: 'secondary.main', borderRadius: 3 }} /></Box>
          </li>
        ))}
      </Box>
    </Paper>
  );
}
