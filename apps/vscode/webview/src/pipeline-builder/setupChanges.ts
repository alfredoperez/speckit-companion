// The words of a Project setup change: on its row while it runs, and in the dialog that asks first.
import { SetupChange, SetupItem, SetupKind, SetupVerb, asksInTerminal } from '../../../src/protocol/setup';

export const VERB: Record<SetupVerb, { does: string; doing: string }> = {
    add: { does: 'Add', doing: 'Adding' },
    update: { does: 'Update', doing: 'Updating' },
    remove: { does: 'Remove', doing: 'Removing' },
    enable: { does: 'Turn on', doing: 'Turning on' },
    disable: { does: 'Turn off', doing: 'Turning off' },
};

export function changeLine(change: SetupChange): string {
    const { does, doing } = VERB[change.verb];
    switch (change.state) {
        case 'running': return asksInTerminal(change)
            ? `${doing} · Spec Kit asks once more in the terminal`
            : `${doing} · running in the Spec Kit terminal`;
        case 'slow': return `Still ${doing.toLowerCase()} after 2 minutes · the terminal may be waiting for you`;
        case 'failed': return `${does} failed · the command ended with an error`;
        case 'unchanged': return `${does} ended · nothing changed in the project`;
    }
}

export interface Question { lead: string; points: string[] }

const detail = (item: SetupItem, label: string) => item.details.find(entry => entry.label === label)?.value;

function presetPoints(verb: SetupVerb, item: SetupItem): string[] {
    const replaces = detail(item, 'Replaces');
    const clash = item.warning ? [item.warning] : [];
    switch (verb) {
        case 'add': return ['The files it replaces show here once it is installed.'];
        case 'update': return [
            'Changes made to its files here are lost.',
            'Spec Kit removes it before it adds the new one, so a failed update leaves it removed.',
            `It keeps priority ${item.priority}.${item.enabled ? '' : ' It is off here, and the update turns it on.'}`,
            ...clash,
        ];
        case 'remove': return [
            replaces ? `Spec Kit's own version comes back for: ${replaces}.` : 'It replaces no files.',
            'Changes made to its files here are lost.',
        ];
        case 'enable': return [...(replaces ? [`It replaces: ${replaces}.`] : []), ...clash];
        case 'disable': return ['It stays installed, and Spec Kit stops using it.'];
    }
}

const NOUN: Record<SetupKind, string> = { extension: 'extension', bundle: 'bundle', workflow: 'workflow', preset: 'preset' };

/** What the dialog says before a change. */
export function question(kind: SetupKind, verb: SetupVerb, item: SetupItem): Question {
    const version = verb === 'update' ? `${item.version} → ${item.latest}` : item.version;
    const by = verb === 'add' && item.author ? `by ${item.author}` : '';
    return {
        lead: [`Spec Kit ${NOUN[kind]}`, version, by].filter(Boolean).join(' · '),
        points: kind === 'preset' ? presetPoints(verb, item) : [],
    };
}
