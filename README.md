# Cook Timer

Plan a complicated meal as a set of events relative to one target time, then
follow large countdowns while cooking. See [spec.md](spec.md).

```sh
npm install
npm run dev      # http://localhost:5173 (also exposed on your LAN for a tablet/phone)
npm test
```

Plans are YAML files in [`plans/`](plans/). They're edited through the app (autosaved)
or by hand; the app picks up external edits when the window regains focus,
and every 10 s in Cook mode.

```yaml
title: Christmas dinner 2026
anchor:
  id: serve
  description: Serve dinner
  time: 2026-12-25T17:30    # local time
events:
  - id: turkey-in
    description: Turkey into oven
    before: serve           # or `after:`; may reference any event
    offset: 4h              # e.g. 45m, 1h30m, 90s
    color: brown            # optional: palette name or CSS colour
```

Note: saving from the app rewrites the file, so YAML comments are not preserved.
