---
id: plan-doc
name: Write the plan
kind: author
command: plan
writes: plan.md
reads: [gather-context]
---
2. Create `<feature_directory>/plan.md` with these sections, in order. This is the full `normal`/`oversized` shape and the **size budget above governs**: at `simple` size it keeps only what the budget lists and skips the rest unless genuinely needed. Lead each section with prose. Reserve `inline code` for real identifiers (paths, types, packages), not ordinary nouns: a sentence that is mostly code spans is a rewrite. A claim about how code behaves today cites `path:line` or ends `(unverified)`.
   - **Review this first**: exactly three labelled lines. `Decide:` the one choice a person makes before build, settling the spec's `Check this assumption:` when it changes what a user sees; `Decide: none` when there is no real choice. `Riskiest file:` the path where a mistake costs most, and why. `Must not break:` the existing behaviour this change most likely breaks.
   - **Summary**: 2–4 plain-language sentences giving the primary requirement. If a stack choice genuinely isn't obvious from the codebase (a new language, a newly-added dependency, a non-default storage or test setup), name it in a sentence here. Otherwise don't restate the project's known stack. Then `One way: <the approach in a sentence>` and one `Not <alternative>: <why>` line per approach a reviewer might expect. Offer lettered options instead only for a real fork: a person would pick differently, and the options differ in what users see, cost or risk.
   - **Project Structure**: the concrete source layout this feature touches, as a short tree of real directories/files, plus a one-line **Structure Decision**. Use the actual paths; do not leave placeholder option-trees in the output. *(Skipped at `simple` size per the budget.)*
   - **Verify**: the spec's **Verification plan** as at most six `- [ ] **Do:** … **See:** …` lines a person can run by hand, each starting from a state they can reach.
