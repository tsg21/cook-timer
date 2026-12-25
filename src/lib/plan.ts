import { parse, stringify } from 'yaml';
import { formatDuration, parseDuration } from './duration';

export type Relation = 'before' | 'after';

export interface AnchorEvent {
  id: string;
  description: string;
  /** Naive local datetime, "YYYY-MM-DDTHH:mm". */
  time: string;
  color?: string;
}

export interface PlanEvent {
  id: string;
  description: string;
  relation: Relation;
  /** Id of the event this one is relative to. */
  ref: string;
  /** Offset in seconds (>= 0). NaN if the file held an invalid value. */
  offsetSeconds: number;
  /** Original offset value, kept so an invalid value survives a re-save. */
  rawOffset?: unknown;
  color?: string;
}

export interface Plan {
  title: string;
  anchor: AnchorEvent;
  events: PlanEvent[];
}

export interface PlanError {
  message: string;
  eventId?: string;
}

export interface ParseResult {
  /** Null only when the YAML could not be read at all. */
  plan: Plan | null;
  errors: PlanError[];
}

// ---------------------------------------------------------------------------
// Local time helpers
// ---------------------------------------------------------------------------

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** Parse "YYYY-MM-DDTHH:mm" as local time. Returns epoch ms or NaN. */
export function parseLocalDateTime(value: string): number {
  const m = LOCAL_RE.exec(value.trim());
  if (!m) return NaN;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => (x ? parseInt(x, 10) : 0));
  const date = new Date(y, mo - 1, d, h, mi, s);
  // Reject overflow like 2026-02-31.
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return NaN;
  return date.getTime();
}

/** Format epoch ms as "YYYY-MM-DDTHH:mm" in local time. */
export function toLocalDateTimeString(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

export function parsePlan(text: string): ParseResult {
  let doc: unknown;
  try {
    doc = parse(text);
  } catch (e) {
    return { plan: null, errors: [{ message: `YAML syntax error: ${(e as Error).message}` }] };
  }
  if (doc == null) doc = {};
  if (typeof doc !== 'object' || Array.isArray(doc)) {
    return { plan: null, errors: [{ message: 'The file must contain a YAML mapping (title, anchor, events).' }] };
  }
  const root = doc as Record<string, unknown>;
  const rawAnchor = (root.anchor ?? {}) as Record<string, unknown>;
  const anchor: AnchorEvent = {
    id: str(rawAnchor.id) || 'anchor',
    description: str(rawAnchor.description),
    time: str(rawAnchor.time),
  };
  if (rawAnchor.color) anchor.color = str(rawAnchor.color);

  const rawEvents = Array.isArray(root.events) ? root.events : [];
  const events: PlanEvent[] = rawEvents.map((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const hasBefore = r.before != null;
    const relation: Relation = hasBefore || r.after == null ? 'before' : 'after';
    const offsetSeconds = parseDuration(r.offset);
    const ev: PlanEvent = {
      id: str(r.id) || `event-${i + 1}`,
      description: str(r.description),
      relation,
      ref: str(hasBefore ? r.before : r.after),
      offsetSeconds,
    };
    if (Number.isNaN(offsetSeconds)) ev.rawOffset = r.offset;
    if (r.color) ev.color = str(r.color);
    return ev;
  });

  const plan: Plan = { title: str(root.title), anchor, events };
  const errors = validatePlan(plan);
  // Structural problems only visible in the raw data.
  rawEvents.forEach((raw, i) => {
    const r = (raw ?? {}) as Record<string, unknown>;
    if (r.before != null && r.after != null) {
      errors.push({ eventId: events[i].id, message: `"${events[i].description || events[i].id}" has both before: and after: (use one).` });
    }
  });
  if (root.anchor == null) errors.unshift({ message: 'The plan has no anchor event.' });
  return { plan, errors };
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export function validatePlan(plan: Plan): PlanError[] {
  const errors: PlanError[] = [];
  const label = (e: PlanEvent) => `"${e.description || e.id}"`;

  if (Number.isNaN(parseLocalDateTime(plan.anchor.time))) {
    errors.push({ eventId: plan.anchor.id, message: `The anchor time "${plan.anchor.time}" is not a valid date and time (use YYYY-MM-DDTHH:mm).` });
  }
  if (!plan.anchor.description.trim()) {
    errors.push({ eventId: plan.anchor.id, message: 'The anchor event needs a description.' });
  }

  const ids = new Set<string>([plan.anchor.id]);
  for (const e of plan.events) {
    if (ids.has(e.id)) errors.push({ eventId: e.id, message: `Duplicate id "${e.id}".` });
    ids.add(e.id);
  }

  for (const e of plan.events) {
    if (!e.description.trim()) errors.push({ eventId: e.id, message: `Event "${e.id}" needs a description.` });
    if (!e.ref) errors.push({ eventId: e.id, message: `${label(e)} needs a before: or after: reference.` });
    else if (!ids.has(e.ref)) errors.push({ eventId: e.id, message: `${label(e)} refers to unknown event "${e.ref}".` });
    else if (e.ref === e.id) errors.push({ eventId: e.id, message: `${label(e)} refers to itself.` });
    if (Number.isNaN(e.offsetSeconds)) {
      errors.push({ eventId: e.id, message: `${label(e)} has an invalid offset "${str(e.rawOffset)}" (use e.g. 45m, 1h30m).` });
    }
  }

  // Cycle detection: walk each chain toward the anchor.
  const byId = new Map(plan.events.map((e) => [e.id, e]));
  const reported = new Set<string>();
  for (const start of plan.events) {
    const seen = new Set<string>();
    let cur: PlanEvent | undefined = start;
    while (cur && cur.ref !== plan.anchor.id) {
      if (seen.has(cur.id)) {
        if (!reported.has(start.id)) {
          errors.push({ eventId: start.id, message: `${label(start)} is part of a loop of references and never reaches the anchor.` });
          reported.add(start.id);
        }
        break;
      }
      seen.add(cur.id);
      cur = byId.get(cur.ref);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Scheduling
// ---------------------------------------------------------------------------

/** Signed offset in ms from the referenced event (negative = before). */
const signedOffsetMs = (e: PlanEvent) => (e.relation === 'after' ? 1 : -1) * e.offsetSeconds * 1000;

/**
 * Compute absolute times (epoch ms) for every event that resolves cleanly to the
 * anchor. Events in broken chains are omitted from the map.
 */
export function computeTimes(plan: Plan): Map<string, number> {
  const times = new Map<string, number>();
  const anchorTime = parseLocalDateTime(plan.anchor.time);
  if (Number.isNaN(anchorTime)) return times;
  times.set(plan.anchor.id, anchorTime);

  const byId = new Map<string, PlanEvent>();
  const dupes = new Set<string>();
  for (const e of plan.events) {
    if (byId.has(e.id) || e.id === plan.anchor.id) dupes.add(e.id);
    byId.set(e.id, e);
  }
  const visiting = new Set<string>();

  const resolve = (id: string): number => {
    if (times.has(id)) return times.get(id)!;
    const e = byId.get(id);
    if (!e || dupes.has(id) || visiting.has(id) || Number.isNaN(e.offsetSeconds)) return NaN;
    visiting.add(id);
    const base = resolve(e.ref);
    visiting.delete(id);
    if (Number.isNaN(base)) return NaN;
    const t = base + signedOffsetMs(e);
    times.set(id, t);
    return t;
  };

  for (const e of plan.events) resolve(e.id);
  return times;
}

/** Ids of `id` and every event whose chain passes through it. */
export function dependantsOf(plan: Plan, id: string): Set<string> {
  const result = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of plan.events) {
      if (!result.has(e.id) && result.has(e.ref)) {
        result.add(e.id);
        changed = true;
      }
    }
  }
  return result;
}

/** Events that directly reference `id`. */
export function directDependants(plan: Plan, id: string): PlanEvent[] {
  return plan.events.filter((e) => e.ref === id);
}

/**
 * Remove an event. Its direct dependants are re-pointed at its own reference,
 * with offsets combined so their absolute times are unchanged.
 */
export function removeEvent(plan: Plan, id: string): Plan {
  const target = plan.events.find((e) => e.id === id);
  if (!target) return plan;
  const events = plan.events
    .filter((e) => e.id !== id)
    .map((e) => {
      if (e.ref !== id) return e;
      const combinedMs = signedOffsetMs(e) + signedOffsetMs(target);
      return {
        ...e,
        ref: target.ref,
        relation: (combinedMs > 0 ? 'after' : 'before') as Relation,
        offsetSeconds: Math.abs(combinedMs) / 1000,
      };
    });
  return { ...plan, events };
}

/** Generate a unique slug id from a description. */
export function makeId(plan: Plan, description: string, excludeId?: string): string {
  const base =
    description
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'event';
  const taken = new Set([plan.anchor.id, ...plan.events.map((e) => e.id)]);
  if (excludeId) taken.delete(excludeId);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

// ---------------------------------------------------------------------------
// Serialising
// ---------------------------------------------------------------------------

export function serializePlan(plan: Plan): string {
  const anchor: Record<string, unknown> = {
    id: plan.anchor.id,
    description: plan.anchor.description,
    time: plan.anchor.time,
  };
  if (plan.anchor.color) anchor.color = plan.anchor.color;

  const events = plan.events.map((e) => {
    const out: Record<string, unknown> = { id: e.id, description: e.description };
    out[e.relation] = e.ref;
    out.offset = Number.isNaN(e.offsetSeconds) ? e.rawOffset ?? '' : formatDuration(e.offsetSeconds);
    if (e.color) out.color = e.color;
    return out;
  });

  const body = stringify({ title: plan.title, anchor, events }, { lineWidth: 0 });
  // Blank line between events for readability when hand-editing.
  return body
    .replace(/\n(  - id:)/g, '\n\n$1')
    .replace(/\nevents:\n\n/, '\nevents:\n')
    .replace(/\n(anchor:|events:)/g, '\n\n$1');
}

export function newPlan(title: string): Plan {
  const d = new Date();
  d.setHours(18, 0, 0, 0);
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
  return {
    title,
    anchor: { id: 'serve', description: 'Serve dinner', time: toLocalDateTimeString(d.getTime()) },
    events: [],
  };
}
