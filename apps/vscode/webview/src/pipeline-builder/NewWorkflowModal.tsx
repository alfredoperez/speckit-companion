// A new workflow: a name, and what it starts from. Nothing builds until Build.
import { useRef, useState } from 'preact/hooks';
import { PipelinePreset } from '../../../src/protocol/pipeline';
import { isDarkTheme } from './AssistantLogo';
import { useModal } from './useModal';
import { useLeave } from './Leave';
import { useDraft } from './useDraft';

interface Props {
    /** Workflow names already in use, `shipped` among them. */
    taken: string[];
    /** Whether the project has its own companion.yml to copy. */
    hasProject: boolean;
    /** The workflow in force, offered as a start when it is a saved one. */
    active: string;
    presets: PipelinePreset[];
    /** Typed text here is not saved yet, or no longer waits. */
    onDraft?: (open: boolean) => void;
    onCancel: () => void;
    /** `from` is `shipped`, `this`, a saved workflow, or `preset:<name>`, as the writer reads it. */
    onCreate: (name: string, from: string) => void;
}

const SHIPPED: PipelinePreset = {
    name: 'normal', label: 'Default', summary: 'For most changes. The workflow as it ships, unchanged.',
};

const STEPS = ['specify', 'plan', 'tasks', 'implement'];

/** What each picture shows, from a real run of the same steps. */
const PICTURES: Record<string, string> = {
    normal: 'the user stories in its spec',
    classic: 'the Technical Context block in its plan',
    guided: 'what it asks you to review first',
};

const NAME = /^[a-z0-9][a-z0-9-]*$/;

interface Start {
    id: string;
    label: string;
    trail: string;
    note: string;
    /** Absent for a copy of the project's own workflow, which has no picture and no fixed facts. */
    preset?: PipelinePreset;
}

const titled = (step: string) => step[0].toUpperCase() + step.slice(1);

function Details({ start }: { start: Start }) {
    const { preset } = start;
    // An older installed extension sends a preset with no facts, so none are claimed for it.
    const known = preset === SHIPPED || preset?.folds;
    const folds = preset?.folds ?? [];
    const runs = STEPS.filter(step => !folds.includes(step)).map(titled).join(', ')
        + (folds.length ? ', Converge' : ', then Converge unless the requirements check is clean');
    const writes = [...(folds.includes('plan') ? ['spec.md with the plan in it'] : ['spec.md', 'plan.md']), 'tasks.md',
        ...(preset?.alsoWrites ?? [])].join(', ');
    const base = document.body.dataset.pictures;
    const shows = preset && PICTURES[preset.name];
    return (
        <section class="pb-nw-details" tabIndex={0} aria-label="What this template does">
            <h3 class="pb-nw-details-title">{start.label}</h3>
            <p class="pb-nw-details-note" aria-live="polite">{start.note}</p>
            {preset && known && (
                <dl class="pb-nw-facts">
                    <dt>Runs</dt><dd>{runs}</dd>
                    {Boolean(preset.adds?.length) && <><dt>Adds</dt><dd>{preset.adds!.join(', ')}</dd></>}
                    <dt>Writes</dt><dd>{writes}</dd>
                    {preset.size && <><dt>Size</dt><dd>A {preset.size} run than Default</dd></>}
                </dl>
            )}
            {base && preset && shows && (
                <figure class="pb-nw-figure">
                    <img class="pb-nw-picture" key={preset.name} width="720" height="494" alt=""
                        src={`${base}/${preset.name}-${isDarkTheme() ? 'dark' : 'light'}.webp`} />
                    <figcaption class="pb-nw-caption">From a real run: {shows}.</figcaption>
                </figure>
            )}
        </section>
    );
}

export function NewWorkflowModal({ taken, hasProject, active, presets, onDraft, onCancel, onCreate }: Props) {
    const box = useRef<HTMLDivElement>(null);
    const saved = active && active !== 'shipped' ? active : '';
    const [name, setName] = useState('');
    const [from, setFrom] = useState(saved || (hasProject ? 'this' : 'shipped'));
    const { leave, leaveBar } = useLeave(Boolean(name.trim()), onCancel);
    useDraft(Boolean(name.trim()), onDraft);
    useModal(box, leave, 'input');

    const clean = name.trim();
    const problem = !clean ? ''
        : !NAME.test(clean) ? 'Lowercase letters, digits and dashes: it becomes a filename.'
            : taken.includes(clean) ? `There is already a workflow called ${clean}.` : '';
    const starts: Start[] = [
        { id: 'shipped', label: SHIPPED.label, trail: '', note: SHIPPED.summary, preset: SHIPPED },
        ...(hasProject ? [{ id: 'this', label: 'This project', trail: 'your copy', note: 'Copies what this project runs today, with your own changes.' }] : []),
        ...(saved ? [{ id: saved, label: saved, trail: 'your copy', note: 'Copies the workflow in force.' }] : []),
        ...presets.map(p => ({ id: `preset:${p.name}`, label: p.label, trail: p.size ?? '', note: p.summary, preset: p })),
    ];
    const picked = starts.find(start => start.id === from) ?? starts[0];

    const submit = (event: Event) => {
        event.preventDefault();
        if (clean && !problem) { onCreate(clean, from); }
    };

    return (
        <div class="pb-modal-layer">
            <div class="pb-modal-scrim" aria-hidden="true" onClick={leave} />
            <div ref={box} class="pb-modal pb-nw" role="dialog" aria-modal="true"
                aria-labelledby="pb-nw-title">
                <span class="pb-sheet-grip pb-modal-grip" aria-hidden="true" />
                <header class="pb-modal-head">
                    <div class="pb-modal-heading">
                        <h2 class="pb-modal-title" id="pb-nw-title">New workflow</h2>
                        <p class="pb-modal-where">
                            Saved in <span class="pb-dm-mono">.specify/companion/workflows/</span>
                        </p>
                    </div>
                    <button type="button" class="pb-modal-close" aria-label="Close, Esc" onClick={leave}>
                        <kbd class="pb-modal-esc" aria-hidden="true">Esc</kbd>
                        <span class="pb-modal-close-word" aria-hidden="true">Close</span>
                    </button>
                </header>
                <form class="pb-modal-form" onSubmit={submit}>
                    <div class="pb-nw-body">
                        <label class="pb-nw-field">
                            <span class="pb-nw-label">Name</span>
                            <input class="pb-nw-input" type="text" value={name} placeholder="bugfix"
                                aria-invalid={problem ? 'true' : undefined}
                                aria-describedby={problem ? 'pb-nw-problem' : undefined}
                                onInput={e => setName((e.target as HTMLInputElement).value)} />
                            {problem && <span class="pb-field-problem" id="pb-nw-problem">{problem}</span>}
                        </label>
                        <div class="pb-nw-pick">
                            <fieldset class="pb-nw-starts">
                                <legend class="pb-nw-label">Start from</legend>
                                {starts.map(start => (
                                    <label key={start.id}
                                        class={`pb-nw-start${from === start.id ? ' pb-nw-start--on' : ''}`}>
                                        <input class="pb-nw-radio" type="radio" name="pb-nw-from"
                                            value={start.id} checked={from === start.id}
                                            onChange={() => setFrom(start.id)} />
                                        <span class="pb-nw-start-text">
                                            <span class="pb-nw-start-label">{start.label}</span>
                                        </span>
                                        {start.trail && <span class="pb-nw-start-trail">{start.trail}</span>}
                                    </label>
                                ))}
                            </fieldset>
                            <Details start={picked} />
                        </div>
                    </div>
                    {leaveBar}
                    <footer class="pb-modal-foot">
                        <p class="pb-dm-foot-note">{clean ? 'Nothing builds until Build' : 'Name it first'}</p>
                        <button type="button" class="pb-action pb-modal-cancel" onClick={onCancel}>Cancel</button>
                        <button type="submit" class="pb-action pb-action--primary"
                            disabled={!clean || Boolean(problem)}>Create</button>
                    </footer>
                </form>
            </div>
        </div>
    );
}
