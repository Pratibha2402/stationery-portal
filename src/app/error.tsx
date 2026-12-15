'use client';
import { Box, Button, Typography } from '@mui/material';

/** Shown when a page fails. It never shows the technical message, only a reference the admin can find in the server log. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', p: 3 }}>
      <Box>
        <Typography variant="h4" sx={{ color: 'primary.main', mb: 1 }}>Something went wrong</Typography>
        <Typography color="text.secondary" sx={{ mb: 0.5 }}>Please try again. If it keeps happening, tell the portal admin.</Typography>
        {error.digest && <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mb: 3 }}>Reference: {error.digest}</Typography>}
        <Button variant="contained" onClick={() => reset()}>Try again</Button>
      </Box>
    </Box>
  );
}
