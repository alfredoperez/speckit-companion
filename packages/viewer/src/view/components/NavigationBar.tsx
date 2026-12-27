import { useLayoutEffect, useRef } from 'preact/hooks';
import type { SpecDocument } from '../../contract';
import { navState, overviewAvailable, showingOverview, viewerMode, viewerState } from '../signals';
import { StepTab } from './StepTab';
import { onAction } from '../host';


const RAIL_LABELS = { spec: 'Pipeline', bug: 'Reports', idea: 'Stages' } as const;

/** Scrolls the rail, and only the rail, until its selected row is in view. */
function showSelected(rail: HTMLElement): void {
    const row = rail.querySelector('[aria-current="page"]');
    if (!row) return;
    const r = row.getBoundingClientRect();
    const box = rail.getBoundingClientRect();
    if (r.left < box.left || r.right > box.right) rail.scrollLeft += r.left - box.left - (box.width - r.width) / 2;
    if (r.top < box.top || r.bottom > box.bottom) rail.scrollTop += r.top - box.top - (box.height - r.height) / 2;
}

/** Says which ends of the folded strip hold tabs that are out of view. */
function markCut(rail: HTMLElement): void {
    const left = rail.scrollWidth - rail.clientWidth - rail.scrollLeft;
    rail.dataset.cut = [rail.scrollLeft > 1 && 'start', left > 1 && 'end'].filter(Boolean).join(' ');
}

export function NavigationBar() {
    const ns = navState.value;
    const railRef = useRef<HTMLElement>(null);
    const selected = showingOverview.value ? '' : ns?.currentDoc;
    // A resize can fold the rail into a strip and push the selected row out of it.
    useLayoutEffect(() => {
        const rail = railRef.current;
        if (!rail) return;
        showSelected(rail);
        if (typeof ResizeObserver === 'undefined') return;
        const resized = new ResizeObserver(() => { showSelected(rail); markCut(rail); });
        resized.observe(rail);
        return () => resized.disconnect();
    }, [selected, !ns]);
    // A tab added during a run widens the strip's content, not the strip.
    useLayoutEffect(() => { if (railRef.current) markCut(railRef.current); });
    if (!ns) return null;

    const { coreDocs, relatedDocs, currentDoc,
        taskCompletionPercent, isViewingRelatedDoc, activeStep,
        currentStep, stepHistory, stalenessMap } = ns;


    // The rail lists documents only: action steps (Implement, Mark Complete,
    // any custom step without a document) never render as entries. Every
    // index below is computed against this rendered list so hidden steps
    // can't shift or lock tabs.
    const railDocs = (coreDocs ?? []).filter(d => d.category !== 'action');
    const rootPhase = railDocs[0]?.type || 'spec';
    // The implement percent renders on the implement entry when a workflow
    // defines it as a document step, else on the last rendered tab.
    const percentHostType = railDocs.find(d => d.type === 'implement')?.type
        ?? railDocs[railDocs.length - 1]?.type;
    const viewingRelatedDoc = isViewingRelatedDoc
        ? relatedDocs.find(d => d.type === currentDoc)
        : undefined;
    const parentPhaseForRelated = viewingRelatedDoc?.parentStep || rootPhase;

    // Index of the step currently running — derive from stepHistory
    // (entry with startedAt set and no completedAt). Future tabs beyond this
    // index get locked while the step is in-flight. A running step with no
    // rail entry (a hidden action step) yields no index, so it locks nothing.
    const runningStepIndex = (() => {
        if (!stepHistory) return null;
        for (const [stepKey, entry] of Object.entries(stepHistory)) {
            if (entry?.startedAt && !entry?.completedAt) {
                const idx = railDocs.findIndex(d => d.type === stepKey);
                if (idx >= 0) return idx;
            }
        }
        return null;
    })();

    // Selecting any document from the rail is a "read documents" action —
    // the shell leaves the Overview if it was showing.
    const handleClick = (phase: string) => {
        viewerMode.value = 'document';
        onAction({ type: 'stepperClick', phase });
    };

    const handleRelatedClick = (docType: string) => {
        viewerMode.value = 'document';
        onAction({ type: 'switchDocument', documentType: docType });
    };

    // Artifact docs nest under the step that owns them. A step's children are
    // its existing related docs (parentless ones fall back to the root step),
    // rendered as an indented sub-list right beneath that step's tab.
    const railTypes = new Set(railDocs.map(d => d.type));
    const childrenFor = (stepType: string): SpecDocument[] =>
        relatedDocs.filter(d => d.exists && (d.parentStep || rootPhase) === stepType);

    // Orphans: artifacts whose owning step has no rail entry (a hidden action
    // step, or a step absent from the workflow). They keep a labeled fallback
    // group at the bottom so no artifact is ever dropped.
    const orphanGroups: Array<{ parent: SpecDocument | undefined; key: string; docs: SpecDocument[] }> = [];
    for (const doc of relatedDocs) {
        if (!doc.exists) continue;
        const parentType = doc.parentStep || rootPhase;
        if (railTypes.has(parentType)) continue;
        let group = orphanGroups.find(g => g.key === parentType);
        if (!group) {
            group = { parent: coreDocs.find(d => d.type === parentType), key: parentType, docs: [] };
            orphanGroups.push(group);
        }
        group.docs.push(doc);
    }

    const recovery = ns.runRecovery;

    // The Overview is a rail destination, so selecting it deselects every document.
    const hasOverview = overviewAvailable.value;
    const onOverview = showingOverview.value;
    const selectedDoc = onOverview ? '' : currentDoc;

    return (
        <nav class="doc-rail" aria-label="Spec documents" ref={railRef} onScroll={(e) => markCut(e.currentTarget)}>
            {hasOverview && (
                <div class="rail-group">
                    <button
                        type="button"
                        class={`rail-overview${onOverview ? ' current' : ''}`}
                        aria-current={onOverview ? 'page' : undefined}
                        onClick={() => {
                            viewerMode.value = 'overview';
                            onAction({ type: 'overviewChosen' });
                        }}
                    >
                        <span class="codicon codicon-book" aria-hidden="true" />
                        Overview
                    </button>
                </div>
            )}
            {recovery?.show && (
                <div class={`run-recovery run-recovery--${recovery.mode}`} role="status">
                    <span class="run-recovery__msg" title={recovery.message}>{recovery.message}</span>
                    <div class="run-recovery__actions">
                        {recovery.mode === 'stale' ? (
                            // Nothing has been running for days — resuming is the
                            // wrong offer, so closing the spec out leads instead.
                            <button
                                type="button"
                                class="run-recovery__btn run-recovery__btn--primary"
                                title="Mark this spec as completed"
                                onClick={() => onAction({ type: 'completeSpec' })}
                            >
                                Mark complete
                            </button>
                        ) : (
                            <button
                                type="button"
                                class="run-recovery__btn run-recovery__btn--primary"
                                title="Resume the pipeline from where it left off"
                                onClick={() => onAction({ type: 'resumeRun' })}
                            >
                                Resume
                            </button>
                        )}
                        <button
                            type="button"
                            class="run-recovery__btn"
                            title="Force this spec to a lifecycle status"
                            onClick={() => onAction({ type: 'setStatus' })}
                        >
                            Set status…
                        </button>
                    </div>
                </div>
            )}
            <div class="rail-group">
                <p class="rail-label">{RAIL_LABELS[ns?.report?.kind ?? 'spec']}</p>
                <div class="step-tabs">
                    {railDocs.map((doc, i) => {
                        const children = childrenFor(doc.type);
                        return (
                            <div class="step-tab-group" key={doc.type}>
                                <StepTab
                                    doc={doc}
                                    index={i}
                                    currentDoc={selectedDoc}
                                    taskCompletionPercent={taskCompletionPercent}
                                    isViewingRelatedDoc={!onOverview && isViewingRelatedDoc}
                                    parentPhaseForRelated={parentPhaseForRelated}
                                    activeStep={activeStep}
                                    currentStep={currentStep}
                                    stepHistory={stepHistory}
                                    stalenessMap={stalenessMap}
                                    hasRelatedChildren={children.length > 0}
                                    runningStepIndex={runningStepIndex}
                                    isPercentHost={doc.type === percentHostType}
                                    convergeAdded={doc.type === 'tasks' ? viewerState.value?.converge?.openAdded : undefined}
                                    onClick={handleClick}
                                />
                                {children.length > 0 && (
                                    <ul class="step-substeps" aria-label={`${doc.label} files`}>
                                        {children.map(child => (
                                            <li key={child.type}>
                                                <button
                                                    class={`step-child ${child.type === selectedDoc ? 'active' : ''}`}
                                                    data-doc={child.type}
                                                    aria-current={child.type === selectedDoc ? 'page' : undefined}
                                                    onClick={() => handleRelatedClick(child.type)}
                                                >
                                                    {child.label}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
            {orphanGroups.map(group => (
                <div class="rail-group" key={group.key}>
                    <p class="rail-label">{group.parent ? `${group.parent.label} files` : 'Artifacts'}</p>
                    <ul class="step-substeps" aria-label={group.parent ? `${group.parent.label} files` : 'Artifacts'}>
                        {group.docs.map(doc => (
                            <li key={doc.type}>
                                <button
                                    class={`step-child ${doc.type === selectedDoc ? 'active' : ''}`}
                                    data-doc={doc.type}
                                    aria-current={doc.type === selectedDoc ? 'page' : undefined}
                                    onClick={() => handleRelatedClick(doc.type)}
                                >
                                    {doc.label}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </nav>
    );
}
