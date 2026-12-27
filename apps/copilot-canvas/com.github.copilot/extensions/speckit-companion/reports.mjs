// A project's bugs and ideas: the rows of the list, the page of one, and the prompt of its next step, read by the code VS Code uses.

import { readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { spellCommand, bodySentence } from './prompts.mjs';
import { parseSettings } from './spec-rules.mjs';
import { BUG_SET, BUG_STATE_LABELS, IDEAS_DIR, WORKFLOW_RUNS_DIR, askedElsewhere, bugOutcome, commandForAction, drawReport, ideaSet, isPromptSafeSlug, readBugReports, readIdeaReports, readReportPanel, registryEntry, reportDocuments, reportPrompt, resolveIdeasDir, specDescriptionOf } from './vendor/viewer-node.mjs';
import { renderMarkdown, setCurrentTask, setHasSpecContext, setSpecRequest, setTaskSummaries } from './vendor/viewer-markdown.mjs';
import { renderReportPage } from './vendor/viewer-overview.mjs';

const EXTENSIONS = { bug: 'bug', idea: 'assess' };
const BUG_TIERS = { 'in-review': 'review', 'to-fix': 'active', 'to-test': 'info', verified: 'done', closed: 'muted' };
const IDEA_WORDS = { go: ['Go', 'done'], 'needs-clarification': ['Needs clarification', 'active'], kill: ['Kill', 'muted'] };

/** The folder a project keeps its ideas in: `speckit.assessmentsDirectory` from workspace settings, else Spec Kit's own. */
function ideasDirOf(root) {
    try {
        return resolveIdeasDir(root, parseSettings(readFileSync(join(root, '.vscode', 'settings.json'), 'utf8'))?.['speckit.assessmentsDirectory']);
    } catch {
        return IDEAS_DIR;
    }
}

const idOf = (dir, slug) => [...dir.split(sep), slug].join('/');

/** Every bug, then every idea, as rows of the list. */
export function readReports(root) {
    const ideas = ideasDirOf(root);
    return [
        ...readBugReports(root).map(bug => ({
            id: idOf(BUG_SET.dir, bug.slug), kind: 'bug', slug: bug.slug, title: bug.title,
            statusLabel: BUG_STATE_LABELS[bug.state], tier: BUG_TIERS[bug.state], done: bug.state === 'verified' || bug.state === 'closed',
            note: [bug.severity, bugOutcome(bug)].filter(Boolean).join(' · '),
        })),
        ...readIdeaReports(root, ideas).map(idea => {
            const [statusLabel, tier] = idea.state === 'assessing' ? ['Assessing', 'info'] : IDEA_WORDS[idea.verdict] ?? ['Decided', 'info'];
            return { id: idOf(ideas, idea.slug), kind: 'idea', slug: idea.slug, title: idea.title, statusLabel, tier, done: idea.verdict === 'go' || idea.verdict === 'kill', note: idea.state === 'assessing' ? idea.latestStage : '' };
        }),
    ];
}

/** The folders a bug or an idea changes in. */
export const reportFolders = root => [BUG_SET.dir, ideasDirOf(root), WORKFLOW_RUNS_DIR];

function panelOf(root, row) {
    return readReportPanel(row.kind === 'bug' ? 'bugs' : 'ideas', join(root, row.id), { off: registryEntry(root, EXTENSIONS[row.kind])?.enabled === false, ideasDir: ideasDirOf(root) });
}

/** One bug or idea: its page first when it has one, then every report written so far, with the steps it offers now. */
export function readReportDetail(root, row, specs) {
    const item = panelOf(root, row);
    if (!item) return null;
    const { page } = item;
    // The board has no footer and no terminal, so the page names neither.
    if (row.kind === 'bug' && page) {
        delete page.nextAction;
        if (page.engine?.paused) delete page.engine.paused.answerable;
    }
    setHasSpecContext(false);
    setCurrentTask(null);
    setTaskSummaries(null);
    setSpecRequest(null);
    const set = row.kind === 'bug' ? BUG_SET : ideaSet(ideasDirOf(root));
    const written = reportDocuments(set, join(root, row.id)).filter(d => d.filePath && d.exists).map(d => ({ kind: d.type, label: d.label, text: readFileSync(d.filePath, 'utf8') }));
    const documents = written.filter(d => !(page && d.kind === item.pageDocument)).map(d => ({ type: d.kind, label: d.label, html: renderMarkdown(drawReport(d.kind, d.text, askedElsewhere(d.kind, written))) }));
    if (page) documents.unshift({ type: item.pageDocument, label: row.kind === 'bug' ? 'Story' : 'Decision', html: renderReportPage(row.kind, page, specs) });
    return {
        report: row,
        documents,
        opensOn: page ? item.pageDocument : item.defaultDocument,
        stale: item.staleDocuments ?? [],
        actions: item.actions,
        off: registryEntry(root, EXTENSIONS[row.kind])?.enabled === false ? EXTENSIONS[row.kind] : null,
        specDescription: item.actions.some(a => a.id === 'idea.createSpec') ? specDescriptionOf(item) : null,
    };
}

/** The message a step's button sends. Refuses a step the item does not offer as its files stand now. */
export function buildReportPrompt(root, row, id) {
    const item = panelOf(root, row);
    const command = item?.actions.some(a => a.id === id) ? commandForAction(id) : undefined;
    if (!command) throw new Error('This step is not the next one any more. The page shows what is.');
    if (!isPromptSafeSlug(item.slug)) throw new Error(`Rename the folder "${item.slug}" first, using only letters, digits and dashes.`);
    const spelling = spellCommand(root, command, `.specify/extensions/${EXTENSIONS[row.kind]}/commands/${command}.md`);
    return reportPrompt(id, spelling.name, item) + bodySentence(spelling, `for \`${row.id}\``);
}
