import type { BugEngineView, BugLead, BugMeta, BugReportName, BugStep, BugStepId, BugStory } from '../../../../src/features/reports/reportPageModel';
import { Inline, Prose } from './fragments';
import { safeUrl } from 'speckit-viewer/core/markdown/inline';
import type { VSCodeApi } from '../types';

declare const vscode: VSCodeApi;

const LEADS: Record<BugLead, string> = {
    assessed: 'Assessed, not fixed yet.',
    'fixed-untested': 'Fixed, not tested yet.',
    verified: 'Fixed and verified.',
    'test-failed': 'The fix did not hold.',
    'test-partial': 'Some checks could not run, so the fix is not confirmed yet.',
    'test-unclear': 'Tested, result unclear.',
    closed: 'Closed without a fix.',
    'in-review': 'Assessed, waiting for your review.',
    stale: 'Assessed again since the fix.',
};

const STEPS: Record<BugStepId, { anchor: string; title: string; stage: string; missing?: string }> = {
    wrong: { anchor: 'what-was-wrong', title: 'What was wrong', stage: 'Assess' },
    changed: { anchor: 'what-changed', title: 'What changed', stage: 'Fix', missing: 'It has not been fixed yet.' },
    verified: { anchor: 'how-it-was-verified', title: 'How it was verified', stage: 'Test', missing: 'It has not been verified yet.' },
};

const MARKS: Record<'done' | 'next' | 'failed' | 'partial', { word: string; icon?: string }> = {
    done: { word: 'Done:' },
    next: { word: 'Next:' },
    failed: { word: 'Failed:', icon: 'close' },
    partial: { word: 'Not complete:', icon: 'remove' },
};

const FIX_STATUS = { applied: 'fix applied', partial: 'fix partly applied', 'not-applied': 'fix not applied' } as const;
const CHECK_RESULT = { pass: 'pass', fail: 'fail', 'not-run': 'not run', skipped: 'skipped' } as const;

/** A Source that is a tracker URL, safe to link. */
function trackerUrl(source: string | undefined): string | undefined {
    const url = source?.trim();
    return url && /^https?:\/\/\S+$/i.test(url) && safeUrl(url) !== '#' ? url : undefined;
}

function metaFacts(meta: BugMeta): string[] {
    const facts: string[] = [];
    const source = trackerUrl(meta.source) ? undefined : meta.source;
    if (meta.reported && source) facts.push(`Reported ${meta.reported} from ${source}`);
    else if (meta.reported) facts.push(`Reported ${meta.reported}`);
    else if (source) facts.push(`Reported from ${source}`);
    if (meta.verdict) facts.push(meta.verdict);
    if (meta.severity) facts.push(`${meta.severity} severity`);
    if (meta.fixStatus) facts.push(FIX_STATUS[meta.fixStatus]);
    return facts;
}

function isEmpty(step: BugStep): boolean {
    return !step.body?.trim() && !step.files?.length && !step.diffs?.length && !step.checks?.length;
}

function FilePath({ path }: { path: string }) {
    const quoted = /^`([^`]+)`$/.exec(path.trim());
    return quoted ? <code>{quoted[1]}</code> : <span>{path}</span>;
}

const CHECK_TONE: Record<string, string | undefined> = {
    pass: 'rp-tone--favourable',
    fail: 'rp-tone--unfavourable',
    skipped: 'rp-tone--skipped',
};

function Row({ name, path, word, tone, note }: { name?: string; path?: string; word?: string; tone?: string; note?: string }) {
    return (
        <li>
            {path ? <FilePath path={path} /> : <Inline md={name ?? ''} />}
            {word ? <span class={tone}><Inline md={word} /></span> : note ? <span /> : null}
            {note ? <Inline md={note} /> : null}
        </li>
    );
}

function Step({ step, nextAction }: { step: BugStep; nextAction?: string }) {
    const { anchor, title, stage, missing } = STEPS[step.id];
    const next = step.state === 'next';
    const mark = step.result ?? (next ? 'next' : 'done');

    return (
        <li class={`rp-step rp-step--${mark}${step.old ? ' rp-step--old' : ''}`}>
            <span class="rp-step__mark" aria-hidden="true">
                {MARKS[mark].icon ? <span class={`codicon codicon-${MARKS[mark].icon}`} /> : mark === 'done' ? '✓' : null}
            </span>
            <span class="sr-only">{MARKS[mark].word}</span>
            {step.when ? <p class="rp-step__when">{`${stage} · ${step.when}${step.old ? ' · old' : ''}`}</p> : null}
            <h2 id={anchor}>{title}</h2>
            {next && isEmpty(step) && missing ? (
                <p class="rp-next">
                    {missing}
                    {nextAction ? (
                        <>
                            {' '}
                            <strong>{nextAction}</strong> in the footer hands this step to your assistant.
                        </>
                    ) : null}
                </p>
            ) : null}
            <Prose md={step.body} />
            {step.files?.length ? (
                <ul class="rp-rows">
                    {step.files.map((file, index) => (
                        <Row key={index} path={file.path} word={file.change} note={file.note} />
                    ))}
                </ul>
            ) : null}
            {step.diffs?.map((diff, index) => (
                <pre key={index} class="code-block" data-language={diff.language || undefined}>
                    <code class={diff.language ? `language-${diff.language}` : undefined}>{diff.code}</code>
                </pre>
            ))}
            {step.checks?.length ? (
                <ul class="rp-rows">
                    {step.checks.map((check, index) => (
                        <Row key={index} name={check.name} word={check.result && CHECK_RESULT[check.result]} tone={check.result && CHECK_TONE[check.result]} note={check.note} />
                    ))}
                </ul>
            ) : null}
        </li>
    );
}

const REPORT_WORDS: Record<string, { title: string; subject: string }> = {
    fix: { title: 'This fix was written for the earlier assessment', subject: 'This fix describes' },
    test: { title: 'This test was written for the earlier assessment', subject: 'This test describes' },
    'fix,test': { title: 'This fix and its test were written for the earlier assessment', subject: 'This fix and its test describe' },
};

function StaleNotice({ stale }: { stale: BugReportName[] }) {
    const words = REPORT_WORDS[stale.join(',')] ?? REPORT_WORDS.fix;
    return (
        <div class="rp-notice" role="note">
            <p class="rp-notice__title">{words.title}</p>
            <p>
                The bug was assessed again. {words.subject} the old diagnosis, so the bug is back in To fix. Run the fix again to replace
                {stale.length > 1 ? ' them' : ' it'}.
            </p>
        </div>
    );
}

function PausedNotice({ paused }: { paused: NonNullable<BugEngineView['paused']> }) {
    return (
        <div class="rp-paused" role="note">
            <p class="rp-paused__title">{`Paused at ${paused.gate}`}</p>
            <p>
                Spec-kit's bug workflow stopped after the assessment so a person checks the diagnosis before any code changes. Read the
                assessment, then approve it to start the fix, or reject it to stop here.
            </p>
            {paused.answerable && paused.resume ? (
                <div class="rp-paused__actions">
                    <button type="button" class="primary" onClick={() => vscode.postMessage({ type: 'reportAction', id: 'bug.approve' })}>
                        Approve and fix
                    </button>
                    <button type="button" class="secondary" onClick={() => vscode.postMessage({ type: 'reportAction', id: 'bug.reject' })}>
                        Reject
                    </button>
                    <span class="rp-paused__note">
                        Each runs <code>{paused.resume}</code> in a terminal, since the gate only takes an answer typed there.
                    </span>
                </div>
            ) : paused.resume ? (
                <p>
                    To continue, run <code>{paused.resume}</code> in a terminal.
                </p>
            ) : null}
        </div>
    );
}

function RunLog({ engine }: { engine: BugEngineView }) {
    return (
        <>
            <h2 id="run-log">Run log</h2>
            <p class="rp-meta">
                {engine.source === 'record'
                    ? "Times from Companion's record of the bug commands"
                    : `Times from spec-kit's run log, workflow ${engine.workflow}, run ${engine.runId}`}
            </p>
            <ol class="rp-runlog">
                {engine.steps.map((step, index) => (
                    <li key={index} class={`rp-runlog__step rp-runlog__step--${step.state}`}>
                        <span>{step.label}</span>
                        <span>{step.detail}</span>
                    </li>
                ))}
            </ol>
        </>
    );
}

export function BugStoryPage({ story }: { story: BugStory }) {
    const facts = metaFacts(story.meta ?? {});
    const tracker = trackerUrl(story.meta?.source);
    const steps = story.lead === 'closed' ? story.steps.slice(0, 1) : story.steps;
    const firstNext = steps.find(step => step.state === 'next');
    const risks = story.risks ?? [];

    return (
        <>
            <p class="rp-lead">
                <strong>{LEADS[story.lead]}</strong>
            </p>
            {story.engine?.paused ? <PausedNotice paused={story.engine.paused} /> : null}
            {story.stale?.length ? <StaleNotice stale={story.stale} /> : null}
            {facts.length || tracker ? (
                <p class="rp-meta">
                    {facts.join(' · ')}
                    {tracker ? (
                        <>
                            {facts.length ? ' · ' : ''}
                            <a class="rp-meta__link" href={tracker} title={tracker}>Tracker</a>
                        </>
                    ) : null}
                </p>
            ) : null}
            <ol class="rp-line">
                {steps.map(step => (
                    <Step key={step.id} step={step} nextAction={step === firstNext ? story.nextAction : undefined} />
                ))}
            </ol>
            {story.engine?.steps.length ? <RunLog engine={story.engine} /> : null}
            {risks.length ? (
                <>
                    <h2 id="risks-and-open-questions">Risks and open questions</h2>
                    <ul>
                        {risks.map((risk, index) => (
                            <li key={index}>
                                <Inline md={risk} />
                            </li>
                        ))}
                    </ul>
                </>
            ) : null}
        </>
    );
}
