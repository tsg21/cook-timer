import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CssBaseline, ThemeProvider, type PaletteMode } from '@mui/material';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { listPlans, loadPlanText, savePlanText } from './api';
import { newPlan, parsePlan, serializePlan, validatePlan, type Plan } from './lib/plan';
import { makeTheme } from './theme';
import { useLocalStorage } from './hooks';
import { unlockAudio } from './sound';
import PlanEditor from './views/PlanEditor';
import CookMode from './views/CookMode';
import NewPlanDialog from './views/NewPlanDialog';

export type View = 'plan' | 'cook';
export type SaveStatus = 'saved' | 'saving' | 'error';

function readHash(): { view: View; name: string | null } {
  const [, view, name] = window.location.hash.split('/');
  return { view: view === 'cook' ? 'cook' : 'plan', name: name ? decodeURIComponent(name) : null };
}

function setHash(view: View, name: string | null) {
  window.location.hash = `/${view}${name ? `/${encodeURIComponent(name)}` : ''}`;
}

export default function App() {
  const [route, setRoute] = useState(readHash);
  const [names, setNames] = useState<string[] | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [modes, setModes] = useLocalStorage<Record<View, PaletteMode>>('cook-timer:theme', { plan: 'light', cook: 'dark' });

  const lastText = useRef<string>('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSave = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const refreshNames = useCallback(async () => {
    try {
      const list = await listPlans();
      setNames(list);
      return list;
    } catch (e) {
      setFatal(`Could not reach the plans API. Is the app running via "npm run dev"? (${(e as Error).message})`);
      return [];
    }
  }, []);

  useEffect(() => {
    void refreshNames().then((list) => {
      if (!readHash().name && list.length) setHash(readHash().view, list[0]);
    });
  }, [refreshNames]);

  const applyText = useCallback((text: string) => {
    lastText.current = text;
    const result = parsePlan(text);
    if (!result.plan) {
      setPlan(null);
      setFatal(result.errors.map((e) => e.message).join('\n'));
    } else {
      setFatal(null);
      setPlan(result.plan);
    }
  }, []);

  // Load the selected plan.
  useEffect(() => {
    if (!route.name) return;
    setPlan(null);
    setFatal(null);
    loadPlanText(route.name).then(applyText, (e: Error) => setFatal(`Could not load plan "${route.name}": ${e.message}`));
  }, [route.name, applyText]);

  // Pick up external edits (hand-edited YAML, or another device): on focus, and every 10 s in cook mode.
  const refresh = useCallback(async () => {
    if (!route.name || pendingSave.current) return;
    try {
      const text = await loadPlanText(route.name);
      if (text !== lastText.current && !pendingSave.current) applyText(text);
    } catch {
      /* transient; ignore */
    }
  }, [route.name, applyText]);

  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    const id = route.view === 'cook' ? setInterval(onFocus, 10_000) : undefined;
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(id);
    };
  }, [refresh, route.view]);

  /** Update the plan in memory and autosave (debounced). */
  const updatePlan = useCallback(
    (next: Plan) => {
      setPlan(next);
      const name = route.name;
      if (!name) return;
      setSaveStatus('saving');
      if (saveTimer.current) clearTimeout(saveTimer.current);
      const doSave = async () => {
        const text = serializePlan(next);
        try {
          await savePlanText(name, text);
          lastText.current = text;
          setSaveStatus('saved');
          setSaveError(null);
        } catch (e) {
          setSaveStatus('error');
          setSaveError((e as Error).message);
        } finally {
          if (pendingSave.current === doSave) pendingSave.current = null;
        }
      };
      pendingSave.current = doSave;
      saveTimer.current = setTimeout(() => void doSave(), 400);
    },
    [route.name],
  );

  const createPlan = async (fileName: string, title: string) => {
    await savePlanText(fileName, serializePlan(newPlan(title)));
    await refreshNames();
    setNewOpen(false);
    setHash('plan', fileName);
  };

  const errors = useMemo(() => (plan ? validatePlan(plan) : []), [plan]);
  const theme = useMemo(() => makeTheme(modes[route.view]), [modes, route.view]);
  const toggleTheme = () => setModes((m) => ({ ...m, [route.view]: m[route.view] === 'dark' ? 'light' : 'dark' }));

  let body: React.ReactNode;
  if (fatal) {
    body = (
      <Stack sx={{ p: 4, maxWidth: 800, mx: 'auto' }} spacing={3}>
        <Alert severity="error" sx={{ fontSize: '1.1rem', whiteSpace: 'pre-wrap' }}>
          {fatal}
        </Alert>
        <Stack direction="row" spacing={2}>
          <Button variant="contained" onClick={() => window.location.reload()}>
            Reload
          </Button>
          {names && names.length > 1 && (
            <Button variant="outlined" onClick={() => setHash('plan', names.find((n) => n !== route.name) ?? null)}>
              Open another plan
            </Button>
          )}
        </Stack>
      </Stack>
    );
  } else if (names && names.length === 0) {
    body = (
      <Stack sx={{ p: 4, alignItems: 'center', mt: 10 }} spacing={3}>
        <Typography variant="h4">No plans yet</Typography>
        <Button variant="contained" size="large" onClick={() => setNewOpen(true)}>
          Create a plan
        </Button>
      </Stack>
    );
  } else if (!plan || !route.name) {
    body = (
      <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  } else if (route.view === 'cook') {
    body = (
      <CookMode
        planName={route.name}
        plan={plan}
        errorCount={errors.length}
        onExit={() => setHash('plan', route.name)}
        themeMode={modes.cook}
        onToggleTheme={toggleTheme}
      />
    );
  } else {
    body = (
      <PlanEditor
        plan={plan}
        planName={route.name}
        planNames={names ?? []}
        errors={errors}
        saveStatus={saveStatus}
        saveError={saveError}
        onChange={updatePlan}
        onSelectPlan={(n) => setHash('plan', n)}
        onNewPlan={() => setNewOpen(true)}
        onStart={() => {
          unlockAudio(); // must happen inside a user gesture
          setHash('cook', route.name);
        }}
        themeMode={modes.plan}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {body}
      <NewPlanDialog open={newOpen} existing={names ?? []} onClose={() => setNewOpen(false)} onCreate={createPlan} />
    </ThemeProvider>
  );
}
