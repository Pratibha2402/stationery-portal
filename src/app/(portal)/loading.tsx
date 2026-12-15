import { Box, CircularProgress } from '@mui/material';

// Shown inside the app shell while a page loads. This file also gives every page in the (portal)
// folder its own <Suspense> boundary, which `cacheComponents: true` requires for pages that read the session.
export default function Loading() {
  return (
    <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}>
      <CircularProgress />
    </Box>
  );
}
