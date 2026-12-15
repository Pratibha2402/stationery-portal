import { Card, CardContent, Stack, Typography } from '@mui/material';
import Link from 'next/link';
import { requireUserPage } from '@/lib/auth';
import { NAV } from '@/lib/nav';

export default async function DashboardPage() {
  const user = await requireUserPage();
  const shortcuts = NAV.filter((n) => n.href !== '/dashboard' && n.roles.some((r) => user.roles.includes(r)));
  return (
    <>
      <Typography variant="h5">Welcome, {user.name}</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {[user.desig, user.dept, user.grade && `Grade ${user.grade}`].filter(Boolean).join(' · ')}
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
        {shortcuts.map((s) => (
          // Link wraps the Card: a Server Component cannot pass `Link` as a `component` prop to MUI client components.
          <Link key={s.href} href={s.href} style={{ textDecoration: 'none' }}>
            <Card sx={{ width: 220, '&:hover': { boxShadow: 4 } }}>
              <CardContent><Typography variant="subtitle1">{s.label}</Typography></CardContent>
            </Card>
          </Link>
        ))}
      </Stack>
    </>
  );
}
