---
id: quality-checklist-blocking
name: Quality checklist, blocking
summary: Holds the spec until every item on the quality checklist passes, and asks you about what it can't settle.
kind: gate
command: specify
writes: checklists/requirements.md
reads: [draft-spec]
---
4. **Spec quality checklist, run as a gate.** Write `<feature_directory>/checklists/requirements.md` using the template below, then validate and **loop**: grade each item pass/fail, fix the fails in `spec.md`, and re-run the validation. Up to **three** iterations.

   After the third, or sooner if what remains needs a decision only the user can make, **stop and ask.** Present the unresolved items as a numbered table with the options for each, and wait for an answer before continuing:

   | # | What is unresolved | Options |
   |---|---|---|
   | 1 | [the ambiguity, in the user's terms] | A. [option] · B. [option] · C. something else |

   **Your choice**: _[wait for the user's response]_

   Record each answer the moment it arrives, as a decision the person made, keyed by its row so a later change of mind reopens it instead of adding a second:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --decision '{"decision": "<the option they chose, in their terms>", "id": "spec-question-<row number>", "by": "you"}'
   ```

   Do not proceed to the next step on an unanswered table. The default self-check asks only the open questions; this one holds the step until every checklist item passes. Pick it when a wrong spec is more expensive than a slow one.

   **The input says `workflow engine step`**: never ask and never assume. Leave a `[NEEDS CLARIFICATION: <question>]` marker in the spec for each unresolved item, stop before the branch step so no plan or tasks rest on a guess, and list the questions in the summary. Say how to go on: run this command naming the spec folder with the answers, then resume the run.

   **Unattended** (the dispatched prompt or `.spec-context.json` says `unattended: true`): never ask. Replace each unresolved item with the most reasonable answer, write it under Assumptions, and record one concern per question:
   ```bash
   python3 .specify/extensions/companion/scripts/write-context.py --feature-dir <feature_directory> --concern '{"note": "Question <n>: assumed <answer> for: <question>", "step": "specify"}'
   ```

   ```markdown
   # Specification Quality Checklist: [FEATURE NAME]

   **Purpose**: Validate specification completeness before planning
   **Created**: [DATE]
   **Feature**: [Link to the feature spec]

   ## Content Quality

   - [ ] No implementation details (languages, frameworks, APIs)
   - [ ] Focused on user value and business needs
   - [ ] Written for non-technical stakeholders
   - [ ] All mandatory sections completed (User Scenarios, Requirements, Success Criteria)

   ## Requirement Completeness

   - [ ] No [NEEDS CLARIFICATION] markers remain
   - [ ] Each Functional Requirement is a single, testable MUST/SHOULD statement
   - [ ] Success criteria are measurable
   - [ ] Success criteria are technology-agnostic (no implementation details)
   - [ ] All acceptance scenarios are defined
   - [ ] Edge cases are identified
   - [ ] Scope is clearly bounded
   - [ ] Dependencies and assumptions identified

   ## Feature Readiness

   - [ ] All functional requirements have clear acceptance criteria
   - [ ] User scenarios cover primary flows
   - [ ] Feature meets measurable outcomes defined in Success Criteria
   - [ ] No implementation details leak into the specification

   ## Notes

   - Every item passes, or the step stops here.
   ```
