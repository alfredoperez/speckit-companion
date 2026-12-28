import { requirementsCheckLine } from '../../core/requirementsCheck';
import type { ComponentChildren } from 'preact';
import type { ViewerState, ViewerCoverageRow, ViewerVerification } from '../../contract';
import { formatElapsed, formatAbsolute } from '../../core/relativeTime';
import { LivingSpecLinks, livingSpecChips } from './cards/LivingSpecsCard';
import { checkCounts, checkOutcome, checkResultLine, checksSummary, outputLines } from '../../core/checkResults';
import { coverageState, isTraced } from '../../core/coverageState';
import { STEP_NAMES } from '../../contract/specContext';
import { safeUrl } from '../../core/markdown/inline';
import { renderRequest } from '../../core/markdown/ledger/request';
import { slugForId } from '../../core/markdown/ledger/primitives';
import { docOfId, resolveLedgerRefs } from '../ledgerRefs';
import { onAction } from '../host';
import { runIsLive } from '../signals';


/**
 * The Overview's sections, ordered by what a future session needs:
 * Intent → Expectations → Verified → Decisions → Coverage. Each renders only
 * when its data exists; ActivityPanel composes them.
 */

const CONSTRAINT_PREFIX = 'constraint: ';
const AREA_PREFIX = 'area: ';
// The canonical step order, imported rather than restated — this was one of
// three copies that had to be found and edited to add a step.
const PHASE_ORDER: readonly string[] = STEP_NAMES;

function phaseNames(state: ViewerState): string[] {
    const keys = Object.keys(state.stepHistory ?? {});
    const known = PHASE_ORDER.filter(step => keys.includes(step));
    return [...known, ...keys.filter(step => !PHASE_ORDER.includes(step))];
}

function capitalize(phase: string): string {
    return phase.charAt(0).toUpperCase() + phase.slice(1);
}

/** The phase a fold collapsed into: the nearest earlier non-folded phase. */
function foldAnchor(phases: string[], stepHistory: ViewerState['stepHistory'], index: number): string | null {
    for (let i = index - 1; i >= 0; i--) {
        if (stepHistory[phases[i]!]?.folded !== true) return phases[i]!;
    }
    return null;
}

/** Compact lifecycle signal for the top of Overview; task events stay in Run Log. */
export function OverviewTiming({ state }: { state: ViewerState }) {
    const phases = phaseNames(state);
    if (phases.length === 0) return null;
    const round = waitingRound(state.converge);

    const timing = state.timing;
    const complete = timing?.complete === true && timing.elapsedMs !== undefined;
    const summary = complete
        ? `${formatElapsed(timing.elapsedMs!)} active`
        : timing
            ? `Time recorded for ${timing.measuredPhases} of ${timing.expectedPhases} steps`
            : 'No time recorded';

    return (
        <section class="dossier-timing" aria-label="Steps">
            <div class="dossier-timing__head">
                <span class="dossier-kicker">Steps</span>
                {summary && <strong>{summary}</strong>}
            </div>
            <div class="dossier-timing__phases" role="list">
                {phases.map((phase, index) => {
                    const entry = state.stepHistory[phase]!;
                    const pill = phase === 'converge' ? convergePill(state.converge) : null;
                    if (pill) {
                        return (
                            <div
                                key={phase}
                                role="listitem"
                                class={`dossier-timing__phase dossier-timing__converge is-${pill.tone}`}
                            >
                                {index > 0 && <span class="dossier-timing__connector" aria-hidden="true" />}
                                <span class="dossier-timing__pill">
                                    <LoopIcon />
                                    <span class="dossier-timing__name">Converge</span>
                                    <span class="dossier-timing__duration">{pill.label}</span>
                                </span>
                            </div>
                        );
                    }
                    const inFlight = entry.completedAt === null;
                    const folded = entry.folded === true;
                    const anchor = folded ? foldAnchor(phases, state.stepHistory, index) : null;
                    const duration = !folded && entry.durationTrusted && entry.completedAt
                        ? formatElapsed(Date.parse(entry.completedAt) - Date.parse(entry.startedAt))
                        : null;
                    return (
                        <div
                            key={phase}
                            role="listitem"
                            class={`dossier-timing__phase${inFlight ? ' is-in-flight' : ''}${inFlight && runIsLive.value ? ' is-live' : ''}${folded ? ' is-folded' : ''}`}
                        >
                            {index > 0 && <span class="dossier-timing__connector" aria-hidden="true" />}
                            <span class="dossier-timing__dot" aria-hidden="true" />
                            <span class="dossier-timing__name">{capitalize(phase)}</span>
                            {folded && (
                                <span class="dossier-timing__duration dossier-timing__duration--folded">
                                    {anchor ? `done with ${capitalize(anchor)}` : 'done with another step'}
                                </span>
                            )}
                            {duration && <span class="dossier-timing__duration">{duration}</span>}
                        </div>
                    );
                })}
                {round && (
                    <div key="implement-round" role="listitem" class="dossier-timing__phase is-waiting">
                        <span class="dossier-timing__connector" aria-hidden="true" />
                        <span class="dossier-timing__dot" aria-hidden="true" />
                        <span class="dossier-timing__name">Implement</span>
                        <span class="dossier-timing__duration">{round}</span>
                    </div>
                )}
            </div>
        </section>
    );
}

/** Recorded text with its `code` spans drawn as code, as the documents draw them. */
function prose(text: string): ComponentChildren {
    return text.split(/`([^`]+)`/).map((part, i) => (i % 2 ? <code key={i} class="dossier-code">{part}</code> : part));
}

function plural(n: number, word: string): string {
    return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function LoopIcon() {
    return (
        <svg class="dossier-timing__loop" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <path d="M13 8a5 5 0 1 1-1.5-3.6" />
            <path d="M13 2.5v2.5h-2.5" />
        </svg>
    );
}

type Converge = NonNullable<ViewerState['converge']>;

export function convergePill(c:ViewerState['converge']): { tone: 'gaps' | 'clean'; label: string } | null {
    if (!c) return null;
    const latest = c.passes[c.passes.length - 1]!;
    if (c.outcome === 'gaps') {
        const gaps = plural(latest.addedIds.length, 'gap');
        return { tone: 'gaps', label: latest.durationMs !== undefined ? `${formatElapsed(latest.durationMs)} · ${gaps}` : gaps };
    }
    if (c.outcome === 'clean') {
        return { tone: 'clean', label: c.passCount > 1 ? `${c.passCount} passes · nothing missing` : 'nothing missing' };
    }
    return null;
}

/** The implement round converge sent the spec back to, while its added tasks are open. */
export function waitingRound(c:ViewerState['converge']): string | null {
    if (!c || c.outcome !== 'gaps' || c.openAdded === 0) return null;
    const round = c.passes.filter(p => p.outcome === 'gaps').length + 1;
    const done = c.addedTasks.length - c.openAdded;
    return done === 0 ? `round ${round}, waiting` : `round ${round}, ${done} of ${c.addedTasks.length}`;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth'];

function addedRange(ids: string[]): string {
    if (ids.length <= 1) return ids[0] ?? '';
    if (ids.length === 2) return `${ids[0]} and ${ids[1]}`;
    return `${ids[0]} to ${ids[ids.length - 1]}`;
}

function passLine(p: Converge['passes'][number]): string {
    if (p.outcome === 'gaps') return `${plural(p.addedIds.length, 'gap')}, added as ${addedRange(p.addedIds)}`;
    if (p.outcome === 'clean') return 'nothing added';
    if (p.outcome === 'running') return 'running';
    return 'not recorded';
}

/** Who a record names, in the words a reader uses. */
function who(by: string): string {
    if (by === 'ai' || by === 'agent') return 'the assistant';
    return by === 'extension' ? 'SpecKit Companion' : by;
}

function completedLine(at: string, by: string): string {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return `recorded by ${who(by)}`;
    const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${date} at ${time}, recorded by ${who(by)}`;
}

/** What the latest converge pass found: the tasks it added, or a clean finish. */
export function ConvergeCard({ state }: { state: ViewerState }) {
    const c = state.converge;
    if (!c) return null;

    if (c.outcome === 'gaps' && c.addedTasks.length > 0) {
        const n = c.addedTasks.length;
        return (
            <section class="dossier-converge dossier-converge--gaps" aria-label="Converge result">
                <p class="dossier-kicker">{`CONVERGE FOUND ${n} GAP${n === 1 ? '' : 'S'}`}</p>
                <p class="dossier-converge__lead">
                    Converge checked the code against the spec, plan and tasks, and added these to the end of tasks.md. The spec did not change. Implement them, and converge runs again.
                </p>
                <ul class="dossier-converge__tasks">
                    {c.addedTasks.map(t => (
                        <li key={t.id} class={t.checked ? 'is-done' : undefined}>
                            <code>{t.id}</code>
                            <span>{prose(t.title)}</span>
                        </li>
                    ))}
                </ul>
            </section>
        );
    }

    if (c.outcome === 'clean' && state.status === 'completed') {
        const which = c.passCount > 1 ? `The ${ORDINALS[c.passCount - 1] ?? 'last'} converge pass` : 'Converge';
        return (
            <section class="dossier-converge" aria-label="Converge result">
                <p class="dossier-kicker">CONVERGE FOUND NOTHING MISSING</p>
                <p class="dossier-converge__lead">
                    {`${which} checked the code against the spec, plan and tasks. The spec is completed.`}
                </p>
                <dl class="dossier-converge__passes">
                    {c.passes.map(p => (
                        <div key={p.index}>
                            <dt>{`PASS ${p.index}`}</dt>
                            <dd>{passLine(p)}</dd>
                        </div>
                    ))}
                    {c.completedBy && (
                        <div>
                            <dt>COMPLETED</dt>
                            <dd>{completedLine(c.completedBy.at, c.completedBy.by)}</dd>
                        </div>
                    )}
                </dl>
            </section>
        );
    }

    return null;
}

function sizingLine(c: NonNullable<ViewerState['classification']>): string {
    const parts: string[] = [];
    if (typeof c.projectedFiles === 'number') parts.push(plural(c.projectedFiles, 'file'));
    if (typeof c.projectedTasks === 'number') parts.push(plural(c.projectedTasks, 'task'));
    const expected = parts.length > 0 ? `, about ${parts.join(' and ')} expected` : '';
    return capitalize(c.verdict) + expected;
}

/** A ticket URL becomes a link, a folder path opens that idea's page, and an id such as TODO-42 stays text. */
function SourceValue({ source, isIdea }: { source: string; isIdea?: boolean }) {
    const url = source.trim();
    if (/^https?:\/\//i.test(url) && safeUrl(url) !== '#') {
        return <a class="dossier-intent__source-link" href={url} title={url}>{url}</a>;
    }
    if (isIdea) {
        return (
            <button type="button" class="dossier-intent__source-link" onClick={() => onAction({ type: 'openIdea', folder: url })}>
                {url}
            </button>
        );
    }
    return <>{source}</>;
}

export function SectionHead({ title, count, tone }: {
    title: ComponentChildren;
    count?: string;
    tone?: 'good' | 'warn' | 'bad';
}) {
    return (
        <header class="dossier-section__head">
            <h2 class="dossier-section__title">{title}</h2>
            {count && (
                <span class={`dossier-count${tone ? ` dossier-count--${tone}` : ''}`}>{count}</span>
            )}
        </header>
    );
}

export function IntentSection({ state }: { state: ViewerState }) {
    const { intent, request, approach, context, classification, source, amendments, workflowName, noEarlierSpec } = state;
    const areas = (context ?? []).filter(item => item.startsWith(AREA_PREFIX)).map(item => item.slice(AREA_PREFIX.length));
    // An area can run to several lines, so a longer list opens on a click; a second one is not worth it.
    const shownAreas = areas.length === 2 ? 2 : 1;
    const livingSpecs = state.livingSpecs;
    const livingSpecsCount = livingSpecs ? livingSpecChips(livingSpecs).length : 0;
    const hasTiming = phaseNames(state).length > 0;
    const origin = Boolean(source || amendments?.length || workflowName || noEarlierSpec);
    const hasIntentContent = Boolean(intent || request || approach || areas.length > 0 || classification || origin || livingSpecsCount > 0);
    if (!hasIntentContent && !hasTiming) return null;

    return (
        <section class="dossier-intent" aria-label={hasIntentContent ? 'Intent' : 'Steps'}>
            {hasIntentContent && <p class="dossier-kicker">Intent</p>}
            {intent && <p class="dossier-intent__statement">{prose(intent)}</p>}
            {request && (
                <div class="dossier-intent__request" ref={(el) => { if (el) resolveLedgerRefs(el); }} dangerouslySetInnerHTML={{ __html: renderRequest(request) }} />
            )}
            <OverviewTiming state={state} />
            <ConvergeCard state={state} />
            {(approach || areas.length > 0 || classification || origin || livingSpecsCount > 0) && (
                <div class="dossier-intent__meta">
                    {(approach || (livingSpecs && livingSpecsCount > 0)) && (
                        <div class="dossier-intent__approach">
                            {approach && (
                                <>
                                    <span class="dossier-meta-label">Approach</span>
                                    <p>{prose(approach)}</p>
                                </>
                            )}
                            {livingSpecs && livingSpecsCount > 0 && (
                                <div class="dossier-intent__living-specs">
                                    <span class="dossier-meta-label">Living specs</span>
                                    <LivingSpecLinks livingSpecs={livingSpecs} />
                                </div>
                            )}
                        </div>
                    )}
                    {(areas.length > 0 || classification || origin) && (
                        <div class="dossier-intent__context">
                            {source && (
                                <>
                                    <span class="dossier-meta-label">Source</span>
                                    <p><SourceValue source={source} isIdea={state.sourceIsIdea} /></p>
                                </>
                            )}
                            {amendments && amendments.length > 0 && (
                                <>
                                    <span class="dossier-meta-label">Amended</span>
                                    <p>{`${amendments.length} ${amendments.length === 1 ? 'time' : 'times'} · last: `}{prose(amendments[amendments.length - 1]?.what ?? '')}</p>
                                </>
                            )}
                            {workflowName && (
                                <>
                                    <span class="dossier-meta-label">Workflow</span>
                                    <p>{workflowName}</p>
                                </>
                            )}
                            {noEarlierSpec && (
                                <>
                                    <span class="dossier-meta-label">Earlier spec</span>
                                    <p>None found</p>
                                </>
                            )}
                            {areas.length > 0 && (
                                <>
                                    <span class="dossier-meta-label">{areas.length === 1 ? 'Working area' : 'Working areas'}</span>
                                    {areas.slice(0, shownAreas).map(area => <p key={area}>{breakAtSlashes(area)}</p>)}
                                    {areas.length > shownAreas && (
                                        <details class="dossier-more">
                                            <summary>and {areas.length - shownAreas} more</summary>
                                            {areas.slice(shownAreas).map(area => <p key={area}>{breakAtSlashes(area)}</p>)}
                                        </details>
                                    )}
                                </>
                            )}
                            {classification && (
                                <>
                                    <span class="dossier-meta-label">Size</span>
                                    <p>{sizingLine(classification)}</p>
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export function ExpectationsSection({ state }: { state: ViewerState }) {
    const constraints = (state.context ?? [])
        .filter(item => item.startsWith(CONSTRAINT_PREFIX))
        .map(item => item.slice(CONSTRAINT_PREFIX.length));
    const outOfScope = state.expectations ?? [];
    if (constraints.length === 0 && outOfScope.length === 0) return null;

    return (
        <section class="dossier-section" aria-label="Scope">
            <SectionHead
                title="Scope"
                count={String(constraints.length + outOfScope.length)}
            />
            <div class="dossier-fence-grid">
                {constraints.length > 0 && (
                    <div class="dossier-fence dossier-fence--scope">
                        <h3>Must stay true</h3>
                        <ul>
                            {constraints.map(item => <li key={item}>{prose(item)}</li>)}
                        </ul>
                    </div>
                )}
                {outOfScope.length > 0 && (
                    <div class="dossier-fence dossier-fence--out">
                        <h3>Left out on purpose</h3>
                        <ul>
                            {outOfScope.map(item => <li key={item}>{prose(item)}</li>)}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}

/** How the requirements check ran, and what the author is least sure about. */
function CloseOutLines({ state }: { state: ViewerState }) {
    const check = state.requirementsCheck;
    if (!check && !state.leastSure) return null;
    return (
        <div class="dossier-closeout">
            {check && (
                <p>
                    <b>Requirements check</b> {requirementsCheckLine(check)}
                </p>
            )}
            {state.leastSure && <p><b>Least sure about</b> {prose(state.leastSure)}</p>}
        </div>
    );
}

export function VerifiedSection({ state }: { state: ViewerState }) {
    const items = state.verified ?? [];
    // A depth line alone would read as verification, so it waits for a check.
    const risk = items.length > 0 ? state.risk : undefined;
    if (items.length === 0 && !state.requirementsCheck && !state.leastSure) return null;
    // Derived means something other than the agent produced the outcome. Everything written
    // before that field existed was the agent's own account, so an absent source is a claim
    // rather than an unknown, and rendering the two alike is what let a sentence wear a check.
    const checked = items.filter(v => v.source === 'derived');
    const reported = items.filter(v => v.source !== 'derived');
    const { failed, passed } = checkCounts(items);
    const stale = checked.some(v => (v.changedSince ?? 0) > 0);
    const raisedBy = risk?.raised && who(risk.raised.by);
    const depth = risk && (risk.raised
        ? `Review depth: ${risk.tier} · raised by ${raisedBy}: "${risk.raised.reason}"`
        : `Review depth: ${risk.tier}`);
    const depthLine = risk && (
        <p
            class={`dossier-depth dossier-depth--${risk.tier}`}
            title={risk.reasons.length > 0 ? risk.reasons.join('; ') : undefined}
        >{depth}</p>
    );

    return (
        <section class="dossier-section" aria-label="Checks">
            <SectionHead
                title="Checks"
                count={items.length > 0 ? checksSummary(items) : undefined}
                tone={failed > 0 ? 'bad' : stale ? 'warn' : passed > 0 ? 'good' : undefined}
            />
            {depthLine}
            <CloseOutLines state={state} />
            {checked.length > 0 && <EvidenceRows items={checked} />}
            {reported.length > 0 && (
                <>
                    {checked.length > 0 && (
                        <p class="dossier-evidence__label">Reported by the assistant</p>
                    )}
                    <EvidenceRows items={reported} />
                </>
            )}
        </section>
    );
}

/** Lets a long path wrap after a slash, so a narrow column does not cut a file name in two. */
function breakAtSlashes(text: string): ComponentChildren {
    return text.split(/(?<=\/)/).map((part, i) => i === 0 ? part : [<wbr />, part]);
}

const MARKS = { failed: '✕', passed: '✓', ran: '?', warn: '⚠', reported: '\u201D' };

/** What the command printed. */
function CheckOutput({ check }: { check: ViewerVerification }) {
    const outcome = checkOutcome(check);
    // Recorded in place of output when the command printed nothing.
    if (!check.result || (outcome !== 'reported' && /^(no output|exit -?\d+)$/.test(check.result))) return null;
    if (outcome === 'reported' || outcome === 'ran') return <p>{check.result}</p>;
    return <pre class="dossier-evidence__output">{outputLines(check.result).join('\n')}</pre>;
}

function EvidenceRows({ items }: { items: ViewerVerification[] }) {
    return (
        <div class="dossier-evidence">
            {items.map((v, i) => {
                const outcome = checkOutcome(v);
                const claimed = outcome === 'reported';
                // The opened row already says the exit code.
                const warnings = (v.warnings ?? []).filter(w => claimed || !/^exited -?\d+$/.test(w));
                const look = warnings.length > 0 && outcome !== 'failed' ? 'warn' : outcome;
                const line = checkResultLine(v);
                const changed = !claimed ? v.changedSince ?? 0 : 0;
                const isStale = changed > 0;
                const atLine = !claimed && v.commit
                    ? isStale
                        ? `at ${v.commit}, ${changed} ${changed === 1 ? 'file' : 'files'} changed since`
                        : `at ${v.commit}`
                    : undefined;
                const facts = [outcome === 'failed' && `exit code ${v.exitCode}`, atLine].filter(Boolean).join(' · ');
                const rowClass = claimed
                    ? 'dossier-evidence__row dossier-evidence__row--claimed'
                    : isStale
                        ? 'dossier-evidence__row dossier-evidence__row--stale'
                        : 'dossier-evidence__row';
                const hasMore = Boolean(v.command || facts || v.result || warnings.length > 0);
                const summary = (
                    <>
                        <span class={`dossier-check dossier-check--${look}`} aria-hidden="true">{look === 'ran' && v.result ? '–' : MARKS[look]}</span>
                        <h3>
                            {prose(v.what)}
                            {isStale && <span class="dossier-evidence__stale">OUT OF DATE</span>}
                        </h3>
                        <span class="dossier-evidence__result">
                            {line ? <><b class={`dossier-evidence__word is-${outcome}`}>{line.word}</b>{line.rest}</> : v.result}
                        </span>
                    </>
                );
                if (!hasMore) return <div class={rowClass} key={i}><div class="dossier-evidence__line">{summary}</div></div>;
                return (
                    <details class={rowClass} key={i}>
                        <summary class="dossier-evidence__line">
                            {summary}
                            <span class="codicon codicon-chevron-right" aria-hidden="true" />
                        </summary>
                        <div class="dossier-evidence__body">
                            {(v.command || facts) && (
                                <p class="dossier-evidence__ran">
                                    {v.command && <code>{breakAtSlashes(v.command)}</code>}
                                    {facts && <span class="dossier-evidence__at">{facts}</span>}
                                </p>
                            )}
                            <CheckOutput check={v} />
                            {warnings.length > 0 && (
                                <p class="dossier-evidence__warnings">{warnings.join('; ')}</p>
                            )}
                        </div>
                    </details>
                );
            })}
        </div>
    );
}

const DECISIONS_SHOWN = 3;

/** The first `shown` items and the rest, or every item when the rest is too short to be worth a click. */
function fold<T>(items: T[], shown: number): [T[], T[]] {
    return items.length - shown <= 3 ? [items, []] : [items.slice(0, shown), items.slice(shown)];
}

const CONCERNS_SHOWN = 5;

function ConcernRows({ items }: { items: NonNullable<ViewerState['concerns']> }) {
    const sourced = items.some(c => c.task || c.step);
    return (
        <ul class={`dossier-concerns${sourced ? ' dossier-concerns--sourced' : ''}`}>
            {items.map((c, i) => (
                <li key={i}>
                    {sourced && <span class="dossier-concerns__from">{c.task ? <IdRef id={c.task} /> : c.step && capitalize(c.step)}</span>}
                    <div>
                        <p>{prose(c.note)}</p>
                        {c.resolved && <p><b>Solved</b> {prose(c.resolved.how)}</p>}
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** What the run left in doubt, with the solved ones folded. */
export function ConcernsSection({ state }: { state: ViewerState }) {
    const open = (state.concerns ?? []).filter(c => !c.resolved);
    const solved = (state.concerns ?? []).filter(c => c.resolved);
    if (open.length + solved.length === 0) return null;
    const [first, rest] = fold(open, CONCERNS_SHOWN);
    return (
        <section class="dossier-section" aria-label="Concerns">
            <SectionHead
                title="Concerns"
                count={[open.length > 0 && `${open.length} open`, solved.length > 0 && `${solved.length} solved`].filter(Boolean).join(' · ')}
                tone={open.length > 0 ? 'warn' : 'good'}
            />
            {first.length > 0 && <ConcernRows items={first} />}
            {rest.length > 0 && (
                <details class="dossier-more">
                    <summary>Show {rest.length} more concerns</summary>
                    <ConcernRows items={rest} />
                </details>
            )}
            {solved.length > 0 && (
                <details class="dossier-more">
                    <summary>Show {solved.length} solved</summary>
                    <ConcernRows items={solved} />
                </details>
            )}
        </section>
    );
}

function whoWhen(by?: string, at?: string): string[] {
    const when = at ? formatAbsolute(at) : '';
    return [by && `decided by ${who(by)}`, when && when !== 'unknown' ? when : undefined].filter((x): x is string => Boolean(x));
}

function Decision({ d, num }: { d: NonNullable<ViewerState['decisions']>[number]; num: number }) {
    const answered = d.by ? whoWhen(d.by, d.at) : [];
    const heading = <h3>{prose(d.decision)}</h3>;
    return (
        <article class="dossier-decision">
            <span class="dossier-decision__num" aria-hidden="true">
                {/^D\d+$/.test(d.id ?? '') ? d.id : num}
            </span>
            <div>
                {answered.length > 0 ? (
                    <div class="dossier-decision__head">
                        {heading}
                        <span class="dossier-decision__meta">{answered.join(' · ')}</span>
                    </div>
                ) : heading}
                {d.why && <p><b>Why</b> {prose(d.why)}</p>}
                {d.rejected && <p class="dossier-decision__rejected"><b>Turned down</b> {prose(d.rejected)}</p>}
                {d.earlier && d.earlier.length > 0 && (
                    <ul class="dossier-decision__earlier">
                        {d.earlier.map((e, i) => (
                            <li key={i}>
                                <s>{prose(e.decision)}</s>
                                <span class="dossier-decision__meta">
                                    {['before', ...whoWhen(e.by, e.at)].join(' · ')}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </article>
    );
}

function DecisionList({ items }: { items: NonNullable<ViewerState['decisions']> }) {
    const [first, rest] = fold(items, DECISIONS_SHOWN);
    return (
        <>
            <div class="dossier-decisions">
                {first.map((d, i) => (
                    <Decision key={i} d={d} num={i + 1} />
                ))}
            </div>
            {rest.length > 0 && (
                <details class="dossier-more">
                    <summary>Show {rest.length} more decisions</summary>
                    <div class="dossier-more__body">
                        {rest.map((d, i) => (
                            <Decision key={i} d={d} num={DECISIONS_SHOWN + i + 1} />
                        ))}
                    </div>
                </details>
            )}
        </>
    );
}

export function DecisionsSection({ state }: { state: ViewerState }) {
    const items = state.decisions;
    if (!items || items.length === 0) return null;
    return (
        <section class="dossier-section" aria-label="Decisions">
            <SectionHead
                title="Decisions"
                count={String(items.length)}
            />
            <DecisionList items={items} />
        </section>
    );
}

/** The decisions of each spec this one extends or replaces, under that spec's name. */
export function EarlierDecisionsSection({ state }: { state: ViewerState }) {
    return (
        <>
            {state.earlierDecisions?.map(spec => (
                <section class="dossier-section" aria-label={`Earlier decisions from ${spec.name}`} key={spec.folder}>
                    <SectionHead
                        title={
                            <>
                                Decisions from{' '}
                                <button type="button" class="dossier-intent__source-link" data-folder={spec.folder} onClick={() => onAction({ type: 'openSpecFolder', folder: spec.folder })}>
                                    {spec.name}
                                </button>
                                , which this spec {spec.relation === 'extends' ? 'extends' : 'replaces'}
                            </>
                        }
                        count={String(spec.decisions.length)}
                    />
                    <DecisionList items={spec.decisions} />
                </section>
            ))}
        </>
    );
}

const COVERAGE_SHOWN = 6;
const TASK_CHIPS_SHOWN = 3;

/** An id on the Overview: a chip when a document of the spec holds its row, plain text when none does. A host that drew this as text links it later. */
function IdRef({ id }: { id: string }) {
    const doc = docOfId(id);
    if (!doc) return <a class="lg-id" data-ref={id}>{id}</a>;
    return <a class="lg-chip" href={`#${slugForId(id)}`} data-ref={id} data-to={doc}>{id}</a>;
}

function CoverageRow({ row }: { row: NonNullable<ViewerState['coverage']>[number] }) {
    // One hidden task would take the room of its own chip.
    const tasks = row.tasks.length === TASK_CHIPS_SHOWN + 1 ? row.tasks : row.tasks.slice(0, TASK_CHIPS_SHOWN);
    const hidden = row.tasks.slice(tasks.length);
    return (
        <article class="dossier-coverage__row">
            <div class="dossier-coverage__req">
                <div><IdRef id={row.req} /></div>
                {row.title && <span>{prose(row.title)}</span>}
                {row.weak && <span class="dossier-coverage__assumes">its test missed a bug put there on purpose</span>}
                {row.assumes && <span class="dossier-coverage__assumes">{row.assumes}</span>}
            </div>
            <div class="dossier-coverage__tasks">
                {tasks.map(task => <IdRef key={task} id={task} />)}
                {hidden.length > 0 && (
                    <span title={hidden.join(', ')}>
                        <span aria-hidden="true">+{hidden.length}</span>
                        <span class="sr-only">{hidden.join(', ')}</span>
                    </span>
                )}
            </div>
            <div class={coverageStateClass(row)}>
                <i aria-hidden="true" /> {coverageStateLabel(row)}
            </div>
        </article>
    );
}

/**
 * Three states, not two. A named test that is not on disk is the case this table
 * used to render exactly like a real one — and it is worse than no test at all,
 * because it reads as coverage that exists.
 */
function coverageStateClass(row: ViewerCoverageRow): string {
    return `dossier-coverage__state is-${{ missing: 'missing', weak: 'weak', tested: 'traced', assumed: 'assumed', untraced: 'untraced' }[coverageState(row)]}`;
}

function coverageStateLabel(row: ViewerCoverageRow): string {
    if (coverageState(row) === 'assumed') { return 'Assumed'; }
    if (coverageState(row) === 'weak') { return 'Weak'; }
    const missing = row.missingTests?.length ?? 0;
    if (missing) {
        return missing === row.tests.length
            ? `${missing} test${missing === 1 ? '' : 's'} not found`
            : `${row.tests.length - missing} of ${row.tests.length} found`;
    }
    return row.tests.length > 0
        ? `${row.tests.length} test${row.tests.length === 1 ? '' : 's'}`
        : 'No test linked';
}

export function CoverageSection({ state }: { state: ViewerState }) {
    const rows = state.coverage;
    if (!rows || rows.length === 0) return null;

    const traced = rows.filter(isTraced).length;
    // The section used to hide itself when nothing was traced, on the reasoning
    // that a bare zero reads as failure when the pipeline simply never mapped
    // tests. But the header strip goes on showing "0 of N traced" two inches
    // above, so the page reported the zero and hid the explanation at once. Zero
    // requirements traced is not an unknown — it is the most important finding
    // the page can carry, so it is stated.
    // Untraced requirements lead — the gaps are the signal.
    const ordered = [
        ...rows.filter(r => coverageState(r) === 'untraced'),
        ...rows.filter(r => coverageState(r) === 'weak'),
        ...rows.filter(r => coverageState(r) === 'assumed'),
        ...rows.filter(r => { const k = coverageState(r); return k === 'tested' || k === 'missing'; }),
    ];
    const [first, rest] = fold(ordered, COVERAGE_SHOWN);

    return (
        <section class="dossier-section" aria-label="Requirements">
            <SectionHead
                title="Requirements"
                count={`${traced} of ${rows.length} covered`}
                tone={rows.every(r => coverageState(r) === 'tested') ? 'good' : 'warn'}
            />
            <div class="dossier-coverage__head" aria-hidden="true">
                <span>Requirement</span><span>Tasks</span><span>Tests</span>
            </div>
            <div class="dossier-coverage">
                {first.map(row => <CoverageRow key={row.req} row={row} />)}
            </div>
            {rest.length > 0 && (
                <details class="dossier-more">
                    <summary>Show {rest.length} more requirements</summary>
                    <div class="dossier-coverage">
                        {rest.map(row => <CoverageRow key={row.req} row={row} />)}
                    </div>
                </details>
            )}
        </section>
    );
}
