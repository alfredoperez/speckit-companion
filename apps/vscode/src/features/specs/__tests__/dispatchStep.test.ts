import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { dispatchStep, resetCompanionFallbackWarnings } from '../dispatchStep';
import { resolveDispatchForRoot } from '../profileDispatch';
import { noteSpecDispatch } from '../specAssistant';
import { sendTelemetryEvent } from '../../../core/telemetry';
import { buildPrompt } from '../../../ai-providers/promptBuilder';
import { formatCommandForProvider } from '../../../ai-providers/aiProvider';

jest.mock('../specAssistant', () => ({ noteSpecDispatch: jest.fn() }));
jest.mock('../profileDispatch', () => ({ resolveDispatchForRoot: jest.fn() }));
jest.mock('../../../core/telemetry', () => ({
    sendTelemetryEvent: jest.fn(),
    getSpecTelemetryContext: jest.fn(() => ({ specInstanceId: 'spec-1' })),
    phaseTelemetryId: jest.fn((step: string) => step),
}));
jest.mock('../../../ai-providers/promptBuilder', () => ({
    buildPrompt: jest.fn(({ command }: { command: string }) => `WRAPPED:${command}`),
}));
jest.mock('../../../ai-providers/aiProvider', () => ({
    dispatchRoot: jest.fn(() => '/project'),
    formatCommandForProvider: jest.fn((c: string) => c.replace(/\./g, ':')),
    getConfiguredProviderType: jest.fn(() => 'claude'),
}));

const resolved = resolveDispatchForRoot as jest.Mock;
const outputChannel = { appendLine: jest.fn() } as unknown as vscode.OutputChannel;

function deps(run = jest.fn().mockResolvedValue('terminal')) {
    return { outputChannel, logPrefix: 'SpecKit', run };
}

const request = {
    baseCommand: 'speckit.companion.plan',
    step: 'plan',
    targetPath: '/ws/specs/001-x',
    specDirectory: '/ws/specs/001-x',
    promptSpecDir: 'specs/001-x',
};

describe('dispatchStep', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (outputChannel.appendLine as jest.Mock).mockClear();
        // The warning is fire-and-forget; the shared mock returns undefined,
        // so give it a thenable for the `.then(choice => …)` continuation.
        (vscode.window.showWarningMessage as unknown as jest.Mock).mockResolvedValue(undefined);
    });

    it('runs the resolved command, formatted for the provider and wrapped in the preamble', async () => {
        resolved.mockReturnValue({ command: 'speckit.companion.plan', fellBack: false });
        const d = deps();

        const result = await dispatchStep(request, d);

        expect(formatCommandForProvider).toHaveBeenCalledWith('speckit.companion.plan', undefined, '/project');
        expect(d.run).toHaveBeenCalledWith('WRAPPED:/speckit:companion:plan /ws/specs/001-x');
        expect(result).toBe('terminal');
    });

    it.each([
        ['tasks', '[NEEDS CLARIFICATION: Follow the rule or make an exception?]', true],
        ['tasks', 'Follow the rule.', false],
        ['plan', '[NEEDS CLARIFICATION: Follow the rule or make an exception?]', false],
    ])('sends %s with "Decide: %s", telling any command to stop, with no lifecycle preamble: %s', async (step, decide, stops) => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dispatch-'));
        fs.writeFileSync(path.join(dir, 'plan.md'), `Decide: ${decide}`);
        resolved.mockReturnValue({ command: 'team.tasks', fellBack: false });
        const d = deps();

        await dispatchStep({ ...request, step, specDirectory: dir }, d);

        const sent = d.run.mock.calls[0][0] as string;
        expect(sent.startsWith(`${stops ? '' : 'WRAPPED:'}/team:tasks /ws/specs/001-x`)).toBe(true);
        expect(sent.includes('Write no tasks and no code')).toBe(stops);
        fs.rmSync(dir, { recursive: true });
    });

    it('looks for Companion in the project the command runs in, not the one holding the spec', async () => {
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: false });
        await dispatchStep(request, deps());
        expect(resolved).toHaveBeenCalledWith('speckit.companion.plan', '/project');
    });

    it('records the dispatch once, with the spec it belongs to', async () => {
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: false });

        await dispatchStep(request, deps());

        expect(sendTelemetryEvent).toHaveBeenCalledTimes(1);
        expect(sendTelemetryEvent).toHaveBeenCalledWith('phase.dispatched', {
            providerId: 'claude',
            phase: 'plan',
            specInstanceId: 'spec-1',
        });
    });

    it('tells the preamble the spec directory the caller named, not the target path', async () => {
        // The sidebar passes a workspace-relative path here and the viewer the
        // change root; collapsing the two onto one value would change one of them.
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: false });

        await dispatchStep(request, deps());

        expect(buildPrompt).toHaveBeenCalledWith(
            expect.objectContaining({ specDir: 'specs/001-x', step: 'plan' }),
        );
    });

    it('appends refinement context to the command line, not to the logged command', async () => {
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: false });
        const d = deps();

        await dispatchStep({ ...request, refinementContext: '\n\nAlso: tighten FR-002' }, d);

        expect(d.run).toHaveBeenCalledWith(
            'WRAPPED:/speckit:plan /ws/specs/001-x\n\nAlso: tighten FR-002',
        );
        expect(outputChannel.appendLine).toHaveBeenCalledWith(
            '[SpecKit] Executing step "plan": /speckit:plan /ws/specs/001-x',
        );
    });

    it('warns and offers the install when it falls back to the stock command', async () => {
        resetCompanionFallbackWarnings();
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: true });
        const d = deps();

        await dispatchStep(request, d);

        expect(outputChannel.appendLine).toHaveBeenCalledWith(
            expect.stringContaining('Companion command unavailable'),
        );
        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
            expect.stringContaining('companion spec-kit extension'),
            'Install spec-kit Extension',
        );
        expect(d.run).toHaveBeenCalled();
    });

    it('says the extension is missing once, not once per step of a run', async () => {
        // A four-step Companion run without the extension raised this four times.
        // Whether the extension is installed is one fact about the workspace.
        resetCompanionFallbackWarnings();
        resolved.mockReturnValue({ command: 'speckit.plan', fellBack: true });

        for (const step of ['specify', 'plan', 'tasks', 'implement']) {
            await dispatchStep({ ...request, step }, deps());
        }

        expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
        // The log still records every fallback — that is a record, not an interruption.
        expect(outputChannel.appendLine).toHaveBeenCalledWith(
            expect.stringContaining('Companion command unavailable'),
        );
    });

    it('dispatches nothing when a companion-only step has no stock twin', async () => {
        // mark-complete with the extension missing: there is nothing to run, and
        // running the base command anyway would send the CLI a command it cannot
        // resolve.
        resolved.mockReturnValue({ command: null, fellBack: true });
        const d = deps();

        const result = await dispatchStep(request, d);

        expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining('was not sent'), 'Install spec-kit Extension');
        expect(d.run).not.toHaveBeenCalled();
        expect(sendTelemetryEvent).not.toHaveBeenCalled();
        expect(result).toBeNull();
        expect(noteSpecDispatch).not.toHaveBeenCalled();
    });

    it('notes the dispatch with what the provider returned, once the run resolves', async () => {
        resolved.mockReturnValue({ command: 'speckit.companion.plan', fellBack: false });

        await dispatchStep(request, deps());

        expect(noteSpecDispatch).toHaveBeenCalledWith('/ws/specs/001-x', 'terminal', 'claude');
    });

    it('notes nothing when the provider throws before anything was sent', async () => {
        resolved.mockReturnValue({ command: 'speckit.companion.plan', fellBack: false });
        const run = jest.fn().mockRejectedValue(new Error('no CLI'));

        await expect(dispatchStep(request, deps(run))).rejects.toThrow('no CLI');

        expect(noteSpecDispatch).not.toHaveBeenCalled();
    });
});
