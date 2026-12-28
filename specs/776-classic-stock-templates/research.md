# Research: Classic matches Spec Kit's own templates

## Follow the project's template, or carry the headings in the nodes

- **Decision**: The nodes tell the assistant to follow the project's own template, which the build copies to `.specify/companion/built/`.
- **Rationale**: Stock Spec Kit does the same, so a team's own template and a newer Spec Kit both keep working.
- **Alternatives considered**: A list of headings in each node. It is a second copy that goes stale with the next Spec Kit release.

## Sections pointed at fragments, or whole templates

- **Decision**: Classic names each template with `file:` and replaces no section.
- **Rationale**: The stock text is already in the template. The two Classic fragments stay on disk because saved workflows name them.
- **Alternatives considered**: More fragments, one per missing section. They repeat text the template has.

## The size budget and the plan blocks

- **Decision**: Classic drops both budget nodes and the plan-blocks node.
- **Rationale**: The budget adds a scale note to an oversized plan and trims a simple one, and the blocks add content stock does not have. No node declares that it reads them.
- **Alternatives considered**: Variants that say "do nothing".

## A question about a project rule

- **Decision**: It still opens the waiting plan as **Decisions needed**, and the section goes when the answer arrives.
- **Rationale**: The viewer draws the answer buttons only under that heading. The answer is kept in the run record and in the rule's row.
- **Alternatives considered**: Asking inside Constitution Check, which loses the buttons.

## Test tasks

- **Decision**: Classic writes test tasks only when the request, the spec or a project rule asks for them.
- **Rationale**: The stock template says so in its own header.
- **Alternatives considered**: One test task per requirement, as the other workflows do.

## Spec Kit version

- **Decision**: Pin the templates from the `v1.5.1` tag. This repository's copies have the same headings; only the spelling of command names differs.

## What a small change writes

- **Decision**: All three documents, always. Classic drops the size check, its record and the branch on it. The owner decided this on 2026-12-28.
- **Rationale**: Without a recorded size, every later step already treats the change as a full one, so nothing else needs a Classic rule.
- **Alternatives considered**: Keeping today's shortcut, or keeping the size check as a label that changes nothing.
