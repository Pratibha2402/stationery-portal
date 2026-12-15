import { Alert, Box, Card, CardContent, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import Link from 'next/link';
import { requireUserPage } from '@/lib/auth';
import { NAV } from '@/lib/nav';
import { NAV_ICONS } from '@/components/navIcons';
import { Bars, Ranking, Stat } from '@/components/dashboard/Widgets';
import { dashboardStats } from '@/lib/reports';

// Pages here depend on the signed-in user (request-time data), so they are not statically shell-able.
export const instant = false;

export default async function DashboardPage() {
  const user = await requireUserPage();
  const st = await dashboardStats(user);
  const shortcuts = NAV.filter((n) => n.href !== '/dashboard' && n.roles.some((r) => user.roles.includes(r)));
  return (
    <>
      <Typography variant="h5">Welcome, {user.name}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {[user.desig, user.dept, user.grade && `Grade ${user.grade}`].filter(Boolean).join(' · ')}
      </Typography>
      {!user.isAdmin && (
        <Alert severity="info" sx={{ mb: 3 }}>
          Your access: {user.roles.join(', ')}. You do not have admin access, so the Admin menu is hidden.
        </Alert>
      )}
      <Typography variant="overline" color="text.secondary">My requests</Typography>
      <Box sx={{ display: 'grid', gap: 2, mb: 3, mt: 0.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
        <Stat label="Total raised" value={st.mine.total} href="/requests" />
        <Stat label="In progress" value={st.mine.open} tone="orange" href="/requests" />
        <Stat label="Issued" value={st.mine.issued} tone="green" href="/requests" />
        <Stat label="Rejected" value={st.mine.rejected} tone="red" href="/requests" />
      </Box>
      {st.approvals !== null && (
        <Box sx={{ display: 'grid', gap: 2, mb: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' } }}>
          <Stat label="Waiting for my approval" value={st.approvals} tone={st.approvals ? 'orange' : 'navy'} href="/approvals" />
        </Box>
      )}
      {st.admin && (
        <>
          <Typography variant="overline" color="text.secondary">Stationery store</Typography>
          <Box sx={{ display: 'grid', gap: 2, mb: 2, mt: 0.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(6, 1fr)' } }}>
            <Stat label="To issue" value={st.admin.pendingIssue} tone="orange" href="/admin/issue" hint="approved, waiting for you" />
            <Stat label="Waiting for HOD" value={st.admin.pendingHod} href="/admin/requests?status=PENDING_HOD" />
            <Stat label="Issued this month" value={st.admin.issuedThisMonth} tone="green" href="/admin/reports?type=requests&status=ISSUED" />
            <Stat label="Low stock" value={st.admin.lowStock} tone={st.admin.lowStock ? 'orange' : 'navy'} href="/admin/items?status=low" />
            <Stat label="Out of stock" value={st.admin.outOfStock} tone={st.admin.outOfStock ? "red" : "navy"} href="/admin/items?status=out" />
            <Stat label="Active items" value={st.admin.items} href="/admin/items" />
          </Box>
          <Box sx={{ display: 'grid', gap: 2, mb: 3, gridTemplateColumns: { xs: '1fr', md: '3fr 2fr' } }}>
            <Bars title="Requests in the last 6 months" labels={st.admin.months.map((m) => m.label)} series={[{ name: 'Raised', tone: 'navy', values: st.admin.months.map((m) => m.requests) }, { name: 'Issued', tone: 'orange', values: st.admin.months.map((m) => m.issued) }]} />
            <Ranking title="Most issued items (last 90 days)" rows={st.admin.top} empty="Nothing has been issued yet." />
          </Box>
        </>
      )}
      <Typography variant="overline" color="text.secondary">Shortcuts</Typography>
      <Box sx={{ display: 'grid', gap: 2, mt: 0.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } }}>
        {shortcuts.map((s) => (
          // Link wraps the Card: a Server Component cannot pass `Link` as a `component` prop to MUI client components.
          <Link key={s.href} href={s.href} style={{ textDecoration: 'none', color: 'inherit' }}>
            <Card sx={{
              height: '100%', position: 'relative', overflow: 'hidden', transition: 'transform .15s, box-shadow .15s, border-color .15s',
              '&::before': { content: '""', position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: 'secondary.main' },
              '&:hover': { transform: 'translateY(-2px)', boxShadow: 3, borderColor: 'primary.main' },
              '&:hover .go': { transform: 'translateX(4px)', color: 'secondary.main' },
            }}>
              <CardContent sx={{ display: 'flex', gap: 2, alignItems: 'flex-start', p: 2.5 }}>
                <Box sx={{ width: 48, height: 48, borderRadius: 2, display: 'grid', placeItems: 'center', flexShrink: 0, bgcolor: 'primary.main', color: 'primary.contrastText', '& svg': { fontSize: 26 } }}>
                  {NAV_ICONS[s.icon]}
                </Box>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1">{s.label}</Typography>
                  <Typography variant="body2" color="text.secondary">{s.description}</Typography>
                </Box>
                <ArrowForwardIcon className="go" fontSize="small" sx={{ color: 'text.disabled', transition: 'transform .15s, color .15s', mt: 0.5 }} />
              </CardContent>
            </Card>
          </Link>
        ))}
      </Box>
    </>
  );
}
