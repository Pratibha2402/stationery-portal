import { Box, Typography } from '@mui/material';

export default function Unauthorized() {
  return (
    <Box sx={{ p: 6, textAlign: 'center' }}>
      <Typography variant="h5" gutterBottom>You are not authorised to use the Stationery Portal</Typography>
      <Typography color="text.secondary">
        Access is limited to active officers who are employees. Contact the administrator if you think this is a mistake.
      </Typography>
    </Box>
  );
}
