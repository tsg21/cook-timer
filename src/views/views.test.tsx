// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { makeTheme } from '../theme';
import { parsePlan, toLocalDateTimeString, type Plan } from '../lib/plan';
import PlanEditor from './PlanEditor';
import CookMode from './CookMode';

const BASE = new Date(2026, 11, 25, 12, 0, 0).getTime();

function samplePlan(): Plan {
  return parsePlan(`
title: Test
anchor: { id: serve, description: Serve dinner, time: ${toLocalDateTimeString(BASE + 3600_000)} }
events:
  - { id: rest, description: Rest turkey, before: serve, offset: 30m, color: brown }
  - { id: late, description: Already late, before: serve, offset: 1h10m }
  - { id: soon, description: Coming soon, before: serve, offset: 57m }
`).plan!;
}

const wrap = (ui: React.ReactElement) => render(<ThemeProvider theme={makeTheme('light')}>{ui}</ThemeProvider>);

beforeEach(() => {
  localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PlanEditor', () => {
  const props = (plan: Plan, onChange = vi.fn()) => ({
    plan,
    planName: 'test',
    planNames: ['test'],
    errors: [],
    saveStatus: 'saved' as const,
    saveError: null,
    onChange,
    onSelectPlan: vi.fn(),
    onNewPlan: vi.fn(),
    onStart: vi.fn(),
    themeMode: 'light' as const,
    onToggleTheme: vi.fn(),
  });

  it('lists events in time order with computed times', () => {
    wrap(<PlanEditor {...props(samplePlan())} />);
    const titles = screen.getAllByRole('heading', { level: 6 }).map((h) => h.textContent);
    expect(titles.indexOf('Already late')).toBeLessThan(titles.indexOf('Rest turkey'));
    expect(screen.getByText(/^12:30/)).toBeTruthy();
  });

  it('adds an event via the dialog', () => {
    const onChange = vi.fn();
    wrap(<PlanEditor {...props(samplePlan(), onChange)} />);
    fireEvent.click(screen.getByRole('button', { name: /add event/i }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/what needs doing/i), { target: { value: 'Warm plates' } });
    fireEvent.click(within(dialog).getByText('15m'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    const next: Plan = onChange.mock.calls[0][0];
    expect(next.events.at(-1)).toMatchObject({
      id: 'warm-plates',
      description: 'Warm plates',
      relation: 'before',
      ref: 'serve',
      offsetSeconds: 900,
    });
  });

  it('deletes with re-linking', () => {
    const plan = samplePlan();
    plan.events.push({ id: 'x', description: 'Depends on rest', relation: 'before', ref: 'rest', offsetSeconds: 600 });
    const onChange = vi.fn();
    wrap(<PlanEditor {...props(plan, onChange)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Rest turkey' }));
    expect(screen.getByText(/re-linked/)).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    const next: Plan = onChange.mock.calls[0][0];
    expect(next.events.find((e) => e.id === 'x')).toMatchObject({ ref: 'serve', offsetSeconds: 2400 });
  });
});

describe('CookMode', () => {
  it('shows overdue first counting up, then upcoming, and dismisses', () => {
    vi.useFakeTimers({ now: BASE });
    wrap(
      <CookMode planName="test" plan={samplePlan()} errorCount={0} onExit={vi.fn()} themeMode="dark" onToggleTheme={vi.fn()} />,
    );
    // "Already late" was due at 11:50 -> overdue by 10 minutes.
    expect(screen.getByLabelText('overdue by 10:00')).toBeTruthy();
    // "Coming soon" at 12:03 -> 3 minutes away.
    expect(screen.getByLabelText('in 03:00')).toBeTruthy();

    const order = screen.getAllByRole('button', { name: /done/i });
    expect(order).toHaveLength(4); // 3 events + anchor

    fireEvent.click(order[0]);
    expect(screen.queryByLabelText('overdue by 10:00')).toBeNull();
    expect(JSON.parse(localStorage.getItem('cook-timer:dismissed:test')!)).toHaveProperty('late');
    expect(screen.getByText('Done (1)')).toBeTruthy();
  });
});
