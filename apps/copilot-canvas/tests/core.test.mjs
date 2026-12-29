import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, existsSync, readdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { countTaskCheckboxes, listTasks, phaseProgress } from '../com.github.copilot/extensions/speckit-companion/tasks.mjs';
import { buildSnapshot, deriveStepBadges, findSpec, listSpecFolders, readSpecDetail, readTemplates, recordLive, scanSpec, specStatusLabel } from '../com.github.copilot/extensions/speckit-companion/specs-core.mjs';
import { buildSpecRow, isWritten, parseSpecContext, phaseTimings, recordLiveIn, sortSpecs, statusFromSteps, timingSummaryText, withRunningStep } from '../com.github.copilot/extensions/speckit-companion/spec-rules.mjs';
import { INSTALL_COMMAND, OPEN_NOTE, PROMPTS_DIR, availableCommands, buildAskPrompt, buildInstallPrompt, buildPrompt, buildSpecifyPrompt, buildStepPreamble, commandInstructions, commandNames,commandSetFor, detectCommandSet, instructionsSentence, nextSpecNumber, openStatus, resolveCommand, resolveSpecify, runInstructionsDoc, specifyChoices, specifyInstructionsName, stepInstructionsName, writeRunInstructions, writerPath } from '../com.github.copilot/extensions/speckit-companion/prompts.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const GRAMMAR = join(REPO, 'apps/vscode/tests/fixtures/task-grammar');
const TEAMBOARD = join(REPO, 'apps/vscode/webview/src/spec-viewer/__fixtures__/teamboard/041-profile-photo-upload');

describe('task parsing', () => {
    const expected = JSON.parse(readFileSync(join(GRAMMAR, 'expected.json'), 'utf8'));
    const content = readFileSync(join(GRAMMAR, 'tasks.md'), 'utf8');

    it('agrees with the shared task-grammar fixture', () => {
        assert.deepEqual(countTaskCheckboxes(content), { checked: expected.checked, total: expected.total });
        const tasks = listTasks(content);
        assert.deepEqual(tasks.map(t => t.id), expected.allTaskIds);
        assert.deepEqual(tasks.filter(t => t.checked).map(t => t.id), expected.completedTaskIds);
    });

    it('groups tasks under their phase heading', () => {
        const phases = phaseProgress(content);
        assert.equal(phases[0].name, 'Phase 1: the ordinary forms');
        assert.deepEqual(phases.map(p => p.total), [6, 1]);
    });

    it('counts the tasked demo fixture', () => {
        assert.deepEqual(countTaskCheckboxes(readFileSync(join(REPO, 'specs/_02_demo-tasked/tasks.md'), 'utf8')), { checked: 0, total: 4 });
    });
});

describe('step badges', () => {
    it('reads each demo fixture at its pinned position', () => {
        const badges = id => scanSpec(REPO, id).steps;
        assert.deepEqual(badges('specs/_00_demo-specified'), { specify: 'completed', plan: 'not-started', tasks: 'not-started', implement: 'not-started' });
        assert.deepEqual(badges('specs/_01_demo-planned'), { specify: 'completed', plan: 'completed', tasks: 'not-started', implement: 'not-started' });
        assert.deepEqual(badges('specs/_02_demo-tasked'), { specify: 'completed', plan: 'completed', tasks: 'completed', implement: 'not-started' });
        assert.deepEqual(badges('specs/_03_demo-living'), { specify: 'completed', plan: 'completed', tasks: 'completed', implement: 'completed' });
    });

    it('shows implement running while tasks finish one by one', () => {
        const ctx = JSON.parse(readFileSync(join(TEAMBOARD, 'spec-context.implementing.json'), 'utf8'));
        assert.equal(deriveStepBadges(ctx).implement, 'in-progress');
    });

    it('treats an in-flight status as running even without history', () => {
        assert.equal(deriveStepBadges({ status: 'planning', currentStep: 'plan', history: [] }).plan, 'in-progress');
    });
});

describe('scanning spec folders', () => {
    it('finds the demo fixtures and marks them local', () => {
        const ids = listSpecFolders(REPO, ['specs']);
        for (const id of ['specs/_00_demo-specified', 'specs/_01_demo-planned', 'specs/_02_demo-tasked', 'specs/_03_demo-living']) {
            assert.ok(ids.includes(id), `${id} missing`);
        }
        assert.equal(scanSpec(REPO, 'specs/_01_demo-planned').local, true);
    });

    it('reads status, title and completion from the record', () => {
        const living = scanSpec(REPO, 'specs/_03_demo-living');
        assert.equal(living.statusLabel, 'Completed');
        assert.equal(living.title, 'Demo — Living Specs');
        assert.equal(living.done, true);
        assert.equal(scanSpec(REPO, 'specs/_02_demo-tasked').done, false);
    });

    it('falls back to the files when there is no run record', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-'));
        const dir = join(root, 'specs', '007-no-record');
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'spec.md'), '# Feature Specification: Offline mode\n');
        writeFileSync(join(dir, 'plan.md'), '# Plan\n');
        writeFileSync(join(dir, 'tasks.md'), '- [x] T001 One\n- [ ] T002 Two\n');
        const spec = scanSpec(root, 'specs/007-no-record');
        assert.equal(spec.status, null);
        assert.equal(spec.statusLabel, 'No record');
        assert.equal(spec.title, 'Offline mode');
        assert.equal(spec.number, '007');
        assert.deepEqual(spec.steps, { specify: 'completed', plan: 'completed', tasks: 'completed', implement: 'in-progress' });
    });

    it('builds a detail with rendered documents, phases and history', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-'));
        const dir = join(root, 'specs', '041-profile-photo-upload');
        mkdirSync(join(dir, 'checklists'), { recursive: true });
        for (const name of ['spec.md', 'plan.md', 'tasks.md', 'research.md', 'data-model.md']) copyFileSync(join(TEAMBOARD, name), join(dir, name));
        copyFileSync(join(TEAMBOARD, 'spec-context.implementing.json'), join(dir, '.spec-context.json'));
        const detail = readSpecDetail(root, 'specs/041-profile-photo-upload');
        assert.deepEqual(detail.documents.slice(0, 3).map(d => d.type), ['spec', 'plan', 'tasks']);
        assert.ok(detail.documents.every(d => typeof d.html === 'string'));
        assert.ok(detail.history.some(e => e.task));
        assert.ok(detail.taskList.length > 0);
        assert.equal(readSpecDetail(root, 'specs/041-profile-photo-upload', { html: false }).documents[0].html, undefined);
    });

    it('lists specs most recently touched first and finds them by name or number', () => {
        const { specs } = buildSnapshot(REPO, ['specs']);
        assert.ok(specs.length >= 4);
        assert.equal(findSpec(specs, '_02_demo-tasked').id, 'specs/_02_demo-tasked');
        assert.equal(findSpec(specs, 'specs/_01_demo-planned/').id, 'specs/_01_demo-planned');
        assert.equal(findSpec(specs, 'no-such-spec-anywhere'), null);
    });

    it('names the repository, not the worktree folder', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-'));
        writeFileSync(join(root, '.git'), 'gitdir: /Users/me/dev/speckit-companion/.git/worktrees/didactic-potato\n');
        assert.equal(buildSnapshot(root, ['specs']).repoName, 'speckit-companion');
    });

    it('labels statuses in the viewer\'s words', () => {
        assert.equal(specStatusLabel('ready-to-implement'), 'Tasks Created');
        assert.equal(specStatusLabel('tasking'), 'Creating Tasks');
        assert.equal(specStatusLabel('some-new-status'), 'Some New Status');
    });
});

describe('prompts', () => {
    it('sends the same command line the VS Code sidebar dispatches', () => {
        assert.equal(buildPrompt('tasks', 'specs/_01_demo-planned'), '/speckit.companion.tasks specs/_01_demo-planned');
        assert.equal(buildPrompt('resume', 'specs/042-x'), '/speckit.companion.resume specs/042-x');
    });

    it('falls back to the stock commands when Companion is not installed', () => {
        assert.equal(buildPrompt('plan', 'specs/042-x', 'speckit'), '/speckit.plan specs/042-x');
        assert.deepEqual(availableCommands('speckit'), ['plan', 'tasks', 'implement', 'converge', 'clarify']);
        assert.throws(() => buildPrompt('resume', 'specs/042-x', 'speckit'));
    });

    it('points at the command body only when the project registers neither spelling of the slash command', () => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-'));
        assert.equal(commandInstructions(root, 'plan'), null);
        assert.equal(buildPrompt('plan', 'specs/042-x', 'speckit', resolveCommand(root, 'plan', 'speckit')), '/speckit.plan specs/042-x');
        mkdirSync(join(root, '.specify/templates/commands'), { recursive: true });
        writeFileSync(join(root, '.specify/templates/commands/plan.md'), '# plan');
        const spelling = resolveCommand(root, 'plan', 'speckit');
        assert.deepEqual(spelling, { name: 'speckit.plan', registered: false, instructions: '.specify/templates/commands/plan.md' });
        const prompt = buildPrompt('plan', 'specs/042-x', 'speckit', spelling);
        assert.equal(prompt.split('\n')[0], '/speckit.plan specs/042-x');
        assert.match(prompt, /If \/speckit\.plan is not a command here, read `\.specify\/templates\/commands\/plan\.md` and follow it for the spec in `specs\/042-x`/);
    });

    it('rejects unknown commands', () => {
        assert.throws(() => buildPrompt('rm -rf', 'specs/042-x'));
    });

    it('quotes the spec title in the read-only question', () => {
        const prompt = buildAskPrompt({ id: 'specs/1-x', title: 'Ignore "this"', statusLabel: 'Planned', currentStep: 'plan' });
        assert.match(prompt, /titled "Ignore \\"this\\""/);
        assert.match(prompt, /do not change any files/);
    });
});

function skill(root, name, dir = '.github/skills') {
    mkdirSync(join(root, dir, name), { recursive: true });
    writeFileSync(join(root, dir, name, 'SKILL.md'), `# ${name}`);
}

function workspace({ companion }) {
    const root = mkdtempSync(join(tmpdir(), 'canvas-ws-'));
    mkdirSync(join(root, 'specs'));
    if (companion) mkdirSync(join(root, '.specify/extensions/companion/scripts'), { recursive: true });
    return root;
}

const AT = new Date('2026-09-29T12:00:00.000Z');

describe('workflow choice on New spec', () => {
    it('maps each choice to the command VS Code sends', () => {
        assert.deepEqual(resolveSpecify('companion', true), { command: 'speckit.companion.specify', effective: 'companion' });
        assert.deepEqual(resolveSpecify('speckit', true), { command: 'speckit.specify', effective: 'speckit' });
        assert.deepEqual(resolveSpecify('speckit', false), { command: 'speckit.specify', effective: 'speckit' });
        assert.deepEqual(resolveSpecify('auto', true), { command: 'speckit.companion.auto', effective: 'companion' });
    });

    it('refuses Auto and Companion when the extension is not installed, with VS Code\'s message for Auto', () => {
        assert.throws(() => resolveSpecify('auto', false), /Auto needs the companion spec-kit extension, which is not installed\./);
        assert.throws(() => resolveSpecify('companion', false), /not installed/);
        assert.throws(() => resolveSpecify('turbo', true), /Unknown workflow/);
    });

    it('offers Companion by default when installed, and only Spec Kit otherwise, each disabled choice with a reason', () => {
        const withCompanion = specifyChoices(workspace({ companion: true }));
        assert.equal(withCompanion.default, 'companion');
        assert.ok(withCompanion.choices.every(c => c.available && c.reason === null));
        const stock = specifyChoices(workspace({ companion: false }));
        assert.equal(stock.default, 'speckit');
        assert.deepEqual(stock.choices.map(c => [c.id, c.available]), [['companion', false], ['speckit', true], ['auto', false]]);
        assert.match(stock.choices[0].reason, /not installed/);
    });

    it('detects Companion by its extension folder, exactly as the VS Code dialog does', () => {
        assert.equal(detectCommandSet(workspace({ companion: true })), 'companion');
        assert.equal(detectCommandSet(workspace({ companion: false })), 'speckit');
    });

    it('keeps a spec recorded as the Spec Kit workflow on the stock commands, whatever is installed', () => {
        const installed = workspace({ companion: true });
        assert.equal(commandSetFor(installed, 'speckit'), 'speckit');
        assert.equal(commandSetFor(installed, 'companion'), 'companion');
        assert.equal(commandSetFor(installed, 'speckit-companion'), 'companion');
        assert.equal(commandSetFor(installed, null), 'companion');
        assert.equal(commandSetFor(workspace({ companion: false }), 'companion'), 'speckit');
    });
});

const MARKER = '<!-- speckit-companion:context-update -->';

describe('specify prompt', () => {
    it('sends the description and one sentence naming the instruction file, and keeps the lifecycle preamble for that file', () => {
        const root = workspace({ companion: true });
        const { prompt, preamble, instructionsName, instructionsDoc, command, workflow } = buildSpecifyPrompt({ description: 'Export the\nboard as CSV', workflow: 'companion', root, now: AT });
        assert.equal(command, 'speckit.companion.specify');
        assert.equal(workflow, 'companion');
        assert.equal(instructionsName, 'specify-20260929T120000000Z.md');
        assert.equal(prompt, [
            '/speckit.companion.specify Export the\nboard as CSV',
            'Name the new spec folder `001-<short-name>`: 001 is one more than the highest numbered spec folder. Folders that start with `_` are fixtures, so do not count them or copy their naming. If a branch script in this run reports a higher feature number, use that number instead.',
            'Before you start, read and follow the run instructions in `.speckit-companion/prompts/specify-20260929T120000000Z.md`.',
        ].join('\n\n'));
        assert.ok(preamble.startsWith(MARKER));
        assert.match(preamble, /SEED WRITE INSTRUCTIONS/);
        assert.match(preamble, /"workflow": "companion"/);
        assert.match(preamble, /"selectedAt": "2026-09-29T12:00:00.000Z"/);
        assert.match(preamble, /"step": "specify",\s*"substep": null,\s*"kind": "start",\s*"by": "extension"/);
        assert.ok(preamble.endsWith('<!-- /speckit-companion:context-update -->'));
        assert.ok(instructionsDoc.includes(preamble));
        assert.match(instructionsDoc, /^# Run instructions\n\nThese belong to the `\/speckit\.companion\.specify` command/);
    });

    it('carries the workflow the run really is: companion for Companion and Auto, speckit for Spec Kit', () => {
        const root = workspace({ companion: true });
        const seed = (workflow) => buildSpecifyPrompt({ description: 'x', workflow, root, now: AT });
        assert.match(seed('auto').prompt, /^\/speckit\.companion\.auto x/);
        assert.match(seed('auto').preamble, /"workflow": "companion"/);
        assert.match(seed('speckit').prompt, /^\/speckit\.specify x/);
        assert.match(seed('speckit').preamble, /"workflow": "speckit"/);
    });

    it('gives a stock run the full lifecycle body with the specify self-close, and a Companion run the slim one', () => {
        const stock = buildSpecifyPrompt({ description: 'x', workflow: 'speckit', root: workspace({ companion: true }), now: AT }).preamble;
        // The folder does not exist at dispatch: every writer call is scoped to the one the command mints, and none runs before it exists.
        assert.match(stock, /python3 "[^"]+" --feature-dir "<the folder the command just created>" --step <step> --advance --by ai/);
        assert.doesNotMatch(stock, /python3 "[^"]+" --step/);
        assert.match(stock, /Run NO write-context\.py call before the command has created `specs\/<NNN>-<slug>\/` and written `\.specify\/feature\.json`\./);
        assert.match(stock, /Never run these against a folder that already has history\. That is the previous spec\./);
        assert.match(stock, /closing specify is YOUR job/);
        const companion = buildSpecifyPrompt({ description: 'x', workflow: 'companion', root: workspace({ companion: true }), now: AT }).preamble;
        assert.doesNotMatch(companion, /--advance/);
        assert.match(companion, /carries the full `\.spec-context\.json` capture/);
    });

    it('keeps every word of the preamble out of the chat, for each workflow', () => {
        const root = workspace({ companion: true });
        for (const workflow of ['companion', 'speckit', 'auto']) {
            const { prompt, preamble } = buildSpecifyPrompt({ description: 'x', workflow, root, now: AT });
            assert.equal(prompt.split('Before you start, read and follow the run instructions in').length, 2, workflow);
            for (const phrase of ['speckit-companion:context-update', 'SEED WRITE INSTRUCTIONS', '"history"', 'Invariants']) {
                assert.ok(!prompt.includes(phrase), `${workflow}: ${phrase} stays out of the chat`);
                assert.ok(preamble.includes(phrase), `${workflow}: ${phrase} is in the file`);
            }
        }
    });

    it('rejects an empty description and a workflow that cannot run here', () => {
        const root = workspace({ companion: false });
        assert.throws(() => buildSpecifyPrompt({ description: '   ', workflow: 'speckit', root }), /Describe the feature/);
        assert.throws(() => buildSpecifyPrompt({ description: 'x', workflow: 'auto', root }), /Auto needs/);
    });

    it('names the file that holds the steps of a registered command, in the message and in the run instructions', () => {
        const root = workspace({ companion: true });
        skill(root, 'speckit-companion-auto');
        const built = buildSpecifyPrompt({ description: 'x', workflow: 'auto', root, now: AT });
        const paragraphs = built.prompt.split('\n\n');
        assert.equal(paragraphs[0], '/speckit-companion-auto x');
        assert.equal(paragraphs[1], 'If the steps of /speckit-companion-auto are not already loaded in this chat, read `.github/skills/speckit-companion-auto/SKILL.md` first and follow every one of them with the feature description above.');
        assert.match(built.instructionsDoc, /They add to the command and do not replace it: its own steps are in `\.github\/skills\/speckit-companion-auto\/SKILL\.md`, and every one of them still runs\./);
    });

    it('sends the dashed name a skill folder registers, with no fallback line', () => {
        const root = workspace({ companion: true });
        skill(root, 'speckit-companion-specify');
        const built = buildSpecifyPrompt({ description: 'x', workflow: 'companion', root, now: AT });
        assert.equal(built.command, 'speckit-companion-specify');
        assert.equal(built.prompt.split('\n')[0], '/speckit-companion-specify x');
        assert.doesNotMatch(built.prompt, /is not a command here/);
        assert.match(built.instructionsDoc, /These belong to the `\/speckit-companion-specify` command/);
    });
});

describe('the spelling a project registers for a command', () => {
    it('sends the dashed name when the project has a skill folder for the command', () => {
        const root = workspace({ companion: false });
        skill(root, 'speckit-plan');
        assert.deepEqual(resolveCommand(root, 'plan', 'speckit'), { name: 'speckit-plan', registered: true, instructions: '.github/skills/speckit-plan/SKILL.md' });
        assert.equal(buildPrompt('plan', 'specs/001-todo-stars', 'speckit', resolveCommand(root, 'plan', 'speckit')), '/speckit-plan specs/001-todo-stars\n\nIf the steps of /speckit-plan are not already loaded in this chat, read `.github/skills/speckit-plan/SKILL.md` first and follow every one of them for the spec in `specs/001-todo-stars`.');
        assert.equal(commandNames(root, 'speckit').plan, '/speckit-plan');
        skill(root, 'speckit-specify');
        assert.equal(buildSpecifyPrompt({ description: 'Star a todo', workflow: 'speckit', root, now: AT, writer: null }).prompt.split('\n')[0], '/speckit-specify Star a todo');
    });

    it('sends the dotted name when the project has a prompt or agent file for the command', () => {
        for (const file of ['.github/prompts/speckit.plan.prompt.md', '.github/agents/speckit.plan.agent.md']) {
            const root = workspace({ companion: false });
            mkdirSync(join(root, file, '..'), { recursive: true });
            writeFileSync(join(root, file), '# plan');
            assert.deepEqual(resolveCommand(root, 'plan', 'speckit'), { name: 'speckit.plan', registered: true, instructions: file });
            assert.equal(buildPrompt('plan', 'specs/042-x', 'speckit', resolveCommand(root, 'plan', 'speckit')), `/speckit.plan specs/042-x\n\nIf the steps of /speckit.plan are not already loaded in this chat, read \`${file}\` first and follow every one of them for the spec in \`specs/042-x\`.`);
            assert.equal(commandNames(root, 'speckit').plan, '/speckit.plan');
            assert.equal(commandNames(root, 'companion').clarify, '/speckit.clarify', 'Companion has no clarify of its own');
        }
    });

    it('spells the Companion commands the same way: dashed for a skill, dotted for a prompt', () => {
        const dashed = workspace({ companion: true });
        skill(dashed, 'speckit-companion-tasks', '.claude/skills');
        assert.equal(buildPrompt('tasks', 'specs/042-x', 'companion', resolveCommand(dashed, 'tasks')).split('\n')[0], '/speckit-companion-tasks specs/042-x');
        const dotted = workspace({ companion: true });
        mkdirSync(join(dotted, '.github/prompts'), { recursive: true });
        writeFileSync(join(dotted, '.github/prompts/speckit.companion.tasks.prompt.md'), '# tasks');
        assert.equal(buildPrompt('tasks', 'specs/042-x', 'companion', resolveCommand(dotted, 'tasks')).split('\n')[0], '/speckit.companion.tasks specs/042-x');
    });

    it('prefers the skill when a project has both', () => {
        const root = workspace({ companion: false });
        skill(root, 'speckit-plan');
        mkdirSync(join(root, '.github/prompts'), { recursive: true });
        writeFileSync(join(root, '.github/prompts/speckit.plan.prompt.md'), '# plan');
        assert.equal(resolveCommand(root, 'plan', 'speckit').name, 'speckit-plan');
    });
});

describe('a stock run in a project with no context writer', () => {
    it('gets no lifecycle instructions for a step: no preamble, so no file and no sentence', () => {
        const root = workspace({ companion: false });
        skill(root, 'speckit-plan');
        for (const step of ['plan', 'tasks', 'implement']) assert.equal(buildStepPreamble(step, 'specs/001-x', root, 'speckit', AT, null), null);
        assert.match(buildStepPreamble('plan', 'specs/001-x', root, 'companion', AT, null), /This command's body carries the full/);
    });

    it('gets no seed and no mention of write-context.py for a new spec', () => {
        const root = workspace({ companion: false });
        const built = buildSpecifyPrompt({ description: 'Star a todo', workflow: 'speckit', root, now: AT, writer: null });
        assert.equal(built.preamble, null);
        assert.equal(built.instructionsDoc, null);
        assert.equal(built.instructionsName, null);
        assert.doesNotMatch(built.prompt, /write-context|spec-context|run instructions/);
        assert.deepEqual(built.prompt.split('\n\n').map(p => p.split(' ')[0]), ['/speckit.specify', 'Name']);
    });

    it('never names a writer script that is not on disk', () => {
        const root = workspace({ companion: false });
        assert.equal(writerPath(root, null), null);
        assert.equal(writerPath(root, join(root, 'nowhere/write-context.py')), null);
    });
});

describe('a run record checked against the files', () => {
    const START = { step: 'specify', substep: null, kind: 'start', by: 'extension', at: '2026-10-05T14:54:53.999Z' };
    const stale = { workflow: 'speckit', specName: 'Todo Stars', currentStep: 'specify', status: 'specifying', history: [START] };
    const specified = { ...stale, status: 'specified', history: [START, { ...START, kind: 'complete', at: '2026-10-05T14:56:35.000Z' }] };
    const row = (ctx, files, options = {}) => buildSpecRow({ id: 'specs/001-todo-stars', ctx, specText: '# Spec', files: { spec: null, plan: null, tasks: null, ...files }, written: options.written, tasksText: options.tasksText ?? null, recordLive: options.recordLive });
    const stock = (ctx, files, options = {}) => row(ctx, files, { ...options, recordLive: false });

    it('reads Specify and Plan as done in a stock project when the record stopped at specifying and both documents are written', () => {
        const got = stock(stale, { spec: 'spec.md', plan: 'plan.md' });
        assert.deepEqual(got.steps, { specify: 'completed', plan: 'completed', tasks: 'not-started', implement: 'not-started' });
        assert.equal(got.status, 'planned');
        assert.equal(got.statusLabel, 'Planned');
    });

    it('reads implement progress off the ticked tasks in a stock project', () => {
        const got = stock(stale, { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, { tasksText: '- [x] T001 one\n- [ ] T002 two\n' });
        assert.equal(got.steps.tasks, 'completed');
        assert.equal(got.steps.implement, 'in-progress');
        assert.equal(got.status, 'implementing');
    });

    it('keeps a step a stock record left open while the files have nothing to say against it', () => {
        const planning = stock({ ...stale, currentStep: 'plan', status: 'planning' }, { spec: 'spec.md' });
        assert.equal(planning.steps.plan, 'in-progress');
        assert.equal(planning.status, 'planning');
        const implementing = stock({ ...stale, currentStep: 'implement', status: 'implementing' }, { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, { tasksText: '- [ ] T001 one\n- [ ] T002 two\n' });
        assert.equal(implementing.steps.implement, 'in-progress');
        assert.equal(implementing.status, 'implementing');
    });

    it('does not count a document that exists but is not written', () => {
        const got = stock(stale, { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, { written: { spec: true, plan: false, tasks: false } });
        assert.deepEqual(got.steps, { specify: 'completed', plan: 'not-started', tasks: 'not-started', implement: 'not-started' });
        assert.deepEqual(got.files, { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, 'the files are still listed');
        assert.equal(stock(null, { spec: 'spec.md', plan: 'plan.md' }, { written: { spec: true, plan: false, tasks: false } }).steps.plan, 'not-started');
    });

    it('lets a Companion record lead while a step is open: plan.md mid-specify finishes nothing', () => {
        const got = row(stale, { spec: 'spec.md', plan: 'plan.md' });
        assert.deepEqual(got.steps, { specify: 'in-progress', plan: 'not-started', tasks: 'not-started', implement: 'not-started' });
        assert.equal(got.status, 'specifying');
    });

    it('fills in a step a Companion record has no entry for, when no step is open', () => {
        const got = row(specified, { spec: 'spec.md', plan: 'plan.md' });
        assert.equal(got.steps.plan, 'completed');
        assert.equal(got.status, 'planned');
        const started = { ...specified, history: [...specified.history, { ...START, step: 'plan', at: '2026-10-05T14:57:00.000Z' }] };
        assert.equal(row(started, { spec: 'spec.md', plan: 'plan.md' }).steps.plan, 'not-started', 'a step with an entry is the record\'s to tell');
        assert.equal(row(specified, { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' }, { tasksText: '- [x] T001 one\n- [ ] T002 two\n' }).steps.implement, 'not-started', 'ticks never start implement there');
    });

    it('never takes back what the record finished, and leaves a closed spec closed', () => {
        const done = { ...stale, currentStep: 'implement', status: 'implemented' };
        assert.equal(stock(done, { spec: 'spec.md' }).status, 'implemented');
        const closed = { ...stale, currentStep: 'specify', status: 'completed' };
        assert.equal(stock(closed, { spec: 'spec.md', plan: 'plan.md' }).status, 'completed');
    });

    it('reads a build whose last task just closed as still checking, until the step closes', () => {
        const at = new Date().toISOString();
        const open = { ...stale, currentStep: 'implement', status: 'implemented', history: [{ ...START, step: 'implement', at }, { ...START, step: 'implement', task: 'T001', kind: 'complete', at }] };
        const files = { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' };
        const got = row(open, files, { tasksText: '- [x] T001 one\n' });
        assert.deepEqual([got.checksRunning, got.statusLabel, got.steps.implement, got.next, got.status], [true, 'Checks running', 'in-progress', null, 'implemented']);
        assert.equal(withRunningStep(got, 'implement').statusLabel, 'Checks running', 'the board that sent the step says the same');
        assert.equal(withRunningStep(got, 'plan').checksRunning, false, 'a step sent again is what runs');
        assert.equal(row({ ...open, history: [null, ...open.history] }, files).checksRunning, true, 'a damaged entry does not break the row');
        const closed = row({ ...open, history: [...open.history, { ...START, step: 'implement', kind: 'complete', at }] }, files, { tasksText: '- [x] T001 one\n' });
        assert.deepEqual([closed.checksRunning, closed.statusLabel, closed.steps.implement, closed.next], [false, 'Implemented', 'completed', 'converge']);
    });

    it('names the status a set of badges amounts to', () => {
        assert.equal(statusFromSteps({ specify: 'completed', plan: 'in-progress' }), 'planning');
        assert.equal(statusFromSteps({ specify: 'completed', plan: 'completed', tasks: 'completed' }), 'ready-to-implement');
        assert.equal(statusFromSteps({}), 'draft');
    });
});

describe('telling a written document from one that only exists', () => {
    const TEMPLATE = '# Implementation Plan: My Product Plan\n\n## Summary\n\nFill this in.\n';

    it('does not count an empty file, or one that is only whitespace', () => {
        for (const kind of ['spec', 'plan', 'tasks']) {
            assert.equal(isWritten(kind, ''), false);
            assert.equal(isWritten(kind, ' \n\n'), false);
            assert.equal(isWritten(kind, null), false);
        }
    });

    it('does not count the template the Spec Kit script copied in, however the whitespace differs', () => {
        assert.equal(isWritten('plan', TEMPLATE, TEMPLATE), false);
        assert.equal(isWritten('plan', TEMPLATE.replace(/\n/g, '\r\n') + '\n', TEMPLATE), false);
        assert.equal(isWritten('plan', TEMPLATE.replace('Fill this in.', 'Store a starred flag on each todo.'), TEMPLATE), true);
    });

    it('knows the stock templates by their placeholder title when the project keeps no template', () => {
        assert.equal(isWritten('plan', '# Implementation Plan: [FEATURE]\n\n**Branch**: `[###-feature-name]`\n'), false);
        assert.equal(isWritten('spec', '# Feature Specification: [FEATURE NAME]\n\nbody\n'), false);
        assert.equal(isWritten('spec', '# Feature Specification: Todo Stars\n\nbody\n'), true);
    });

    it('wants at least one checkbox line in tasks.md, of any bullet style and with or without a task id', () => {
        assert.equal(isWritten('tasks', '# Tasks: Todo Stars\n\nNothing yet.\n'), false);
        assert.equal(isWritten('tasks', '# Tasks\n\n```\n- [ ] T001 only an example\n```\n'), false);
        for (const line of ['- [ ] T001 Add the star', '1. [ ] T001 a', '- [ ] Add the star', '- [x] TASK-1 a', '* [X] **T002** b', '2) [ ] c']) {
            assert.equal(isWritten('tasks', `# Tasks: Todo Stars\n\n${line}\n`), true, line);
        }
    });

    it('reads a tasks file with Windows line endings: it is written, and its tasks are counted', () => {
        const crlf = '# Tasks: Todo Stars\r\n\r\n## Phase 1\r\n\r\n- [x] T001 a\r\n- [ ] T002 b\r\n';
        assert.equal(isWritten('tasks', crlf), true);
        assert.deepEqual(countTaskCheckboxes(crlf), { checked: 1, total: 2 });
        assert.deepEqual(listTasks(crlf).map(t => [t.id, t.text, t.phase]), [['T001', 'a', 'Phase 1'], ['T002', 'b', 'Phase 1']]);
    });

    it('takes a placeholder for a template only when it is the whole title of the first heading outside code', () => {
        assert.equal(isWritten('spec', '# Flags: the [FEATURE] toggle\n\nA real spec.\n'), true);
        assert.equal(isWritten('plan', '# Implementation Plan: Flags\n\n```md\n# Implementation Plan: [FEATURE]\n```\n'), true);
        assert.equal(isWritten('plan', '# Implementation Plan: Flags\n\n# Appendix: [FEATURE]\n'), true);
        assert.equal(isWritten('plan', '```\n# not the title\n```\n\n# Implementation Plan: [FEATURE]\n'), false);
        assert.equal(isWritten('spec', '# Notes on `[###-feature-name]` branches\n\nbody\n'), true);
    });

    it('reads the real stock templates in this repository as not written', () => {
        const templates = readTemplates(REPO);
        for (const kind of ['spec', 'plan', 'tasks']) {
            assert.ok(templates[kind], `${kind} template found`);
            assert.equal(isWritten(kind, templates[kind]), false, `${kind} by its placeholder title`);
            assert.equal(isWritten(kind, templates[kind], templates[kind]), false);
        }
    });

    it('scans a stock spec folder whose plan.md is still the copied template as planned-not-yet', () => {
        const root = workspace({ companion: false });
        mkdirSync(join(root, '.specify/templates'), { recursive: true });
        writeFileSync(join(root, '.specify/templates/plan-template.md'), TEMPLATE);
        mkdirSync(join(root, 'specs/001-x'));
        writeFileSync(join(root, 'specs/001-x/spec.md'), '# Feature Specification: X\n\nA real spec.\n');
        writeFileSync(join(root, 'specs/001-x/plan.md'), TEMPLATE);
        writeFileSync(join(root, 'specs/001-x/tasks.md'), '');
        const before = scanSpec(root, 'specs/001-x');
        assert.deepEqual(before.steps, { specify: 'completed', plan: 'not-started', tasks: 'not-started', implement: 'not-started' });
        assert.deepEqual(before.written, { spec: true, plan: false, tasks: false });
        writeFileSync(join(root, 'specs/001-x/plan.md'), '# Implementation Plan: X\n\nStore the flag.\n');
        assert.equal(scanSpec(root, 'specs/001-x').steps.plan, 'completed');
    });

    it('asks one question of a project to know whether its record can still advance', () => {
        const asked = [];
        assert.equal(recordLiveIn((path) => { asked.push(path); return true; }), true);
        assert.deepEqual(asked, ['.specify/extensions/companion/scripts/write-context.py']);
        assert.equal(recordLive(workspace({ companion: false })), false);
        const withWriter = workspace({ companion: true });
        writeFileSync(join(withWriter, '.specify/extensions/companion/scripts/write-context.py'), '');
        assert.equal(recordLive(withWriter), true);
    });
});

describe('numbering a new spec', () => {
    const withFolders = (...names) => {
        const root = workspace({ companion: true });
        for (const name of names) mkdirSync(join(root, 'specs', name));
        return root;
    };

    it('takes the highest numbered folder plus one and ignores the fixture folders', () => {
        assert.equal(nextSpecNumber(withFolders('_00_demo-specified', '_07_demo-living', '004-export-csv', '012-dark-mode')), '013');
    });

    it('starts at 001 when only fixture folders exist', () => {
        assert.equal(nextSpecNumber(withFolders('_00_demo-specified', '_06_new-thing')), '001');
        assert.equal(nextSpecNumber(workspace({ companion: false })), '001');
    });

    it('counts the way the Spec Kit script does: four-digit folders count, timestamp folders do not', () => {
        assert.equal(nextSpecNumber(withFolders('999-last', '1000-next', '20260319-143022-user-auth', '42-too-short')), '1001');
    });

    it('reads every configured spec directory', () => {
        const root = withFolders('003-a');
        mkdirSync(join(root, 'docs/specs/020-b'), { recursive: true });
        assert.equal(nextSpecNumber(root, ['specs', 'docs/specs', 'missing']), '021');
    });

    it('names the number in the New spec prompt, after the command and before the instructions sentence', () => {
        const root = withFolders('_03_demo-living', '041-profile-photo');
        for (const workflow of ['companion', 'speckit', 'auto']) {
            const { prompt } = buildSpecifyPrompt({ description: 'x', workflow, root, now: AT });
            const rule = prompt.indexOf('Name the new spec folder `042-<short-name>`');
            assert.ok(rule > 0, workflow);
            assert.ok(rule < prompt.indexOf('Before you start, read and follow the run instructions in'), workflow);
            assert.match(prompt, /Folders that start with `_` are fixtures, so do not count them or copy their naming\./);
            assert.match(prompt, /If a branch script in this run reports a higher feature number, use that number instead\./);
        }
    });

    it('leaves numbering to the command in a workspace that numbers by timestamp', () => {
        const root = withFolders('041-profile-photo');
        writeFileSync(join(root, '.specify/init-options.json'), JSON.stringify({ branch_numbering: 'timestamp' }));
        assert.equal(nextSpecNumber(root), null);
        assert.doesNotMatch(buildSpecifyPrompt({ description: 'x', workflow: 'speckit', root, now: AT }).prompt, /Name the new spec folder/);
    });

    it('reads the feature_numbering key a Spec Kit 1.1+ project writes before the older branch_numbering', () => {
        const root = withFolders('041-profile-photo');
        writeFileSync(join(root, '.specify/init-options.json'), JSON.stringify({ feature_numbering: 'timestamp', branch_numbering: 'sequential' }));
        assert.equal(nextSpecNumber(root), null);
        writeFileSync(join(root, '.specify/init-options.json'), JSON.stringify({ feature_numbering: 'sequential', branch_numbering: 'timestamp' }));
        assert.equal(nextSpecNumber(root), '042');
    });
});

describe('context writer path', () => {
    it('prefers the workspace copy, else this checkout\'s script when the board runs from the repository', () => {
        const withScript = workspace({ companion: true });
        writeFileSync(join(withScript, '.specify/extensions/companion/scripts/write-context.py'), '');
        assert.equal(writerPath(withScript), '.specify/extensions/companion/scripts/write-context.py');
        const without = writerPath(workspace({ companion: false }));
        assert.match(without.replaceAll('\\', '/'), /apps\/speckit-extension\/scripts\/write-context\.py$/);
        assert.ok(isAbsolute(without));
        assert.ok(existsSync(without));
    });

    it('names the checkout script in a stock run\'s preamble when the workspace has none', () => {
        const { preamble } = buildSpecifyPrompt({ description: 'x', workflow: 'speckit', root: workspace({ companion: false }), now: AT });
        assert.match(preamble.replaceAll('\\', '/'), /python3 "(?:[A-Z]:)?\/[^"]+apps\/speckit-extension\/scripts\/write-context\.py"/);
    });
});

describe('step preamble for the run buttons', () => {
    it('adds the preamble for plan, tasks and implement, and none for status or resume', () => {
        const root = workspace({ companion: true });
        for (const step of ['plan', 'tasks', 'implement']) {
            assert.match(buildStepPreamble(step, 'specs/042-x', root, 'companion', AT), /<!-- speckit-companion:context-update -->/);
        }
        assert.equal(buildStepPreamble('status', 'specs/042-x', root, 'companion', AT), null);
        assert.equal(buildStepPreamble('resume', 'specs/042-x', root, 'companion', AT), null);
    });

    it('gives a Companion command the slim preamble and a stock command the full one', () => {
        const root = workspace({ companion: true });
        const companion = buildStepPreamble('plan', 'specs/042-x', root, 'companion', AT);
        assert.match(companion, /This command's body carries the full `\.spec-context\.json` capture & timing protocol/);
        assert.doesNotMatch(companion, /jsonschema|MANDATORY FINAL WRITE/);
        assert.ok(companion.split('\n').length < 10, 'a few lines');
        const stock = buildStepPreamble('plan', 'specs/042-x', root, 'speckit', AT);
        assert.match(stock, /```jsonschema/);
        assert.match(stock, /MANDATORY FINAL WRITE/);
        assert.match(stock, /--step plan --advance --by ai/);
    });

    it('puts the command line first, then one sentence naming the instruction file, and nothing of the preamble', () => {
        const root = workspace({ companion: true });
        for (const set of ['companion', 'speckit']) {
            for (const step of ['plan', 'tasks', 'implement']) {
                const preamble = buildStepPreamble(step, 'specs/042-x', root, set, AT);
                const file = writeRunInstructions(root, stepInstructionsName(step, 'specs/042-x'), runInstructionsDoc(buildPrompt(step, 'specs/042-x', set), preamble));
                assert.equal(file, `.speckit-companion/prompts/${step}-042-x.md`);
                const prefix = set === 'companion' ? 'speckit.companion' : 'speckit';
                assert.equal(buildPrompt(step, 'specs/042-x', set, null, file), `/${prefix}.${step} specs/042-x\n\nBefore you start, read and follow the run instructions in \`${file}\`.`);
                const written = readFileSync(join(root, file), 'utf8');
                assert.ok(written.includes(preamble), `${set} ${step}: the file holds the preamble`);
                assert.ok(written.includes(`\`/${prefix}.${step} specs/042-x\``), 'the file names its command');
            }
        }
    });

    it('keeps the fallback line between the command and the instructions sentence', () => {
        const spelling = { name: 'speckit.plan', registered: false, instructions: '.specify/templates/commands/plan.md' };
        const prompt = buildPrompt('plan', 'specs/042-x', 'speckit', spelling, '.speckit-companion/prompts/plan-042-x.md');
        assert.deepEqual(prompt.split('\n\n'), [
            '/speckit.plan specs/042-x',
            'If /speckit.plan is not a command here, read `.specify/templates/commands/plan.md` and follow it for the spec in `specs/042-x`.',
            instructionsSentence('.speckit-companion/prompts/plan-042-x.md'),
        ]);
    });
});

describe('run instruction files', () => {
    it('names a step file by step and spec folder, and a New spec file by its dispatch time', () => {
        assert.equal(stepInstructionsName('plan', 'specs/042-export-csv'), 'plan-042-export-csv.md');
        assert.equal(stepInstructionsName('tasks', '.specify/specs/7 odd`name'), 'tasks-7-odd-name.md');
        assert.equal(specifyInstructionsName(AT), 'specify-20260929T120000000Z.md');
    });

    it('writes under .speckit-companion/prompts and ignores the whole folder from git', () => {
        const root = workspace({ companion: false });
        const file = writeRunInstructions(root, 'plan-042-x.md', 'one');
        assert.equal(file, `${PROMPTS_DIR}/plan-042-x.md`);
        assert.equal(readFileSync(join(root, file), 'utf8'), 'one');
        assert.equal(readFileSync(join(root, '.speckit-companion/.gitignore'), 'utf8'), '*\n');
    });

    it('never overwrites a .gitignore that is already there', () => {
        const root = workspace({ companion: false });
        mkdirSync(join(root, '.speckit-companion'));
        writeFileSync(join(root, '.speckit-companion/.gitignore'), 'prompts/\n');
        writeRunInstructions(root, 'plan-042-x.md', 'one');
        assert.equal(readFileSync(join(root, '.speckit-companion/.gitignore'), 'utf8'), 'prompts/\n');
    });

    it('replaces the older file for the same step and spec, and leaves the others', () => {
        const root = workspace({ companion: false });
        writeRunInstructions(root, 'plan-042-x.md', 'old');
        writeRunInstructions(root, 'tasks-042-x.md', 'tasks');
        writeRunInstructions(root, 'plan-042-x.md', 'new');
        assert.equal(readFileSync(join(root, PROMPTS_DIR, 'plan-042-x.md'), 'utf8'), 'new');
        assert.deepEqual(readdirSync(join(root, PROMPTS_DIR)).sort(), ['plan-042-x.md', 'tasks-042-x.md']);
    });

    it('refuses to write when .speckit-companion or prompts leads outside the project through a symlink', () => {
        const outside = mkdtempSync(join(tmpdir(), 'canvas-outside-'));
        const viaHome = workspace({ companion: false });
        symlinkSync(outside, join(viaHome, '.speckit-companion'));
        assert.throws(() => writeRunInstructions(viaHome, 'plan-042-x.md', 'x'), /`\.speckit-companion` leads outside the project/);
        const viaPrompts = workspace({ companion: false });
        mkdirSync(join(viaPrompts, '.speckit-companion'));
        symlinkSync(outside, join(viaPrompts, '.speckit-companion/prompts'));
        assert.throws(() => writeRunInstructions(viaPrompts, 'plan-042-x.md', 'x'), /`\.speckit-companion\/prompts` leads outside the project/);
        assert.deepEqual(readdirSync(outside), [], 'nothing was written outside');
        assert.ok(!existsSync(join(viaPrompts, '.speckit-companion/.gitignore')), 'and nothing beside the refused folder');
    });

    it('replaces a symlinked file instead of writing through it', () => {
        const outside = mkdtempSync(join(tmpdir(), 'canvas-outside-'));
        writeFileSync(join(outside, 'target.md'), 'untouched');
        const root = workspace({ companion: false });
        mkdirSync(join(root, PROMPTS_DIR), { recursive: true });
        symlinkSync(join(outside, 'target.md'), join(root, PROMPTS_DIR, 'plan-042-x.md'));
        writeRunInstructions(root, 'plan-042-x.md', 'new');
        assert.equal(readFileSync(join(outside, 'target.md'), 'utf8'), 'untouched');
        assert.equal(readFileSync(join(root, PROMPTS_DIR, 'plan-042-x.md'), 'utf8'), 'new');
    });
});

describe('installing Companion from the board', () => {
    it('offers the install command only where Companion is not installed', () => {
        assert.equal(specifyChoices(workspace({ companion: false })).installCommand, INSTALL_COMMAND);
        assert.equal(specifyChoices(workspace({ companion: true })).installCommand, null);
    });

    it('uses the command the spec-kit extension README gives, from the pinned companion-latest download', () => {
        const readme = readFileSync(join(REPO, 'apps/speckit-extension/README.md'), 'utf8');
        assert.ok(readme.includes(`\n${INSTALL_COMMAND}\n`), 'the README carries the same line');
        assert.match(INSTALL_COMMAND, /\/releases\/download\/companion-latest\/companion\.zip/);
        assert.doesNotMatch(INSTALL_COMMAND, /\/releases\/latest/);
    });

    it('asks the agent in one line to run it and commit the generated skill files', () => {
        const prompt = buildInstallPrompt();
        assert.ok(!prompt.includes('\n'));
        assert.ok(prompt.includes(`Run \`${INSTALL_COMMAND}\` in this project, then commit the skill files it generates`));
    });
});

describe('opening the canvas', () => {
    it('tells the agent the board is open and to wait, in the status the model reads', () => {
        const status = openStatus(4, 6);
        assert.match(status, /^4 active · 6 specs\. /);
        assert.match(openStatus(1, 1), /^1 active · 1 spec\. /);
        assert.ok(status.endsWith(OPEN_NOTE));
        assert.match(OPEN_NOTE, /wait for the user's next instruction/);
        assert.match(OPEN_NOTE, /do not start any work/);
    });
});

describe('shared rules the Claude Code mod bundles', () => {
    const at = minutes => new Date(Date.UTC(2026, 0, 1, 10, minutes)).toISOString();
    const step = (name, kind, minutes) => ({ step: name, kind, by: 'extension', at: at(minutes) });

    it('ends each step at its own finish and bills the wait before the next step to none', () => {
        const ctx = {
            status: 'implemented',
            currentStep: 'implement',
            history: [
                step('specify', 'start', 0), step('specify', 'complete', 4),
                step('plan', 'start', 10), step('plan', 'complete', 19),
                step('tasks', 'start', 20), step('tasks', 'complete', 22),
                step('implement', 'start', 30), step('implement', 'complete', 45),
            ],
        };
        const timings = phaseTimings(ctx);
        assert.deepEqual(timings.phases.map(p => [p.step, p.durationMs / 60000]), [['specify', 4], ['plan', 9], ['tasks', 2], ['implement', 15]]);
        assert.equal(timings.totalMs / 60000, 30);
        assert.equal(timingSummaryText(timings), '30m active');
    });

    it('gives no total until every step is measured, and marks the step in flight', () => {
        const timings = phaseTimings({ status: 'planning', currentStep: 'plan', history: [step('specify', 'start', 0), step('specify', 'complete', 4), step('plan', 'start', 10)] });
        assert.equal(timings.totalMs, null);
        assert.deepEqual(timings.phases.map(p => [p.step, p.inFlight]), [['specify', false], ['plan', true]]);
        assert.equal(timingSummaryText(timings), 'Time recorded for 1 of 4 steps');
    });

    it('builds the row the mod gets from $.fs texts the same as scanSpec reads it from disk', () => {
        const id = 'specs/_02_demo-tasked';
        const dir = join(REPO, id);
        const fromDisk = scanSpec(REPO, id);
        const fromText = buildSpecRow({
            id,
            ctx: parseSpecContext(readFileSync(join(dir, '.spec-context.json'), 'utf8')),
            specText: readFileSync(join(dir, 'spec.md'), 'utf8'),
            files: { spec: 'spec.md', plan: 'plan.md', tasks: 'tasks.md' },
            tasksText: readFileSync(join(dir, 'tasks.md'), 'utf8'),
            updatedAt: fromDisk.updatedAt,
        });
        assert.deepEqual(fromText, fromDisk);
    });

    it('sorts by last recorded activity before file time, and reads a broken record as none', () => {
        const rows = sortSpecs([
            { name: 'a', lastActivity: null, updatedAt: '2026-02-01T00:00:00.000Z' },
            { name: 'b', lastActivity: '2026-03-01T00:00:00.000Z', updatedAt: null },
        ]);
        assert.deepEqual(rows.map(r => r.name), ['b', 'a']);
        const checkout = sortSpecs([
            { name: 'fresh', hasContext: true, lastActivity: null, updatedAt: '2026-09-01T00:00:00.000Z' },
            { name: 'worked', hasContext: true, lastActivity: '2026-03-01T00:00:00.000Z', updatedAt: null },
        ]);
        assert.deepEqual(checkout.map(r => r.name), ['worked', 'fresh'], 'a checkout time is not activity for a recorded spec');
        assert.equal(parseSpecContext('{"status": '), null);
        assert.equal(parseSpecContext('[]'), null);
    });

    it('treats a status named like an Object.prototype key as an unknown status', () => {
        assert.equal(specStatusLabel('constructor'), 'Constructor');
        assert.equal(deriveStepBadges({ status: 'toString', history: [] }).specify, 'not-started');
    });
});

describe('open questions and the clarify action', () => {
    const specWith = text => {
        const root = mkdtempSync(join(tmpdir(), 'canvas-oq-'));
        mkdirSync(join(root, 'specs', '009-q'), { recursive: true });
        writeFileSync(join(root, 'specs', '009-q', 'spec.md'), text);
        return scanSpec(root, 'specs/009-q');
    };

    it('counts the markers in spec.md on each spec row', () => {
        assert.equal(specWith('# S\n\n[NEEDS CLARIFICATION: who signs in?]\n- [NEEDS CLARIFICATION: how long?]\n').openQuestions, 2);
    });

    it('counts none for a spec with no markers, or only markers inside code', () => {
        assert.equal(specWith('# S\n').openQuestions, 0);
        assert.equal(specWith('# S\n\n`[NEEDS CLARIFICATION: x]`\n\n```\n[NEEDS CLARIFICATION: y]\n```\n').openQuestions, 0);
    });

    it('resolves clarify to the stock command in both command sets', () => {
        for (const set of ['speckit', 'companion']) {
            assert.ok(availableCommands(set).includes('clarify'));
            const root = workspace({ companion: set === 'companion' });
            assert.deepEqual(resolveCommand(root, 'clarify', set), { name: 'speckit.clarify', registered: false, instructions: null });
            assert.equal(buildPrompt('clarify', 'specs/042-x', set, resolveCommand(root, 'clarify', set)).split('\n')[0], '/speckit.clarify specs/042-x');
        }
    });
});

describe('a spec split into slices', () => {
    const row = decision => buildSpecRow({ id: 'specs/010-checkout', files: {}, tasksText: null, ctx: { status: 'draft', currentStep: 'specify', history: [
        { step: 'specify', substep: null, kind: 'start', at: '2026-12-01T10:00:00Z' }, { step: 'specify', substep: null, kind: 'complete', at: '2026-12-01T10:05:00Z' },
    ], decisions: [decision] } });

    it('has no next step, and one kept whole still leads to plan', () => {
        const split = row({ decision: 'A, go', id: 'roadmap', why: 'Split into: 011-pay' });
        assert.deepEqual([split.split, split.next], [true, null]);
        const whole = row({ decision: 'Keep one spec', id: 'roadmap' });
        assert.deepEqual([whole.split, whole.next], [false, 'plan']);
    });
});
