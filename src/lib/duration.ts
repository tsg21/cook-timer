/**
 * Durations are stored in YAML as compact strings like "45m", "1h30m", "2h", "90s".
 * A bare number is treated as minutes.
 */

const DURATION_RE = /^\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?\s*$/i;

/** Parse a duration to whole seconds. Returns NaN if invalid. */
export function parseDuration(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 60) : NaN;
  }
  if (typeof value !== 'string') return NaN;
  const trimmed = value.trim();
  if (trimmed === '') return NaN;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return Math.round(parseFloat(trimmed) * 60);
  const m = DURATION_RE.exec(trimmed);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined)) return NaN;
  const [h, min, s] = [m[1], m[2], m[3]].map((x) => (x ? parseInt(x, 10) : 0));
  return h * 3600 + min * 60 + s;
}

/** Format seconds to the compact YAML form, e.g. 5400 -> "1h30m". */
export function formatDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  if (secs === 0) return '0m';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${h ? `${h}h` : ''}${m ? `${m}m` : ''}${s ? `${s}s` : ''}`;
}

/** Human-friendly form for the UI, e.g. 5400 -> "1 h 30 min". */
export function humanDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  if (secs === 0) return '0 min';
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s) parts.push(`${s} s`);
  return parts.join(' ');
}

/**
 * Countdown display: "MM:SS" or "H:MM:SS". Uses the absolute value;
 * callers add a "+" prefix for overdue.
 */
export function formatCountdown(ms: number): string {
  const totalSecs = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Short relative form, e.g. "2h 14m", "45m", "30s". */
export function shortRelative(ms: number): string {
  const totalSecs = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${totalSecs % 60}s`;
}
