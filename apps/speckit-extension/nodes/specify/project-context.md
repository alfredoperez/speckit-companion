---
id: project-context
name: Read the project file
summary: Reads the project's mission, non-goals and stack before drafting, and flags a spec that contradicts a non-goal.
kind: author
command: specify
reads: [resolve-dir]
---
**Read `.specify/memory/project.md` before you draft.** It holds the project's mission, who it is for, its non-goals, its stack and its current focus. Use it as context for the spec: it says what the product is for, so you do not rediscover it.

If the file is missing or empty, print this line and go on:

```
[companion] No project file at .specify/memory/project.md; drafting without it.
```

If it is longer than 60 lines, print this line, then read it anyway. It rides on every spec, so it has to stay small:

```
[companion] Project file is over 60 lines; keep it short.
```

**Carry one check to the self-check, after the spec is drafted: the project's non-goals.** Do it in the same pass as the spec's self-check, not now. For each requirement that does something a non-goal rules out, keep the requirement, because the request wins for this spec, and record one concern naming both:
```bash
python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Against project non-goal: <FR id> conflicts with <the non-goal>", "step": "specify"}'
```
