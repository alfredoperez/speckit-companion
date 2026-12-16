# Research: Follow Extends and Replaces between specs

## Which command opens a spec

- **Decision**: a new `openSpecFolder` action; the host calls `speckit.openSpec` with the absolute spec folder.
- **Rationale**: `speckit.openSpec` is what a sidebar row click runs, so a link opens a spec exactly like the sidebar does.
- **Alternatives considered**: reusing `openIdea` (it checks for an idea page and refuses a spec folder); `speckit.viewSpecDocument` (opens one document, not the spec).

## How a recorded folder resolves

- **Decision**: a link resolves only when it names one of the open folder's specs, matched by real path after `path.resolve(root, value)`, or by its bare folder name when exactly one spec has that name. Values with `:` never resolve.
- **Rationale**: matching against the resolver's spec list answers "outside the project" and "not a spec folder" in one check, and `realpath` stops a symlink escaping. Specify writes `specs/041-x`, and the bare-name fallback covers hand-written records.
- **Alternatives considered**: `ideaPageFile`-style existence check alone (accepts any folder in the project, not just specs).

## How the reverse links are found

- **Decision**: build one index from every spec record in the open folder: for each spec, the specs whose `extends` or `supersedes` resolves to it. Self-links are dropped. Worktree specs are left out.
- **Rationale**: the spec forbids storing reverse links, so they must be derived; one pass gives both directions.
- **Alternatives considered**: scanning per Overview render with no cache (reads every record on each step write of a running spec).

## Keeping the scan cheap

- **Decision**: cache the index per project folder in the lineage module; the spec-context watcher drops it on any record change. The sidebar builds its map from the records it already reads for grouping.
- **Rationale**: `readViewerState` runs on every record write during a run; a cache dropped by the existing watcher keeps it to one scan per change burst.
- **Alternatives considered**: a time-based cache (stale or wasteful by guesswork); an mtime check per spec (still stats every folder each time).

## Staleness of an open panel

- **Decision**: an open Overview picks up a new reverse link on its next refresh, not the instant another spec's record changes.
- **Rationale**: refreshing every open panel on any record write costs more than the rare case is worth.
- **Alternatives considered**: refreshing the panel a changed record points at (more watcher logic for a rare case).

## Specs from other worktrees

- **Decision**: a worktree spec gets no lineage links.
- **Rationale**: its folders resolve against its own checkout, not the open folder, and it opens read-only.
- **Alternatives considered**: resolving against the worktree's checkout (a second root to carry through every helper).
