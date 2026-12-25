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

## Production / Cloud Run

`npm run build && npm start` serves `dist/` plus the plans API with a small
Node server ([server/prod.ts](server/prod.ts)) on `$PORT` (default 8080).
The [Dockerfile](Dockerfile) does the same in a slim image, e.g.:

```sh
gcloud run deploy cook-timer --source . --region <region>
```

Plans saved on Cloud Run live on the instance's ephemeral disk and are lost on restart.

Note: saving from the app rewrites the file, so YAML comments are not preserved.
