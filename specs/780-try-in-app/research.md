# Research

## Who starts and stops the app

- **Decision**: a script with `start` and `stop`. `start` launches a small guard process that owns the app, and returns when the address answers. The guard ends the app when `stop` asks, or after 30 minutes.
- **Rationale**: a time limit and a clean stop must hold when the assistant forgets or its session dies. The stop request is a file the guard watches, so nothing is ever ended by a process number that may now belong to something else.
- **Alternatives considered**: prose that runs the command in the background, which leaves servers behind; a recorded process id, which can be reused.

## How the start command keeps the trust of a command hook

- **Decision**: the assistant passes the command on the command line, `run-app.py start --run "<command>"`, and the script never reads it from the file itself.
- **Rationale**: a `command` hook is shown to the person before it runs, and so is `--verify-run`. A script that read the file would hide the real command behind a script name the person may have allowed for good.
- **Alternatives considered**: the script reads `app.start`, which is shorter to call and hides what runs.

## Which address is allowed

- **Decision**: only an address that resolves to this machine.
- **Rationale**: workers click and submit. A live site named by mistake would already answer and be used as the running server.
- **Alternatives considered**: any address, with a warning nobody reads in an unattended run.

## How the spec is held open

- **Decision**: a requirement that was not checked, or still fails, becomes an open step in `verify.md`.
- **Rationale**: an open step already holds the spec at `implemented`, shows in the viewer with Pass, Fail and Skip, and is read by the doctor, converge and the workflow engine.
- **Alternatives considered**: a new field in the run record, which every reader would have to learn.

## Which browser

- **Decision**: the assistant's own browser tool, else Playwright when the project has it, driven by an inline script from the project's root. Nothing is installed.
- **Rationale**: the November recipe was looked for in the vault and in the sandboxes repo and is not there. An inline script finds the project's own Playwright without a file in the project.
- **Alternatives considered**: shipping a browser script or a dependency.
