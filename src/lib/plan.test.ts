import { describe, expect, it } from 'vitest';
import { formatCountdown, formatDuration, parseDuration } from './duration';
import {
  computeTimes,
  dependantsOf,
  makeId,
  parseLocalDateTime,
  parsePlan,
  removeEvent,
  serializePlan,
  type Plan,
} from './plan';

const SAMPLE = `
title: Test dinner
anchor:
  id: serve
  description: Serve dinner
  time: 2026-12-25T15:00
events:
  - id: rest
    description: Turkey out to rest
    before: serve
    offset: 45m
  - id: turkey-in
    description: Turkey in
    before: rest
    offset: 3h30m
    color: brown
  - id: baste
    description: Baste
    after: turkey-in
    offset: 1h
`;

const at = (hhmm: string) => parseLocalDateTime(`2026-12-25T${hhmm}`);

describe('durations', () => {
  it('parses compact forms', () => {
    expect(parseDuration('45m')).toBe(2700);
    expect(parseDuration('1h30m')).toBe(5400);
    expect(parseDuration('2h')).toBe(7200);
    expect(parseDuration('90s')).toBe(90);
    expect(parseDuration('1h 5m')).toBe(3900);
    expect(parseDuration(20)).toBe(1200);
    expect(parseDuration('20')).toBe(1200);
  });
  it('rejects junk', () => {
    expect(parseDuration('soon')).toBeNaN();
    expect(parseDuration('')).toBeNaN();
    expect(parseDuration(-5)).toBeNaN();
    expect(parseDuration(undefined)).toBeNaN();
  });
  it('round-trips', () => {
    for (const s of ['45m', '1h30m', '2h', '1h0m5s'.replace('0m', '')]) {
      expect(formatDuration(parseDuration(s))).toBe(s);
    }
  });
  it('formats countdowns', () => {
    expect(formatCountdown(65_000)).toBe('01:05');
    expect(formatCountdown(3_725_000)).toBe('1:02:05');
    expect(formatCountdown(-65_000)).toBe('01:05');
  });
});

describe('parse + compute', () => {
  it('computes chained times including after', () => {
    const { plan, errors } = parsePlan(SAMPLE);
    expect(errors).toEqual([]);
    const t = computeTimes(plan!);
    expect(t.get('serve')).toBe(at('15:00'));
    expect(t.get('rest')).toBe(at('14:15'));
    expect(t.get('turkey-in')).toBe(at('10:45'));
    expect(t.get('baste')).toBe(at('11:45'));
    expect(plan!.events[1].color).toBe('brown');
  });

  it('reports unknown refs, bad offsets and cycles', () => {
    const { plan, errors } = parsePlan(`
anchor: { id: serve, description: Serve, time: 2026-12-25T15:00 }
events:
  - { id: a, description: A, before: b, offset: 5m }
  - { id: b, description: B, before: a, offset: 5m }
  - { id: c, description: C, before: nope, offset: 5m }
  - { id: d, description: D, before: serve, offset: soon }
`);
    const msgs = errors.map((e) => `${e.eventId}: ${e.message}`).join('\n');
    expect(msgs).toMatch(/a: .*loop/);
    expect(msgs).toMatch(/b: .*loop/);
    expect(msgs).toMatch(/c: .*unknown event "nope"/);
    expect(msgs).toMatch(/d: .*invalid offset "soon"/);
    expect(computeTimes(plan!).size).toBe(1); // only the anchor
  });

  it('reports YAML syntax errors', () => {
    const { plan, errors } = parsePlan('title: [unclosed');
    expect(plan).toBeNull();
    expect(errors[0].message).toMatch(/YAML/);
  });

  it('rejects invalid anchor time', () => {
    const { errors } = parsePlan('anchor: { id: s, description: S, time: 2026-02-31T10:00 }');
    expect(errors[0].message).toMatch(/not a valid date/);
  });
});

describe('editing helpers', () => {
  const plan = parsePlan(SAMPLE).plan as Plan;

  it('finds dependants transitively', () => {
    expect([...dependantsOf(plan, 'rest')].sort()).toEqual(['baste', 'rest', 'turkey-in']);
  });

  it('removes an event and keeps dependant times', () => {
    const before = computeTimes(plan);
    const after = computeTimes(removeEvent(plan, 'rest'));
    expect(after.has('rest')).toBe(false);
    expect(after.get('turkey-in')).toBe(before.get('turkey-in'));
    expect(after.get('baste')).toBe(before.get('baste'));
  });

  it('combines signed offsets when re-linking', () => {
    const p = removeEvent(plan, 'turkey-in'); // baste was 1h after turkey-in (3h30m before rest)
    const baste = p.events.find((e) => e.id === 'baste')!;
    expect(baste).toMatchObject({ ref: 'rest', relation: 'before', offsetSeconds: 2.5 * 3600 });
  });

  it('makes unique ids', () => {
    expect(makeId(plan, 'Turkey In!')).toBe('turkey-in-2');
    expect(makeId(plan, 'Turkey In', 'turkey-in')).toBe('turkey-in');
    expect(makeId(plan, '')).toBe('event');
  });

  it('serialises and re-parses to the same plan', () => {
    const text = serializePlan(plan);
    expect(text).toContain('after: turkey-in');
    expect(text).toContain('offset: 3h30m');
    expect(parsePlan(text).plan).toEqual(plan);
  });
});
