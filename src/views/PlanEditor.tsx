import { useMemo, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Fab,
  IconButton,
  MenuItem,
  Select,
  Stack,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
  type PaletteMode,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/DeleteOutlineOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import StarIcon from '@mui/icons-material/Star';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudSyncIcon from '@mui/icons-material/CloudSync';
import ErrorIcon from '@mui/icons-material/ErrorOutlineOutlined';
import {
  computeTimes,
  directDependants,
  removeEvent,
  type Plan,
  type PlanError,
  type PlanEvent,
} from '../lib/plan';
import { humanDuration, shortRelative } from '../lib/duration';
import { resolveColor } from '../lib/colors';
import { clockTime } from '../format';
import type { SaveStatus } from '../App';
import EventDialog from './EventDialog';

interface Props {
  plan: Plan;
  planName: string;
  planNames: string[];
  errors: PlanError[];
  saveStatus: SaveStatus;
  saveError: string | null;
  onChange: (plan: Plan) => void;
  onSelectPlan: (name: string) => void;
  onNewPlan: () => void;
  onStart: () => void;
  themeMode: PaletteMode;
  onToggleTheme: () => void;
}

const NEW_PLAN = '__new__';

export default function PlanEditor(props: Props) {
  const { plan, errors, onChange } = props;
  const [editing, setEditing] = useState<PlanEvent | 'new' | null>(null);
  const [deleting, setDeleting] = useState<PlanEvent | null>(null);

  const times = useMemo(() => computeTimes(plan), [plan]);
  const anchorTime = times.get(plan.anchor.id);
  const errorIds = useMemo(() => new Set(errors.map((e) => e.eventId).filter(Boolean)), [errors]);
  const nameOf = (id: string) =>
    id === plan.anchor.id ? plan.anchor.description || id : plan.events.find((e) => e.id === id)?.description || id;

  type Row = { kind: 'anchor' } | { kind: 'event'; ev: PlanEvent };
  const rows: Row[] = useMemo(() => {
    const all: Row[] = [{ kind: 'anchor' }, ...plan.events.map((ev) => ({ kind: 'event' as const, ev }))];
    const t = (r: Row) => times.get(r.kind === 'anchor' ? plan.anchor.id : r.ev.id) ?? Infinity;
    return all.sort((a, b) => t(a) - t(b));
  }, [plan, times]);

  const saveEvent = (ev: PlanEvent) => {
    const exists = plan.events.some((e) => e.id === ev.id);
    onChange({ ...plan, events: exists ? plan.events.map((e) => (e.id === ev.id ? ev : e)) : [...plan.events, ev] });
    setEditing(null);
  };

  const confirmDelete = () => {
    if (deleting) onChange(removeEvent(plan, deleting.id));
    setDeleting(null);
  };

  return (
    <Box sx={{ minHeight: '100vh', pb: 14 }}>
      <AppBar position="sticky" color="default" elevation={1}>
        <Toolbar sx={{ gap: 1, flexWrap: 'wrap', py: 1 }}>
          <Select
            size="small"
            value={props.planName}
            onChange={(e) => (e.target.value === NEW_PLAN ? props.onNewPlan() : props.onSelectPlan(e.target.value))}
            sx={{ minWidth: 160, maxWidth: { xs: '100%', sm: 280 } }}
            aria-label="Plan file"
          >
            {props.planNames.map((n) => (
              <MenuItem key={n} value={n}>
                {n}
              </MenuItem>
            ))}
            <MenuItem value={NEW_PLAN}>
              <AddIcon sx={{ mr: 1 }} /> New plan…
            </MenuItem>
          </Select>
          <SaveIndicator status={props.saveStatus} error={props.saveError} />
          <Box sx={{ flexGrow: 1 }} />
          <Tooltip title={props.themeMode === 'dark' ? 'Light theme' : 'Dark theme'}>
            <IconButton onClick={props.onToggleTheme}>{props.themeMode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}</IconButton>
          </Tooltip>
          <Button
            variant="contained"
            size="large"
            startIcon={<PlayArrowIcon />}
            onClick={props.onStart}
            disabled={plan.events.length === 0 || anchorTime == null}
          >
            Start cooking
          </Button>
        </Toolbar>
      </AppBar>

      <Stack spacing={2.5} sx={{ maxWidth: 900, mx: 'auto', px: { xs: 1.5, sm: 3 }, pt: 3 }}>
        <TextField
          variant="standard"
          value={plan.title}
          placeholder="Plan title"
          onChange={(e) => onChange({ ...plan, title: e.target.value })}
          slotProps={{ htmlInput: { style: { fontSize: '2rem', fontWeight: 700 }, 'aria-label': 'Plan title' } }}
        />

        {props.saveError && <Alert severity="error">Could not save: {props.saveError}</Alert>}
        {errors.length > 0 && (
          <Alert severity="warning" sx={{ fontSize: '1.05rem' }}>
            <strong>
              {errors.length} problem{errors.length > 1 ? 's' : ''} in this plan.
            </strong>{' '}
            Highlighted events won't appear in Cook mode until fixed.
            <Box component="ul" sx={{ m: 0, mt: 1, pl: 3 }}>
              {errors.map((e, i) => (
                <li key={i}>{e.message}</li>
              ))}
            </Box>
          </Alert>
        )}

        {/* Anchor */}
        <Card sx={{ p: { xs: 2, sm: 3 }, border: 3, borderColor: 'primary.main' }}>
          <Stack direction="row" sx={{ alignItems: 'center', mb: 2, gap: 1 }}>
            <StarIcon color="primary" />
            <Typography variant="h6">Target time</Typography>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label="Event"
              value={plan.anchor.description}
              onChange={(e) => onChange({ ...plan, anchor: { ...plan.anchor, description: e.target.value } })}
              slotProps={{ htmlInput: { maxLength: 60 } }}
            />
            <TextField
              label="Date & time"
              type="datetime-local"
              value={plan.anchor.time}
              onChange={(e) => e.target.value && onChange({ ...plan, anchor: { ...plan.anchor, time: e.target.value } })}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ maxWidth: { sm: 300 } }}
              error={anchorTime == null}
            />
          </Stack>
        </Card>

        <Typography variant="h5" sx={{ pt: 1 }}>
          Timeline
        </Typography>

        {plan.events.length === 0 && (
          <Typography color="text.secondary" sx={{ fontSize: '1.1rem' }}>
            No events yet. Tap <strong>Add event</strong> to schedule something relative to the target time.
          </Typography>
        )}

        {rows.map((row) => {
          if (row.kind === 'anchor') {
            return (
              <Card key="__anchor" sx={{ px: 2.5, py: 1.5, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
                <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
                  <StarIcon />
                  <Typography variant="h6" sx={{ flexGrow: 1 }}>
                    {plan.anchor.description || 'Target'}
                  </Typography>
                  <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {anchorTime != null ? clockTime(anchorTime) : '—'}
                  </Typography>
                </Stack>
              </Card>
            );
          }
          const { ev } = row;
          const t = times.get(ev.id);
          const hasError = errorIds.has(ev.id) || t == null;
          const color = resolveColor(ev.color);
          const rel = anchorTime != null && t != null ? t - anchorTime : null;
          return (
            <Card
              key={ev.id}
              variant="outlined"
              sx={{
                borderLeft: 10,
                borderLeftColor: color ?? 'divider',
                borderColor: hasError ? 'error.main' : undefined,
                ...(hasError && { borderLeftColor: 'error.main', borderWidth: 2, borderLeftWidth: 10 }),
              }}
            >
              <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 1, sm: 2 }, p: { xs: 1.5, sm: 2 }, flexWrap: 'wrap' }}>
                <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
                  <Typography variant="h6" sx={{ lineHeight: 1.25, display: 'flex', alignItems: 'center', gap: 1 }}>
                    {hasError && <ErrorIcon color="error" />}
                    {ev.description || <em>(no description)</em>}
                  </Typography>
                  <Typography color="text.secondary" sx={{ fontSize: '1.05rem' }}>
                    {Number.isNaN(ev.offsetSeconds) ? '?' : humanDuration(ev.offsetSeconds)} <strong>{ev.relation}</strong>{' '}
                    {nameOf(ev.ref)}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right', minWidth: 96 }}>
                  <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                    {t != null ? clockTime(t, anchorTime) : '—'}
                  </Typography>
                  {rel != null && (
                    <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      T{rel < 0 ? '−' : '+'}
                      {shortRelative(rel)}
                    </Typography>
                  )}
                </Box>
                <Stack direction="row">
                  <Tooltip title="Edit">
                    <IconButton onClick={() => setEditing(ev)} aria-label={`Edit ${ev.description}`}>
                      <EditIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Delete">
                    <IconButton onClick={() => setDeleting(ev)} aria-label={`Delete ${ev.description}`}>
                      <DeleteIcon />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
            </Card>
          );
        })}
      </Stack>

      <Fab
        variant="extended"
        color="secondary"
        onClick={() => setEditing('new')}
        sx={{ position: 'fixed', right: 24, bottom: 24, height: 64, px: 3, fontSize: '1.2rem', textTransform: 'none' }}
      >
        <AddIcon sx={{ mr: 1 }} /> Add event
      </Fab>

      <EventDialog
        open={editing != null}
        plan={plan}
        event={editing === 'new' ? null : editing}
        times={times}
        onSave={saveEvent}
        onClose={() => setEditing(null)}
      />

      <Dialog open={deleting != null} onClose={() => setDeleting(null)}>
        <DialogTitle>Delete “{deleting?.description}”?</DialogTitle>
        <DialogContent>
          {deleting && directDependants(plan, deleting.id).length > 0 ? (
            <DialogContentText sx={{ fontSize: '1.1rem' }}>
              {directDependants(plan, deleting.id).length} event(s) are timed relative to this one:{' '}
              <strong>{directDependants(plan, deleting.id).map((e) => e.description).join(', ')}</strong>. They will be re-linked to “
              {nameOf(deleting.ref)}” and keep their current times.
            </DialogContentText>
          ) : (
            <DialogContentText sx={{ fontSize: '1.1rem' }}>This can't be undone.</DialogContentText>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={confirmDelete}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function SaveIndicator({ status, error }: { status: SaveStatus; error: string | null }) {
  if (status === 'saving') return <Chip icon={<CloudSyncIcon />} label="Saving…" variant="outlined" />;
  if (status === 'error') return <Chip icon={<ErrorIcon />} label="Not saved" color="error" title={error ?? undefined} />;
  return <Chip icon={<CloudDoneIcon />} label="Saved" variant="outlined" color="success" />;
}
