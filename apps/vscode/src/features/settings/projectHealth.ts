import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { PROJECT_SETUP_COMMAND } from '../../core/constants';
import { specifyVersion } from '../../speckit/specKitUpgrade';
import { readAssistants } from '../pipeline-builder/assistants';
import { SpecKitDetector } from '../../speckit/detector';
import { cliAtLeast, isCompanionInstalled } from './companionPresetReconciler';

export type HealthId = 'cli' | 'companion' | 'constitution' | 'agent';

export interface HealthCheck {
    id: HealthId;
    ok: boolean;
    label: string;
    detail: string;
    /** The existing VS Code command that fixes it. */
    fixCommand: string;
    /** What the command takes, such as the tab to open. */
    fixArgument?: string;
    fixTitle: string;
}

export type ConstitutionState = 'missing' | 'template' | 'filled';

export function constitutionState(root: string): ConstitutionState {
    let content: string;
    try {
        content = fs.readFileSync(path.join(root, '.specify', 'memory', 'constitution.md'), 'utf-8');
    } catch {
        return 'missing';
    }
    // The Sync Impact Report is an HTML comment naming every placeholder it replaced.
    const body = content.replace(/<!--[\s\S]*?-->/g, '');
    return /\[PROJECT_NAME\]|\[PRINCIPLE_\d+_NAME\]|\[PLACEHOLDER\]/.test(body) ? 'template' : 'filled';
}

/** The oldest Spec Kit the installed Companion works with, from its own manifest. */
function companionFloor(root: string): string | undefined {
    try {
        const doc = yaml.load(fs.readFileSync(path.join(root, '.specify', 'extensions', 'companion', 'extension.yml'), 'utf-8'));
        const asked = (doc as { requires?: { speckit_version?: unknown } } | null)?.requires?.speckit_version;
        return />=\s*(\d+(?:\.\d+)*)/.exec(String(asked ?? ''))?.[1];
    } catch {
        return undefined;
    }
}

export async function gatherProjectHealth(root: string): Promise<HealthCheck[]> {
    const installed = await SpecKitDetector.getInstance().checkCliInstalled();
    const version = installed ? await specifyVersion() : undefined;
    const constitution = constitutionState(root);
    // `none` is Spec Kit's shared files with no assistant to use them.
    const assistants = readAssistants(root, undefined, version?.cli).filter(item => item.id !== 'none');
    const faulty = assistants.filter(item => item.broken);
    const told = assistants.filter(item => item.warning || item.problem);
    const floor = companionFloor(root);
    const old = Boolean(floor && version?.cli && !cliAtLeast(version.cli, floor));
    const companion = isCompanionInstalled(root);
    return [
        {
            id: 'cli', ok: installed && !old, label: 'Spec Kit CLI',
            detail: !installed ? 'Not installed' : old ? `v${version?.cli}, Companion needs ${floor} or newer`
                : version?.cli ? `v${version.cli}` : 'Installed, version unknown',
            ...(old ? { fixCommand: 'speckit.upgradeCli', fixTitle: 'Upgrade the Spec Kit CLI' }
                : { fixCommand: 'speckit.installCli', fixTitle: 'Install the Spec Kit CLI' }),
        },
        {
            id: 'companion', ok: companion, label: 'Companion',
            detail: companion ? 'Installed' : 'Not installed',
            fixCommand: 'speckit.companion.installSpecKitExtension', fixTitle: 'Install the Companion extension',
        },
        {
            id: 'constitution', ok: constitution === 'filled', label: 'Constitution',
            detail: constitution === 'filled' ? 'Filled in' : constitution === 'template' ? 'Still the template' : 'Missing',
            fixCommand: 'speckit.constitution', fixTitle: 'Write the constitution',
        },
        {
            id: 'agent', ok: assistants.length > 0 && !faulty.length, label: 'AI assistant',
            detail: !assistants.length ? 'None set up'
                : told.length ? told.map(item => `${item.name}: ${(item.warning ?? item.problem)?.replace(/\.$/, '')}`).join('; ')
                    : assistants.map(item => item.name).join(', '),
            ...(fs.existsSync(path.join(root, '.specify'))
                ? { fixCommand: PROJECT_SETUP_COMMAND, fixArgument: 'assistant', fixTitle: 'Open the Assistants tab' }
                : { fixCommand: 'speckit.initWorkspace', fixTitle: 'Initialize the project and pick an assistant' }),
        },
    ];
}
