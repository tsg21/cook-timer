# Cook Timer — Specification (v0.2)

## 1. Purpose

A web app for coordinating a complicated meal, such as Christmas dinner, where
many tasks must happen at set times relative to each other and to one fixed
target time (for example, "dinner is served at 15:00").

You set up a **plan** ahead of time: a list of events, each defined as an
offset from another event. During cooking the app shows what is coming up next,
with large countdowns. Events that have passed keep counting until you dismiss
them.

## 2. Tech stack

- **React** + **Vite** (TypeScript).
- **MUI (Material UI)** for components, using a custom theme with large type and
  large touch targets (see §7).
- **YAML** plan storage via the `yaml` npm package.
- **Vitest** + React Testing Library for tests. The scheduling logic is a pure
  module, tested on its own.
- Runs locally (`npm run dev`) on a laptop or tablet in the kitchen. There is no
  cloud backend and no accounts.

## 3. Concepts

| Term | Meaning |
|---|---|
| **Plan** | A named set of events stored in one YAML file. |
| **Anchor event** | The one special event with an absolute target time, in the local timezone (e.g. "Serve dinner — 25 Dec 15:00"). Every plan has exactly one. |
| **Event** | A task with a short description, defined as an offset **before** or **after** another event. It can optionally have a colour (e.g. to group by dish). |
| **Reference** | The event that another event is defined relative to. It can be the anchor or any other event, so chains are allowed: `Peel potatoes` → 30m before `Parboil potatoes` → 20m before `Potatoes in oven` → 1h before `Serve`. |
| **Computed time** | The absolute time of an event, found by following its chain of references back to the anchor. |

### Rules

- Exactly one anchor per plan.
- Every non-anchor event references exactly one other event.
- Every chain must end at the anchor. References may not form cycles, and every
  referenced event must exist.
- Offsets are durations of zero or more, written like `45m`, `1h30m` or `2h`.
- Descriptions are short (max ~60 characters) so they stay readable at large
  sizes.

## 4. Storage: YAML file

### 4.1 Format

```yaml
# plans/xmas-2026.yaml
title: Christmas dinner 2026

anchor:
  id: serve
  description: Serve dinner
  time: 2026-12-25T15:00        # local time, no timezone offset

events:
  - id: turkey-rest
    description: Turkey out of oven, cover & rest
    before: serve
    offset: 45m

  - id: turkey-in
    description: Turkey into oven (180°C)
    before: turkey-rest
    offset: 3h30m

  - id: oven-preheat
    description: Preheat oven to 180°C
    before: turkey-in
    offset: 20m

  - id: potatoes-in
    description: Roast potatoes into oven
    before: serve
    offset: 1h

  - id: parboil
    description: Parboil potatoes
    before: potatoes-in
    offset: 20m
    color: "#f9a825"            # optional: CSS colour or a named palette colour

  - id: baste
    description: Baste turkey
    after: turkey-in            # 'after' is also allowed
    offset: 1h
    color: brown
```

- Each event has exactly one of `before:` or `after:`.
- `color` is optional. It can be any CSS colour (`"#c62828"`), or one of the
  named palette colours: red, pink, purple, blue, teal, green, lime, yellow,
  orange, brown, grey. In both views it shows as a coloured stripe or chip on
  the event.

- `id` is a stable slug, generated from the description when the event is
  created. You can edit it but normally never need to.
- The file is the source of truth for the plan. It stays readable and editable
  by hand, so the app must tolerate hand edits and report parse or validation
  errors clearly.
- Runtime state (which events have been dismissed) is **not** stored in the plan
  file. See §6.4.

### 4.2 How the browser reads and writes the file

A browser cannot write to an arbitrary local file by itself. Proposed approach:

- A small **Vite dev-server plugin** (middleware) exposes:
  - `GET /api/plans`: list the YAML files in `./plans/`
  - `GET /api/plans/:name`: read one plan
  - `PUT /api/plans/:name`: write one plan (validated before saving)
- The app always runs through `npm run dev` (or a matching `npm start` that runs
  the same middleware), so no separate server process is needed.
- Fallback / extra: **Import / Export YAML** buttons (file picker and download),
  so the app still works as a static build.

Decision: the Vite plugin approach is used. The app is run with `npm run dev`.

## 5. View 1: Plan editor ("Plan")

For building and editing the plan.

### 5.1 Layout

- **Header**: plan title (editable), plan picker if there are several plans, and
  a big **Start cooking** button that switches to the runtime view.
- **Anchor card**, pinned at the top and visually distinct: description, and a
  date + time picker (local time).
- **Event list** below it, sorted by computed time (earliest first). Each row
  shows:
  - Description
  - "**45 min before** Serve dinner". The reference is shown by its
    description, not its id.
  - Computed clock time, e.g. **14:15**, plus its distance from the anchor
    ("T−45m")
  - Edit and delete actions
- **Add event** button: a large floating action button.

### 5.2 Add / edit event dialog

- Description (text, required)
- Offset: hours and minutes fields, or presets (5m, 10m, 15m, 30m, 1h…)
- Before / after toggle
- Colour (optional; palette swatches)
- Reference: a dropdown of all other events plus the anchor. Events that would
  create a cycle are left out.
- A live preview of the computed time ("→ 13:40")

### 5.3 Behaviour

- **Deleting** an event that others reference: warn the user and offer to (a)
  re-point those dependants to the deleted event's own reference, keeping their
  absolute times by adding the offsets together, or (b) cancel.
- **Changing the anchor time** moves every event with it. This is the main
  point of the design.
- **Saving**: autosave to the YAML file on every change, debounced, with a
  visible "Saved" or "Error" indicator.
- **Validation errors** (from hand-edited files) are shown in a banner. Events
  with errors are highlighted and cannot be used in the runtime view until they
  are fixed.
- **Optional, nice to have:** a timeline / Gantt-style strip showing when
  events cluster, for spotting moments where too much happens at once.

## 6. View 2: Runtime ("Cook mode")

Named **Cook mode**.

For use while cooking: glanceable from across the kitchen, with hands that may
be messy.

### 6.1 Layout

- **Top bar**: current clock time (large), time until the anchor ("Dinner in
  2h 14m"), and a small button back to the plan editor.
- **Event list**, ordered by computed time, made of large cards. Each card
  shows:
  - Description (large)
  - Countdown `MM:SS`, or `H:MM:SS` when more than an hour away (very large,
    monospaced/tabular digits so they don't jitter)
  - Scheduled clock time (smaller)
  - **Done** button (large) to dismiss
- The list shows the **due/overdue** events first, then the next *N* upcoming
  events (default about 5, or as many as fit). Events further out are summarised
  as "+12 more later". You can expand that to see them.

### 6.2 Event states

| State | When | Appearance |
|---|---|---|
| **Upcoming** | more than 5 min away | Neutral card, countdown |
| **Soon** | 5 min away or less (configurable) | Highlighted (amber), countdown |
| **Due / overdue** | computed time has passed, not dismissed | Strong colour (red), counting **up** as `+MM:SS`, pinned to the top, alert (see §6.3) |
| **Dismissed** | Done pressed | Removed from the main list; shown in a collapsible "Done" section at the bottom, with **Undo** |

- An event that becomes due keeps counting up until it is dismissed. It never
  disappears automatically.
- If several events are overdue, the most overdue is at the top.

### 6.3 Alerts

Alerts must be **gentle**: soft sine-wave chimes at moderate volume, no harsh
beeps.

- When an event becomes due: play a soft chime, repeated about every 30 s
  until the event is dismissed, and slowly pulse the card.
- Pre-alert at the "Soon" threshold: a single, quieter chime.
- Browsers only allow sound after the user has interacted with the page, so
  entering Cook mode (a button press) unlocks audio.
- Ask for a **Screen Wake Lock** while in cook mode, so the tablet or phone
  doesn't sleep.
- A mute toggle in the top bar.

### 6.4 Runtime state

- The set of dismissed event ids, and when each was dismissed, is stored in
  `localStorage` per plan, so a page reload doesn't lose progress.
- A **Reset run** action clears all dismissals.
- Countdowns are computed from the wall clock (`Date.now()`) on every tick, not
  by decrementing a counter, so they stay correct after the tab sleeps or the
  page reloads.

## 7. Design system

- **Material Design 3** look, via MUI with a custom theme.
- **Large and clear**:
  - Countdown digits are about 64–96 px on a tablet. Descriptions are about
    28–36 px.
  - Touch targets are at least 64 px, and the Done button is bigger still.
  - High contrast. Colour is never the only signal: state is also shown with
    text or an icon.
- **Dark theme by default in Cook mode** (easier to read and less glare in a
  kitchen). A light theme is available for the plan editor. A toggle switches
  between them.
- Responsive: targets a tablet in landscape first, and must still work on a
  phone in portrait and on a laptop.
- Minimal chrome: no dense tables or small icons in Cook mode.

## 8. Scheduling logic (pure module)

- `parsePlan(yamlText) → Plan | errors`
- `validatePlan(plan) → errors[]`: unknown references, cycles, duplicate ids,
  bad durations, missing or multiple anchors
- `computeTimes(plan) → Map<id, Date>`: topological resolution from the anchor
- `serializePlan(plan) → yamlText`: keeps field order stable to make diffs
  clean. In v1, YAML comments are **not** preserved when the app saves.
  Preserving them, using the `yaml` library's document API, is a v2 candidate.
- All times are handled in the browser's local timezone. The anchor time is
  stored as a naive local datetime.

## 9. Out of scope for v1

- Multi-device sync (e.g. phone and tablet showing the same run)
- Accounts and cloud storage
- Recipes, ingredients, oven-capacity checks
- **Running late / shifting** an event and the events that depend on it during
  a run (planned for v2). For now, edit the plan instead.
- Durations or resources (e.g. "oven busy from X to Y"). Model these as two
  events for now (start / end).

## 10. Decisions (from review of v0.1)

1. Storage: a Vite dev-server plugin reading and writing `./plans/*.yaml`.
2. The runtime view is called **Cook mode**.
3. Both `before` and `after` offsets are supported.
4. Running late / shifting during a run is left for v2.
5. Target devices: tablet, phone and laptop, so the layout is fully responsive.
6. Alerts: a chime when an event is due (repeating gently), plus a soft
   pre-alert 5 min before. Both are kept gentle.
7. An optional per-event `color` is stored in the YAML.
8. Multiple plan files are supported, with a simple picker.
9. Cook mode shows overdue events, then the next 5, then "+N more".
10. Pressing Done early is allowed. It has no effect on dependent events.
