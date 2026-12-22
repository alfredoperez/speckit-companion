# Feature Specification: Run each step in the spec's own project

**Source**: #1070

## User Scenarios & Testing

### User Story 1 - A step runs where its spec lives (Priority: P1)

Someone has several repositories open in one window. They run Plan on a spec from the second repository. The terminal opens in that repository, names the command the way that repository installed it, and works on that spec.

**Why this priority**: today the step runs in the wrong repository, against files that are not there.

**Independent Test**: open two projects, run a step on a spec from the second, and read the folder the terminal opened in.

**Acceptance Scenarios**:

1. **Given** two open projects, **When** a step, Resume or Converge runs on a spec from the second one, **Then** the terminal opens in the second one and the spec is pinned relative to it.
2. **Given** the second project installed its commands with other names, **When** a step runs on its spec, **Then** the command uses the second project's spelling and Codex reads the second project's prompt file.
3. **Given** a Wibey terminal running for the first project, **When** a step runs on a spec from the second one, **Then** a second Wibey terminal opens, and the next step for either project reuses its own.
4. **Given** the Claude Code panel or IDE chat, **When** a step runs on a spec outside the window's project, **Then** the prompt names the full path of the spec.

### User Story 2 - The commit and pull request go to the right repository (Priority: P1)

After Implement, the commit and pull request checkpoints run in the repository that holds the spec.

**Why this priority**: `git add -A` in the wrong repository commits unrelated work.

**Independent Test**: accept both checkpoints for a spec from the second project and read the folder each terminal opened in.

**Acceptance Scenarios**:

1. **Given** two open projects, **When** the commit and pull request checkpoints run for a spec from the second one, **Then** both terminals open in the second one.

### Edge Cases

- The open folder holding the spec has no Spec Kit files: the step runs in the window's project, as today.
- One open folder is inside another: the innermost one with Spec Kit files owns the spec.
- The spec is in no open folder: the window's project, as today.
- One folder is open: nothing changes.
- The viewer treats a spec from another open project as that project's own, not as a read-only copy from another worktree.

## Requirements

### Functional Requirements

- **FR-001**: A spec MUST belong to the innermost open folder that holds it and either has Spec Kit files or is the window's project, and to the window's project when there is none.
- **FR-002**: Every terminal provider MUST open a step's terminal in the spec's project and pin the spec relative to it. Wibey reuses its terminal, whose environment cannot change, so it opens there without a pin.
- **FR-003**: The command spelling, the Codex prompt file and the spec path in the prompt MUST come from the spec's project.
- **FR-004**: Wibey MUST keep one terminal per project.
- **FR-005**: The commit and pull request checkpoints MUST run in the spec's project.
- **FR-006**: The Claude Code panel, the Wibey panel and IDE chat MUST name the full spec path when the spec belongs to another open project.
- **FR-007**: A window with one project MUST behave as it does today.
- **FR-008**: The viewer MUST offer the steps of a spec that belongs to another open project.

## Success Criteria

### Measurable Outcomes

- **SC-001**: For a spec in a second open project, 100% of terminal providers and both checkpoints open in that project.
- **SC-002**: No existing test for a one-project window changes its expected result.

## Non-goals

- Grouping the Specs list, choosing a project in New Spec and switching projects in the Workflow Builder.
- Bugs, Ideas, Steering and living specs, which stay on the window's project.

## Change-level rules

- Open folders are read only in `core/projectRoot.ts`.

## Verification plan

1. Run the tests with two temporary projects open.
2. At the release check, open two projects in one window, list the second one's specs, run a step and read the terminal's folder.

## Approach

- `core/projectRoot.ts` gains `getProjectRootForPath`, the one place that decides which project owns a path.
- The terminal providers, the command spelling and the Codex prompt read it from the `specDir` every caller already passes. The checkpoints read it from the feature folder.
- The pipeline and workflow lookups stop asking VS Code for the folder and use the same function.
- The panel providers keep the full path when the spec is outside the window's project.
- The viewer uses it for its read-only check, its change root and its facts about the project.
