import * as vscode from 'vscode';
import { registerSpecKitExtensionInstallCommands } from '../specKitExtensionInstallCommands';
import { runInstallSpecKitExtension } from '../specKitExtensionInstall';
import { INSTALL_PROMPT_EVENT, initTelemetry, TelemetryService } from '../../core/telemetry';
const { createMockExtensionContext } = vscode as unknown as {
    createMockExtensionContext: (seed?: Record<string, unknown>) => { context: vscode.ExtensionContext; store: Map<string, unknown> };
};

jest.mock('../specKitExtensionInstall', () => ({
    runInstallSpecKitExtension: jest.fn(),
    openReadmeFallback: jest.fn(),
    noteUpdateDispatched: jest.fn(),
}));

const captured: Array<{ name: string; properties?: Record<string, unknown> }> = [];

function registerAndCapture(): {
    handlers: Map<string, (...args: unknown[]) => unknown>;
    globalStateStore: Map<string, unknown>;
} {
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation(
        (id: string, cb: (...args: unknown[]) => unknown) => {
            handlers.set(id, cb);
            return { dispose: jest.fn() };
        }
    );
    const { context, store: globalStateStore } = createMockExtensionContext();
    registerSpecKitExtensionInstallCommands(context);
    return { handlers, globalStateStore };
}

describe('companion install-nudge commands', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        captured.length = 0;
        const svc = new TelemetryService();
        jest.spyOn(svc, 'sendEvent').mockImplementation((name: string, properties?: Record<string, unknown>) => {
            captured.push({ name, properties });
            return true;
        });
        initTelemetry(svc);
    });

    it('installNudge fires clicked telemetry tagged with a known surface, then installs', async () => {
        const { handlers } = registerAndCapture();
        await handlers.get('speckit.companion.installNudge')!('pinnedRow');
        expect(captured).toContainEqual({
            name: INSTALL_PROMPT_EVENT,
            properties: { action: 'clicked', surface: 'pinnedRow' },
        });
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.companion.installSpecKitExtension');
    });

    it('installs into the project it was asked for', async () => {
        const { handlers } = registerAndCapture();
        await handlers.get('speckit.companion.installNudge')!('pinnedRow', '/web');
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.companion.installSpecKitExtension', '/web');
        await handlers.get('speckit.companion.installSpecKitExtension')!('/web');
        expect(runInstallSpecKitExtension).toHaveBeenCalledWith('/web');
    });

    it('installNudge ignores an unknown surface but still installs', async () => {
        const { handlers } = registerAndCapture();
        await handlers.get('speckit.companion.installNudge')!('__proto__');
        expect(captured.some(e => e.name === INSTALL_PROMPT_EVENT)).toBe(false);
        expect(vscode.commands.executeCommand).toHaveBeenCalledWith('speckit.companion.installSpecKitExtension');
    });

    it('registers no dismiss command, because nothing is left for it to turn off', () => {
        // Its only invoker was the viewsWelcome [Dismiss] link. The two nudges that
        // remain — the activity-bar badge and the pinned CTA row — are ambient by
        // design and never read the flag, so a dismiss that turned nothing off was
        // worse than none.
        const { handlers } = registerAndCapture();
        expect(handlers.has('speckit.companion.dismissInstallNudge')).toBe(false);
    });
});
