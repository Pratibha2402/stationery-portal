import type { SxProps, Theme } from '@mui/material';

/** Page heading style: navy text with an orange bar on the left. Use it as <Typography variant="h5" sx={pageTitle}>. */
export const pageTitle: SxProps<Theme> = {
  color: 'primary.main',
  fontWeight: 700,
  lineHeight: 1.25,
  pl: 1.5,
  borderLeft: 4,
  borderColor: 'secondary.main',
};
