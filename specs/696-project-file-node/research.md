# Research

**Decision**: The node sits right after `resolve-dir`, in the gather phase, and carries the after-drafting non-goals check as an instruction.
**Rationale**: A node has one position; the file must be read before drafting, so it has to come early.
**Alternatives considered**: After `draft-spec`, which would read the file too late.

**Decision**: A separate `.specify/memory/project.md`, not a constitution section.
**Rationale**: The constitution is Spec Kit's file; changing its format is off limits.
**Alternatives considered**: A constitution section.

**Decision**: The 60-line limit is checked by the node, not the doctor.
**Rationale**: The doctor checks one spec at a time; the node already reads the file.
**Alternatives considered**: A doctor check.

**Decision**: Update the site reference and the VS Code test that counts commands.
**Rationale**: The amend command set the precedent; the count test fails otherwise.
**Alternatives considered**: Leave the site out, which would leave a typed command undocumented.
