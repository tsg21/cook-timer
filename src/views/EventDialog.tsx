import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import BlockIcon from '@mui/icons-material/Block';
import { dependantsOf, makeId, type Plan, type PlanEvent, type Relation } from '../lib/plan';
import { PALETTE, resolveColor } from '../lib/colors';
import { clockTime } from '../format';

interface Props {
  open: boolean;
  plan: Plan;
  /** Event being edited, or null to add a new one. */
  event: PlanEvent | null;
  times: Map<string, number>;
  onSave: (ev: PlanEvent) => void;
  onClose: () => void;
}

const PRESETS: [string, number][] = [
  ['5m', 5], ['10m', 10], ['15m', 15], ['20m', 20], ['30m', 30], ['45m', 45],
  ['1h', 60], ['1h30m', 90], ['2h', 120], ['3h', 180],
];

export default function EventDialog({ open, plan, event, times, onSave, onClose }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [description, setDescription] = useState('');
  const [relation, setRelation] = useState<Relation>('before');
  const [ref, setRef] = useState(plan.anchor.id);
  const [hours, setHours] = useState('0');
  const [minutes, setMinutes] = useState('30');
  const [extraSecs, setExtraSecs] = useState(0);
  const [color, setColor] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    const off = event && !Number.isNaN(event.offsetSeconds) ? event.offsetSeconds : 30 * 60;
    setDescription(event?.description ?? '');
    setRelation(event?.relation ?? 'before');
    setRef(event?.ref ?? plan.anchor.id);
    setHours(String(Math.floor(off / 3600)));
    setMinutes(String(Math.floor((off % 3600) / 60)));
    setExtraSecs(off % 60);
    setColor(event?.color);
  }, [open, event, plan.anchor.id]);

  const refOptions = useMemo(() => {
    const excluded = event ? dependantsOf(plan, event.id) : new Set<string>();
    const opts = [
      { id: plan.anchor.id, label: `★ ${plan.anchor.description || plan.anchor.id}` },
      ...plan.events.filter((e) => !excluded.has(e.id)).map((e) => ({ id: e.id, label: e.description || e.id })),
    ];
    return opts.sort((a, b) => (times.get(a.id) ?? Infinity) - (times.get(b.id) ?? Infinity));
  }, [plan, event, times]);

  const h = parseInt(hours, 10);
  const m = parseInt(minutes, 10);
  const offsetValid = Number.isInteger(h) && Number.isInteger(m) && h >= 0 && m >= 0;
  const offsetSeconds = offsetValid ? h * 3600 + m * 60 + extraSecs : NaN;
  const refValid = refOptions.some((o) => o.id === ref);
  const valid = description.trim() !== '' && offsetValid && refValid;

  const base = times.get(ref);
  const preview = base != null && offsetValid ? base + (relation === 'after' ? 1 : -1) * offsetSeconds * 1000 : null;

  const setPreset = (mins: number) => {
    setHours(String(Math.floor(mins / 60)));
    setMinutes(String(mins % 60));
    setExtraSecs(0);
  };

  const save = () => {
    if (!valid) return;
    const ev: PlanEvent = {
      id: event?.id ?? makeId(plan, description),
      description: description.trim(),
      relation,
      ref,
      offsetSeconds,
    };
    if (color) ev.color = color;
    onSave(ev);
  };

  const isCustomColor = color != null && !(color.toLowerCase() in PALETTE);

  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <DialogTitle>{event ? 'Edit event' : 'Add event'}</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 1 }}>
          <TextField
            autoFocus={!event}
            label="What needs doing?"
            placeholder="e.g. Parboil potatoes"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 60 } }}
            helperText={`${description.length}/60`}
          />

          <Box>
            <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
              When?
            </Typography>
            <Stack direction="row" spacing={2}>
              <TextField
                label="Hours"
                type="number"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                slotProps={{ htmlInput: { min: 0, inputMode: 'numeric' } }}
                error={!offsetValid}
              />
              <TextField
                label="Minutes"
                type="number"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                slotProps={{ htmlInput: { min: 0, inputMode: 'numeric' } }}
                error={!offsetValid}
              />
            </Stack>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
              {PRESETS.map(([label, mins]) => (
                <Chip
                  key={label}
                  label={label}
                  onClick={() => setPreset(mins)}
                  color={offsetSeconds === mins * 60 ? 'primary' : 'default'}
                  sx={{ fontSize: '1rem', height: 40, px: 0.5 }}
                />
              ))}
            </Stack>
          </Box>

          <ToggleButtonGroup
            exclusive
            fullWidth
            value={relation}
            onChange={(_, v: Relation | null) => v && setRelation(v)}
            color="primary"
          >
            <ToggleButton value="before" sx={{ fontSize: '1.1rem', py: 1.5 }}>
              before
            </ToggleButton>
            <ToggleButton value="after" sx={{ fontSize: '1.1rem', py: 1.5 }}>
              after
            </ToggleButton>
          </ToggleButtonGroup>

          <FormControl fullWidth>
            <InputLabel id="ref-label">Relative to</InputLabel>
            <Select labelId="ref-label" label="Relative to" value={refValid ? ref : ''} onChange={(e) => setRef(e.target.value)}>
              {refOptions.map((o) => (
                <MenuItem key={o.id} value={o.id} sx={{ fontSize: '1.1rem', py: 1.5 }}>
                  {o.label}
                  {times.has(o.id) && (
                    <Typography component="span" color="text.secondary" sx={{ ml: 1 }}>
                      ({clockTime(times.get(o.id)!)})
                    </Typography>
                  )}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Box>
            <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
              Colour
            </Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Swatch label="None" selected={!color} onClick={() => setColor(undefined)}>
                <BlockIcon />
              </Swatch>
              {Object.entries(PALETTE).map(([name, hex]) => (
                <Swatch key={name} label={name} color={hex} selected={color?.toLowerCase() === name} onClick={() => setColor(name)} />
              ))}
              {isCustomColor && <Swatch label={color!} color={resolveColor(color)} selected onClick={() => {}} />}
            </Stack>
          </Box>

          <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'action.hover', textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary">
              Scheduled for
            </Typography>
            <Typography variant="h4">{preview != null ? clockTime(preview) : '—'}</Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 3, gap: 1 }}>
        <Button onClick={onClose} size="large">
          Cancel
        </Button>
        <Button variant="contained" size="large" disabled={!valid} onClick={save}>
          {event ? 'Save' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Swatch(props: { label: string; color?: string; selected: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <Tooltip title={props.label}>
      <Box
        component="button"
        type="button"
        aria-label={props.label}
        aria-pressed={props.selected}
        onClick={props.onClick}
        sx={{
          width: 48,
          height: 48,
          borderRadius: '50%',
          cursor: 'pointer',
          display: 'grid',
          placeItems: 'center',
          bgcolor: props.color ?? 'transparent',
          color: 'text.secondary',
          border: 3,
          borderColor: props.selected ? 'primary.main' : 'divider',
          outline: props.selected ? '2px solid' : 'none',
          outlineColor: 'background.paper',
          outlineOffset: -6,
        }}
      >
        {props.selected && props.color ? <CheckIcon sx={{ color: '#fff', filter: 'drop-shadow(0 0 2px #000)' }} /> : props.children}
      </Box>
    </Tooltip>
  );
}
