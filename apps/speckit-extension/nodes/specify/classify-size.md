---
id: classify-size
name: Classify the change size
summary: Sizes the change as simple, normal or oversized, which decides the steps that follow.
kind: control
command: specify
reads: [resolve-dir]
---
**Classify the change before drafting, to right-size the ceremony.** Decide now, from the request and **one bounded look at the code** (at most three reads or searches, enough to know what and where to change), whether this change can go straight to implement or needs the full specify → plan → tasks → implement pipeline. Deciding first means a small change never pays for documents it does not need. This is a best-effort heuristic and **MUST err toward `normal`** only where it matters: when a high-risk item might apply, or the outcome or where to change it is still unclear after the bounded look. Being cautious about an understood, contained change is not a reason to call it normal.

<!-- speckit-companion:part sizing -->

<!-- /speckit-companion:part sizing -->

   Record your estimates as you go: `projectedFiles` and `projectedTasks`, and a `scopeSignal` from the wording (`"larger"` for rewrite | overhaul | new system | migration | redesign | …; `"smaller"` for one-line | rename | typo | tweak | copy change | …; else `"none"`). They are context for a later reader, not the rule. Then:

   ```
   verdict = "simple"    if  the change is **small** by all three tests above
                         and scopeSignal != "larger"
             "oversized" if  the oversized bar above holds
             else "normal"
   ```

   **A size the request states wins over this rule.** "Treat this as simple" is `simple`, "run the full pipeline on this" is `normal`. Only words about how to run count: "a simple login form" states no size. One exception: when the change touches an item in **Contained risk**, a stated simple still runs the full pipeline, sized by the rule above.

   Then print the verdict on every run, with the one reason that decided it, and run the branch it names:

   ```
   [companion] Size: <simple|normal|oversized> (<reason>).
   ```

   The reason names the test that decided, then why in a few plain words about this change:

   - `you asked for it`, when the request states the size
   - `understood, contained risk, resumable from the diff`, when all three hold
   - `not understood: <what is still open>`
   - `risk not contained: touches <the high-risk item>, so the full pipeline runs` (add `although you asked for simple` when they did)
   - `not resumable from the diff: <what the diff would not show>`
   - `too big: about <n> files and <n> tasks`, or `the request asks for a <rewrite, migration, …>` when only its wording decided

   When several tests fail, name the first one in that order.
