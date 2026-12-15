'use client';
import { createTheme } from '@mui/material/styles';

/**
 * Formal, minimal theme: white surfaces, dark blue (primary), orange (accent).
 * Light and dark are both defined here; the user switches from the avatar menu.
 */
export const NAVY = '#0B2A5B';
export const ORANGE = '#F26B21';

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  defaultColorScheme: 'light',
  colorSchemes: {
    light: {
      palette: {
        primary: { main: NAVY, light: '#2F5AA8', dark: '#071C3D', contrastText: '#FFFFFF' },
        secondary: { main: ORANGE, light: '#FF9A5B', dark: '#C24E0E', contrastText: '#FFFFFF' },
        background: { default: '#F4F6FA', paper: '#FFFFFF' },
        text: { primary: '#14213D', secondary: '#4A5A78' },
        divider: '#E1E6EF',
      },
    },
    dark: {
      palette: {
        primary: { main: '#7FA8F0', light: '#A9C6F7', dark: '#4F7FD0', contrastText: '#08152E' },
        secondary: { main: '#FF8A4C', contrastText: '#1A0B02' },
        background: { default: '#0B1220', paper: '#121C30' },
        text: { primary: '#E8EDF7', secondary: '#9DB0CF' },
        divider: '#22304B',
      },
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h4: { fontWeight: 600, letterSpacing: '-0.01em' },
    h5: { fontWeight: 600, letterSpacing: '-0.01em' },
    h6: { fontWeight: 600 },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiCard: { defaultProps: { variant: 'outlined' } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 600, whiteSpace: 'nowrap' } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
  },
});
