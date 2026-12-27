/**
 * SpecKit Companion - Markdown Renderer
 * Main rendering loop for converting markdown to HTML
 */

import { preprocessLedgerArtifacts } from './ledger/artifacts';
import { escapeHtml, parseInline } from './inline';
import { linkifyIds } from './ledger/refs';
import {
    preprocessSpecMetadata,
    preprocessUserStories,
    preprocessTaskPhases,
    preprocessRequirements,
    preprocessEntities,
    preprocessChecklist,
    preprocessDecisions,
    preprocessCallouts,
    preprocessHtmlComments,
    stripFrontmatter,
    stripTaskFormatLegend
} from './preprocessors';
import { parseAcceptanceScenarios } from './scenarios';
import { markClarifications, rememberClarifications } from './clarifications';
import { mapToSourceLines } from './sourceLines';
import { preprocessLedgerTasks, renderTaskRow, resolveLedgerLines } from './ledger/tasks';
import { COMMENT_ICON_SVG } from './ledger/primitives';
import { parseFenceInfo, type FenceInfo } from './fenceInfo';
import { isBlockFence, PIN_LINE, registerBlockRenderer, renderBlockFence, type BlockPin } from './blockFences';
import { renderCallsCard } from './callsCard';
import { NOTE_LINE, indexScreens, renderScreenBlock } from './screenCard';
import { isCodeCardInfo, renderCodeCard } from './codeCard';
import { renderStatesCard } from './statesCard';
import { diffLines, isDiff } from './diff';
import { preprocessPlan } from './ledger/plan';
import { preprocessSpecLedger, SPEC_LEDGER_LINE } from './ledger/specDoc';
import { isReviewDocLine, markUnverified, preprocessOptions, preprocessReviewFirst, preprocessVerifyChecklist, resetReviewDocLines } from './ledger/reviewDocs';

// Current task ID from spec-context (for in-progress badge)
let currentTaskId: string | null = null;

// Whether spec-context.json data is available (controls metadata stripping)
let hasSpecContext = false;

let reportMode = false;

// `<!-- touches: a/**, b.ts -->`, `<!-- adopted: CLAUDE.md:18 -->`, `<!-- capability: name -->`: markers an older spec may carry; they are metadata, never prose.
const TOUCHES_MARKER_LINE = /^\s*<!--\s*(?:touches|adopted|reviewed|aligns|capability):\s*.+?\s*-->\s*$/i;

// Per-task capture summaries (what each task did + files), keyed by task id.
// Injected from viewerState so the tasks.md document can show captured detail.
type CaptureSummary = { did?: string; files?: string[]; wave?: string };
let taskSummaries: Record<string, CaptureSummary> = {};
// A wave closed in one step gives every task the same note; it shows once per render.
let shownWaveNotes = new Set<string>();

/** Set the per-task capture summaries used to enrich the tasks.md document. */
export function setTaskSummaries(map: Record<string, CaptureSummary> | null): void {
    taskSummaries = map || {};
}

/** A task's captured detail: its own note on its row, a wave's shared note once, on the wave's first row. */
function captureFor(taskId: string | null): string {
    const summary = taskId ? taskSummaries[taskId] : undefined;
    if (!summary || !(summary.did || (summary.files && summary.files.length))) return '';
    const files = summary.files ?? [];
    let lead = '';
    if (summary.wave) {
        const key = `${summary.wave}\n${summary.did ?? ''}\n${files.join('\n')}`;
        const shared = Object.entries(taskSummaries).some(([id, other]) =>
            id !== taskId && other.wave === summary.wave && (other.did ?? '') === (summary.did ?? '') && (other.files ?? []).join('\n') === files.join('\n'));
        if (shared) {
            if (shownWaveNotes.has(key)) return '';
            shownWaveNotes.add(key);
            lead = `<span class="task-item__wave">For ${escapeHtml(summary.wave.replace(/-/g, '–'))}</span>`;
        }
    }
    const didHtml = summary.did ? `<span class="task-item__did">${escapeHtml(summary.did)}</span>` : '';
    const filesHtml = files.length
        ? `<span class="task-item__files">${files.map(f => `<code class="task-item__file">${escapeHtml(f)}</code>`).join('')}</span>`
        : '';
    return `<div class="task-item__capture">${lead}${didHtml}${filesHtml}</div>`;
}

/**
 * Set the current task ID for in-progress badge rendering
 */
export function setCurrentTask(taskId: string | null): void {
    currentTaskId = taskId;
}

/**
 * Set whether spec-context data is available.
 * When true, preprocessSpecMetadata strips the raw metadata block.
 */
export function setHasSpecContext(value: boolean): void {
    hasSpecContext = value;
}

/** Set whether the document is a bug or idea report, whose open questions get an Answer button. */
export function setReportMode(on: boolean): void {
    reportMode = on;
}

export function slugify(text: string): string {
    return text
        .toLowerCase()
        .replace(/<[^>]+>/g, '')         // strip any inline HTML produced by parseInline
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/-{2,}/g, '-');
}

/**
 * Check if content looks like a tree structure (file tree, directory listing, etc.)
 */
function isTreeStructure(text: string): boolean {
    const lines = text.split('\n');
    // Box drawing characters used in tree structures
    const treeChars = /^[\s]*[├└│─┬┴┼┌┐└┘┤├]+/;
    // Common tree patterns: │ ├ └ with dashes or spaces
    const treePattern = /^[\s]*[│├└]\s*[─-]/;
    // Indented list with dashes commonly used for trees
    const indentedDashPattern = /^(\s{2,}|\t)[-*]/;

    let treeLineCount = 0;
    for (const line of lines) {
        if (treeChars.test(line) || treePattern.test(line) || indentedDashPattern.test(line)) {
            treeLineCount++;
        }
    }

    // If more than 30% of non-empty lines look like tree structure, treat as tree
    const nonEmptyLines = lines.filter(l => l.trim().length > 0).length;
    return nonEmptyLines > 0 && (treeLineCount / nonEmptyLines) > 0.3;
}

/**
 * Light syntax coloring for a file tree: directory tokens (ending in `/`) and
 * trailing `# comments` get colored spans so the structure reads at a glance.
 */
function highlightTree(text: string): string {
    const colorDirs = (s: string) =>
        s.replace(/([\w.@-]+\/)/g, '<span class="tree-dir">$1</span>');
    return escapeHtml(text)
        .split('\n')
        .map(line => {
            // Split off a trailing comment first so dir-coloring never reaches into it.
            const m = line.match(/^(.*?)(#[^\n]*)$/);
            return m
                ? `${colorDirs(m[1]!)}<span class="tree-comment">${m[2]}</span>`
                : colorDirs(line);
        })
        .join('\n');
}

/**
 * Wrap content with line action buttons for hover editing
 * Uses single "+" button for GitHub-style inline review
 */

/** A field, label, step or image line stands on its own; a trailing double space or backslash is a deliberate break. */
function continuesParagraph(previous: string, next: string): boolean {
    if (/( {2}|\\)$/.test(previous)) return false;
    return !/^\s*(\*\*|__|<|\||!\[|(Given|When|Then|And|But)\b|[A-Z][\w ]{0,24}:\s)/.test(next);
}

function wrapWithLineActions(content: string, lineNum: number, lastLineNum: number = lineNum): string {
    const span = lastLineNum > lineNum ? ` data-line-end="${lastLineNum}"` : '';
    return `<div class="line" data-line="${lineNum}"${span}>
        <button class="line-add-btn" data-line="${lineNum}" title="Add comment to line ${lineNum}" aria-label="Add comment to line ${lineNum}">
            ${COMMENT_ICON_SVG}
        </button>
        <div class="line-content">${content}</div>
        <div class="line-comment-slot"></div>
    </div>`;
}

registerBlockRenderer('calls', renderCallsCard);
registerBlockRenderer('screen', renderScreenBlock);
registerBlockRenderer('code', renderCodeCard);
registerBlockRenderer('states', renderStatesCard);

/**
 * Wrap a preprocessed component div as a commentable line — the component sits as
 * a direct child (not inside `.line-content`, to avoid prose style bleed) so the
 * inline "+" comment affordance still appears on hover.
 */
function wrapComponentLine(componentHtml: string, lineNum: number): string {
    return `<div class="line component-line" data-line="${lineNum}"><button class="line-add-btn" data-line="${lineNum}" title="Add comment to line ${lineNum}" aria-label="Add comment to line ${lineNum}">${COMMENT_ICON_SVG}</button>${componentHtml}<div class="line-comment-slot"></div></div>`;
}

/**
 * Split a markdown table row into cells, honoring escaped pipes (`\|`) inside a
 * cell so a `"a" \| "b"` value stays one cell instead of fragmenting the row.
 */
function splitTableRow(row: string): string[] {
    const cells = row.split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim());
    if (cells.length && cells[0] === '') cells.shift();
    if (cells.length && cells[cells.length - 1] === '') cells.pop();
    return cells;
}

/** Clamp/pad a row's cells to the header column count so rows can't run ragged. */
function clampCells(cells: string[], n: number): string[] {
    const out = cells.slice(0, n);
    while (out.length < n) out.push('');
    return out;
}

/**
 * Render a table from rows
 */
function renderTable(rows: string[]): string {
    if (rows.length < 2) return '';

    let html = '<div class="table-scroll"><table>\n';

    // Header row
    const headerCells = splitTableRow(rows[0]!);
    html += '<thead><tr>\n';
    for (const cell of headerCells) {
        html += `<th>${parseInline(cell.trim())}</th>\n`;
    }
    html += '</tr></thead>\n';

    // Body rows (skip separator row)
    if (rows.length > 2) {
        html += '<tbody>\n';
        for (let i = 2; i < rows.length; i++) {
            const cells = clampCells(splitTableRow(rows[i]!), headerCells.length);
            html += '<tr>\n';
            for (const cell of cells) {
                html += `<td>${parseInline(cell.trim())}</td>\n`;
            }
            html += '</tr>\n';
        }
        html += '</tbody>\n';
    }

    html += '</table></div>\n';
    return html;
}

/**
 * Parse and render markdown content to HTML
 */
export function renderMarkdown(markdown: string): string {
    // Normalize line endings (CRLF / lone CR → LF) before anything else. The
    // block-level regexes below are $-anchored and JS '.' does not match '\r',
    // so a CRLF document (Windows / git autocrlf checkout) leaves a trailing
    // '\r' on every line, failing every heading/list/rule match and rendering
    // the whole document as raw paragraphs. See issue #158.
    markdown = markdown.replace(/\r\n?/g, '\n');
    const source = markdown;
    shownWaveNotes = new Set();

    // Strip spec-kit's leading YAML frontmatter so it doesn't leak as an <hr> +
    // paragraph. Runs after newline normalization so it only deals with '\n'.
    markdown = stripFrontmatter(markdown);

    // Strip spec-kit's tasks.md "## Format:" notation legend (author scaffolding).
    markdown = stripTaskFormatLegend(markdown);

    // Preprocess special patterns before main rendering
    markdown = preprocessHtmlComments(markdown);

    resetReviewDocLines();
    markdown = preprocessReviewFirst(markdown, source);
    markdown = preprocessOptions(markdown, source);
    markdown = preprocessVerifyChecklist(markdown, source);
    markdown = preprocessSpecLedger(markdown);
    markdown = preprocessLedgerTasks(markdown, currentTaskId);
    markdown = preprocessSpecMetadata(markdown, hasSpecContext);
    markdown = preprocessUserStories(markdown);
    markdown = preprocessTaskPhases(markdown);
    markdown = preprocessRequirements(markdown);
    markdown = preprocessEntities(markdown);
    markdown = preprocessChecklist(markdown, source);
    // Artifacts read a section up to the next heading, so they run while the plan's headings still stand.
    // A bug or idea report has none: drawn as a plan, its follow-ups would gain ids and a status it never wrote.
    if (!reportMode) markdown = preprocessLedgerArtifacts(markdown);
    markdown = preprocessPlan(markdown);
    markdown = preprocessDecisions(markdown);
    markdown = parseAcceptanceScenarios(markdown);
    markdown = preprocessCallouts(markdown);

    let html = '';
    const slugCounts = new Map<string, number>();
    const lines = markdown.split('\n');
    resolveLedgerLines(lines, source);
    indexScreens(lines);
    const sourceLineOf = mapToSourceLines(source, markdown);
    let inCodeBlock = false;
    let codeBlockLang = '';
    let codeBlockInfo: FenceInfo = parseFenceInfo('');
    let codeContent: string[] = [];
    let codeFirstLine = 0;
    let codeRawTitle = '';
    const consumedLines = new Set<number>();
    let inTemplateNote = false;
    // The open lists, outermost first. `end` closes a list's last item, held back so a deeper list can open inside it.
    interface OpenList { type: 'ul' | 'ol'; indent: number; count: number; end: string; nested?: boolean; tasks?: boolean }
    const lists: OpenList[] = [];
    // The lists the last full close ended, so an ordered one interrupted by a code block carries on.
    let closedLists: OpenList[] = [];
    let lastListLineIndex = -1;
    let inTable = false;
    let tableRows: string[] = [];
    let inBlockquote = false;
    let blockquoteLines: string[] = [];
    let blockquoteStartLine = 0;

    const flushBlockquote = () => {
        if (!inBlockquote) return;
        const inner = blockquoteLines
            .map(l => parseInline(l) || '&nbsp;')
            .join('<br>\n');
        html += wrapWithLineActions(
            `<blockquote><p>${inner}</p></blockquote>`,
            blockquoteStartLine,
        );
        inBlockquote = false;
        blockquoteLines = [];
        blockquoteStartLine = 0;
    };

    const closeLists = (keep = 0) => {
        if (!keep && lists.length) closedLists = [...lists];
        while (lists.length > keep) {
            const { type, end } = lists.pop()!;
            html += `${end}</${type}>\n`;
        }
    };

    /** Make the list an item belongs to the open one, by the item's indent. */
    const openListFor = (type: 'ul' | 'ol', leading: string, isTask = false) => {
        const indent = leading.replace(/\t/g, '    ').length;
        // Tasks and their sub-items stay one flat list, grouped after the render, so they never share one with levels.
        if (isTask && lists[0]?.nested) closeLists();
        while (lists.length > 1 && indent < lists[lists.length - 1]!.indent) closeLists(lists.length - 1);
        const top = lists[lists.length - 1];
        const list: OpenList = { type, indent, count: 0, end: '' };
        if (top?.end && !isTask && !lists[0]!.tasks && indent >= top.indent + 2) {
            lists[0]!.nested = true;
        } else if (top?.type === type) {
            html += top.end;
            top.end = '';
            top.indent = Math.min(top.indent, indent);
            return;
        } else {
            closeLists(Math.max(0, lists.length - 1));
            if (type === 'ol' && !lists.length) {
                const deepestFirst = [...closedLists].reverse();
                const before = deepestFirst.find((l) => l.type === 'ol' && l.indent <= indent) ?? closedLists[0];
                if (before?.type === 'ol') list.count = before.count;
                closedLists = [];
            }
        }
        html += list.count > 0 ? `<ol start="${list.count + 1}">\n` : `<${type}>\n`;
        lists.push(list);
    };

    let paragraph: { lines: string[]; firstLine: number; lastLine: number; lastIndex: number; htmlStart: number; htmlEnd: number } | null = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const sourceLineNum = sourceLineOf[i]!;

        if (consumedLines.has(i)) continue;

        if (!inCodeBlock) {
            if (line.startsWith('<details class="template-instructions">')) inTemplateNote = true;
            else if (line.startsWith('</details>')) inTemplateNote = false;
        }

        // Code blocks (detect indented fences too, e.g. inside list items)
        const trimmedLine = line.trim();
        if (trimmedLine.startsWith('```')) {
            // Close any open list before the code block
            if (!inCodeBlock) closeLists();
            if (!inCodeBlock) {
                inCodeBlock = true;
                codeBlockInfo = parseFenceInfo(trimmedLine.slice(3));
                codeBlockLang = codeBlockInfo.language;
                codeContent = [];
                codeFirstLine = sourceLineOf[i + 1] ?? sourceLineNum + 1;
                codeRawTitle = trimmedLine.slice(3).trim().split(/\s+/).slice(1).join(' ');
            } else {
                inCodeBlock = false;
                const codeText = codeContent.join('\n');

                let noteAt = i + 1;
                while (noteAt < lines.length && !lines[noteAt]!.trim()) noteAt++;
                const isScreen = codeBlockLang === 'screen';
                const isCodeCard = !isBlockFence(codeBlockLang) && codeBlockLang !== '' && codeBlockLang !== 'mermaid' && isCodeCardInfo(codeRawTitle);
                const blockName = isCodeCard ? 'code' : codeBlockLang === 'code' ? '' : codeBlockLang;
                const noteText = !isCodeCard && !isScreen && /^note:/i.test(lines[noteAt] ?? '') ? lines[noteAt]!.replace(/^note:\s*/i, '').trim() : '';
                const note = noteText || null;
                const numbered: number[] = [];
                while (isScreen && noteAt + numbered.length < lines.length && NOTE_LINE.test(lines[noteAt + numbered.length]!)) numbered.push(noteAt + numbered.length);
                const pins: BlockPin[] = [];
                for (let at = noteAt; isCodeCard && at < lines.length; at++) {
                    const pin = lines[at]!.match(PIN_LINE);
                    if (!pin) break;
                    pins.push({ line: Number(pin[1]!), text: pin[2]!.trim(), sourceLine: sourceLineOf[at] ?? 0, source: lines[at]! });
                }
                const block = inTemplateNote ? null : renderBlockFence(blockName, codeText, codeBlockInfo, {
                    firstLine: codeFirstLine, note, pins, rawTitle: codeRawTitle, numberedNotes: numbered.map((at) => lines[at]!), wrapLine: wrapComponentLine,
                });
                if (block) {
                    html += `${block}\n`;
                    if (note !== null) consumedLines.add(noteAt);
                    numbered.forEach((at) => consumedLines.add(at));
                    pins.forEach((_pin, offset) => consumedLines.add(noteAt + offset));
                } else if (codeBlockLang === 'mermaid') {
                    const mermaidId = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
                    html += `<div class="mermaid-container"><pre class="mermaid" id="${mermaidId}">${escapeHtml(codeText)}</pre></div>\n`;
                } else if (isDiff(codeBlockLang)) {
                    html += `<pre class="code-block" data-language="diff"><code class="rp-diff">${diffLines(codeText)}</code></pre>\n`;
                } else if (isTreeStructure(codeText) || codeBlockLang === 'text' || codeBlockLang === 'plaintext' || codeBlockLang === '') {
                    // Tree structure or plain text — light coloring for real trees.
                    const body = isTreeStructure(codeText) ? highlightTree(codeText) : escapeHtml(codeText);
                    html += `<pre class="tree-structure"><code>${body}</code></pre>\n`;
                } else {
                    // Regular code block with language
                    const langClass = ` class="language-${codeBlockLang}"`;
                    const dataLang = ` data-language="${codeBlockLang}"`;
                    html += `<pre class="code-block"${dataLang}><code${langClass}>${escapeHtml(codeText)}</code></pre>\n`;
                }
            }
            continue;
        }

        if (inCodeBlock) {
            codeContent.push(line);
            continue;
        }

        // A requirement's file marker is metadata, never prose; printing the comment's own source is not a rendering.
        if (TOUCHES_MARKER_LINE.test(line)) continue;

        // Blockquote (group consecutive '>' lines into one <blockquote>).
        // Must come before list/empty handling so we accumulate first and
        // flush on the first non-quoted line.
        if (line.startsWith('>')) {
            if (!inBlockquote) {
                closeLists();
                // A blockquote breaks ordered-list continuation: the next
                // ordered list must restart numbering rather than resume.
                closedLists = [];
                inBlockquote = true;
                blockquoteStartLine = sourceLineNum;
            }
            // Trim a single leading "> " (preserve any further leading space).
            blockquoteLines.push(line.replace(/^>\s?/, ''));
            continue;
        } else if (inBlockquote) {
            flushBlockquote();
        }

        // Tables
        if (line.startsWith('|') && line.endsWith('|')) {
            if (!inTable) {
                inTable = true;
                tableRows = [];
            }
            tableRows.push(line);
            continue;
        } else if (inTable) {
            html += renderTable(tableRows);
            inTable = false;
            tableRows = [];
        }

        if (lists.length && lastListLineIndex === i - 1 && isListContinuation(line)) {
            html = appendToLastListItem(html, parseInline(line.trim()));
            lastListLineIndex = i;
            continue;
        }

        // Close list if we're not on a list item
        if (lists.length && !LIST_ITEM_LINE.test(line)) {
            // A blank line before a deeper item does not end the list it belongs to.
            const next = line.trim() ? undefined : lines.slice(i + 1).find(l => l.trim());
            if (!next || !LIST_ITEM_LINE.test(next) || !/^(\s{2}|\t)/.test(next.slice(lists[0]!.indent))) closeLists();
        }

        // Empty line
        if (!line.trim()) continue;

        // Headings - wrap h3+ with line actions for commenting
        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            closedLists = [];
            const level = headingMatch[1]!.length;
            const rawText = headingMatch[2]!;
            const content = parseInline(rawText);
            let openTag = `<h${level}>`;
            if (level <= 3) {
                const baseSlug = slugify(rawText) || `heading-${sourceLineNum}`;
                const prevCount = slugCounts.get(baseSlug) ?? 0;
                const nextCount = prevCount + 1;
                slugCounts.set(baseSlug, nextCount);
                const id = nextCount === 1 ? baseSlug : `${baseSlug}-${nextCount}`;
                openTag = `<h${level} id="${id}">`;
            }
            // Wrap h3, h4, h5, h6 with line actions (subsection headers)
            if (level >= 3) {
                html += wrapWithLineActions(`${openTag}${content}</h${level}>`, sourceLineNum);
            } else {
                html += `${openTag}${content}</h${level}>\n`;
            }
            continue;
        }

        // Horizontal rule
        if (line.match(/^[-*_]{3,}$/)) {
            closedLists = [];
            html += '<hr>\n';
            continue;
        }

        // Unordered list
        const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
        if (ulMatch) {
            lastListLineIndex = i;
            const taskMatch = ulMatch[2]!.match(/^\[([ xX])\]\s*(.+)$/);
            openListFor('ul', ulMatch[1]!, !!taskMatch);
            if (taskMatch) {
                lists[0]!.tasks = true;
                const taskId = taskMatch[2]!.match(/^\s*(?:\*\*)?(T\d+[a-z]?)/i)?.[1] ?? null;
                const captureHtml = captureFor(taskId);
                html += renderTaskRow({
                    text: taskMatch[2]!,
                    checked: taskMatch[1]!.toLowerCase() === 'x',
                    line: sourceLineNum,
                    commentButton: `<button class="line-add-btn" data-line="${sourceLineNum}" title="Add comment to task line ${sourceLineNum}" aria-label="Add comment to task line ${sourceLineNum}">${COMMENT_ICON_SVG}</button>`,
                    capture: captureHtml,
                });
            } else {
                const content = parseInline(ulMatch[2]!, true);
                // Wrap regular list items with line actions for commenting
                html += `<li class="line" data-line="${sourceLineNum}">
                    <button class="line-add-btn" data-line="${sourceLineNum}" title="Add comment to list line ${sourceLineNum}" aria-label="Add comment to list line ${sourceLineNum}">
                        ${COMMENT_ICON_SVG}
                    </button>
                    <span class="line-content">${content}</span>
                    <div class="line-comment-slot"></div>`;
                lists[lists.length - 1]!.end = '</li>\n';
            }
            continue;
        }

        // Ordered list
        const olMatch = line.match(/^(\s*)\d+\.\s+(.+)$/);
        if (olMatch) {
            lastListLineIndex = i;
            openListFor('ol', olMatch[1]!);
            lists[lists.length - 1]!.count++;
            const content = parseInline(olMatch[2]!);
            // Wrap ordered list items with line actions for commenting
            html += `<li class="line" data-line="${sourceLineNum}">
                <button class="line-add-btn" data-line="${sourceLineNum}" title="Add comment to list line ${sourceLineNum}" aria-label="Add comment to list line ${sourceLineNum}">
                    ${COMMENT_ICON_SVG}
                </button>
                <span class="line-content">${content}</span>
                <div class="line-comment-slot"></div>`;
            lists[lists.length - 1]!.end = '</li>\n';
            continue;
        }

        // Per-item components keep the inline-comment "+" affordance: wrap them as
        // a commentable line (they replaced list items / headings that had it).
        if (isReviewDocLine(line)) {
            html += line + '\n';
            continue;
        }
        if (SPEC_LEDGER_LINE.test(line)) {
            const from = line.match(/^<div data-src="([^"]*)"/)?.[1];
            const at = from === undefined ? -1 : source.split('\n').findIndex((l) => l.trim() === decodeURIComponent(from));
            html += wrapComponentLine(line, at < 0 ? sourceLineNum : at + 1) + '\n';
            continue;
        }
        if (line.includes('<div class="req-row') ||
            line.includes('<div class="entity-row') ||
            line.includes('<div class="con-row') ||
            line.includes('<div class="phase-header') ||
            line.includes('<div class="user-story-header') ||
            line.includes('<div class="pl-card pl-summary')) {
            html += wrapComponentLine(line, sourceLineNum) + '\n';
            continue;
        }

        // Check if line is preprocessed HTML (callouts, user stories, metadata, scenario tables)
        // Match any line containing our custom class patterns or HTML structure elements
        if (line.includes('<div class="callout') ||
            line.includes('<div class="ck-group') ||
            line.includes('<div class="tech-grid') ||
            line.includes('<div class="decision-card') ||
            line.includes('<div class="decision-field') ||
            line.includes('<div class="spec-meta') ||
            line.includes('<div class="spec-input') ||
            line.includes('<p class="scenario-label') ||
            line.includes('<table class="scenario-table') ||
            line.includes('<details') ||
            line.includes('<summary') ||
            line.includes('</details>') ||
            line.includes('</summary>') ||
            line.includes('<span class="meta-') ||
            line.includes('<span class="story-') ||
            line.includes('<span class="priority-') ||
            line.includes('<span class="scenario-') ||
            line.includes('</div>') ||
            line.includes('</span>') ||
            line.includes('</p>') ||
            line.includes('</table>')) {
            html += line + '\n';
            continue;
        }

        // Paragraph. A source line directly under another paragraph line is the same paragraph, hard-wrapped.
        if (paragraph && paragraph.htmlEnd === html.length && paragraph.lastIndex === i - 1 &&
            continuesParagraph(paragraph.lines[paragraph.lines.length - 1]!, line)) {
            html = html.slice(0, paragraph.htmlStart);
            paragraph.lines.push(line.trimStart());
        } else {
            paragraph = { lines: [line], firstLine: sourceLineNum, lastLine: sourceLineNum, lastIndex: i, htmlStart: html.length, htmlEnd: 0 };
        }
        paragraph.lastLine = sourceLineNum;
        paragraph.lastIndex = i;
        html += wrapWithLineActions(`<p>${parseInline(paragraph.lines.join(' '))}</p>`, paragraph.firstLine, paragraph.lastLine);
        paragraph.htmlEnd = html.length;
    }

    // Close any open elements
    if (inBlockquote) {
        flushBlockquote();
    }
    closeLists();
    if (inTable && tableRows.length > 0) {
        html += renderTable(tableRows);
    }
    if (inCodeBlock && codeContent.length > 0) {
        html += `<pre><code>${escapeHtml(codeContent.join('\n'))}</code></pre>\n`;
    }

    // Post-process: group task sub-items into .task-details containers
    html = groupTaskDetails(html);
    html = markUnverified(html);

    if (reportMode) {
        rememberClarifications(source);
        html = markClarifications(html);
    }

    return html;
}

const LIST_ITEM_LINE = /^\s*([-*+]|\d+\.)\s/;

function isListContinuation(line: string): boolean {
    return line.trim() !== '' && !LIST_ITEM_LINE.test(line) && !/^\s*(#{1,6}\s|>|\||<|```|~~~|[-*_]{3,}\s*$)/.test(line);
}

function appendToLastListItem(html: string, extra: string): string {
    const liStart = html.lastIndexOf('<li ');
    const capture = html.indexOf('<div class="task-item__capture">', liStart);
    const slot = html.indexOf('<div class="line-comment-slot">', liStart);
    const limit = capture !== -1 ? capture : slot;
    const spanEnd = html.lastIndexOf('</span>', limit);
    if (liStart === -1 || limit === -1 || spanEnd < liStart) return html;
    return `${html.slice(0, spanEnd)} ${extra}${html.slice(spanEnd)}`;
}

/**
 * Post-process rendered HTML to wrap consecutive non-task list items
 * after a task-item into a .task-details container for visual grouping.
 */
function groupTaskDetails(html: string): string {
    // Find task lists and group sub-items under each task
    return html.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/g, (match, content) => {
        if (!content.includes('class="task-item')) return match;
        const tag = match.match(/<ul[^>]*>/)?.[0] || '<ul>';
        return `${tag}${groupTaskItemDetails(content)}</ul>`;
    });
}

function groupTaskItemDetails(content: string): string {
    const items = content.split(/(?=<li\s)/);
    let result = '';
    let detailsBuffer = '';

    for (const item of items) {
        if (!item.trim()) continue;

        if (item.includes('class="task-item')) {
            if (detailsBuffer) {
                result += `<div class="task-details">${detailsBuffer}</div>\n`;
                detailsBuffer = '';
            }
            result += item;
        } else if (item.includes('class="line"')) {
            detailsBuffer += item;
        } else {
            if (detailsBuffer) {
                result += `<div class="task-details">${detailsBuffer}</div>\n`;
                detailsBuffer = '';
            }
            result += item;
        }
    }

    if (detailsBuffer) {
        result += `<div class="task-details">${detailsBuffer}</div>\n`;
    }

    return result;
}
