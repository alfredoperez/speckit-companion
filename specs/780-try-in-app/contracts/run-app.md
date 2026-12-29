# Contract: the project's app

## `.specify/companion.yml`

```yaml
app:
  start: "npm run dev"
  url: "http://localhost:5173"
```

`start` is one command that stays in the foreground while the app runs. `url` is on this machine. Without both, a step that needs the app is skipped.

## `run-app.py`

| Call | Prints | Exit |
| --- | --- | --- |
| `start --run "<command>" --url <url>` | `Started: <url>` and the `stop` call to make | 0 |
| the same, when the address already answers | `Already running: <url>` and that this step must not stop it | 0 |
| the same, when it does not come up | `Did not start: <reason>` and the end of the app's output | 1 |
| `stop <folder start printed>` | `Stopped.` | 0 |
