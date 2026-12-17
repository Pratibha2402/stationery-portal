'use client';
import FreshOnReturn from './FreshOnReturn';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AppBar, Avatar, Box, Button, Chip, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon,
  ListItemText, ListSubheader, Popover, Stack, ToggleButton, ToggleButtonGroup, Toolbar, Tooltip, Typography,
  useColorScheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import type { NavItem } from '@/lib/nav';
import { NAV_ICONS } from './navIcons';

const WIDTH = 248;
const RAIL = 72;
const NAVY_DEEP = '#08224B';
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

type ShellUser = { name: string; desig: string | null; grade: string | null; roles: string[] };

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Put the official logo file at public/iocl-logo.png. Until it exists, only the portal name is shown. */
function Logo() {
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading');
  const img = useRef<HTMLImageElement>(null);
  // The picture can finish loading before React is attached to the page, so onLoad/onError would never fire: check it once on mount.
  useEffect(() => { const el = img.current; if (el?.complete) setState(el.naturalWidth > 0 ? 'ok' : 'missing'); }, []);
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, minWidth: 0 }}>
      {state !== 'missing' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={`${base}/iocl-logo.png`} alt="Indian Oil" height={28} style={{ height: 28, width: 'auto', display: state === 'ok' ? 'block' : 'none' }}
          onLoad={() => setState('ok')} onError={() => setState('missing')} />
      )}
      <Typography noWrap sx={{ fontWeight: 600, color: 'primary.main', fontSize: 17, display: { xs: 'none', sm: 'block' } }}>
        Stationery Portal
      </Typography>
    </Stack>
  );
}

function ProfileMenu({ user }: { user: ShellUser }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { mode, setMode } = useColorScheme();
  const signOutUrl = process.env.NEXT_PUBLIC_CENTRAL_SIGNOUT_URL;
  return (
    <>
      <Tooltip title="Account">
        <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" size="small" sx={{ p: 0.25 }}>
          <Avatar sx={{ width: 34, height: 34, fontSize: 13, fontWeight: 700, bgcolor: 'secondary.main', color: 'secondary.contrastText' }}>
            {initials(user.name)}
          </Avatar>
        </IconButton>
      </Tooltip>
      <Popover open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 1, width: 280, border: 1, borderColor: 'divider', boxShadow: 3 } } }}>
        <Box sx={{ p: 2 }}>
          <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
            <Avatar sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700 }}>{initials(user.name)}</Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }} noWrap>{user.name}</Typography>
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                {[user.desig, user.grade && `Grade ${user.grade}`].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" sx={{ gap: 0.5, mt: 1.5, flexWrap: 'wrap' }}>
            {user.roles.map((r) => (
              <Chip key={r} size="small" label={r} color={r === 'ADMIN' ? 'secondary' : 'default'} variant={r === 'ADMIN' ? 'filled' : 'outlined'} />
            ))}
          </Stack>
        </Box>
        <Divider />
        <Box sx={{ p: 2 }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Appearance</Typography>
          <ToggleButtonGroup exclusive fullWidth size="small" value={mode ?? 'light'} onChange={(_, v) => v && setMode(v)} aria-label="Theme">
            <ToggleButton value="light"><LightModeOutlinedIcon fontSize="small" sx={{ mr: 0.75 }} />Light</ToggleButton>
            <ToggleButton value="dark"><DarkModeOutlinedIcon fontSize="small" sx={{ mr: 0.75 }} />Dark</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Divider />
        <Box sx={{ p: 1.5 }}>
          <Button fullWidth color="inherit" startIcon={<LogoutIcon />} href={signOutUrl ?? '#'} disabled={!signOutUrl} sx={{ justifyContent: 'flex-start' }}>
            Log out
          </Button>
        </Box>
      </Popover>
    </>
  );
}

export default function AppShell({ user, nav, children }: { user: ShellUser; nav: NavItem[]; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Closed by default: only icons show. Hovering previews the labels; the menu button pins it open.
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const pathname = usePathname();
  // Tells the page that React is now attached, so menus and buttons really work (see the loading bar in globals.css).
  useEffect(() => { document.documentElement.dataset.hydrated = '1'; }, []);
  const groups = ['Main', 'Admin'] as const;

  const renderMenu = (compact: boolean) => (
    <Box component="nav" aria-label="Main menu" sx={{ height: '100%', bgcolor: NAVY_DEEP, color: '#fff', pt: 1 }}>
      <Toolbar />
      {groups.map((g) => {
        const items = nav.filter((n) => n.group === g);
        if (!items.length) return null;
        return (
          <List key={g} dense sx={{ px: 1.25 }}
            subheader={g === 'Admin' && !compact ? <ListSubheader disableSticky sx={{ bgcolor: 'transparent', color: 'rgba(255,255,255,.55)', fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', lineHeight: '32px' }}>Administration</ListSubheader> : undefined}>
            {items.map((n) => {
              // The most specific menu item wins, so /requests/new lights up New request, not also My requests.
              const best = nav.filter((x) => pathname === x.href || (x.href !== '/dashboard' && pathname.startsWith(x.href + '/'))).sort((a, b) => b.href.length - a.href.length)[0];
              const active = best?.href === n.href;
              return (
                <Tooltip key={n.href} title={compact ? n.label : ''} placement="right">
                  <ListItemButton component={Link} href={n.href} selected={active} onClick={() => setMobileOpen(false)}
                    sx={{
                      borderRadius: 1.5, mb: 0.5, py: 1, color: 'rgba(255,255,255,.82)', position: 'relative', justifyContent: compact ? 'center' : 'flex-start',
                      '&:hover': { bgcolor: 'rgba(255,255,255,.08)' },
                      '&.Mui-selected': { bgcolor: 'rgba(255,255,255,.12)', color: '#fff', '&:hover': { bgcolor: 'rgba(255,255,255,.16)' } },
                      '&.Mui-selected::before': { content: '""', position: 'absolute', left: -10, top: 8, bottom: 8, width: 4, borderRadius: 2, bgcolor: 'secondary.main' },
                    }}>
                    <ListItemIcon sx={{ minWidth: compact ? 0 : 40, color: active ? 'secondary.main' : 'inherit', justifyContent: 'center' }}>{NAV_ICONS[n.icon]}</ListItemIcon>
                    {!compact && <ListItemText primary={n.label} slotProps={{ primary: { sx: { fontSize: 14.5, fontWeight: active ? 600 : 500 } } }} />}
                  </ListItemButton>
                </Tooltip>
              );
            })}
          </List>
        );
      })}
    </Box>
  );

  const reserved = pinned ? WIDTH : RAIL;                 // space the page content leaves for the menu
  const open = pinned || hover;                            // what the menu itself shows
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" color="inherit" sx={{ zIndex: (t) => t.zIndex.drawer + 1, bgcolor: 'background.paper', color: 'text.primary', borderBottom: 1, borderColor: 'divider', boxShadow: 'none' }}>
        <Toolbar variant="dense" sx={{ minHeight: 56, gap: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexGrow: 1, minWidth: 0 }}>
            <IconButton edge="start" aria-label="Toggle menu" onClick={() => (window.matchMedia('(min-width:900px)').matches ? setPinned((p) => !p) : setMobileOpen(true))}>
              <MenuIcon />
            </IconButton>
            <Logo />
          </Stack>
          <ProfileMenu user={user} />
        </Toolbar>
        {/* Orange accent: exactly as wide as the side menu (closed rail, or open menu), so it lines up with the menu's right edge. */}
        <Box sx={{ height: 3, bgcolor: 'secondary.main', width: { xs: 96, md: open ? WIDTH : RAIL }, transition: 'width .2s' }} />
      </AppBar>

      <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} slotProps={{ root: { keepMounted: true } }}
        sx={{ display: { xs: 'block', md: 'none' }, '& .MuiDrawer-paper': { width: WIDTH, border: 0 } }}>
        {renderMenu(false)}
      </Drawer>
      <Drawer variant="permanent" open
        sx={{ display: { xs: 'none', md: 'block' }, width: reserved, flexShrink: 0, transition: 'width .2s' }}
        slotProps={{ paper: {
          onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false),
          sx: { width: open ? WIDTH : RAIL, border: 0, overflowX: 'hidden', transition: 'width .2s', boxShadow: hover && !pinned ? 6 : 0 },
        } }}>
        {renderMenu(!open)}
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 }, minWidth: 0 }}>
        <Toolbar variant="dense" sx={{ minHeight: 59 }} />
        <Box sx={{ maxWidth: 1280, mx: 'auto' }}><FreshOnReturn>{children}</FreshOnReturn></Box>
      </Box>
    </Box>
  );
}
