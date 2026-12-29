/**
 * SpecKit Companion - Code Highlighting & Mermaid Diagrams
 * Handles syntax highlighting and mermaid diagram initialization
 */

import hljs from 'highlight.js/lib/common';

// Opt-in: a host that wants diagrams loads Mermaid as a global.
declare const mermaid: {
    initialize: (config: {
        startOnLoad: boolean;
        theme: string;
        themeVariables?: Record<string, string>;
        flowchart?: { useMaxWidth?: boolean };
        sequence?: { useMaxWidth?: boolean };
    }) => void;
    run: (config: { querySelector: string }) => void;
};

/** Close the spans open at each line break and reopen them on the next line. */
export function splitHighlighted(html: string): string[] {
    const lines: string[] = [];
    const open: string[] = [];
    let current = '';
    for (const part of html.split(/(<span[^>]*>|<\/span>|\n)/)) {
        if (part === '\n') {
            lines.push(current + '</span>'.repeat(open.length));
            current = open.join('');
        } else {
            if (part.startsWith('<span')) open.push(part);
            else if (part === '</span>') open.pop();
            current += part;
        }
    }
    lines.push(current + '</span>'.repeat(open.length));
    return lines;
}

function highlightCodeCards(): void {
    document.querySelectorAll<HTMLElement>('.code-card[data-language]').forEach((card) => {
        const language = card.dataset.language ?? '';
        const cells = Array.from(card.querySelectorAll<HTMLElement>('.code-text'));
        if (!cells.length || !hljs.getLanguage(language)) return;
        try {
            const html = hljs.highlight(cells.map((cell) => cell.textContent ?? '').join('\n'), { language, ignoreIllegals: true }).value;
            const lines = splitHighlighted(html);
            if (lines.length !== cells.length) return;
            cells.forEach((cell, index) => {
                cell.innerHTML = lines[index]!;
                cell.classList.add('hljs');
            });
        } catch (e) {
            console.warn('[SpecViewer] Failed to highlight code card:', e);
        }
    });
}

/** Colour one side of a change as whole code, so a string or comment over several lines keeps its colour. */
function highlightSide(side: HTMLElement[], language: string): string[] {
    const text = side.map((line) => (line.textContent ?? '').slice(line.firstElementChild!.textContent!.length));
    const lines = splitHighlighted(hljs.highlight(text.join('\n'), { language, ignoreIllegals: true }).value);
    return lines.length === side.length ? lines : [];
}

function highlightDiffs(): void {
    document.querySelectorAll<HTMLElement>('code.rp-diff[data-language]').forEach((diff) => {
        const language = diff.dataset.language ?? '';
        if (!hljs.getLanguage(language)) return;
        const hunks: HTMLElement[][] = [[]];
        for (const line of Array.from(diff.children) as HTMLElement[]) {
            // A line with text and no sign, such as "@@", is not code of the file.
            if (line.textContent && !line.firstElementChild!.textContent) hunks.push([]);
            else hunks[hunks.length - 1]!.push(line);
        }
        try {
            for (const hunk of hunks) {
                // The new side goes last, so a kept line wears its colours.
                for (const other of ['add', 'del']) {
                    const side = hunk.filter((line) => !line.classList.contains(`rp-diff__line--${other}`));
                    highlightSide(side, language).forEach((text, index) => {
                        side[index]!.replaceChildren(side[index]!.firstElementChild!);
                        side[index]!.insertAdjacentHTML('beforeend', text);
                    });
                }
            }
        } catch (e) {
            console.warn('[SpecViewer] Failed to highlight diff:', e);
        }
    });
}

/** Apply syntax highlighting to code cards, diffs and fenced code blocks. */
export function applyHighlighting(): void {
    highlightCodeCards();
    highlightDiffs();

    // Find all code blocks that need highlighting (skip already highlighted ones)
    const codeBlocks = document.querySelectorAll('pre.code-block code[class*="language-"]');

    codeBlocks.forEach((block) => {
        try {
            const el = block as HTMLElement;

            // Remove previous hljs classes to allow re-highlighting
            el.classList.forEach(cls => {
                if (cls.startsWith('hljs-') || cls === 'hljs') {
                    el.classList.remove(cls);
                }
            });

            // Apply highlighting
            hljs.highlightElement(el);

            // Ensure hljs class is present for CSS
            if (!el.classList.contains('hljs')) {
                el.classList.add('hljs');
            }
        } catch (e) {
            console.warn('[SpecViewer] Failed to highlight block:', e);
        }
    });
}

/**
 * Initialize mermaid diagrams
 */
export function initializeMermaid(): void {
    if (typeof mermaid === 'undefined') return;

    const mermaidBlocks = document.querySelectorAll('.mermaid');
    if (mermaidBlocks.length === 0) {
        return;
    }

    try {
        // Read from the diagram itself: a theme sets its tokens on the root, the body or a wrapper.
        const computedStyle = getComputedStyle(mermaidBlocks[0]!);
        const token = (name: string, fallback: string) => computedStyle.getPropertyValue(name).trim() || fallback;
        const accent = token('--sk-accent', '#087d63');
        const bgPrimary = token('--sk-bg-primary', '#ffffff');
        const bgSecondary = token('--sk-bg-secondary', '#f3f3f3');
        const textPrimary = token('--sk-text-primary', '#333333');

        mermaid.initialize({
            startOnLoad: false,
            theme: 'base',
            // Disable max-width for flowchart + sequence so they render at natural
            // width rather than being scaled down to the container (which shrinks
            // per-box text). State / class diagrams keep defaults so we don't risk
            // affecting mermaid's parser for those types.
            flowchart: { useMaxWidth: false },
            sequence: { useMaxWidth: false },
            themeVariables: {
                // Background colors
                primaryColor: bgSecondary,
                primaryBorderColor: accent,
                primaryTextColor: textPrimary,

                // Secondary colors
                secondaryColor: bgPrimary,
                secondaryBorderColor: accent,
                secondaryTextColor: textPrimary,

                // Tertiary colors
                tertiaryColor: bgSecondary,
                tertiaryBorderColor: accent,
                tertiaryTextColor: textPrimary,

                // Lines and labels
                lineColor: accent,
                textColor: textPrimary,

                // State diagram specific
                labelBackground: bgSecondary,
                labelTextColor: textPrimary,

                // Node styling
                nodeBorder: accent,
                nodeTextColor: textPrimary,

                // Edge labels
                edgeLabelBackground: bgSecondary,

                // Fonts
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                fontSize: '18px'
            }
        });

        mermaid.run({ querySelector: '.mermaid' });
        // Add zoom controls after mermaid renders (use setTimeout to wait for DOM update)
        setTimeout(() => {
            addMermaidZoomControls();
        }, 100);
    } catch (e) {
        console.warn('[SpecViewer] Failed to initialize mermaid:', e);
    }
}

/**
 * Add zoom controls to each mermaid container
 */
function addMermaidZoomControls(): void {
    document.querySelectorAll('.mermaid-container').forEach(container => {
        if (container.querySelector('.mermaid-controls')) return;

        const controls = document.createElement('div');
        controls.className = 'mermaid-controls';
        controls.innerHTML = `
            <button class="mermaid-zoom-out" title="Zoom out">−</button>
            <button class="mermaid-zoom-reset" title="Reset zoom">Reset</button>
            <button class="mermaid-zoom-in" title="Zoom in">+</button>
        `;
        container.insertBefore(controls, container.firstChild);

        const svg = container.querySelector('.mermaid svg') as SVGElement;
        if (!svg) return;

        let zoom = 1;
        const applyZoom = () => {
            svg.style.transform = `scale(${zoom})`;
        };

        controls.querySelector('.mermaid-zoom-in')!.addEventListener('click', () => {
            zoom = Math.min(3, zoom + 0.25);
            applyZoom();
        });
        controls.querySelector('.mermaid-zoom-out')!.addEventListener('click', () => {
            zoom = Math.max(0.5, zoom - 0.25);
            applyZoom();
        });
        controls.querySelector('.mermaid-zoom-reset')!.addEventListener('click', () => {
            zoom = 1;
            applyZoom();
        });
    });
}
