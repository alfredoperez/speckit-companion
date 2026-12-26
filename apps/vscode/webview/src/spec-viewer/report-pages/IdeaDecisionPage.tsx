import type { IdeaClosing, IdeaDecision, LinkedSpec } from '../../../../src/features/reports/reportPageModel';
import type { VSCodeApi } from '../types';
import { handoffRows } from '../../../../src/features/reports/handoffRows';
import { scaleWord } from '../../../../src/features/reports/scale';
import { Inline, Prose } from './fragments';

function capitalise(word: string): string {
    return word.charAt(0).toUpperCase() + word.slice(1);
}

function Closing({ closing }: { closing: IdeaClosing }) {
    if (closing.verdict === 'go') {
        if (!closing.fields.length) return null;
        return (
            <>
                <h2 id="handoff">Handoff</h2>
                <dl class="rp-defs">
                    {handoffRows(closing.fields).map((field, index) => (
                        <div key={index}>
                            <dt>{field.term}</dt>
                            <dd>
                                <Prose md={field.text} />
                            </dd>
                        </div>
                    ))}
                </dl>
            </>
        );
    }
    if (closing.verdict === 'needs-clarification') {
        if (!closing.questionCount && !closing.revisit) return null;
        return (
            <>
                <h2 id="what-is-blocking" data-toc="What is blocking">
                    What is blocking
                    {closing.questionCount > 0 && <> <span class="lg-heading-count">{closing.questionCount}</span></>}
                </h2>
                {closing.questionsHtml && <div dangerouslySetInnerHTML={{ __html: closing.questionsHtml }} />}
                {closing.revisit && <p>Revisit the {capitalise(closing.revisit)} stage.</p>}
            </>
        );
    }
    if (!closing.trigger.trim()) return null;
    if (closing.fromRationale) {
        return (
            <>
                <h2 id="why-it-stopped">Why it stopped</h2>
                <Prose md={closing.trigger} />
            </>
        );
    }
    return (
        <>
            <h2 id="revisit-trigger">Revisit trigger</h2>
            <Prose md={closing.trigger} />
        </>
    );
}

declare const vscode: VSCodeApi;

function SpecsFromIdea({ specs }: { specs: LinkedSpec[] }) {
    return (
        <>
            <h2 id="specs-from-this-idea">Specs made from this idea</h2>
            <ul class="rp-specs">
                {specs.map(spec => (
                    <li key={spec.path}>
                        <button
                            type="button"
                            class="rp-specs__link"
                            onClick={() => vscode.postMessage({ type: 'openFile', filename: spec.path })}
                        >
                            {spec.name}
                        </button>
                    </li>
                ))}
            </ul>
        </>
    );
}

export function IdeaDecisionPage({ decision, specs }: { decision: IdeaDecision; specs?: LinkedSpec[] }) {
    const lead = [decision.opening, decision.lead].filter(Boolean).join(' ');
    return (
        <>
            {decision.strip && <div dangerouslySetInnerHTML={{ __html: decision.strip }} />}
            {lead && <p class="rp-lead"><Inline md={lead} /></p>}
            <Prose md={decision.rationale} />
            {decision.scorecard.length > 0 && (
                <>
                    <h2 id="scorecard">Scorecard</h2>
                    <ul class="rp-score">
                        {decision.scorecard.map((row, index) => (
                            <li key={index}>
                                <Inline md={row.criterion} />
                                {row.rating && (
                                    <span class="rp-score__rating" dangerouslySetInnerHTML={{ __html: scaleWord('rating', row.rating).html }} />
                                )}
                                {row.reason && <Inline md={row.reason} />}
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {decision.closing && <Closing closing={decision.closing} />}
            {specs && specs.length > 0 && <SpecsFromIdea specs={specs} />}
        </>
    );
}
