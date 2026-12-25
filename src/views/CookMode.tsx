import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Collapse,
  Dialog,
  DialogActions,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  type PaletteMode,
} from '@mui/material';
import { alpha, keyframes } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckIcon from '@mui/icons-material/Check';
import UndoIcon from '@mui/icons-material/Undo';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import StarIcon from '@mui/icons-material/Star';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { computeTimes, type Plan } from '../lib/plan';
import { formatCountdown, shortRelative } from '../lib/duration';
import { resolveColor } from '../lib/colors';
import { clockTime } from '../format';
import { useLocalStorage, useNow, useWakeLock } from '../hooks';
import { audioReady, playDueChime, playSoonChime, unlockAudio } from '../sound';

interface Props {
  planName: string;
  plan: Plan;
  errorCount: number;
  onExit: () => void;
  themeMode: PaletteMode;
  onToggleTheme: () => void;
}

const SOON_MS = 5 * 60 * 1000;
const UPCOMING_SHOWN = 5;
const REPEAT_CHIME_MS = 30 * 1000;

type State = 'upcoming' | 'soon' | 'due';

interface Item {
  id: string;
  description: string;
  time: number;
  color?: string;
  isAnchor: boolean;
}

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 83, 80, 0.0); }
  50% { box-shadow: 0 0 0 10px rgba(239, 83, 80, 0.35); }
`;

export default function CookMode({ planName, plan, errorCount, onExit, themeMode, onToggleTheme }: Props) {
  useWakeLock();
  const now = useNow(250);
  const [dismissed, setDismissed] = useLocalStorage<Record<string, number>>(`cook-timer:dismissed:${planName}`, {});
  const [muted, setMuted] = useLocalStorage('cook-timer:muted', false);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [soundOk, setSoundOk] = useState(audioReady);

  const items: Item[] = useMemo(() => {
    const times = computeTimes(plan);
    const list: Item[] = [];
    const at = times.get(plan.anchor.id);
    if (at != null) list.push({ id: plan.anchor.id, description: plan.anchor.description, time: at, color: plan.anchor.color, isAnchor: true });
    for (const e of plan.events) {
      const t = times.get(e.id);
      if (t != null) list.push({ id: e.id, description: e.description, time: t, color: e.color, isAnchor: false });
    }
    return list.sort((a, b) => a.time - b.time);
  }, [plan]);

  const active = items.filter((i) => !(i.id in dismissed));
  const due = active.filter((i) => i.time <= now);
  const upcoming = active.filter((i) => i.time > now);
  const shownUpcoming = showAllUpcoming ? upcoming : upcoming.slice(0, UPCOMING_SHOWN);
  const hiddenCount = upcoming.length - shownUpcoming.length;
  const done = items.filter((i) => i.id in dismissed).sort((a, b) => dismissed[b.id] - dismissed[a.id]);
  const anchor = items.find((i) => i.isAnchor);

  // --- Gentle alerts ------------------------------------------------------
  const knownDue = useRef<Set<string> | null>(null);
  const preAlerted = useRef<Set<string>>(new Set());
  const lastChime = useRef(0);

  useEffect(() => {
    const dueIds = new Set(due.map((i) => i.id));
    const soonIds = upcoming.filter((i) => i.time - now <= SOON_MS).map((i) => i.id);
    if (knownDue.current == null) {
      // First render: don't treat everything already overdue as "new".
      knownDue.current = dueIds;
      soonIds.forEach((id) => preAlerted.current.add(id));
      if (dueIds.size && !muted) {
        playDueChime();
        lastChime.current = now;
      }
      return;
    }
    const newlyDue = [...dueIds].some((id) => !knownDue.current!.has(id));
    knownDue.current = dueIds;
    const newlySoon = soonIds.filter((id) => !preAlerted.current.has(id));
    newlySoon.forEach((id) => preAlerted.current.add(id));
    if (muted) return;
    if (newlyDue || (dueIds.size > 0 && now - lastChime.current >= REPEAT_CHIME_MS)) {
      playDueChime();
      lastChime.current = now;
    } else if (newlySoon.length) {
      playSoonChime();
    }
  });

  // Audio can only start after a tap; detect when it's blocked (e.g. after a reload).
  useEffect(() => {
    const id = setInterval(() => setSoundOk(audioReady()), 1000);
    return () => clearInterval(id);
  }, []);

  const enableSound = () => {
    unlockAudio();
    setTimeout(() => setSoundOk(audioReady()), 100);
  };

  const dismiss = (id: string) => setDismissed((d) => ({ ...d, [id]: Date.now() }));
  const undo = (id: string) =>
    setDismissed((d) => {
      const { [id]: _, ...rest } = d;
      return rest;
    });

  const stateOf = (i: Item): State => (i.time <= now ? 'due' : i.time - now <= SOON_MS ? 'soon' : 'upcoming');

  return (
    <Box sx={{ minHeight: '100vh', pb: 6 }} onClick={() => !soundOk && !muted && enableSound()}>
      {/* Top bar */}
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 10,
          bgcolor: 'background.default',
          borderBottom: 1,
          borderColor: 'divider',
          px: { xs: 1, sm: 2 },
          py: 1,
        }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 0.5, sm: 2 }, flexWrap: 'wrap' }}>
          <Tooltip title="Back to plan">
            <IconButton onClick={onExit} aria-label="Back to plan">
              <ArrowBackIcon />
            </IconButton>
          </Tooltip>
          <Typography
            sx={{ fontSize: { xs: '2rem', sm: '2.75rem' }, fontWeight: 700, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}
          >
            {new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Typography>
          {anchor && (
            <Typography
              sx={{
                fontSize: { xs: '1.1rem', sm: '1.5rem' },
                color: 'text.secondary',
                flex: { xs: '1 1 100%', sm: '1 1 auto' },
                order: { xs: 10, sm: 0 },
                pl: { xs: 1, sm: 0 },
                minWidth: 0,
              }}
              noWrap
            >
              {anchor.description}{' '}
              <Box component="strong" sx={{ color: 'text.primary' }}>
                {anchor.time > now ? `in ${shortRelative(anchor.time - now)}` : `${shortRelative(now - anchor.time)} ago`}
              </Box>
            </Typography>
          )}
          <Box sx={{ flexGrow: 1 }} />
          <Tooltip title={muted ? 'Unmute' : 'Mute'}>
            <IconButton onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'}>
              {muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title={themeMode === 'dark' ? 'Light theme' : 'Dark theme'}>
            <IconButton onClick={onToggleTheme}>{themeMode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}</IconButton>
          </Tooltip>
          <Tooltip title="Reset run (un-dismiss everything)">
            <IconButton onClick={() => setConfirmReset(true)} aria-label="Reset run">
              <RestartAltIcon />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      <Stack spacing={2} sx={{ maxWidth: 1100, mx: 'auto', px: { xs: 1, sm: 2, md: 3 }, pt: 2 }}>
        {!soundOk && !muted && (
          <Alert
            severity="info"
            icon={<NotificationsActiveIcon />}
            action={
              <Button color="inherit" onClick={enableSound}>
                Enable sound
              </Button>
            }
            sx={{ fontSize: '1.1rem', alignItems: 'center' }}
          >
            Tap anywhere to enable alert sounds.
          </Alert>
        )}
        {errorCount > 0 && (
          <Alert severity="warning" sx={{ fontSize: '1.1rem' }}>
            The plan has {errorCount} problem{errorCount > 1 ? 's' : ''}. Some events may be missing. Fix them in the plan view.
          </Alert>
        )}

        {due.map((i) => (
          <EventCard key={i.id} item={i} state="due" now={now} onDone={() => dismiss(i.id)} />
        ))}
        {shownUpcoming.map((i) => (
          <EventCard key={i.id} item={i} state={stateOf(i)} now={now} onDone={() => dismiss(i.id)} />
        ))}

        {active.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 8 }}>
            <Typography variant="h3" sx={{ fontWeight: 700 }}>
              All done! 🎉
            </Typography>
            <Typography variant="h6" color="text.secondary" sx={{ mt: 1 }}>
              Enjoy your meal.
            </Typography>
          </Box>
        )}

        {(hiddenCount > 0 || showAllUpcoming) && upcoming.length > UPCOMING_SHOWN && (
          <Button
            size="large"
            variant="outlined"
            onClick={() => setShowAllUpcoming(!showAllUpcoming)}
            endIcon={showAllUpcoming ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          >
            {showAllUpcoming ? 'Show fewer' : `+${hiddenCount} more later`}
          </Button>
        )}

        {done.length > 0 && (
          <Box sx={{ pt: 2 }}>
            <Button
              onClick={() => setShowDone(!showDone)}
              endIcon={showDone ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              color="inherit"
              sx={{ color: 'text.secondary' }}
            >
              Done ({done.length})
            </Button>
            <Collapse in={showDone}>
              <Stack spacing={1} sx={{ mt: 1 }}>
                {done.map((i) => (
                  <Card key={i.id} variant="outlined" sx={{ opacity: 0.75 }}>
                    <Stack direction="row" sx={{ alignItems: 'center', gap: 2, px: 2, py: 1 }}>
                      <CheckIcon color="success" />
                      <Typography sx={{ flexGrow: 1, fontSize: '1.2rem', textDecoration: 'line-through' }}>{i.description}</Typography>
                      <Typography color="text.secondary">{clockTime(i.time, now)}</Typography>
                      <Button startIcon={<UndoIcon />} onClick={() => undo(i.id)}>
                        Undo
                      </Button>
                    </Stack>
                  </Card>
                ))}
              </Stack>
            </Collapse>
          </Box>
        )}
      </Stack>

      <Dialog open={confirmReset} onClose={() => setConfirmReset(false)}>
        <DialogTitle>Reset this run? All events will become active again.</DialogTitle>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              setDismissed({});
              setConfirmReset(false);
            }}
          >
            Reset
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function EventCard({ item, state, now, onDone }: { item: Item; state: State; now: number; onDone: () => void }) {
  const remaining = item.time - now;
  // Round up while counting down so "00:00" coincides with the due moment.
  const shown = formatCountdown(state === 'due' ? remaining : remaining + 999);
  const color = resolveColor(item.color);

  return (
    <Card
      sx={(theme) => ({
        borderLeft: 12,
        borderLeftColor: color ?? (item.isAnchor ? theme.palette.primary.main : theme.palette.divider),
        bgcolor:
          state === 'due'
            ? alpha(theme.palette.error.main, theme.palette.mode === 'dark' ? 0.28 : 0.14)
            : state === 'soon'
              ? alpha(theme.palette.warning.main, theme.palette.mode === 'dark' ? 0.16 : 0.18)
              : 'background.paper',
        outline: state === 'due' ? `3px solid ${theme.palette.error.main}` : state === 'soon' ? `2px solid ${theme.palette.warning.main}` : 'none',
        animation: state === 'due' ? `${pulse} 2.4s ease-in-out infinite` : 'none',
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      })}
    >
      <Stack
        direction="row"
        sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 3, rowGap: 1, px: { xs: 2, sm: 3 }, py: { xs: 1.5, sm: 2 } }}
      >
        <Box sx={{ flex: '1 1 260px', minWidth: 0 }}>
          <Typography
            sx={{ fontSize: { xs: '1.6rem', sm: '2rem' }, fontWeight: 600, lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: 1 }}
          >
            {item.isAnchor && <StarIcon color="primary" />}
            {item.description}
          </Typography>
          <Typography sx={{ fontSize: '1.15rem', color: 'text.secondary', mt: 0.5 }}>
            {state === 'due' ? 'Due' : state === 'soon' ? 'Soon' : 'At'} {clockTime(item.time, now)}
          </Typography>
        </Box>
        <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 2, sm: 3 }, flex: '0 1 auto', ml: 'auto' }}>
          <Typography
            aria-label={state === 'due' ? `overdue by ${shown}` : `in ${shown}`}
            sx={{
              fontSize: { xs: '3rem', sm: '4rem', md: '5rem' },
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1,
              color: state === 'due' ? 'error.main' : state === 'soon' ? 'warning.main' : 'text.primary',
              fontFamily: 'ui-rounded, system-ui, sans-serif',
            }}
          >
            {state === 'due' ? '+' : ''}
            {shown}
          </Typography>
          <Button
            variant={state === 'due' ? 'contained' : 'outlined'}
            color={state === 'due' ? 'error' : 'primary'}
            size="large"
            startIcon={<CheckIcon />}
            onClick={(e) => {
              e.stopPropagation();
              onDone();
            }}
            sx={{ minWidth: 140, minHeight: 72, fontSize: '1.4rem' }}
          >
            Done
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}
