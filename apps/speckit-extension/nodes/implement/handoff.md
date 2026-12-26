---
id: handoff
name: Hand off to the next step
summary: Closes the step and points to converge.
kind: control
command: implement
reads: []
last: true
---
<!-- speckit-companion:part timing -->

<!-- /speckit-companion:part timing -->

**When tasks are still open because this run built one part, dispatch nothing**: say which parts are left, and stop.

**When the close printed that the spec is completed, the run is done**: dispatch no converge, and follow "Offers held until the build is finished" in `.specify/extensions/companion/commands/reference/speckit-hooks.md` when `.specify/extensions.yml` has hooks under `after_implement`. When it printed that the spec waits for a person's check, dispatch no converge either: the person marks the spec complete after the steps in `verify.md`. **Otherwise the next step is `converge`.** Read `.specify/extensions/companion/commands/reference/converge-findings.md`, then dispatch `speckit.converge <feature_dir>`.

<!-- speckit-companion:part self-advance -->

<!-- /speckit-companion:part self-advance -->
