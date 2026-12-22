import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { tempProjects, useRealDisk, TempProjects } from '../../../core/__tests__/helpers/projects';
import { SpecExplorerProvider } from '../specExplorerProvider';
import { SpecsFilterState } from '../specsFilterState';

const { Collapsed, Expanded, None } = vscode.TreeItemCollapsibleState;
const COMPANION = '.specify/extensions/companion';

let projects: TempProjects;
let query: string;
let list: SpecExplorerProvider;

beforeEach(() => {
    projects = tempProjects();
    useRealDisk();
    query = '';
    list = new SpecExplorerProvider(
        { subscriptions: [] } as unknown as vscode.ExtensionContext,
        { appendLine: jest.fn() } as unknown as vscode.OutputChannel,
        { getQuery: () => query } as unknown as SpecsFilterState,
    );
});

afterEach(() => projects.dispose());

function spec(root: string, name: string, status = 'planned'): string {
    const dir = path.join(root, 'specs', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.md'), '# Spec\n');
    fs.writeFileSync(path.join(dir, '.spec-context.json'), JSON.stringify({ workflow: 'speckit', currentStep: 'plan', status }));
    return dir;
}

const text = (rows: vscode.TreeItem[]) => rows.map(r => [r.label, r.description].filter(Boolean).join(' '));

function apiAndWeb(): [string, string] {
    const [api, web] = ['api', 'web'].map(name => projects.make(name, COMPANION));
    projects.open(api, web);
    return [api, web];
}

describe('the list with several open projects', () => {
    it('has a row per project, in window order, with its own groups and the window\'s project open', async () => {
        const [api, web] = apiAndWeb();
        spec(api, '001-login');
        spec(web, '001-login', 'completed');
        spec(web, '002-cart');

        const rows = await list.getChildren();

        expect(text(rows)).toEqual(['api (1)', 'web (2)']);
        expect(rows.map(r => r.collapsibleState)).toEqual([Expanded, Collapsed]);
        expect(text(await list.getChildren(rows[0]))).toEqual(['Active (1)']);
        expect(text(await list.getChildren(rows[1]))).toEqual(['Active (1)', 'Completed (1)']);
    });

    it('keeps two specs with one path apart: their ids, the files they open and the running mark', async () => {
        const [api, web] = apiAndWeb();
        const dirs = [spec(api, '001-login'), spec(web, '001-login')];
        list.setActiveSpec('001-login', web);

        const specs = await Promise.all((await list.getChildren()).map(async project => {
            const [active] = await list.getChildren(project);
            return (await list.getChildren(active))[0];
        }));
        const documents = await Promise.all(specs.map(async row => (await list.getChildren(row))[0]));

        expect(new Set(specs.map(r => r.id)).size).toBe(2);
        expect(specs.map(r => r.command?.arguments)).toEqual(dirs.map(dir => [dir]));
        expect(specs.map(r => (r.iconPath as vscode.ThemeIcon).id)).toEqual(['beaker', 'sync~spin']);
        expect(documents.map(d => d.fileUri?.fsPath)).toEqual(dirs.map(dir => path.join(dir, 'spec.md')));
    });

    it('says when a project has no specs, and tells projects with one folder name apart', async () => {
        const [api, one, two] = ['api', 'one/web', 'two/web'].map(name => projects.make(name, COMPANION));
        projects.open(api, one, two);
        spec(two, '001-login');

        const rows = await list.getChildren();

        expect(text(rows)).toEqual(['api no specs yet', 'web one · no specs yet', 'web (1) two']);
        expect(rows.map(r => r.collapsibleState)).toEqual([None, None, Collapsed]);
    });

    it('offers Get Companion inside the project that lacks it, an empty one too', async () => {
        const [api] = apiAndWeb();
        const plain = projects.make('plain', '.specify');
        projects.open(api, plain);
        spec(api, '001-login');

        const [withIt, without] = await list.getChildren();

        expect((await list.getChildren(withIt)).map(r => r.contextValue)).toEqual(['spec-group-active']);
        expect(without.collapsibleState).toBe(Collapsed);
        expect((await list.getChildren(without)).map(r => r.command?.arguments)).toEqual([['pinnedRow', plain]]);
    });

    it('filters by spec and by project name, opening what it finds', async () => {
        const [api, web] = apiAndWeb();
        spec(api, '001-login');
        spec(web, '002-cart');
        spec(web, '003-pay');
        const closed = (await list.getChildren())[1];

        query = 'cart';
        const found = await list.getChildren();
        expect(text(found)).toEqual(['web (1)']);
        expect(found[0].collapsibleState).toBe(Expanded);
        expect(found[0].id).not.toBe(closed.id);

        query = 'web';
        expect(text(await list.getChildren())).toEqual(['web (2)']);
        query = 'wb';
        expect(await list.getChildren()).toEqual([]);
        query = 'nothing-here';
        expect(await list.getChildren()).toEqual([]);
        expect(vscode.commands.executeCommand).toHaveBeenLastCalledWith('setContext', 'speckit.specs.noFilterMatch', true);
    });
});

describe('the list with one open project', () => {
    it('has no project row and keeps its ids, even beside a folder without Spec Kit files', async () => {
        const api = projects.make('api', '.specify');
        projects.open(api, projects.make('notes'));
        spec(api, '001-login');

        const rows = await list.getChildren();
        const [login] = await list.getChildren(rows[1]);

        expect(rows.map(r => r.id)).toEqual(['spec:companion-install-cta', 'spec-group:active']);
        expect(rows[0].command?.arguments).toEqual(['pinnedRow']);
        expect(login.id).toBe('spec:specs/001-login:c');
    });
});
