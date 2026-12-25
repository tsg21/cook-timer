/** Named palette colours that may be used in the YAML `color` field. */
export const PALETTE: Record<string, string> = {
  red: '#e53935',
  pink: '#d81b60',
  purple: '#8e24aa',
  blue: '#1e88e5',
  teal: '#00897b',
  green: '#43a047',
  lime: '#9e9d24',
  yellow: '#fdd835',
  orange: '#fb8c00',
  brown: '#8d6e63',
  grey: '#9e9e9e',
};

/** Resolve a YAML colour (palette name or any CSS colour) to a CSS colour. */
export function resolveColor(color: string | undefined): string | undefined {
  if (!color) return undefined;
  const key = color.trim().toLowerCase();
  return PALETTE[key] ?? (key === 'gray' ? PALETTE.grey : color.trim());
}
