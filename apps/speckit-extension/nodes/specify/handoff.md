---
id: handoff
name: Hand off to the next step
summary: Closes the step and points to the next one.
kind: control
command: specify
reads: []
last: true
---
<!-- speckit-companion:part timing -->

<!-- /speckit-companion:part timing -->

**The next step is `plan`**: dispatch `speckit.companion.plan <feature_dir>`. Unless this spec was classified `simple`, in which case plan and tasks are already folded and the next step is `implement`: `speckit.companion.implement <feature_dir>`.

<!-- speckit-companion:part self-advance -->

<!-- /speckit-companion:part self-advance -->
