// Reads spec folders off disk and hands what it read to the shared rules in spec-rules.mjs.

import { readdirSync, readFileSync, realpathSync, statSync, existsSync } from 'node:fs';
import { join, basename, relative, resolve, sep } from 'node:path';
import { listTasks, phaseProgress } from './tasks.mjs';
import { renderMarkdown, setCurrentTask, setHasSpecContext, setSpecLedgerTasks, setSpecRequest, setTaskSummaries } from './vendor/viewer-markdown.mjs';
import { pullRequestOf, railFacts, renderOverview } from './overview.mjs';
import { constitutionNeedsSetup, isStalenessRelevant, linksOf, stalenessFrom } from './vendor/viewer-core.mjs';
import { factsOf } from './vendor/viewer-node.mjs';
import { readReports } from './reports.mjs';
import {
    DEFAULT_SPEC_DIRS,
    buildSpecRow,
    currentTask,
    isSpecFolder,
    parseSpecContext,
    parseSpecDirsSetting,
    pickFeatureSpecName,
    recordLiveIn,
    writtenDocs,
    sortSpecs,
    stepTiming,
} from './spec-rules.mjs';

export { PIPELINE_STEPS, DEFAULT_SPEC_DIRS, specStatusLabel, deriveStepBadges, deriveBadgesFromFiles, findSpec } from './spec-rules.mjs';

/** `spec.md`, or the folder's own `<name>.spec.md` when the living-spec naming is in use. */
export function featureSpecName(specDir) {
    try {
        return pickFeatureSpecName(basename(specDir), readdirSync(specDir));
    } catch {
        return 'spec.md';
    }
}

/** The spec directories to scan: `speckit.specDirectories` from workspace settings when set, else the defaults. */
export function resolveSpecDirs(root) {
    const raw = readText(join(root, '.vscode', 'settings.json'));
    return (raw != null && parseSpecDirsSetting(raw)) || DEFAULT_SPEC_DIRS;
}

function holdsSpec(dir) {
    try {
        return isSpecFolder(readdirSync(dir));
    } catch {
        return false;
    }
}

/** Every spec folder under the spec directories, as root-relative POSIX ids. */
export function listSpecFolders(root, specDirs = DEFAULT_SPEC_DIRS) {
    const ids = [];
    for (const specDir of specDirs) {
        const base = join(root, specDir);
        let entries;
        try {
            entries = readdirSync(base, { withFileTypes: true });
        } catch {
            continue;
        }
        for (const entry of entries) {
            if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
            const dir = join(base, entry.name);
            if (holdsSpec(dir)) ids.push(relative(root, dir).split(sep).join('/'));
        }
    }
    return ids;
}

export function readSpecContext(dir) {
    return parseSpecContext(readText(join(dir, '.spec-context.json')));
}

function readText(path) {
    try {
        return readFileSync(path, 'utf8');
    } catch {
        return null;
    }
}

/** The project's constitution: `missing`, `template` while it still holds placeholders, else `in-place` with when it last changed. */
export function readConstitution(root) {
    const file = join(root, '.specify', 'memory', 'constitution.md');
    const text = readText(file);
    if (text == null) return { state: 'missing', changedAt: null };
    if (constitutionNeedsSetup(text)) return { state: 'template', changedAt: null };
    return { state: 'in-place', changedAt: statSync(file, { throwIfNoEntry: false })?.mtime.toISOString() ?? null };
}

/** Plain lines for the documents that are older than one before them in the pipeline; none for a settled spec. */
function staleNotes(dir, specFile, status) {
    if (!isStalenessRelevant(status)) return [];
    const docs = [['spec', 'Spec', specFile], ['plan', 'Plan', 'plan.md'], ['tasks', 'Task list', 'tasks.md']].map(([type, label, file]) => {
        const mtime = statSync(join(dir, file), { throwIfNoEntry: false })?.mtimeMs;
        return { type, label, exists: mtime !== undefined, mtime };
    });
    const map = stalenessFrom(docs);
    return docs.filter(d => map[d.type].isStale).map(d => `The ${d.label.toLowerCase()} is older than the ${map[d.type].newerUpstream.toLowerCase()}; run ${d.type} again to catch up.`);
}

/** What the record alone cannot say, read from the spec's files and from git; null for a spec with no record. */
export async function readSpecFacts(root, id) {
    const dir = join(root, id);
    const ctx = readSpecContext(dir);
    return ctx ? factsOf(root, dir, ctx, { specFile: featureSpecName(dir) }).catch(() => null) : null;
}

function latestMtime(dir) {
    let latest = 0;
    try {
        for (const name of readdirSync(dir)) {
            try {
                latest = Math.max(latest, statSync(join(dir, name)).mtimeMs);
            } catch { /* vanished mid-scan */ }
        }
    } catch { /* unreadable */ }
    return latest ? new Date(latest).toISOString() : null;
}

/** Whether Companion's recorder owns the run records of this project. */
export function recordLive(root) {
    return recordLiveIn(path => existsSync(join(root, path)));
}

/** The templates Spec Kit copies into a new spec folder, to tell a copied file from a written one. */
export function readTemplates(root) {
    const template = name => readText(join(root, '.specify', 'templates', `${name}-template.md`));
    return { spec: template('spec'), plan: template('plan'), tasks: template('tasks') };
}

/** The board row for one spec folder. */
export function scanSpec(root, id, templates = readTemplates(root)) {
    const dir = join(root, id);
    const specFile = featureSpecName(dir);
    const texts = { spec: readText(join(dir, specFile)), plan: readText(join(dir, 'plan.md')), tasks: readText(join(dir, 'tasks.md')) };
    const files = { spec: texts.spec != null ? specFile : null, plan: texts.plan != null ? 'plan.md' : null, tasks: texts.tasks != null ? 'tasks.md' : null };
    return buildSpecRow({ id, ctx: readSpecContext(dir), specText: texts.spec, files, written: writtenDocs(texts, templates), tasksText: texts.tasks, planText: texts.plan, updatedAt: latestMtime(dir), recordLive: recordLive(root) });
}

/** The repository's name, even from a linked worktree (the Copilot app runs sessions in one). */
export function repoName(root) {
    try {
        const gitFile = readFileSync(join(root, '.git'), 'utf8');
        const main = gitFile.match(/^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]/m)?.[1];
        if (main) return basename(main);
    } catch { /* a normal checkout keeps .git as a directory */ }
    return basename(root);
}

/** Every spec, most recently touched first. */
export function buildSnapshot(root, specDirs = resolveSpecDirs(root)) {
    const templates = readTemplates(root);
    return {
        generatedAt: new Date().toISOString(),
        root,
        repoName: repoName(root),
        specDirs,
        missingSpecDirectories: !specDirs.some(dir => statSync(join(root, dir), { throwIfNoEntry: false })?.isDirectory()),
        specs: sortSpecs(listSpecFolders(root, specDirs).map(id => scanSpec(root, id, templates))),
        reports: readReports(root),
    };
}

const DOC_ORDER = ['spec', 'plan', 'tasks', 'research', 'data-model', 'quickstart'];
const DOC_LABELS = { spec: 'Spec', plan: 'Plan', tasks: 'Tasks', research: 'Research', 'data-model': 'Data model', quickstart: 'Quickstart' };

function listDocuments(dir, specFile) {
    const docs = [];
    let names = [];
    try {
        names = readdirSync(dir).filter(n => n.endsWith('.md')).sort();
    } catch { /* unreadable */ }
    for (const fileName of names) {
        const type = fileName === specFile ? 'spec' : fileName.replace(/\.md$/, '');
        docs.push({ type, fileName, label: DOC_LABELS[type] ?? type.replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase()) });
    }
    try {
        for (const fileName of readdirSync(join(dir, 'checklists')).filter(n => n.endsWith('.md')).sort()) {
            const type = `checklists/${fileName.replace(/\.md$/, '')}`;
            docs.push({ type, fileName: `checklists/${fileName}`, label: `Checklist: ${fileName.replace(/\.md$/, '').replace(/[-_]/g, ' ')}` });
        }
    } catch { /* no checklists */ }
    try {
        for (const fileName of readdirSync(join(dir, 'contracts')).filter(n => /\.(md|ya?ml|json|graphql|proto|txt)$/i.test(n)).sort()) {
            docs.push({ type: `contracts/${fileName}`, fileName: `contracts/${fileName}`, label: `Contract: ${fileName.replace(/\.[^.]+$/, '').replace(/[-_]/g, ' ').replace(/(?<=\S) contract$/i, '')}` });
        }
    } catch { /* no contracts */ }
    const rank = d => (DOC_ORDER.includes(d.type) ? DOC_ORDER.indexOf(d.type) : DOC_ORDER.length);
    return docs.sort((a, b) => rank(a) - rank(b) || a.fileName.localeCompare(b.fileName));
}

function asText(value) {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object') return value.what ?? value.decision ?? value.summary ?? null;
    return null;
}

/** A file that is not markdown, such as an API schema, reads as one block of code. */
function asMarkdown(fileName, text) {
    if (fileName.endsWith('.md')) return text;
    // A fence inside the file would end the block early.
    return `\`\`\`${fileName.split('.').pop().toLowerCase()}\n${text.replace(/^(\s*)```/gm, "$1'''")}\n\`\`\``;
}

/** The specs linked to this one, read from every spec's record. */
function readLinks(root, id) {
    const specs = listSpecFolders(root, resolveSpecDirs(root)).map(path => ({ name: basename(path), path, record: readSpecContext(join(root, path)) }));
    return linksOf(id, specs, folder => {
        try {
            return realpathSync(resolve(root, folder));
        } catch {
            return undefined;
        }
    });
}

/** Everything the detail pane shows for one spec: rendered documents, tasks, history, and the record's narrative. */
export function readSpecDetail(root, id, { html = true, facts = null } = {}) {
    const spec = scanSpec(root, id);
    const dir = join(root, id);
    const ctx = readSpecContext(dir) ?? {};
    const hasContext = spec.hasContext;
    setHasSpecContext(hasContext);
    setCurrentTask(currentTask(ctx));
    setTaskSummaries(ctx.task_summaries && typeof ctx.task_summaries === 'object' ? ctx.task_summaries : null);
    setSpecRequest(asText(ctx.request));
    const tasksText = spec.files.tasks ? readText(join(dir, 'tasks.md')) ?? '' : '';
    setSpecLedgerTasks(tasksText);
    const documents = listDocuments(dir, featureSpecName(dir)).map(doc => {
        const raw = readText(join(dir, doc.fileName));
        return html ? { ...doc, html: renderMarkdown(asMarkdown(doc.fileName, raw ?? '')) } : doc;
    });
    const overviewHtml = html ? renderOverview(ctx, root, { links: readLinks(root, id), facts }) : undefined;
    const history = (Array.isArray(ctx.history) ? ctx.history : [])
        .filter(e => e && typeof e.step === 'string' && typeof e.at === 'string')
        .map(e => ({ step: e.step, substep: e.substep ?? null, task: e.task ?? null, kind: e.kind ?? null, by: e.by ?? null, at: e.at }));
    const list = key => (Array.isArray(ctx[key]) ? ctx[key].map(asText).filter(Boolean) : []);

    return {
        spec,
        documents,
        staleNotes: [...staleNotes(dir, featureSpecName(dir), spec.status), ...Object.keys(facts?.reviewChanges ?? {}).map(doc => `The ${doc} changed since you reviewed it.`)],
        taskList: listTasks(tasksText),
        phases: phaseProgress(tasksText),
        overviewHtml,
        pullRequest: pullRequestOf(ctx),
        timing: stepTiming(ctx),
        rail: railFacts(ctx, { facts, boardTimed: !recordLive(root) }),
        history,
        intent: typeof ctx.intent === 'string' ? ctx.intent : null,
        approach: typeof ctx.approach === 'string' ? ctx.approach : null,
        decisions: list('decisions'),
        verified: list('verified'),
        concerns: Array.isArray(ctx.concerns) ? ctx.concerns.map(asText).filter(Boolean) : (typeof ctx.concerns === 'string' ? [ctx.concerns] : []),
        lastAction: typeof ctx.last_action === 'string' ? ctx.last_action : null,
    };
}
