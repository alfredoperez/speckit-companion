import * as vscode from 'vscode';
import { runInstallSpecKitExtension, openReadmeFallback, noteUpdateDispatched } from './specKitExtensionInstall';
import { cachedCompanionGap } from './companionVersionGap';
import { coerceInstallPromptSurface, reportInstallPromptClicked } from '../core/telemetry';
import { ConfigKeys } from '../core/constants';
import { getProjectRoot } from '../core/projectRoot';
import { CONTEXT_KEYS, setContextKey } from '../core/utils/contextKeys';

/**
 * Register the one-click install/update command for the companion spec-kit
 * extension and the README-fallback opener. Both are reused by every install
 * surface (Create-Spec banner, Activity banner, sidebar affordance, upgrade menu).
 */
export function registerSpecKitExtensionInstallCommands(
    context: vscode.ExtensionContext
): void {
    context.subscriptions.push(
        vscode.commands.registerCommand('speckit.companion.installSpecKitExtension', async (project?: unknown) => {
            const root = typeof project === 'string' ? project : getProjectRoot();
            // Noted so that, once the files actually move, a version that did not change can stop the
            // surfaces asking. A dispatch that never lands records nothing.
            if (root) {
                noteUpdateDispatched(cachedCompanionGap(root, context.extensionPath), root);
            }
            await runInstallSpecKitExtension(root);
        }),
        // Surface-tagged install trigger for the CTA row and welcome button; records which surface converted.
        vscode.commands.registerCommand('speckit.companion.installNudge', (surface?: unknown, project?: unknown) => {
            const known = coerceInstallPromptSurface(surface);
            if (known) {
                reportInstallPromptClicked(known);
            }
            void vscode.commands.executeCommand('speckit.companion.installSpecKitExtension', ...(typeof project === 'string' ? [project] : []));
        }),
        vscode.commands.registerCommand('speckit.companion.openReadme', () => {
            openReadmeFallback();
        })
    );
}
