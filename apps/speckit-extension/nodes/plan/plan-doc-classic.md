---
id: plan-doc-classic
name: Write the plan from Spec Kit's template
summary: Writes the plan with exactly the sections of Spec Kit's own template.
kind: author
command: plan
writes: plan.md
reads: [gather-context]
---
2. Create `<feature_directory>/plan.md` from `.specify/companion/built/plan-template.md`, the Spec Kit template this project uses. Read it first. **The finished plan has the template's headings, worded and ordered as they are there, and no other heading**, whatever the size of the change. No scale note, no Key Decisions note and no extra block: a decision's reasoning goes in `research.md`. Keep a heading even when there is little to say under it. Fill every placeholder, and drop the HTML comments, the examples and the note about how the template is filled in.
   - **Summary**: the primary requirement plus the technical approach, in 2–4 plain sentences.
   - **Technical Context**: every field the template lists, read from the project. One you cannot settle yet is `NEEDS CLARIFICATION` until research settles it.
   - **Constitution Check** and **Complexity Tracking**: write the headings now; the next step fills them.
   - **Project Structure**: both parts. **Documentation (this feature)** is the tree of the files this feature's folder gets. **Source Code (repository root)** is the tree of the real directories and files this feature touches, each file ending in `# new: <what>` or `# changed: <what>`, then the **Structure Decision** line. No placeholder tree and no option label stays.
