import { createTheme, type PaletteMode } from '@mui/material/styles';

export function makeTheme(mode: PaletteMode) {
  return createTheme({
    palette: {
      mode,
      primary: { main: mode === 'dark' ? '#90caf9' : '#1565c0' },
      secondary: { main: mode === 'dark' ? '#ffcc80' : '#e65100' },
      warning: { main: '#ffb300' },
      error: { main: mode === 'dark' ? '#ef5350' : '#c62828' },
      background: mode === 'dark' ? { default: '#101214', paper: '#1b1e22' } : { default: '#f4f5f7', paper: '#ffffff' },
    },
    shape: { borderRadius: 16 },
    typography: {
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      fontSize: 16,
      h4: { fontWeight: 700 },
      h5: { fontWeight: 600 },
      h6: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600, fontSize: '1.1rem' },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: { minHeight: 52, borderRadius: 999, paddingInline: 24 },
          sizeLarge: { minHeight: 64, fontSize: '1.3rem', paddingInline: 32 },
        },
      },
      MuiIconButton: { styleOverrides: { root: { padding: 12 } } },
      MuiSvgIcon: { styleOverrides: { fontSizeMedium: { fontSize: '1.75rem' } } },
      MuiTextField: { defaultProps: { variant: 'outlined', fullWidth: true } },
      MuiInputBase: { styleOverrides: { input: { fontSize: '1.2rem' } } },
      MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.5rem', fontWeight: 700 } } },
      MuiCard: { defaultProps: { elevation: 0 } },
    },
  });
}
