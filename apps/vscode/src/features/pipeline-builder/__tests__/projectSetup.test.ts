import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { readInstalled, setupFile, unreadCatalogs } from '../projectSetup';

describe('what a project has installed', () => {
    let root: string;
    const write = (rel: string, body: string | object) => {
        const file = path.join(root, '.specify', rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
    };
    beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-')); });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    it('takes the version from the manifest over an old one in the registry, and the switch from the registry', () => {
        write('extensions/companion/extension.yml', [
            'extension: { id: companion, name: SpecKit Companion, version: 0.31.0 }',
            'provides: { commands: [{ name: speckit.companion.plan }, { name: speckit.companion.tasks }] }',
            'hooks: { before_plan: { command: a }, after_plan: [{ command: b }, { command: c }] }', ''].join('\n'));
        write('extensions/.registry', { extensions: { companion: { version: '0.28.0', enabled: false } } });
        expect(readInstalled(root).extension).toEqual([expect.objectContaining({
            id: 'companion', name: 'SpecKit Companion', version: '0.31.0', enabled: false, facts: '2 commands · 3 hooks',
        })]);
    });

    it('lists what it cannot read, with why, instead of dropping it', () => {
        write('extensions/broken/extension.yml', ': : [');
        write('extensions/.registry', { extensions: { ghost: { version: '1.0.0' } } });
        const [broken, ghost] = readInstalled(root).extension;
        expect(broken.problem).toContain('could not be read');
        expect(ghost).toMatchObject({ id: 'ghost', version: '1.0.0' });
        expect(ghost.problem).toContain('files are gone');
    });

    it('tells what a bundle brings from what it added itself, which is all a removal takes back', () => {
        write('bundle-records.json', { bundles: [{
            bundle_id: 'bugfix', version: '1.0.3',
            contributed_components: [{ kind: 'workflows', id: 'bugfix', version: '1.0.1' }],
            required_components: [{ kind: 'extensions', id: 'bug', version: '1.0.2' }, { kind: 'workflows', id: 'bugfix', version: '1.0.1' }],
        }] });
        expect(readInstalled(root).bundle[0].details).toEqual([
            { label: 'Brings', value: 'extension bug 1.0.2, workflow bugfix 1.0.1' }, { label: 'Added', value: 'workflow bugfix 1.0.1' },
        ]);
        const catalogs = unreadCatalogs();
        const listed = [{ id: 'bugfix', name: 'Bug fix', version: '', description: 'Fixes a bug step by step', author: '', enabled: true, facts: '', details: [] }];
        expect(readInstalled(root, { ...catalogs, bundle: { ...catalogs.bundle, listed } }).bundle[0].description).toBe('Fixes a bug step by step');
    });

    it('says which priority wins, with one preset too', () => {
        write('presets/lean/preset.yml', 'preset: { id: lean, name: Lean, version: "1.0.0" }\nprovides: { templates: [{ type: template, name: spec-template, file: f.md }] }\n');
        write('presets/.registry', { presets: { lean: { version: '1.0.0', enabled: true, priority: 3 } } });
        const [lean] = readInstalled(root).preset;
        expect(lean.facts).toContain('priority 3 (lower wins)');
        expect(lean.details).toContainEqual({ label: 'Priority', value: '3 (lower wins)' });
    });

    it('offers a workflow only the changes Spec Kit would make to it', () => {
        for (const id of ['mine', 'shipped', 'added']) {
            write(`workflows/${id}/workflow.yml`, `workflow: { id: ${id}, version: "1.0.0" }\nsteps: [{ id: plan }]\n`);
        }
        write('workflows/workflow-registry.json', { workflows: { shipped: { source: 'bundled' }, added: { source: 'catalog' } } });
        const catalogs = unreadCatalogs();
        const newer = ['mine', 'shipped', 'added'].map(id => (
            { id, name: id, version: '2.0.0', description: '', author: '', enabled: true, facts: '', details: [] }));
        const items = readInstalled(root, { ...catalogs, workflow: { ...catalogs.workflow, available: newer } }).workflow;
        expect(items.map(item => [item.id, item.byHand, item.latest])).toEqual([
            ['added', undefined, '2.0.0'], ['mine', true, undefined], ['shipped', undefined, undefined],
        ]);
    });

    it('opens only the manifest of something installed', () => {
        write('workflows/speckit/workflow.yml', 'workflow: { id: speckit }\nsteps: [{ id: plan }]\n');
        expect(setupFile(root, 'workflow', 'speckit')).toBe(path.join(root, '.specify/workflows/speckit/workflow.yml'));
        expect(setupFile(root, 'workflow', '../../etc')).toBeNull();
        expect(setupFile(root, 'nonsense' as 'workflow', 'speckit')).toBeNull();
    });
});
