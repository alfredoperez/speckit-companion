import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { setupCommand } from '../../../protocol/setup';
import { readAssistants } from '../assistants';
import { changeCheck } from '../projectSetup';

let root: string;
const write = (rel: string, body: string | object) => {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
};
const hash = (body: string) => createHash('sha256').update(body).digest('hex');
const PLAN = '.claude/skills/speckit-plan/SKILL.md';
const TASKS = '.claude/skills/speckit-tasks/SKILL.md';

beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'assistants-'));
    write('.specify/integration.json', { installed_integrations: ['claude', 'kimi', 'x; id'], default_integration: 'claude' });
    write('.specify/integrations/claude.manifest.json', { version: '1.5.1', files: { [PLAN]: hash('plan'), [TASKS]: hash('tasks') } });
    write('.specify/integrations/kimi.manifest.json', { version: '1.5.1', files: {} });
    write(PLAN, 'plan');
    write(TASKS, 'tasks');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe('the assistants of a project', () => {
    it('lists them with the default, and leaves out an id no shell should see', () => {
        const [claude, kimi, ...rest] = readAssistants(root);
        expect(claude).toMatchObject({ id: 'claude', isDefault: true, facts: 'Skills in .claude/skills · every file in place' });
        expect(claude.sends).toBeTruthy();
        expect(kimi.isDefault ?? kimi.sends).toBeUndefined();
        expect(rest).toEqual([]);
    });

    it('says what is missing, edited or old, and is done once none is', () => {
        fs.rmSync(path.join(root, PLAN));
        write(TASKS, 'mine');
        const done = changeCheck(root, { kind: 'assistant', id: 'claude', verb: 'update' }, '1.6.0');
        const [claude] = readAssistants(root, undefined, '1.6.0');
        expect(claude).toMatchObject({ stale: true, edited: true });
        expect(claude.warning).toBe('1 command file is missing. 1 command file is edited. Its files come from Spec Kit 1.5.1.');
        write(PLAN, 'plan');
        write(TASKS, 'tasks');
        expect(done()).toBe(false);
        write('.specify/integrations/claude.manifest.json', { version: '1.6.0', files: { [PLAN]: hash('plan') } });
        expect(done()).toBe(true);
        write('.specify/integration.json', { installed_integrations: ['claude', 'kimi'], default_integration: 'kimi' });
        expect(done()).toBe(false);
    });

    it('takes a file another assistant wrote after it as shared, not as an edit', () => {
        write('.specify/integrations/kimi.manifest.json', { version: '1.5.1', files: { [PLAN]: hash('theirs') } });
        write(PLAN, 'theirs');
        expect(readAssistants(root)[0]).toMatchObject({ facts: 'Skills in .claude/skills · shared with kimi' });
        expect(readAssistants(root)[0].stale).toBeUndefined();
    });

    it("sees an extension's commands only the default was given", () => {
        write('.specify/integrations/claude.manifest.json', { files: { '.claude/skills/speckit-specify/SKILL.md': hash('') } });
        write('.specify/integrations/kimi.manifest.json', { files: { '.kimi/commands/speckit.specify.md': hash('') } });
        for (const id of ['companion', 'off']) {
            write(`.specify/extensions/${id}/extension.yml`, `provides: { commands: [{ name: speckit.${id}.plan }] }`);
        }
        for (const file of ['.claude/skills/speckit-specify/SKILL.md', '.kimi/commands/speckit.specify.md', '.claude/skills/speckit-companion-plan/SKILL.md']) {
            write(file, '');
        }
        write('.specify/extensions/.registry', { extensions: { companion: {}, off: { enabled: false } } });
        expect(readAssistants(root).map(item => item.warning)).toEqual([undefined, 'No commands from companion.']);
        write('.kimi/commands/speckit.companion.plan.md', '');
        expect(readAssistants(root)[1].warning).toBeUndefined();
    });

    it("counts neither a preset's version of a command nor a file it shares with the person as an edit", () => {
        write(PLAN, 'from the preset');
        write('.github/hooks/speckit.json', 'mine');
        write('.specify/integrations/claude.manifest.json', {
            files: { [PLAN]: hash('plan'), '.github/hooks/speckit.json': hash('theirs') }, ownership_modes: { '.github/hooks/speckit.json': 'partial' },
        });
        expect(readAssistants(root)[0].edited).toBe(true);
        write('.specify/presets/.registry', { presets: { lean: { registered_commands: { claude: ['speckit.plan'] } } } });
        expect(readAssistants(root)[0].warning).toBeUndefined();
    });
});

describe('what an assistant change runs', () => {
    const run = (verb: 'add' | 'update' | 'default', active?: string, edited?: boolean) =>
        setupCommand({ kind: 'assistant', id: 'gemini', verb }, { edited }, active)?.split('\n');

    it('gives a second one its turn as the active one, then the default its place back', () => {
        expect(run('add', 'claude')).toEqual([
            'specify integration install gemini --force', 'specify integration use gemini', 'specify integration use claude',
        ]);
        expect(run('update', 'claude', true)![0]).toBe('specify integration upgrade gemini --force');
    });

    it('is one command for the first one, for the default itself, and for a new default', () => {
        expect(run('add')).toEqual(['specify integration install gemini']);
        expect(run('update', 'gemini')).toEqual(['specify integration upgrade gemini']);
        expect(run('default', 'claude')).toEqual(['specify integration use gemini']);
        expect(run('add', 'x; id')).toEqual(['specify integration install gemini']);
    });
});
