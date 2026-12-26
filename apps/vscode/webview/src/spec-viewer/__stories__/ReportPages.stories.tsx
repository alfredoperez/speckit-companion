/**
 * The bug story page and the idea decision page, one story per state. Each
 * mounts the real App with the nav state the extension would send: the page
 * model comes from the production builders run over fixture reports, and the
 * footer actions from the production action rules. The rail switches documents
 * the way the extension answers `stepperClick` / `switchDocument`.
 */

import type { Meta, StoryObj } from '@storybook/preact';
import { useEffect, useState } from 'preact/hooks';
import { App } from '../App';
import { navState, viewerState, markdownHtml, historyEntries, viewerMode } from '../signals';
import { renderMarkdown, setCurrentTask, setHasSpecContext, setReportMode, setTaskSummaries } from 'speckit-viewer/core/markdown/index';
import { setupAnswerActions, showSentAnswers } from '../editor/answerEditor';
import { applyHighlighting } from '../highlighting';
import { buildToc } from '../toc';
import { mockNavState } from '../components/__stories__/mockData';
import type { NavState, SpecDocument } from '../types';
import { buildBugStory } from '../../../../src/features/reports/bugStory';
import { buildIdeaDecision } from '../../../../src/features/reports/ideaDecision';
import { bugPageResults, bugTone, ideaPageResults, ideaTone, type PageResults } from '../../../../src/features/reports/pageResults';
import { askedElsewhere, questionKey } from '../../../../src/features/reports/asking';
import { drawReport } from '../../../../src/features/reports/drawReport';
import { knownValue, parseReportHeader } from '../../../../src/features/reports/reportValues';
import type { EngineRun } from '../../../../src/features/bugs/engineRuns';
import type { RecordStage } from '../../../../src/features/bugs/bugRecord';
import type { ReportNav, LinkedSpec } from '../../../../src/features/reports/reportPageModel';
import { BUG_FIX_STATUSES, BUG_TEST_RESULTS, BUG_VERDICTS } from '../../../../src/features/bugs/bugValues';
import { IDEA_STAGES, IDEA_VERDICTS } from '../../../../src/features/ideas/ideaValues';
import { bugActions, ideaActions, type ReportAction } from '../../../../src/features/processes/processActions';

import cartAssessment from '../../../../tests/fixtures/bug-reports/.specify/bugs/cart-total-skips-first/assessment.md?raw';
import cartFix from '../../../../tests/fixtures/bug-reports/.specify/bugs/cart-total-skips-first/fix.md?raw';
import cartTest from '../../../../tests/fixtures/bug-reports/.specify/bugs/cart-total-skips-first/test.md?raw';
import slugAssessment from '../../../../tests/fixtures/bug-reports/.specify/bugs/slug-keeps-spaces/assessment.md?raw';
import discountAssessment from '../../../../tests/fixtures/report-pages/.specify/bugs/discount-applied-twice/assessment.md?raw';
import discountFix from '../../../../tests/fixtures/report-pages/.specify/bugs/discount-applied-twice/fix.md?raw';
import discountTest from '../../../../tests/fixtures/report-pages/.specify/bugs/discount-applied-twice/test.md?raw';
import exportAssessment from '../../../../tests/fixtures/report-pages/.specify/bugs/export-drops-header/assessment.md?raw';
import offlineIntake from '../../../../tests/fixtures/idea-reports/.specify/assessments/offline-mode/intake.md?raw';
import offlineResearch from '../../../../tests/fixtures/idea-reports/.specify/assessments/offline-mode/research.md?raw';
import filtersIntake from '../../../../tests/fixtures/report-pages/.specify/assessments/saved-filters/intake.md?raw';
import filtersResearch from '../../../../tests/fixtures/report-pages/.specify/assessments/saved-filters/research.md?raw';
import filtersProblem from '../../../../tests/fixtures/report-pages/.specify/assessments/saved-filters/problem.md?raw';
import filtersConcept from '../../../../tests/fixtures/report-pages/.specify/assessments/saved-filters/concept.md?raw';
import filtersDecision from '../../../../tests/fixtures/report-pages/.specify/assessments/saved-filters/decision.md?raw';
import archiveIntake from '../../../../tests/fixtures/report-pages/.specify/assessments/bulk-archive/intake.md?raw';
import archiveResearch from '../../../../tests/fixtures/report-pages/.specify/assessments/bulk-archive/research.md?raw';
import archiveDecision from '../../../../tests/fixtures/report-pages/.specify/assessments/bulk-archive/decision.md?raw';
import listsIntake from '../../../../tests/fixtures/idea-reports/.specify/assessments/shared-lists/intake.md?raw';
import listsResearch from '../../../../tests/fixtures/idea-reports/.specify/assessments/shared-lists/research.md?raw';
import listsProblem from '../../../../tests/fixtures/idea-reports/.specify/assessments/shared-lists/problem.md?raw';
import listsConcept from '../../../../tests/fixtures/idea-reports/.specify/assessments/shared-lists/concept.md?raw';
import searchAssessment from '../../../../tests/fixtures/report-pages/.specify/bugs/search-ignores-case/assessment.md?raw';
import searchFix from '../../../../tests/fixtures/report-pages/.specify/bugs/search-ignores-case/fix.md?raw';
import searchTest from '../../../../tests/fixtures/report-pages/.specify/bugs/search-ignores-case/test.md?raw';
import darkExportDecision from '../../../../tests/fixtures/report-pages/.specify/assessments/dark-mode-export/decision.md?raw';
import listsDecision from '../../../../tests/fixtures/idea-reports/.specify/assessments/shared-lists/decision.md?raw';

export interface ReportFixture {
    set: 'bugs' | 'ideas';
    slug: string;
    texts: Record<string, string | undefined>;
    /** A spec-kit workflow run for the bug, as the run-log reader would return it. */
    engine?: EngineRun;
    /** The stages Companion's bug hooks recorded, as the record reader would return them. */
    record?: RecordStage[];
    /** The freshness the reader would compute for the fix and test reports. */
    freshness?: Partial<Record<'fix' | 'test', 'current' | 'stale' | 'unknown'>>;
    /** When each report was written on this machine, for headers that carry only a day. */
    writtenAt?: Partial<Record<'assessment' | 'fix' | 'test', number>>;
}

interface SetShape {
    dir: string;
    kinds: readonly string[];
    labels: Record<string, string>;
    titlePrefixes: Record<string, string>;
    fallbackBadge: string;
    overview?: { type: string; label: string };
}

// Mirrors BUG_SET and IDEA_SET, whose modules load `fs` and `path` and cannot run in a browser.
const SETS: Record<ReportFixture['set'], SetShape> = {
    bugs: {
        dir: '.specify/bugs',
        kinds: ['assessment', 'fix', 'test'],
        labels: { assessment: 'Assessment', fix: 'Fix', test: 'Test' },
        titlePrefixes: { assessment: 'Bug Assessment:', fix: 'Bug Fix:', test: 'Bug Verification:' },
        fallbackBadge: 'BUG',
        overview: { type: 'story', label: 'Story' },
    },
    ideas: {
        dir: '.specify/assessments',
        kinds: IDEA_STAGES,
        labels: { intake: 'Intake', research: 'Research', problem: 'Problem', concept: 'Concept', decision: 'Decision' },
        titlePrefixes: {
            intake: 'Idea Intake:',
            research: 'Idea Research:',
            problem: 'Problem Definition:',
            concept: 'Concept:',
            decision: 'Decision:',
        },
        fallbackBadge: 'IDEA',
    },
};

interface Panel {
    title: string;
    badge?: string;
    badgeTone?: ReportNav['badgeTone'];
    results: PageResults;
    actions: ReportAction[];
    kind: ReportNav['kind'];
    defaultDocument: string;
    pageDocument: string;
    page?: ReportNav['page'];
}

function readPanel(fixture: ReportFixture): Panel {
    const set = SETS[fixture.set];
    const stages = set.kinds.filter(kind => fixture.texts[kind] !== undefined);
    const fields: Record<string, Map<string, string>> = {};
    let title: string | undefined;
    for (const kind of stages) {
        const header = parseReportHeader(fixture.texts[kind] ?? '');
        fields[kind] = header.fields;
        const prefix = set.titlePrefixes[kind];
        if (!title && header.title?.startsWith(prefix)) title = header.title.slice(prefix.length).trim() || undefined;
    }
    title ??= fixture.slug;

    if (fixture.set === 'bugs') {
        const verdict = knownValue(BUG_VERDICTS, fields.assessment?.get('verdict'));
        const fixStatus = knownValue(BUG_FIX_STATUSES, fields.fix?.get('status'));
        const testResult = knownValue(BUG_TEST_RESULTS, fields.test?.get('result'));
        const bugStages = stages as Parameters<typeof bugActions>[0]['stages'];
        const stale = Object.values(fixture.freshness ?? {}).includes('stale');
        const state = verdict === 'invalid' ? 'closed'
            : fixture.engine?.pausedAt ? 'in-review'
            : stale ? 'to-fix'
            : stages.includes('test') ? (testResult === 'verified' ? 'verified' : 'to-fix')
            : stages.includes('fix') && fixStatus !== 'not-applied' ? 'to-test'
            : 'to-fix';
        const actions = bugActions({ state, stages: bugStages, testResult, freshness: fixture.freshness });
        const page = buildBugStory(
            { assessment: fixture.texts.assessment, fix: fixture.texts.fix, test: fixture.texts.test },
            actions.find(action => action.primary)?.label,
            { engine: fixture.engine, record: fixture.record, freshness: fixture.freshness, writtenAt: fixture.writtenAt },
        );
        return {
            title,
            ...(state === 'in-review'
                ? { badge: 'waiting for your review', badgeTone: 'review' as const }
                : stale
                  ? { badge: 'to fix', badgeTone: 'to-fix' as const }
                  : { badge: testResult ?? fixStatus ?? verdict, badgeTone: bugTone({ verdict, fixStatus, testResult }) }),
            results: bugPageResults({ fixStatus, testResult }),
            actions,
            kind: 'bug',
            defaultDocument: page ? 'story' : stages[0] ?? 'assessment',
            pageDocument: 'story',
            page,
        };
    }

    const latestStage = stages[stages.length - 1] as Parameters<typeof ideaActions>[0]['latestStage'];
    const verdict = knownValue(IDEA_VERDICTS, fields.decision?.get('verdict'));
    const decision = fixture.texts.decision;
    return {
        title,
        badge: verdict,
        badgeTone: ideaTone(verdict),
        results: ideaPageResults(verdict),
        actions: ideaActions({ state: stages.includes('decision') ? 'decided' : 'assessing', latestStage, verdict }),
        kind: 'idea',
        defaultDocument: latestStage,
        pageDocument: 'decision',
        page: decision ? buildIdeaDecision(decision, askedElsewhere('decision', stages.map(kind => ({ kind, label: SETS.ideas.labels[kind], text: fixture.texts[kind] ?? '' })))) : undefined,
    };
}

function documentsOf(fixture: ReportFixture): SpecDocument[] {
    const set = SETS[fixture.set];
    const overview: SpecDocument[] = set.overview
        ? [{ type: set.overview.type, label: set.overview.label, fileName: '', filePath: '', exists: true, isCore: true, category: 'core' }]
        : [];
    return overview.concat(set.kinds.map(kind => ({
        type: kind,
        label: set.labels[kind],
        fileName: `${kind}.md`,
        filePath: `/workspace/${set.dir}/${fixture.slug}/${kind}.md`,
        exists: fixture.texts[kind] !== undefined,
        isCore: true,
        category: 'core',
    })));
}

function hostState(fixture: ReportFixture, documentType: string, specs?: LinkedSpec[], sent?: Record<string, string>): { nav: NavState; content: string } {
    const panel = readPanel(fixture);
    const documents = documentsOf(fixture);
    const reports = documents.filter(d => d.filePath);
    const wanted = documents.find(d => d.type === documentType);
    const doc = wanted && (wanted.filePath || panel.page) ? wanted : reports[0];
    const page = doc.type === panel.pageDocument ? panel.page : undefined;
    const nav = mockNavState({
        coreDocs: documents,
        relatedDocs: [],
        currentDoc: doc.type,
        workflowPhase: doc.type,
        taskCompletionPercent: 0,
        isViewingRelatedDoc: false,
        specStatus: 'active',
        activeStep: null,
        currentStep: null,
        stepHistory: {},
        badgeText: panel.badge?.toUpperCase() ?? SETS[fixture.set].fallbackBadge,
        createdDate: null,
        lastUpdatedDate: null,
        specContextName: panel.title,
        titleFromHeading: true,
        branch: null,
        filePath: doc.filePath,
        docTypeLabel: doc.type.charAt(0).toUpperCase() + doc.type.slice(1),
        activityPanelEnabled: false,
        landing: 'document',
        ...(panel.actions.length > 0 ? { reportActions: panel.actions } : {}),
        report: { kind: panel.kind, page, results: panel.results, sent, ...(panel.badgeTone && { badgeTone: panel.badgeTone }), ...(specs && { specs }) },
    });
    const text = (doc.exists && fixture.texts[doc.type]) || '';
    return { nav, content: drawReport(doc.type, text, askedElsewhere(doc.type, reports.map(d => ({ kind: d.type, label: d.label, text: fixture.texts[d.type] ?? '' })))) };
}

export function ReportViewer({ fixture, initialDocument, specs }: { fixture: ReportFixture; initialDocument?: string; specs?: LinkedSpec[] }) {
    const [doc, setDoc] = useState(() => initialDocument ?? readPanel(fixture).defaultDocument);
    const [sent, setSent] = useState<Record<string, string>>({});
    const { nav, content } = hostState(fixture, doc, specs, sent);

    useEffect(() => {
        document.body.dataset.readOnly = 'true';
        setupAnswerActions();
        return () => {
            delete document.body.dataset.readOnly;
            setReportMode(false);
            viewerMode.value = null;
        };
    }, []);

    useEffect(() => {
        const host = window as unknown as { vscode: { postMessage: (msg: unknown) => void } };
        const original = host.vscode.postMessage;
        host.vscode.postMessage = (msg: unknown) => {
            const m = msg as { type?: string; phase?: string; documentType?: string; question?: string; answer?: string };
            if (m?.type === 'reportAnswer') setSent(known => ({ ...known, [questionKey(m.question ?? '')]: m.answer ?? '' }));
            const target = m?.type === 'stepperClick' ? m.phase : m?.type === 'switchDocument' ? m.documentType : undefined;
            if (target && nav.coreDocs.some(d => d.type === target && d.exists)) {
                setDoc(target);
            } else {
                original(msg);
            }
        };
        return () => {
            host.vscode.postMessage = original;
        };
    }, [fixture, doc]);

    viewerMode.value = 'document';
    viewerState.value = null;
    historyEntries.value = [];
    setReportMode(true);
    setHasSpecContext(true);
    setCurrentTask(null);
    setTaskSummaries(null);
    navState.value = nav;
    markdownHtml.value = renderMarkdown(content);

    useEffect(() => {
        const id = requestAnimationFrame(() => {
            showSentAnswers();
            if (nav.report?.page) return;
            applyHighlighting();
            buildToc(
                document.getElementById('content-area'),
                document.getElementById('markdown-content'),
                document.getElementById('spec-toc'),
            );
        });
        return () => cancelAnimationFrame(id);
    }, [content, nav.currentDoc]);

    return (
        <div class="viewer-container">
            <App specStatus="active" />
        </div>
    );
}

export const cartTotalSkipsFirst: ReportFixture = {
    set: 'bugs',
    slug: 'cart-total-skips-first',
    texts: { assessment: cartAssessment, fix: cartFix, test: cartTest },
};

const slugKeepsSpaces: ReportFixture = { set: 'bugs', slug: 'slug-keeps-spaces', texts: { assessment: slugAssessment } };

const cartFixedNotTested: ReportFixture = {
    set: 'bugs',
    slug: 'cart-total-skips-first',
    texts: { assessment: cartAssessment, fix: cartFix },
};

const discountAppliedTwice: ReportFixture = {
    set: 'bugs',
    slug: 'discount-applied-twice',
    texts: { assessment: discountAssessment, fix: discountFix, test: discountTest },
};

const exportDropsHeader: ReportFixture = { set: 'bugs', slug: 'export-drops-header', texts: { assessment: exportAssessment } };

const offlineMode: ReportFixture = {
    set: 'ideas',
    slug: 'offline-mode',
    texts: { intake: offlineIntake, research: offlineResearch },
};

const savedFilters: ReportFixture = {
    set: 'ideas',
    slug: 'saved-filters',
    texts: {
        intake: filtersIntake,
        research: filtersResearch,
        problem: filtersProblem,
        concept: filtersConcept,
        decision: filtersDecision,
    },
};

const bulkArchive: ReportFixture = {
    set: 'ideas',
    slug: 'bulk-archive',
    texts: { intake: archiveIntake, research: archiveResearch, decision: archiveDecision },
};

const sharedLists: ReportFixture = {
    set: 'ideas',
    slug: 'shared-lists',
    texts: {
        intake: listsIntake,
        research: listsResearch,
        problem: listsProblem,
        concept: listsConcept,
        decision: listsDecision,
    },
};

const pausedAtReview: ReportFixture = {
    set: 'bugs',
    slug: 'discount-applied-twice',
    texts: { assessment: discountAssessment },
    engine: {
        runId: '3471d74b',
        workflowId: 'bugfix',
        slug: 'discount-applied-twice',
        status: 'paused',
        workSeconds: 108,
        pausedAt: 'review-assessment',
        steps: [
            { id: 'assess', state: 'done', gate: false, seconds: 108 },
            { id: 'review-assessment', state: 'paused', gate: true },
        ],
    },
};

const recordedInChat: ReportFixture = {
    set: 'bugs',
    slug: 'search-ignores-case',
    texts: { assessment: searchAssessment, fix: searchFix, test: searchTest },
    record: [
        { id: 'assess', state: 'done', seconds: 64, outcome: 'valid' },
        { id: 'fix', state: 'done', seconds: 212, outcome: 'applied' },
        { id: 'test', state: 'done', seconds: 95, outcome: 'partial' },
    ],
};

const reassessed: ReportFixture = {
    ...cartTotalSkipsFirst,
    freshness: { fix: 'stale', test: 'stale' },
};

const partialTest: ReportFixture = {
    set: 'bugs',
    slug: 'search-ignores-case',
    texts: { assessment: searchAssessment, fix: searchFix, test: searchTest },
};

const partialFix: ReportFixture = {
    ...cartFixedNotTested,
    texts: { ...cartFixedNotTested.texts, fix: cartFix.replace('**Status**: applied', '**Status**: partial') },
};

const darkModeExport: ReportFixture = { set: 'ideas', slug: 'dark-mode-export', texts: { decision: darkExportDecision } };

const meta: Meta = {
    title: 'VS Code Extension/Spec Viewer/Report pages',
    excludeStories: ['ReportViewer', 'cartTotalSkipsFirst'],
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'The bug story page and the idea decision page in every state, built from fixture reports ' +
                    'by the same code the extension runs. The rail still opens each raw report.',
            },
        },
    },
};
export default meta;
type Story = StoryObj;

export const BugAssessedOnly: Story = {
    name: 'Bug assessed only',
    render: () => <ReportViewer fixture={slugKeepsSpaces} />,
};

export const BugFixedNotTested: Story = {
    name: 'Bug fixed, not tested',
    render: () => <ReportViewer fixture={cartFixedNotTested} />,
};

const trackedAt = new Date(2026, 9, 1, 10, 4).getTime();
const cartTracked: ReportFixture = {
    ...cartTotalSkipsFirst,
    texts: {
        ...cartTotalSkipsFirst.texts,
        assessment: cartAssessment.replace('**Source**: pasted text', '**Source**: https://github.com/acme/shop/issues/88'),
    },
    writtenAt: { assessment: trackedAt, fix: trackedAt + 39_000, test: trackedAt + 2 * 60_000 },
};

export const BugTrackerAndTimes: Story = {
    name: 'Bug with a tracker link and file times',
    render: () => <ReportViewer fixture={cartTracked} />,
};

export const BugVerified: Story = {
    name: 'Bug verified',
    render: () => <ReportViewer fixture={cartTotalSkipsFirst} />,
};

export const RawAssessmentWithOpenQuestions: Story = {
    name: 'Raw assessment with open questions',
    render: () => <ReportViewer fixture={cartTotalSkipsFirst} initialDocument="assessment" />,
};

export const BugTestFailed: Story = {
    name: 'Bug test failed',
    render: () => <ReportViewer fixture={discountAppliedTwice} />,
};

export const BugClosedInvalid: Story = {
    name: 'Bug closed as invalid',
    render: () => <ReportViewer fixture={exportDropsHeader} />,
};

export const BugPausedAtReview: Story = {
    name: 'Bug paused at review',
    render: () => <ReportViewer fixture={pausedAtReview} />,
};

export const BugRecordedInChat: Story = {
    name: 'Bug, stage times recorded in chat',
    render: () => <ReportViewer fixture={recordedInChat} />,
};

export const BugReassessedOldReports: Story = {
    name: 'Bug re-assessed, old reports',
    render: () => <ReportViewer fixture={reassessed} />,
};

export const BugFixPartial: Story = {
    name: 'Bug fix partial, not tested',
    render: () => <ReportViewer fixture={partialFix} />,
};

export const BugTestPartial: Story = {
    name: 'Bug test partial',
    render: () => <ReportViewer fixture={partialTest} />,
};

export const IdeaAssessing: Story = {
    name: 'Idea assessing',
    render: () => <ReportViewer fixture={offlineMode} />,
};

export const IdeaGo: Story = {
    name: 'Idea go',
    render: () => <ReportViewer fixture={savedFilters} />,
};

export const IdeaGoWithSpec: Story = {
    name: 'Idea go, with the spec made from it',
    render: () => (
        <ReportViewer
            fixture={savedFilters}
            initialDocument="decision"
            specs={[{ name: 'Saved filters stay after a reload', path: '/workspace/specs/042-saved-filters/spec.md' }]}
        />
    ),
};

export const IdeaNeedsClarification: Story = {
    name: 'Idea needs clarification',
    render: () => <ReportViewer fixture={bulkArchive} />,
};

export const IdeaKillFromRationale: Story = {
    name: 'Idea kill, closing from the rationale',
    render: () => <ReportViewer fixture={darkModeExport} />,
};

export const IdeaKill: Story = {
    name: 'Idea kill',
    render: () => <ReportViewer fixture={sharedLists} />,
};
