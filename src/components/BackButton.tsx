'use client';
import { useRouter } from 'next/navigation';
import { Button } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

/**
 * Goes back to the page the user actually came from (Approvals, All requests, Issue queue, a report...).
 * When there is nothing to go back to (the page was opened in a new tab or from a bookmark) it goes to `fallback`.
 */
export default function BackButton({ fallback, label = 'Back' }: { fallback: string; label?: string }) {
  const router = useRouter();
  const go = () => {
    let sameSite = false;
    try { sameSite = !!document.referrer && new URL(document.referrer).origin === window.location.origin; } catch { /* ignore */ }
    if (window.history.length > 1 && sameSite) router.back(); else router.push(fallback);
  };
  return <Button onClick={go} color="inherit" size="small" startIcon={<ArrowBackIcon />} sx={{ mb: 1.5 }}>{label}</Button>;
}
