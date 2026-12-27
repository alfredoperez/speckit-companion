import * as vscode from 'vscode';
import { scanDocuments } from '../documentScanner';
import type { WorkflowStepConfig } from '../../workflows/types';

const mockFs = vscode.workspace.fs as jest.Mocked<typeof vscode.workspace.fs>;

const SPEC_DIR = '/workspace/specs/my-feature';

const outputChannel = {
    appendLine: jest.fn(),
    show: jest.fn(),
    dispose: jest.fn(),
} as unknown as vscode.OutputChannel;

beforeEach(() => {
    jest.clearAllMocks();
    // Default: all files exist, no directory entries
    (mockFs.stat as jest.Mock).mockRejectedValue(new Error('not found'));
    (mockFs.readDirectory as jest.Mock).mockResolvedValue([]);
});

/**
 * Helper: make stat succeed for specific file paths.
 */
/** The made-up folders below are written with forward slashes; Windows joins with backslashes. */
const slashes = (uri: vscode.Uri) => uri.fsPath.replace(/\\/g, '/');

function mockFileExists(...paths: string[]) {
    const pathSet = new Set(paths);
    (mockFs.stat as jest.Mock).mockImplementation(async (uri: vscode.Uri) => {
        if (pathSet.has(slashes(uri))) {
            return { type: vscode.FileType.File, size: 100 };
        }
        throw new Error('not found');
    });
}

/**
 * Helper: configure readDirectory results keyed by directory path.
 */
function mockReadDirectory(mapping: Record<string, [string, vscode.FileType][]>) {
    (mockFs.readDirectory as jest.Mock).mockImplementation(async (uri: vscode.Uri) => {
        return mapping[slashes(uri)] ?? [];
    });
}

describe('scanDocuments - parentStep assignment for orphan related docs', () => {
    const baseSteps: WorkflowStepConfig[] = [
        { name: 'specify', label: 'Specify', command: 'speckit.specify', file: 'spec.md' },
        { name: 'plan', label: 'Plan', command: 'speckit.plan', file: 'plan.md' },
        { name: 'implement', label: 'Implement', command: 'speckit.implement', actionOnly: true },
    ];

    it('should assign orphan doc via subFiles match', async () => {
        const steps: WorkflowStepConfig[] = [
            { ...baseSteps[0] },
            { ...baseSteps[1], subFiles: ['research.md'] },
            { ...baseSteps[2] },
        ];

        // Core files exist
        mockFileExists(
            `${SPEC_DIR}/spec.md`,
            `${SPEC_DIR}/plan.md`,
        );

        // Spec directory has an extra related doc: research.md
        mockReadDirectory({
            [SPEC_DIR]: [
                ['spec.md', vscode.FileType.File],
                ['plan.md', vscode.FileType.File],
                ['research.md', vscode.FileType.File],
            ],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);

        const researchDoc = docs.find(d => d.fileName === 'research.md');
        expect(researchDoc).toBeDefined();
        expect(researchDoc!.parentStep).toBe('plan');
    });

    it('should assign orphan doc via includeRelatedDocs step when no subFiles match', async () => {
        const steps: WorkflowStepConfig[] = [
            { ...baseSteps[0] },
            { ...baseSteps[1], includeRelatedDocs: true },
            { ...baseSteps[2] },
        ];

        mockFileExists(
            `${SPEC_DIR}/spec.md`,
            `${SPEC_DIR}/plan.md`,
        );

        mockReadDirectory({
            [SPEC_DIR]: [
                ['spec.md', vscode.FileType.File],
                ['plan.md', vscode.FileType.File],
                ['notes.md', vscode.FileType.File],
            ],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);

        const notesDoc = docs.find(d => d.fileName === 'notes.md');
        expect(notesDoc).toBeDefined();
        expect(notesDoc!.parentStep).toBe('plan');
    });

    it('should fall back to second content step when no subFiles or includeRelatedDocs', async () => {
        // 3 content steps + 1 actionOnly, no subFiles or includeRelatedDocs
        const steps: WorkflowStepConfig[] = [
            { ...baseSteps[0] },
            { ...baseSteps[1] },
            { name: 'tasks', label: 'Tasks', command: 'speckit.tasks', file: 'tasks.md' },
            { ...baseSteps[2] }, // actionOnly
        ];

        mockFileExists(
            `${SPEC_DIR}/spec.md`,
            `${SPEC_DIR}/plan.md`,
            `${SPEC_DIR}/tasks.md`,
        );

        mockReadDirectory({
            [SPEC_DIR]: [
                ['spec.md', vscode.FileType.File],
                ['plan.md', vscode.FileType.File],
                ['tasks.md', vscode.FileType.File],
                ['random.md', vscode.FileType.File],
            ],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);

        const randomDoc = docs.find(d => d.fileName === 'random.md');
        expect(randomDoc).toBeDefined();
        // Falls back to second content step (plan), not last (tasks)
        expect(randomDoc!.parentStep).toBe('plan');
    });

    it('keeps a spec.md in a subfolder as its own document, named after both', async () => {
        mockFileExists(`${SPEC_DIR}/spec.md`);
        mockReadDirectory({
            [SPEC_DIR]: [['spec.md', vscode.FileType.File], ['checklists', vscode.FileType.Directory]],
            [`${SPEC_DIR}/checklists`]: [['spec.md', vscode.FileType.File]],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, baseSteps);

        expect(docs.find(d => d.fileName === 'checklists/spec.md')).toMatchObject({ label: 'Checklists: Spec', category: 'related' });
    });

    it('should not reassign parentStep for docs already assigned via subDir scan', async () => {
        const steps: WorkflowStepConfig[] = [
            { ...baseSteps[0], subDir: 'sub-specs' },
            { ...baseSteps[1], includeRelatedDocs: true },
            { ...baseSteps[2] },
        ];

        const subSpecFile = `${SPEC_DIR}/sub-specs/auth/spec.md`;

        // stat: core files + the sub-spec file exist
        mockFileExists(
            `${SPEC_DIR}/spec.md`,
            `${SPEC_DIR}/plan.md`,
            subSpecFile,
        );

        // readDirectory: sub-specs/ has an 'auth' subfolder
        mockReadDirectory({
            [`${SPEC_DIR}/sub-specs`]: [
                ['auth', vscode.FileType.Directory],
            ],
            // recursive scan of spec dir finds core files only (sub-spec is excluded via subDirFiles set)
            [SPEC_DIR]: [
                ['spec.md', vscode.FileType.File],
                ['plan.md', vscode.FileType.File],
            ],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);

        const subDoc = docs.find(d => d.type === 'sub-specs/auth');
        expect(subDoc).toBeDefined();
        // Should keep the original parentStep from subDir scan, not reassigned
        expect(subDoc!.parentStep).toBe('spec');
    });
});

describe('scanDocuments - action-only steps become pipeline entries', () => {
    // GSD × Superpowers shape: action steps lead, follow, and surround the
    // single document-producing step.
    const gsdSteps: WorkflowStepConfig[] = [
        { name: 'discuss', label: 'Discuss', command: 'gsd-discuss-phase', actionOnly: true },
        { name: 'plan', label: 'Plan Phase', command: 'gsd-plan-phase', includeRelatedDocs: true },
        { name: 'execute', label: 'Execute (Superpowers)', command: 'superpowers-execute', actionOnly: true },
        { name: 'verify', label: 'Verify', command: 'gsd-verify-work', actionOnly: true },
    ];

    it('emits non-openable action entries interleaved in declaration order', async () => {
        mockFileExists(`${SPEC_DIR}/plan.md`);
        mockReadDirectory({
            [SPEC_DIR]: [['plan.md', vscode.FileType.File]],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, gsdSteps);

        const pipeline = docs.filter(d => d.category !== 'related');
        expect(pipeline.map(d => d.type)).toEqual(['discuss', 'plan', 'execute', 'verify']);

        const discuss = pipeline[0];
        expect(discuss).toMatchObject({
            label: 'Discuss',
            fileName: '',
            filePath: '',
            exists: false,
            isCore: false,
            category: 'action',
        });
        expect(discuss.parentStep).toBeUndefined();
    });

    it('sorts related docs after the pipeline and never parents them to action steps', async () => {
        mockFileExists(`${SPEC_DIR}/plan.md`);
        mockReadDirectory({
            [SPEC_DIR]: [
                ['plan.md', vscode.FileType.File],
                ['01-01-PLAN.md', vscode.FileType.File],
            ],
        });

        const docs = await scanDocuments(SPEC_DIR, outputChannel, gsdSteps);

        const related = docs.find(d => d.fileName === '01-01-PLAN.md');
        expect(related).toBeDefined();
        expect(related!.parentStep).toBe('plan');
        expect(docs.indexOf(related!)).toBeGreaterThan(
            docs.findIndex(d => d.type === 'verify'),
        );
    });
});

describe("a project's added step in the rail", () => {
    const path = require('path');
    const FIXTURES = path.join(__dirname, '../../../../tests/fixtures');
    const { resolveCompanionSteps } = require('../../workflows/pipelineResolution');
    const steps: WorkflowStepConfig[] = resolveCompanionSteps(path.join(FIXTURES, 'project-steps'));

    it('opens the document the step declared it writes (FR-004)', async () => {
        mockFileExists(`${SPEC_DIR}/review.md`);
        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);
        const review = docs.find(d => d.type === 'code-review');
        expect(review).toMatchObject({
            label: 'Code Review',
            fileName: 'review.md',
            filePath: path.join(SPEC_DIR, 'review.md'),
            exists: true,
            category: 'core',
        });
    });

    it('reports a declared document that has not been produced yet as not existing', async () => {
        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);
        const review = docs.find(d => d.type === 'code-review');
        expect(review?.exists).toBe(false);
        expect(review?.fileName).toBe('review.md');
    });

    it('renders a step that writes nothing as action-only, like implement', async () => {
        const docs = await scanDocuments(SPEC_DIR, outputChannel, steps);
        expect(docs.find(d => d.type === 'research-check')).toMatchObject({
            label: 'Research Check',
            category: 'action',
            fileName: '',
            exists: false,
        });
        expect(docs.find(d => d.type === 'implement')?.category).toBe('action');
    });
});

describe('a custom workflow whose specify step declares no file', () => {
    const fsReal = require('fs');
    const os = require('os');
    const path = require('path');
    // Shape of the "Discuss First" workflow, and a spec folder holding a `<name>.spec.md`.
    const steps: WorkflowStepConfig[] = [
        { name: 'discussion', label: 'Discussion', command: 'speckit.discuss' },
        { name: 'specify', command: 'speckit.specify' },
        { name: 'plan', command: 'speckit.plan' },
        { name: 'tasks', command: 'speckit.tasks' },
        { name: 'implement', command: 'speckit.implement', actionOnly: true },
    ];
    let dir: string;

    beforeEach(() => {
        dir = fsReal.mkdtempSync(path.join(os.tmpdir(), 'spec-1060-')).replace(/\\/g, '/');
        fsReal.writeFileSync(path.join(dir, 'article-draft-autosave.spec.md'), '# Spec');
        mockFileExists(`${dir}/article-draft-autosave.spec.md`);
        mockReadDirectory({ [dir]: [['article-draft-autosave.spec.md', vscode.FileType.File]] });
    });
    afterEach(() => fsReal.rmSync(dir, { recursive: true, force: true }));

    it('opens the feature spec as the Specification step, not as a related document', async () => {
        const docs = await scanDocuments(dir, outputChannel, steps);
        expect(docs.find(d => d.type === 'spec')).toMatchObject({
            label: 'Specification',
            fileName: 'article-draft-autosave.spec.md',
            exists: true,
            category: 'core',
        });
        expect(docs.filter(d => d.category === 'related')).toEqual([]);
    });

    it('keeps the step name for a specify step that writes another file, so spec.md beside it stays its own document', async () => {
        mockFileExists(`${dir}/brief.md`, `${dir}/spec.md`);
        mockReadDirectory({ [dir]: [['brief.md', vscode.FileType.File], ['spec.md', vscode.FileType.File]] });
        const docs = await scanDocuments(dir, outputChannel, [{ name: 'specify', command: 'speckit.specify', file: 'brief.md' }]);
        expect(docs.map(d => [d.type, d.fileName, d.parentStep])).toEqual([['specify', 'brief.md', undefined], ['spec', 'spec.md', 'specify']]);
    });
});
