/**
 * Storybook coverage for the Activity panel — the Overview dossier that
 * surfaces .spec-context.json data ordered by durable context (Intent →
 * Expectations → Verified → Decisions → Coverage → collapsed run log).
 *
 * Each story drives the panel directly via the `viewerState` signal it
 * reads at render time. The legacy-shape story is the regression
 * fixture for spec 095 — it loads the shape AI writers produced in the
 * wild (a plain `concerns: "None"` string) and proves the panel no
 * longer blanks out.
 */

import type { Meta, StoryObj } from '@storybook/preact';
import { deriveStepHistory } from 'speckit-viewer/core/stepHistoryDerivation';
import { ActivityPanel } from './ActivityPanel';
import { ActivityErrorBoundary } from './ActivityErrorBoundary';
import { viewerState, navState } from '../signals';
import type { ViewerState, TaskSummary, Transition, NavState } from '../types';
import legacyFixture from '../../../../../../specs/095-fix-tasks-card-concerns/fixtures/legacy-string-concerns.spec-context.json';

const meta: Meta<typeof ActivityPanel> = {
    title: 'VS Code Extension/Spec Viewer/Overview/Activity panel',
    component: ActivityPanel,
    decorators: [
        (Story) => (
            <div style="max-width: 720px; padding: 16px; background: var(--vscode-editor-background, #1e1e1e); color: var(--vscode-foreground, #cccccc);">
                <Story />
            </div>
        ),
    ],
};
export default meta;

type Story = StoryObj<typeof ActivityPanel>;

const NOW = Date.now();
const iso = (offsetMs: number) => new Date(NOW - offsetMs).toISOString();

const baseState = (overrides: Partial<ViewerState>): ViewerState => ({
    status: 'implementing',
    activeStep: 'implement',
    steps: {},
    pulse: null,
    highlights: [],
    activeSubstep: null,
    footer: [],
    transitions: [],
    stepHistory: {},
    ...overrides,
});

const baseNav = (overrides: Partial<NavState>): NavState => ({
    coreDocs: [],
    relatedDocs: [],
    currentDoc: 'spec',
    workflowPhase: 'implement',
    taskCompletionPercent: 0,
    isViewingRelatedDoc: false,
    ...overrides,
});

// ── 1. Empty state ─────────────────────────────────────────────
// No data anywhere — confirms `hasAnyData` short-circuits to the
// "No activity recorded yet" empty state.

export const Empty: Story = {
    name: 'Empty — no activity yet',
    render: () => {
        viewerState.value = baseState({ status: 'draft', activeStep: 'specify' });
        return <ActivityPanel />;
    },
};

// ── 2. Canonical happy path ────────────────────────────────────
// Both `concerns` and `files` are proper string[] from the start.
// Renders Phases + Tasks (with a concerns bullet list under T002).

export const Canonical: Story = {
    name: 'Canonical string[] concerns + files',
    render: () => {
        const taskSummaries: Record<string, TaskSummary> = {
            T001: {
                status: 'DONE',
                did: 'Wired the new auth middleware into the request pipeline',
                files: ['src/middleware/auth.ts', 'src/server.ts'],
                concerns: [],
            },
            T002: {
                status: 'DONE_WITH_CONCERNS',
                did: 'Migrated session-storage from cookies to JWT',
                files: ['src/auth/session.ts'],
                concerns: ['Old cookie format remains readable until next deploy'],
            },
        };
        const transitions: Transition[] = [
            { step: 'specify', substep: null, from: null as unknown as Transition['from'], by: 'extension', at: iso(900_000) },
            { step: 'plan', substep: null, from: { step: 'specify', substep: null }, by: 'extension', at: iso(720_000) },
            { step: 'implement', substep: null, from: { step: 'plan', substep: null }, by: 'extension', at: iso(300_000) },
        ];
        viewerState.value = baseState({
            transitions,
            stepHistory: {
                specify: { startedAt: iso(900_000), completedAt: iso(720_000) },
                plan: { startedAt: iso(720_000), completedAt: iso(300_000) },
                implement: { startedAt: iso(300_000), completedAt: null },
            },
            taskSummaries,
        });
        return <ActivityPanel />;
    },
};

// ── 3. Legacy-shape regression (spec 095) ──────────────────────
// Loads the bundled `legacy-string-concerns.spec-context.json`
// fixture. Before this fix the panel blanked out — `t.concerns.map()`
// threw because the AI wrote `concerns: "None"` as a plain string.
// After the fix, `toStringArray` coerces "None" → [] (omit the bullet
// list) and substantive strings → single-entry arrays.

export const LegacyStringConcerns: Story = {
    name: 'Legacy — concerns as plain strings (spec 095 fixture)',
    render: () => {
        const taskSummaries = legacyFixture.task_summaries as unknown as Record<string, TaskSummary>;
        const transitions = legacyFixture.transitions as unknown as Transition[];
        viewerState.value = baseState({
            status: 'implementing',
            activeStep: 'implement',
            taskSummaries,
            transitions,
            stepHistory: {
                specify: { startedAt: '2026-04-12T18:02:07Z', completedAt: '2026-04-12T18:15:05.479Z' },
                plan: { startedAt: '2026-04-12T18:15:05.479Z', completedAt: '2026-04-12T18:23:23Z' },
                implement: { startedAt: '2026-04-12T18:23:23Z', completedAt: null },
            },
        });
        return <ActivityPanel />;
    },
};

// ── 4. Mixed shapes torture test ───────────────────────────────
// Every shape the AI has been observed to emit, side by side. The
// panel must render each row without throwing; the bullet list
// appears only where the shape resolves to a non-empty string[].

export const MixedShapes: Story = {
    name: 'Mixed shapes — string, [], "None", undefined, number',
    render: () => {
        const taskSummaries = {
            T001: {
                status: 'DONE',
                did: 'concerns is a proper string[]',
                files: ['a.ts', 'b.ts'],
                concerns: ['first concern', 'second concern'],
            },
            T002: {
                status: 'DONE',
                did: 'concerns is the string "None"',
                files: ['c.ts'],
                concerns: 'None',
            },
            T003: {
                status: 'DONE',
                did: 'concerns is a substantive string sentence',
                files: 'single/file/as/string.ts',
                concerns: 'Preview pane still tracked under a separate ticket',
            },
            T004: {
                status: 'DONE',
                did: 'concerns is undefined (key omitted)',
                files: [],
            },
            T005: {
                status: 'reverted',
                did: 'concerns is a number — non-canonical status too',
                files: [],
                concerns: 42,
            },
        } as unknown as Record<string, TaskSummary>;
        viewerState.value = baseState({ taskSummaries });
        return <ActivityPanel />;
    },
};

// ── 5. Error boundary fallback ─────────────────────────────────
// Wraps a throwing component in the boundary to prove one bad card
// can't blank the whole panel. The boundary catches the throw and
// renders the inline notice; sibling rendering elsewhere keeps
// working.

function ThrowingBomb() {
    throw new Error('Synthetic render failure for the Storybook demo');
}

export const ErrorBoundaryFallback: Story = {
    name: 'Error boundary — caught failure',
    render: () => (
        <ActivityErrorBoundary>
            <ThrowingBomb />
        </ActivityErrorBoundary>
    ),
};

// ── 6. Install banner — slim, shown ────────────────────────────
// The extension is absent and the banner hasn't been dismissed, so
// the slim single-row banner (glyph + one line + Install + Learn
// more + dismiss ×) renders above the activity cards.

export const InstallBannerSlim: Story = {
    name: 'Install banner — slim, shown',
    render: () => {
        navState.value = baseNav({ installPrompt: { kind: 'install' } });
        viewerState.value = baseState({ status: 'draft', activeStep: 'specify' });
        return <ActivityPanel />;
    },
};

// ── 6b. Update banner — installed but behind this build ────────

export const UpdateBannerShown: Story = {
    name: 'Update banner — out of date',
    render: () => {
        navState.value = baseNav({ installPrompt: { kind: 'update', installed: '0.20.2', expected: '0.21.0' } });
        viewerState.value = baseState({ status: 'draft', activeStep: 'specify' });
        return <ActivityPanel />;
    },
};

// ── 7. Install banner — dismissed (hidden) ─────────────────────
// The user dismissed the banner, so `installPrompt` is null and
// the banner is absent — only the empty activity state shows.

export const InstallBannerDismissed: Story = {
    name: 'Install banner — dismissed (hidden)',
    render: () => {
        navState.value = baseNav({ installPrompt: null });
        viewerState.value = baseState({ status: 'draft', activeStep: 'specify' });
        return <ActivityPanel />;
    },
};

// ============================================
// Dossier payloads: rich (ICE-complete), all-traced, mid-pipeline; the
// sparse legacy shape is already covered by LegacyStringConcerns above.
// ============================================

const richReasoningState: ViewerState = {
    status: 'completed',
    activeStep: 'implement',
    steps: {},
    pulse: null,
    highlights: [],
    activeSubstep: null,
    footer: [],
    history: [],
    stepHistory: {
        specify: { startedAt: '2026-07-02T10:00:00Z', completedAt: '2026-07-02T10:06:00Z', durationTrusted: true },
        plan: { startedAt: '2026-07-02T10:06:00Z', completedAt: '2026-07-02T10:18:00Z', durationTrusted: true },
        tasks: { startedAt: '2026-07-02T10:18:00Z', completedAt: '2026-07-02T10:21:00Z', durationTrusted: true },
        implement: { startedAt: '2026-07-02T10:21:00Z', completedAt: '2026-07-02T10:52:00Z', durationTrusted: true },
    },
    timing: {
        measuredPhases: 4,
        expectedPhases: 4,
        complete: true,
        startedAt: '2026-07-02T10:00:00Z',
        endedAt: '2026-07-02T10:52:00Z',
        elapsedMs: 52 * 60_000,
    },
    intent: 'Turn the Activity panel from an 11-card scroll into a brief: hero summary, always-visible ICE plan, tabbed detail, and signature data visuals.',
    context: ['area: webview/src/spec-viewer/components', 'constraint: approved A-hybrid mock', 'living spec: none configured'],
    expectations: ['existing cards reused inside tabs', 'tab state in-memory only', 'color encodes state only'],
    approach: 'Three new components recomposing existing cards; signature elements as token-driven CSS and SVG.',
    classification: { projectedFiles: 12, projectedTasks: 11, scopeSignal: 'none', verdict: 'normal' },
    workflowName: 'forward-specs',
    noEarlierSpec: true,
    livingSpecs: { loaded: ['viewer-ui', 'spec-viewer'], synced: ['viewer-ui'] },
    decisions: [
        { decision: 'inline SVG stroke-dasharray donut', why: 'zero dependencies, token-colored', rejected: 'a chart library' },
        { decision: 'tab state as an in-memory signal', why: 'matches the webview reactive idiom', rejected: 'persisting the active tab' },
        { decision: 'hero absorbs PR link, checkpoints, last action', why: 'they are run-status facts, not approach prose', rejected: 'keeping a separate Approach card' },
    ],
    verified: [
        { what: 'full jest suite', command: 'npm test', result: '170 webview tests pass' },
        { what: 'TypeScript compile', command: 'npm run compile', result: 'clean', warnings: ['setTimeout typing differs under ts-jest'] },
    ],
    coverage: [
        { req: 'FR-001', title: 'Hero strip with stat chips', tasks: ['T002', 'T003'], tests: ['activityModels.test.ts::heroStats'] },
        { req: 'FR-002', title: 'Always-visible Plan section (ICE triad)', tasks: ['T004'], tests: [] },
        { req: 'FR-003', title: 'Accessible tab bar with count badges', tasks: ['T001', 'T005'], tests: ['activityModels.test.ts::activityTabs'] },
        { req: 'FR-004', title: 'Default tab: Proof on gaps/concerns', tasks: ['T001'], tests: ['activityModels.test.ts::defaultActivityTab'] },
    ],
    concerns: [{ note: 'codicon glyphs deferred from the design critique' }],
    taskSummaries: {
        T001: { status: 'DONE', did: 'tab model + default rule', files: ['activityTabsModel.ts'] },
        T002: { status: 'DONE', did: 'hero stats derivation', files: ['activityHeroModel.ts'] },
        T003: { status: 'DONE', did: 'ActivityHero component', files: ['ActivityHero.tsx'] },
    },
    prUrl: 'https://github.com/alfredoperez/speckit-companion/pull/402',
    prNumber: 402,
    checkpointStatus: { commit: true, pr: true },
};

// The full dossier with an ICE-complete payload: intent hero, fence,
// verified ledger, decisions, coverage table, collapsed run log.
// The tasks define T001 to T004 only, so T005 is plain text.
export const DossierRich: Story = {
    render: () => {
        viewerState.value = richReasoningState;
        navState.value = {
            installPrompt: null,
            coreDocs: [{ type: 'spec', exists: true }, { type: 'tasks', exists: true, defines: ['ref-t001', 'ref-t002', 'ref-t003', 'ref-t004'] }],
        } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Where the work came from: a ticket URL as a link.
export const DossierSource: Story = {
    render: () => {
        viewerState.value = { ...richReasoningState, source: 'https://github.com/acme/app/issues/42' };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// The decisions of the extended and the replaced spec, each under its own name.
export const DossierEarlierDecisions: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            extends: 'specs/041-saved-filters',
            supersedes: 'specs/030-old-filters',
            noEarlierSpec: undefined,
            earlierDecisions: [
                {
                    folder: 'specs/041-saved-filters',
                    name: 'Saved filters',
                    relation: 'extends',
                    decisions: [
                        { decision: 'Filters live in workspace state', why: 'They belong to one project', rejected: 'Global state' },
                        { decision: 'A filter name is unique per user', why: 'The list has no other handle', rejected: 'A generated id in the list' },
                        { decision: 'Deleting a filter asks first', why: 'There is no undo' },
                        { decision: 'The last filter used opens on start', why: 'Most people keep one' },
                    ],
                },
                {
                    folder: 'specs/030-old-filters',
                    name: 'Filters, first version',
                    relation: 'supersedes',
                    decisions: [{ decision: 'One filter at a time', why: 'It kept the query simple' }],
                },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// A plain ticket id stays text.
export const DossierSourceId: Story = {
    render: () => {
        viewerState.value = { ...richReasoningState, source: 'TODO-42' };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// A spec amended twice after it was written: the Overview names the count and the last change.
export const DossierAmended: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            amendments: [
                { what: 'Add a CSV export to the filter list', why: 'Support asked for it', replanned: true },
                { what: 'Drop the 50-item limit on saved filters', why: 'The limit blocked a real team' },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// The verbatim request plus decisions: an agent's, a person's, and one reopened twice.
export const DossierRequestAndDecisions: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            request: 'Add "dark mode" to settings.\nIt must keep <b>my</b> choice after a reload.',
            decisions: [
                { id: 'd1', decision: 'Store the choice in workspace state', why: 'It survives reloads.', by: 'agent', at: '2026-07-21T10:04:00Z' },
                { id: 'd2', decision: 'Follow the editor theme by default', by: 'you', at: '2026-07-21T10:10:00Z' },
                {
                    id: 'd3',
                    decision: 'Ship a toggle, no auto mode',
                    by: 'you',
                    at: '2026-07-22T09:00:00Z',
                    earlier: [
                        { decision: 'Ship auto mode only', by: 'agent', at: '2026-07-21T10:20:00Z' },
                        { decision: 'Ship a three-way picker', by: 'you', at: '2026-07-21T15:00:00Z' },
                    ],
                },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Coverage with an assumed requirement: tested, untraced, tested-with-assumption, assumed only.
export const DossierAssumedCoverage: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            coverage: [
                { req: 'FR-001', title: 'Persist the theme choice', tasks: ['T001'], tests: ['theme.test.ts'] },
                { req: 'FR-002', title: 'Follow the editor theme', tasks: ['T002'], tests: [] },
                { req: 'FR-003', title: 'Keep the choice after a reload', tasks: ['T003'], tests: ['reload.test.ts'], assumes: 'relies on VS Code workspace state surviving a reload' },
                { req: 'FR-004', title: 'Load orders quickly', tasks: ['T040'], tests: [], assumes: 'relies on the orders index; not timed' },
                { req: 'FR-005', title: 'A filter name is unique per user', tasks: ['T009'], tests: ['src/filters.test.ts'], weak: true },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Verified ledger with a current check, one whose code moved on, and a reported one.
export const DossierStaleCheck: Story = {
    render: () => {
        const tree = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
        viewerState.value = {
            ...richReasoningState,
            verified: [
                { what: 'Jest suite', command: 'npm test', result: 'passed', source: 'derived', exitCode: 0, commit: '4f2c9a1', tree, changedSince: 0 },
                { what: 'TypeScript compile', command: 'npx tsc --noEmit', result: 'clean', source: 'derived', exitCode: 0, commit: '1b07e3c', tree, changedSince: 2 },
                { what: 'Checked the empty state by hand', result: 'looked fine' },
            ],
            risk: { tier: 'high', computed: 'normal', reasons: ['12 files'], raised: { tier: 'high', reason: 'touches the orders query', by: 'ai', at: '2026-11-07T10:00:00Z' } },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// A failed check with its reason, a pass with its output folded, one with no recorded result, and a claim.
export const DossierFailedCheck: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            verified: [
                { what: 'Unit tests', command: 'npm test', result: 'orders › keeps the filter after a reload · Expected: "open" · Received: undefined · Tests: 2 failed, 212 passed · Time: 17.2 s', source: 'derived', exitCode: 1, durationSeconds: 17.2, warnings: ['exited 1'], commit: '4f2c9a1', changedSince: 0 },
                { what: 'Type check', command: 'npx tsc --noEmit', result: 'no output', source: 'derived', exitCode: 0, durationSeconds: 6.1, commit: '4f2c9a1', changedSince: 0 },
                { what: 'Browser tests', command: 'npx playwright test', result: 'Running 12 tests using 4 workers · 12 passed (16.8s)', source: 'derived', exitCode: 0, durationSeconds: 17, commit: '4f2c9a1', changedSince: 0 },
                { what: 'Load test', command: 'npm run load', source: 'derived' },
                { what: 'Checked the empty state by hand', result: 'looked fine' },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Two open concerns, and a solved one behind its fold.
export const DossierConcerns: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            concerns: [
                { task: 'T014', note: 'The filter list loads every order; past 5,000 rows it is slow.' },
                { step: 'implement', note: 'Browser tests did not run: no display on this machine.' },
                { task: 'T009', note: 'A filter name can be saved twice.', resolved: { how: 'with a unique index on user and name.', by: 'ai', at: '2026-12-26T10:00:00Z' } },
            ],
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// The worker that checks the requirements failed, so the session did it, and says what it doubts.
export const DossierCloseOut: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            risk: { tier: 'normal', computed: 'normal', reasons: ['4 files changed'] },
            requirementsCheck: { ran: 'session', worker_left: 'verdicts for FR-001 to FR-003, then nothing' },
            leastSure: 'The theme choice after a window reload on a slow disk.',
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Fully covered, no concerns: the coverage count pill reads as success and
// no warning treatments render anywhere.
export const DossierAllTraced: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            concerns: undefined,
            coverage: richReasoningState.coverage!.map(r => ({
                ...r,
                tests: r.tests.length > 0 ? r.tests : ['activityPanel.test.ts::planSection'],
            })),
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Mid-pipeline: nothing traced yet, one concern — the coverage pill warns
// and every row reads "No test linked".
export const DossierMidPipeline: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            status: 'implementing',
            verified: undefined,
            checkpointStatus: undefined,
            prUrl: undefined,
            prNumber: undefined,
            lastAction: 'T005 in progress — tab bar wiring',
            coverage: richReasoningState.coverage!.map(r => ({ ...r, tests: [] })),
            stepHistory: {
                specify: { startedAt: '2026-07-02T10:00:00Z', completedAt: '2026-07-02T10:06:00Z', durationTrusted: true },
                plan: { startedAt: '2026-07-02T10:06:00Z', completedAt: '2026-07-02T10:18:00Z', durationTrusted: false },
                implement: { startedAt: '2026-07-02T10:21:00Z', completedAt: null, durationTrusted: true },
            },
            timing: { measuredPhases: 1, expectedPhases: 4, complete: false },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Fast-path run: folded plan/tasks read "folded into Specify" (hollow dot), never "<1s".
export const DossierFastPathFolded: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            classification: { projectedFiles: 3, projectedTasks: 4, scopeSignal: 'smaller', verdict: 'simple' },
            stepHistory: {
                specify: { startedAt: '2026-07-02T10:00:00.100Z', completedAt: '2026-07-02T10:05:47.100Z', durationTrusted: true },
                plan: { startedAt: '2026-07-02T10:05:47.200Z', completedAt: '2026-07-02T10:05:47.400Z', durationTrusted: true, folded: true },
                tasks: { startedAt: '2026-07-02T10:05:47.500Z', completedAt: '2026-07-02T10:05:47.600Z', durationTrusted: true, folded: true },
                implement: { startedAt: '2026-07-02T10:08:00.000Z', completedAt: '2026-07-02T10:31:00.000Z', durationTrusted: true },
            },
            timing: {
                measuredPhases: 4,
                expectedPhases: 4,
                complete: true,
                startedAt: '2026-07-02T10:00:00.100Z',
                endedAt: '2026-07-02T10:31:00.000Z',
                elapsedMs: 31 * 60_000,
            },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Converge after implement: listed as its own phase and counted in the active total, the wait before it billed to none.
export const DossierWithConverge: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            status: 'implemented',
            stepHistory: {
                specify: { startedAt: '2026-07-02T10:00:00.000Z', completedAt: '2026-07-02T10:05:00.000Z', durationTrusted: true },
                plan: { startedAt: '2026-07-02T10:05:00.000Z', completedAt: '2026-07-02T10:12:00.000Z', durationTrusted: true },
                tasks: { startedAt: '2026-07-02T10:12:00.000Z', completedAt: '2026-07-02T10:15:00.000Z', durationTrusted: true },
                implement: { startedAt: '2026-07-02T10:15:00.000Z', completedAt: '2026-07-02T10:24:00.000Z', durationTrusted: true },
                converge: { startedAt: '2026-07-02T10:30:00.000Z', completedAt: '2026-07-02T10:33:00.000Z', durationTrusted: true },
            },
            timing: {
                measuredPhases: 4,
                expectedPhases: 4,
                complete: true,
                startedAt: '2026-07-02T10:00:00.000Z',
                endedAt: '2026-07-02T10:33:00.000Z',
                elapsedMs: 27 * 60_000,
            },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

const convergeHistory: ViewerState['stepHistory'] = {
    specify: { startedAt: '2026-11-03T10:00:00.000Z', completedAt: '2026-11-03T10:01:12.000Z', durationTrusted: true },
    plan: { startedAt: '2026-11-03T10:01:12.000Z', completedAt: '2026-11-03T10:06:02.000Z', durationTrusted: true },
    tasks: { startedAt: '2026-11-03T10:06:02.000Z', completedAt: '2026-11-03T10:06:24.000Z', durationTrusted: true },
    implement: { startedAt: '2026-11-03T10:06:24.000Z', completedAt: '2026-11-03T10:24:28.000Z', durationTrusted: true },
    converge: { startedAt: '2026-11-03T10:25:00.000Z', completedAt: '2026-11-03T10:27:31.000Z', durationTrusted: true },
};

export const DossierConvergeFoundGaps: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            status: 'implemented',
            stepHistory: convergeHistory,
            converge: {
                outcome: 'gaps',
                passCount: 1,
                passes: [{ index: 1, outcome: 'gaps', addedIds: ['T013', 'T014', 'T015'], durationMs: 151_000 }],
                addedTasks: [
                    { id: 'T013', title: 'Saved filter names must be unique per user (FR-004 has no check)', checked: false },
                    { id: 'T014', title: 'Deleting a filter that is applied clears it from the list view', checked: false },
                    { id: 'T015', title: 'Test for SC-002: a saved filter loads in under one second', checked: false },
                ],
                openAdded: 3,
            },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

export const DossierCleanConverge: Story = {
    render: () => {
        viewerState.value = {
            ...richReasoningState,
            status: 'completed',
            stepHistory: convergeHistory,
            converge: {
                outcome: 'clean',
                passCount: 2,
                passes: [
                    { index: 1, outcome: 'gaps', addedIds: ['T013', 'T014', 'T015'], durationMs: 151_000 },
                    { index: 2, outcome: 'clean', addedIds: [], durationMs: 64_000 },
                ],
                addedTasks: [],
                openAdded: 0,
                completedBy: { at: '2026-11-03T15:42:00.000Z', by: 'extension' },
            },
        };
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

// Log-only payload: no durable-context fields at all — the dossier renders
// nothing above the collapsed "Run log" disclosure, which carries the work.
export const DossierLogOnly: Story = {
    render: () => {
        viewerState.value = baseState({
            taskSummaries: {
                T001: { status: 'DONE', did: 'tab model + default rule', files: ['activityTabsModel.ts'] },
                T002: { status: 'DONE', did: 'hero stats derivation', files: ['activityHeroModel.ts'] },
            },
            lastAction: 'T002 finished — hero stats derivation',
        });
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};

/** Clarify ran twice and a checklist once: each run has its own row in the Run log. */
export const DossierSideSteps: Story = {
    render: () => {
        const at = (minute: number) => `2026-07-02T10:${String(minute).padStart(2, '0')}:00Z`;
        const run = (step: 'clarify' | 'analyze' | 'checklist', from: number, to?: number) => [
            { step, substep: null, kind: 'start' as const, by: 'extension' as const, at: at(from) },
            ...(to === undefined ? [] : [{ step, substep: null, kind: 'complete' as const, by: 'extension' as const, at: at(to) }]),
        ];
        const history = [...run('clarify', 1, 5), ...run('clarify', 12, 14), ...run('checklist', 20, 21), ...run('analyze', 30)];
        viewerState.value = baseState({ ...richReasoningState, history, stepHistory: { ...richReasoningState.stepHistory, ...deriveStepHistory(history) } });
        navState.value = { installPrompt: null } as NavState;
        return <div style="max-width: 900px;"><ActivityPanel /></div>;
    },
};
