import { itPosix } from '../../../core/__tests__/helpers/posix';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { ProcessPaneConfig, ProcessPaneProvider, ProcessRow } from '../processPaneProvider';
import { BUG_SET, BugReport, BugReportKind, readBugReports } from 'speckit-viewer/node/bugs/bugReports';

const FIXTURE_ROOT = path.resolve(__dirname, '../../../../tests/fixtures/bug-reports');
const context = { subscriptions: [] } as unknown as vscode.ExtensionContext;

const config: ProcessPaneConfig<BugReportKind, BugReport> = {
    name: 'Bugs',
    set: BUG_SET,
    read: readBugReports,
    groups: [
        { id: 'to-fix', label: 'To fix', icon: 'wrench' },
        { id: 'to-test', label: 'To test', icon: 'beaker' },
        { id: 'verified', label: 'Verified', icon: 'pass' },
        { id: 'closed', label: 'Closed', icon: 'circle-slash' },
    ],
    groupOf: bug => bug.state,
    describe: bug => bug.severity,
    icon: () => new vscode.ThemeIcon('bug'),
    extensionId: 'bug',
    installLabel: "Install Spec Kit's bug extension",
    bundleLabel: 'Or add the bug fix bundle',
    emptyLabel: () => 'No bugs yet.',
};

function open(root: string | undefined): void {
    (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = root
        ? [{ uri: { fsPath: root }, name: 'ws' }]
        : undefined;
}

function pane(): ProcessPaneProvider<BugReportKind, BugReport> {
    return new ProcessPaneProvider(context, config);
}

const temps: string[] = [];
function emptyProject(...make: string[]): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pane-'));
    temps.push(root);
    for (const dir of make) fs.mkdirSync(path.join(root, dir), { recursive: true });
    return root;
}

afterEach(() => open(undefined));
afterAll(() => temps.forEach(root => fs.rmSync(root, { recursive: true, force: true })));

describe('a process pane with items', () => {
    let groups: ProcessRow[];

    beforeEach(() => {
        open(FIXTURE_ROOT);
        groups = pane().getChildren();
    });

    it('shows only the groups that have something in them, with a count, in config order', () => {
        expect(groups.map(g => g.label)).toEqual(['To fix (1)', 'Verified (1)']);
        expect(groups.every(g => g.contextValue === 'process-group')).toBe(true);
    });

    it('names an item by its title and puts the detail beside it', () => {
        const [bug] = pane().getChildren(groups[1]);
        expect(bug.label).toBe('cartTotal skips the first cart item');
        expect(bug.description).toBe('high');
        expect(bug.contextValue).toBe('process-item');
    });

    itPosix('opens the item on its landing document when the item is clicked', () => {
        const [bug] = pane().getChildren(groups[0]);
        expect(bug.command?.command).toBe('speckit.viewSpecDocument');
        expect(bug.command?.arguments?.[0]).toMatch(/slug-keeps-spaces\/assessment\.md$/);
        expect(bug.command?.arguments?.[1]).toEqual({ report: 'bugs', landing: true });
    });

    itPosix('opens the clicked report, with no landing, when a report row is clicked', () => {
        const [bug] = pane().getChildren(groups[1]);
        const reports = pane().getChildren(bug);
        expect(reports.map(r => r.command?.command)).toEqual(Array(3).fill('speckit.viewSpecDocument'));
        expect(reports.map(r => r.command?.arguments?.[0])).toEqual([
            expect.stringMatching(/cart-total-skips-first\/assessment\.md$/),
            expect.stringMatching(/cart-total-skips-first\/fix\.md$/),
            expect.stringMatching(/cart-total-skips-first\/test\.md$/),
        ]);
        for (const report of reports) expect(report.command?.arguments?.[1]).toEqual({ report: 'bugs' });
    });

    it('lists every report under an item, and says which are not written', () => {
        const [bug] = pane().getChildren(groups[0]);
        const reports = pane().getChildren(bug);
        expect(reports.map(r => r.label)).toEqual(['Assessment', 'Fix', 'Test']);
        expect(reports.map(r => r.contextValue)).toEqual([
            'process-report',
            'process-report-missing',
            'process-report-missing',
        ]);
        expect(reports[1].description).toBe('not created');
        expect(reports[1].command).toBeUndefined();
    });

    it('gives every row its own id', () => {
        const all = groups.flatMap(g => [g, ...g.children, ...g.children.flatMap(i => i.children)]);
        expect(new Set(all.map(r => r.id)).size).toBe(all.length);
    });
});

describe('a process pane with nothing to list', () => {
    it('offers the install when the extension is not there', () => {
        open(emptyProject('.specify'));
        const [row, ...rest] = pane().getChildren();
        expect(rest.map(other => other.command?.arguments)).toEqual([['bundle', expect.any(String)]]);
        expect(row.label).toBe("Install Spec Kit's bug extension");
        expect(row.contextValue).toBe('process-install');
        expect(row.command?.command).toBe('speckit.processes.installExtension');
        expect(row.command?.arguments).toEqual(['bug', expect.any(String)]);
    });

    it('says there is nothing yet when the extension is installed', () => {
        open(emptyProject('.specify/extensions/bug'));
        const [row, ...rest] = pane().getChildren();
        expect(rest).toEqual([]);
        expect(row.label).toBe('No bugs yet.');
        expect(row.contextValue).toBe('process-empty');
        expect(row.command).toBeUndefined();
    });

    it('lists reports and no install row when reports exist without the extension', () => {
        const root = emptyProject('.specify/bugs/one');
        fs.writeFileSync(path.join(root, '.specify/bugs/one/assessment.md'), '# Bug Assessment: One\n\n- **Verdict**: valid\n');
        open(root);
        const rows = pane().getChildren();
        expect(rows.map(r => r.contextValue)).toEqual(['process-group']);
    });

    it('offers nothing in a folder that is not a Spec Kit project', () => {
        open(emptyProject('src'));
        expect(pane().getChildren()).toEqual([]);
    });

    it('is empty when no folder is open', () => {
        open(undefined);
        expect(pane().getChildren()).toEqual([]);
    });
});

describe('a process pane whose extension is turned off or a look-alike', () => {
    function withExtension(registry: object | undefined, author?: string): string {
        const root = emptyProject('.specify/extensions/bug', '.specify/bugs/one');
        fs.writeFileSync(path.join(root, '.specify/bugs/one/assessment.md'), '# Bug Assessment: One\n\n- **Verdict**: valid\n');
        if (registry) fs.writeFileSync(path.join(root, '.specify/extensions/.registry'), JSON.stringify(registry));
        if (author) {
            fs.writeFileSync(
                path.join(root, '.specify/extensions/bug/extension.yml'),
                `extension:\n  id: bug\n  version: "1.1.0"\n  author: ${author}\n`,
            );
        }
        return root;
    }

    it('says a disabled extension is off, offers to turn it on, and marks the groups read only', () => {
        open(withExtension({ extensions: { bug: { version: '1.0.1', enabled: false } } }, 'spec-kit-core'));
        const [note, group] = pane().getChildren();
        expect(note.contextValue).toBe('process-extension-off');
        expect(note.label).toBe('The bug extension is turned off');
        expect(note.command?.command).toBe('speckit.processes.enableExtension');
        expect(note.command?.arguments).toEqual(['bug', expect.any(String)]);
        expect(group.label).toBe('To fix (1) · read only');
    });

    it('labels a same-id extension from another author as not the bundled one', () => {
        open(withExtension({ extensions: { bug: { enabled: true } } }, 'someone-else'));
        const [note, group] = pane().getChildren();
        expect(note.contextValue).toBe('process-extension-foreign');
        expect(note.description).toBe('bug 1.1.0 · not the bundled one');
        expect(note.command?.command).toBe('vscode.open');
        expect(group.label).toBe('To fix (1)');
    });

    it('shows the bundled extension as today', () => {
        open(withExtension({ extensions: { bug: { enabled: true } } }, 'spec-kit-core'));
        expect(pane().getChildren().map(r => r.contextValue)).toEqual(['process-group']);
    });

    it('shows only the note, not the empty row, when a disabled extension has no folders', () => {
        const root = emptyProject('.specify/extensions/bug');
        fs.writeFileSync(path.join(root, '.specify/extensions/.registry'), JSON.stringify({ extensions: { bug: { enabled: false } } }));
        open(root);
        expect(pane().getChildren().map(r => r.contextValue)).toEqual(['process-extension-off']);
    });
});

describe('refreshing a process pane', () => {
    it('tells the tree to redraw', () => {
        const provider = pane();
        const heard = jest.fn();
        provider.onDidChangeTreeData(heard);
        provider.refresh();
        expect(heard).toHaveBeenCalledTimes(1);
    });
});

it('redraws at once when the setting for command names changes, since an empty pane names one', () => {
    const heard = jest.fn();
    pane().onDidChangeTreeData(heard);
    (vscode as unknown as { __fireConfigurationChange: (...keys: string[]) => void }).__fireConfigurationChange('speckit.commandFormat');
    expect(heard).toHaveBeenCalledTimes(1);
});

describe('a process pane with several projects open', () => {
    it('groups by project, keeps every row id apart, and installs into the project the row is in', () => {
        const other = emptyProject('.specify');
        (vscode.workspace as { workspaceFolders: unknown }).workspaceFolders = [FIXTURE_ROOT, other].map(root => ({ uri: { fsPath: root }, name: path.basename(root) }));
        const rows = pane().getChildren();
        expect(rows.map(r => r.contextValue)).toEqual(['process-project', 'process-project']);
        const labels = rows.map(r => r.label as string);
        expect(labels.find(l => l.startsWith('bug-reports'))).toBe('bug-reports (2)');
        const empty = rows.find(r => r.tooltip === other)!;
        expect(empty.children.map(r => r.contextValue)).toEqual(['process-install', 'process-install']);
        expect(empty.children[0].command?.arguments).toEqual(['bug', other]);
        const ids: Array<string | undefined> = [];
        const walk = (list: ProcessRow[]) => list.forEach(r => { ids.push(r.id); walk(r.children); });
        walk(rows);
        expect(new Set(ids).size).toBe(ids.length);
    });
});
