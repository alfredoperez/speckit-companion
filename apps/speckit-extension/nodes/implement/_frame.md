---
description: "Companion implement — execute tasks.md in dependency order, then converge when the check found something"
---

## User Input

```text
$ARGUMENTS
```

**Words after the spec folder in the input steer this step.** Follow them. Where they break a rule of the project's constitution without naming it, ask instead of dropping either one. A `workflow engine step` or `unattended: true` note, and a request the spec already covers, add nothing.

<!-- speckit-companion:part step-start -->

<!-- /speckit-companion:part step-start -->

<!-- speckit-companion:part command-spelling -->

<!-- /speckit-companion:part command-spelling -->

<!-- speckit-companion:part speckit-hooks -->

<!-- /speckit-companion:part speckit-hooks -->

<!-- speckit-companion:part concise -->

<!-- /speckit-companion:part concise -->

## Outline

Execute `tasks.md` phase by phase in dependency order. Each phase is laid out as ordered **waves** split by `⟶ Wait …` join lines: a dependency map where tasks within a wave are independent and a `⟶ Wait` marks where the next tasks depend on what came before. You build every phase yourself, wave by wave, stopping at each `⟶ Wait` line until the wave above is done. Each phase is closed the moment its last task is done; a clean requirements check then completes the spec, and otherwise implement ends at `implemented` and `converge` takes the last look.
