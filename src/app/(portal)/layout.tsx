import { Suspense } from 'react';
import { Box, CircularProgress } from '@mui/material';
import AppShell from '@/components/AppShell';
import { requireUserPage } from '@/lib/auth';
import { NAV } from '@/lib/nav';


// Pages here depend on the signed-in user (request-time data), so they are not statically shell-able.
export const instant = false;
// Reading the session is request-time data. With `cacheComponents: true` Next requires such data
// to sit inside <Suspense>, so the signed-in part of the layout is a separate component.
async function SignedInShell({ children }: { children: React.ReactNode }) {
  const user = await requireUserPage();
  const nav = NAV.filter((n) => n.roles.some((r) => user.roles.includes(r)));
  return (
    <AppShell user={{ name: user.name, desig: user.desig, grade: user.grade, roles: user.roles }} nav={nav}>
      {children}
    </AppShell>
  );
}

// NOTE: a layout does not re-run on client-side navigation, so every page and action
// below it must still call requireUserPage()/requireUser() itself.
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>}>
      <SignedInShell>{children}</SignedInShell>
    </Suspense>
  );
}
