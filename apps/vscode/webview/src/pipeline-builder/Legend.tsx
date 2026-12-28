/** What the board's words and marks mean, once for the whole builder, behind a "?" in the header. */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { GateIcon, HookIcon } from './HookIcon';

const WORDS: Array<[string, string]> = [
    ['Step', 'One command your assistant runs, such as plan.'],
    ['Phase', 'A group of nodes inside a step.'],
    ['Node', 'One instruction in the command.'],
    ['Hook', 'Something of yours that runs before or after a node, a phase or a step.'],
];

export function Legend({ defaultOpen = false }: { defaultOpen?: boolean }) {
    const [open, setOpen] = useState(defaultOpen);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);

    useLayoutEffect(() => {
        if (!open) { return undefined; }
        const away = (event: MouseEvent) => {
            if (!root.current?.contains(event.target as Node)) { setOpen(false); }
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') { return; }
            setOpen(false);
            button.current?.focus();
        };
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', away);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div class="pb-legend" ref={root}>
            <button type="button" class="builder-action pb-legend-button" ref={button}
                aria-label="What the board shows" title="What the board shows"
                aria-expanded={open} aria-controls={open ? 'pb-legend' : undefined}
                onClick={() => setOpen(!open)}>?</button>
            {open && (
                <section class="pb-legend-panel" id="pb-legend" aria-label="What the board shows">
                    <dl class="pb-legend-list">
                        {WORDS.map(([word, means]) => (
                            <div class="pb-legend-row" key={word}><dt>{word}</dt><dd>{means}</dd></div>
                        ))}
                    </dl>
                    <h2 class="pb-legend-title">Marks on a node</h2>
                    <dl class="pb-legend-list">
                        <div class="pb-legend-row">
                            <dt class="pb-legend-file">spec.md</dt><dd>The file it writes. Underlined with dashes: only sometimes.</dd>
                        </div>
                        <div class="pb-legend-row">
                            <dt class="pb-legend-gate"><GateIcon />check</dt><dd>It can stop the run, or skip ahead.</dd>
                        </div>
                        <div class="pb-legend-row">
                            <dt class="pb-yours"><span class="pb-status-dot" aria-hidden="true" />yours</dt><dd>This project wrote its own copy.</dd>
                        </div>
                        <div class="pb-legend-row">
                            <dt class="pb-legend-hook"><HookIcon type="skill" />name</dt><dd>A hook of yours, on the node it runs with.</dd>
                        </div>
                    </dl>
                </section>
            )}
        </div>
    );
}
