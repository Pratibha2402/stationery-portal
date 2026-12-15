'use client';
import Link from 'next/link';
import { Box, Button, Typography } from '@mui/material';

export default function NotFound() {
  return (
    <Box sx={{ minHeight: '60vh', display: 'grid', placeItems: 'center', textAlign: 'center', p: 3 }}>
      <Box>
        <Typography variant="h4" sx={{ color: 'primary.main', mb: 1 }}>Page not found</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>The page does not exist, or you do not have access to it.</Typography>
        <Button component={Link} href="/dashboard" variant="contained">Back to dashboard</Button>
      </Box>
    </Box>
  );
}
