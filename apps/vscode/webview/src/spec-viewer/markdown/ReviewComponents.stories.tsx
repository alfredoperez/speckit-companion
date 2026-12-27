import type { Meta, StoryObj } from '@storybook/preact';
import { MarkdownDoc } from './storyDoc';

/** The review parts the new nodes write: Decisions needed, the decision card, the unverified marker and the verify checklist. */
const meta: Meta<typeof MarkdownDoc> = {
    title: 'VS Code Extension/Spec Viewer/Markdown Rendering/Review/Components',
    component: MarkdownDoc,
};
export default meta;
type Story = StoryObj<typeof MarkdownDoc>;

const specReview = [
    '# Feature Specification: Saved filters',
    '',
    '## Decisions needed',
    '',
    '- **Problem:** People rebuild the same three filters every morning, because the board forgets them on reload.',
    '- **Biggest unknown:** Whether a saved filter belongs to the person or to the board.',
    '- **Check this assumption:** Nobody shares filters today, so per-person storage is enough.',
    '',
    '## User Scenarios',
    '',
    'A person opens the board and their filters are already there.',
].join('\n');

const planReview = [
    '# Implementation Plan: Saved filters',
    '',
    '## Decisions needed',
    '',
    '- **Decide:** Store filters in the URL or in local storage.',
    '- **Riskiest file:** `src/board/filterState.ts`',
    '- **Must not break:** Deep links that already carry a filter query.',
    '',
    '## Summary',
    '',
    'Keep the active filters across reloads.',
    '',
    '- **One way:** Write the filters to local storage. Read them back when the board mounts. Costs: one more key per board.',
    '- **Not the URL:** links grow long and the history fills with filter changes.',
    '- **Not a server table:** needs an API and a migration for a per-person preference.',
].join('\n');

const planWaits = (question: string) => planReview.replace('Store filters in the URL or in local storage.', `[NEEDS CLARIFICATION: ${question}] No tasks or code before the answer.`);

const optionsWithPictures = [
    '# Implementation Plan: Saved filters',
    '',
    '## Summary',
    '',
    'Keep the active filters across reloads.',
    '',
    '- **Option A (recommended):** Local storage. One key per board, read on mount. Costs: filters stay on one machine.',
    '',
    '```mermaid',
    'flowchart LR',
    '  Board -->|mount| Store[(localStorage)]',
    '  Store --> Filters',
    '```',
    '',
    '- **Option B:** URL query. Filters ride in the link. Costs: long links and a noisy history.',
    '',
    '```mermaid',
    'flowchart LR',
    '  Board --> URL[?filter=...]',
    '  URL --> Filters',
    '```',
    '',
    '- **Option C:** Server table. Filters follow the person. Costs: an API, a migration and a login check.',
    '',
    '```mermaid',
    'flowchart LR',
    '  Board --> API --> DB[(filters)]',
    '```',
].join('\n');

const unverified = [
    '## Requirements',
    '',
    '- **FR-001**: The board restores the last filters on reload.',
    '- **FR-002**: Restoring takes under 50 ms on a board of 500 cards (unverified)',
    '- **FR-003**: Clearing filters also clears the saved copy (unverified)',
    '',
    'Code keeps its text as written: `isSaved() // (unverified)`.',
].join('\n');

const steps = (marks: string[]) => [
    '# Verify by hand: Saved filters',
    '',
    '## Steps',
    '',
    ...[
        ['Open the board and pick the "Mine" filter.', 'Only your cards show.'],
        ['Reload the page.', 'The "Mine" filter is still on.'],
        ['Open a link that carries `?filter=team`.', 'The link\'s filter wins over the saved one.'],
        ['Clear all filters, then reload.', 'The board opens with no filter.'],
        ['Open the board in a private window.', 'No saved filter shows.'],
        ['Save a filter on board A, open board B.', 'Board B keeps its own filters.'],
        ['Pick three filters at once, then reload.', 'All three come back in the same order.'],
        ['Rename the "Mine" filter.', 'The new name shows after a reload.'],
        ['Delete the saved filter from settings.', 'The board opens with no filter.'],
    ].slice(0, marks.length).flatMap(([d, s], i) => [`- [${marks[i] === 'x' ? 'x' : ' '}] **Do:** ${d}`, `  **See:** ${s}`]),
].join('\n');

const failNote = (n: number, note: string) => `\n\n## What did not work\n\n- **Step ${n}:** ${note}`;
const skipNote = (n: number, note: string) => `\n\n## Skipped\n\n- **Step ${n}:** ${note}`;

export const SpecDecisionsNeeded: Story = {
    name: 'Decisions needed: spec',
    args: { md: specReview },
};

export const AnswerInTheRow: Story = {
    name: 'Decisions needed: the answer box open',
    args: { md: specReview, press: '[data-rf-choice="answer"]' },
};

export const AnswerInTheRowNarrow: Story = {
    name: 'Decisions needed: the answer box in a narrow pane',
    args: { md: specReview, press: '[data-rf-choice="overrule"]', width: 380 },
};

export const FailInTheRow: Story = {
    name: 'Verify checklist: Fail asks in its row',
    args: { md: steps(['x', ' ', ' ', ' ']), press: '[data-step="2"] [data-vc-result="fail"]' },
};

export const PlanDecisionsNeeded: Story = {
    name: 'Decisions needed: plan with its approach settled',
    args: { md: planReview },
};

export const PlanWaitsOnRule: Story = {
    name: 'Decisions needed: plan waits on a project rule',
    args: { md: planWaits('"No new runtime dependency." The request asks for a date library. Follow the rule or make an exception?') },
};

export const PlanWaitsOnChoice: Story = {
    name: 'Decisions needed: plan waits on a choice, narrow pane',
    args: { md: planWaits('Where do the filters live? A. In the URL, so a link shares them (recommended) · B. In local storage, on one machine'), width: 380 },
};

export const PlanWaitsOnOpenQuestion: Story = {
    name: 'Decisions needed: plan waits, no known answers',
    args: { md: planWaits('How many filters can a person save?') },
};

export const SpecAssumptionKept: Story = {
    name: 'Decisions needed: assumption kept',
    args: {
        md: specReview,
        saved: { doc: 'spec', decisions: [{ id: 'review-spec-check-this-assumption', decision: 'Kept: Nobody shares filters today, so per-person storage is enough.' }] },
    },
};

export const DecisionCardWithPictures: Story = {
    name: 'Decision card: pictures',
    args: { md: optionsWithPictures },
};

export const DecisionCardPicked: Story = {
    name: 'Decision card: option picked',
    args: { md: optionsWithPictures, saved: { doc: 'plan', decisions: [{ id: 'plan-option', decision: 'Option B: URL query' }] } },
};

export const DecisionCardOpened: Story = {
    name: 'Decision card: picture open',
    args: { md: optionsWithPictures, openOption: 'A' },
};

export const DecisionCardNarrow: Story = {
    name: 'Decision card: narrow pane',
    args: { md: optionsWithPictures, width: 380 },
};

export const UnverifiedMarker: Story = {
    name: 'Unverified marker',
    args: { md: unverified },
};

export const VerifyNothingChecked: Story = {
    name: 'Verify checklist: nothing checked',
    args: { md: steps([' ', ' ', ' ', ' ']) },
};

export const VerifyChecking: Story = {
    name: 'Verify checklist: one fail, the rest not run',
    args: { md: steps(['x', ' ', ' ', ' ']) + failNote(2, 'The filter reset to "All" after the reload.') },
};

export const VerifySkipped: Story = {
    name: 'Verify checklist: one step skipped',
    args: { md: steps(['x', ' ', ' ', 'x']) + failNote(2, 'The filter reset to "All" after the reload.') + skipNote(3, 'No team filter exists on this board yet.') },
};

export const VerifyFoldedBeforeStart: Story = {
    name: 'Verify checklist: long list, not started',
    args: { md: steps(Array(9).fill(' ')) },
};

export const VerifyFoldedAfterPasses: Story = {
    name: 'Verify checklist: long list, passes folded',
    args: { md: steps(['x', 'x', 'x', 'x', 'x', ' ', 'x', ' ', ' ']) + failNote(6, 'Board B showed board A\'s filter.') },
};

export const VerifyTwoLists: Story = {
    name: 'Verify checklist: two long lists',
    args: { md: `${steps(Array(6).fill(' '))}\n\n## The other pane\n\n${steps(Array(7).fill(' ')).replace(/^#.*$/m, '')}` },
};

export const VerifyNarrow: Story = {
    name: 'Verify checklist: narrow pane',
    args: { md: steps(['x', ' ', ' ', ' ']) + failNote(2, 'The filter reset to "All".'), width: 380 },
};

export const PlanVerifyReadOnly: Story = {
    name: 'Verify lines in a plan (read only)',
    args: { md: ['## Verify', '', '- [ ] **Do:** Reload the board.', '  **See:** The filter is still on.', '- [ ] **Do:** Open a `?filter=team` link.', '  **See:** The link wins.'].join('\n') },
};

export const MissingSections: Story = {
    name: 'No review sections: plain document',
    args: { md: ['# Feature Specification: Saved filters', '', '## Summary', '', 'Keep the active filters across reloads.', '', '- [ ] A plain task, not a verify step.'].join('\n') },
};
