# Research: Honest Close-out

## Where the two facts live

**Decision**: two top-level fields on the run record, `requirements_check` (`ran`, `worker_left`) and `least_sure`, written by the `--batch` call that records checks.
**Rationale**: the batch already runs at that moment, so it costs no extra call. A field of its own keeps it apart from `risk`, which `--risk` rewrites.
**Alternatives considered**: a `verified` entry (it would read as a check nobody ran); a field inside `risk` (the issue rules it out); a new flag (one more call for the same moment).

## How the check gets the earlier decisions

**Decision**: the command tells the main agent to read `decisions` from the linked folder's `.spec-context.json` and hand them to the worker with the requirements and the diff.
**Rationale**: the link is a folder and the decisions are a JSON list, so an agent reads them in one call. A conflict is a fourth verdict, so it closes under the rule the other verdicts already follow.
**Alternatives considered**: a script that prints them. It would need two packing lists and a second copy of the link resolver for something one file read does.

## What closes a conflict

**Decision**: the code changes, or this spec records its own decision that names the earlier one and why it changed.
**Rationale**: the earlier record stays as it was written, and the next spec reads both.
**Alternatives considered**: marking the earlier decision as replaced. It edits a finished record and brings back the upkeep #1008 retired.

## Where the viewer reads them

**Decision**: the host resolves the link with the index it already has, reads that record and passes its decisions on the view state.
**Rationale**: the package view never touches a file. The same index already decides whether the link opens.
**Alternatives considered**: caching them in the lineage index. One small file read per refresh does not need it.

## Where the rubric lives

**Decision**: `commands/reference/review-rubric.md`, read by the reviewer; the command names the path.
**Rationale**: reference files ship with the commands already, and the main session does not pay for text only the reviewer needs.
**Alternatives considered**: the rubric inside `record-verified`. It adds about 150 words to every run, even at low risk.
