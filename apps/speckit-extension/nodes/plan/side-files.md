---
id: side-files
name: Write the design side files
summary: Writes the research, data model and contracts when the change is big enough to need them.
kind: author
command: plan
# The size budget can fold these into plan.md, so a run without them is not a
# failed run. `may-write` is the honest shape: the panel counts them, and the
# verifier does not call a `simple` run incomplete for skipping them.
may-write: [research.md, data-model.md, contracts/]
reads: [plan-doc]
---
4. **Phase 0, research first.** Write `<feature_directory>/research.md` before the Phase 1 docs, which build on its decisions. *(The size budget above governs: at `simple` size, fold the rationale into a short Key Decisions note in `plan.md` instead of a separate `research.md`.)* For each genuine unknown the plan leaves open (a stack or dependency choice the codebase doesn't already settle, an integration, or a significant design choice) record a short entry as **Decision** (what you chose) / **Rationale** (why) / **Alternatives considered** (what else, and why not). Resolve every `NEEDS CLARIFICATION` here.

5. **Phase 1, design and contracts.** With research settled, generate the design artifacts the size budget keeps. They share no evolving state, so once `research.md` is on disk run `python3 .specify/extensions/companion/scripts/dispatch-briefs.py --feature-dir <feature_directory> --docs` and do exactly what it prints: writer briefs are dispatched in a single message, unedited, however short the documents look; `Working inline` means you write the ones it names yourself. It briefs a document only when the spec calls for it, so a document it says to skip is not written at all.
   - `<feature_directory>/data-model.md` *(when the spec names a new entity)*: the entities this feature introduces or reshapes, with fields, relationships, validation rules drawn from the requirements, and any state transitions.
   - `<feature_directory>/contracts/` *(when the spec names a new or changed interface)*: what others build against (an API, a CLI, events, a library's exports, a file format, a plugin's hooks, or a UI contract listing routes and the identifiers a consumer/test codes against). **Copy every identifier from the spec's "Exact values to keep" section ("Verbatim Constraints" in an older spec) exactly. Never rename, recase, pluralize, or invent an identifier the spec already pinned: those exact strings *are* the contract.**
   After the documents return, re-check the Constitution Check against the final design.

   **`design` closes after `contracts/`, not after the last document you happened to write.** Record the `design` substep finish only once every Phase 1 artifact this size budget keeps is on disk.

6. **Capture the plan's reasoning** so the *why* survives the session (best-effort; JSON when you can produce it, bare text when not; skip silently if `python3` is unavailable):
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --step plan --batch '{
     "decisions": [{"decision": "<what you chose>", "why": "<why>", "rejected": "<the alternative not taken>"}],
     "step_summary": {"summary": "<one-line rollup>", "key_finding": "<the most load-bearing thing you learned>"},
     "set": {"approach": "<2-3 sentence how-summary>"}
   }'
   ```
   Record one `decisions` entry per genuine choice from Phase 0; skip trivia. These are additive and de-duped, so re-running them never duplicates. **One call, not one per item.** `--batch` takes the whole volley as a single JSON object and applies each writer additively, so the shared context file is read and rewritten once instead of once per entry. Emit one `--batch`.

**Output**: `<feature_directory>/plan.md` plus `research.md`, `data-model.md`, and `contracts/` when applicable.
