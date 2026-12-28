// The words of a Project setup change: on its row while it runs, and in the dialog that asks first.
import { SetupChange, SetupItem, SetupKind, SetupRequest, SetupVerb, asksInTerminal } from '../../../src/protocol/setup';

const VERB: Record<SetupVerb, { does: string; doing: string }> = {
    add: { does: 'Add', doing: 'Adding' },
    update: { does: 'Update', doing: 'Updating' },
    remove: { does: 'Remove', doing: 'Removing' },
    enable: { does: 'Turn on', doing: 'Turning on' },
    disable: { does: 'Turn off', doing: 'Turning off' },
    default: { does: 'Make default', doing: 'Making it the default' },
};

export function wordsOf(kind: SetupKind, verb: SetupVerb): { does: string; doing: string } {
    return kind === 'assistant' && verb === 'update' ? { does: 'Refresh', doing: 'Refreshing' } : VERB[verb];
}

export function changeLine(change: SetupChange): string {
    const { does, doing } = wordsOf(change.kind, change.verb);
    switch (change.state) {
        case 'running': return asksInTerminal(change)
            ? `${doing} · Spec Kit asks once more in the terminal`
            : `${doing} · running in the Spec Kit terminal`;
        case 'slow': return `Still ${doing.toLowerCase()} after 2 minutes · the terminal may be waiting for you`;
        case 'failed': return `${does} failed · Show terminal has the error`;
        case 'unchanged': return change.kind === 'assistant' ? `${does} did not finish · check which one is the default` : `${does} changed nothing · Show terminal says why`;
    }
}

/** The same change once more, with the command the dialog showed. */
export function again({ kind, id, verb, url, keep, shown }: SetupChange): SetupRequest {
    return { kind, id, verb, ...(url !== undefined && { url }), ...(keep && { keep: true }), shown };
}

export interface Question { lead: string; points: string[] }

const detail = (item: SetupItem, label: string) => item.details.find(entry => entry.label === label)?.value;

/** Every change but the one only an assistant has. */
type PartVerb = Exclude<SetupVerb, 'default'>;

function presetPoints(verb: PartVerb, item: SetupItem): string[] {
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

const COMPANION = 'companion';
const GIT = 'git';

/** What a project loses with an extension Companion or Spec Kit's branches stand on. */
const LOSES: Record<string, string> = {
    [COMPANION]: 'This is Companion itself: the /speckit.companion commands, live progress and the Workflow Builder stop working in this project.',
    [GIT]: 'Spec Kit stops making a branch for each feature, and stops its own commits.',
};

function extensionPoints(verb: PartVerb, url: string | undefined, item: SetupItem): string[] {
    const commands = detail(item, 'Commands');
    const stops = [
        ...(LOSES[item.id] ? [LOSES[item.id]] : []),
        item.problem ? 'Its files could not be read, so what it brings is not known.'
            : commands ? `Stops working: ${commands}.` : 'It brings no commands.',
    ];
    switch (verb) {
        case 'add': return url === undefined ? [item.facts ? `Brings: ${item.facts}.` : 'Its commands and hooks show here once it is installed.'] : [
            'Spec Kit has not checked this extension. It can run commands on your machine, so read its repository first.',
            'Spec Kit asks once more in the terminal.',
        ];
        case 'update': return [
            ...(item.bundled ? ['It comes with Spec Kit. If nothing changes, upgrade Spec Kit first.'] : []),
            'Hooks you turned off in it come back on.',
            'Changes made to its commands here are lost. Its settings files stay.',
            'Spec Kit asks once more in the terminal.',
        ];
        case 'remove': return stops;
        case 'disable': return ['Its hooks stop. Its commands may still show in your assistant, and its files stay.'];
        case 'enable': return ['Its hooks run again.'];
    }
}

function bundlePoints(verb: PartVerb, item: SetupItem): string[] {
    const brings = detail(item, 'Brings');
    const added = detail(item, 'Added');
    if (verb === 'add') { return [brings ? `Adds: ${brings}.` : `Adds ${item.facts || 'what its repository lists'}.`]; }
    if (verb === 'update') {
        return [
            item.next ? `The new version brings: ${item.next}.` : 'What the new version brings could not be read.',
            'A part it no longer has is removed, unless another bundle needs it.',
            'Changes made to those files here are lost.',
        ];
    }
    return [
        added ? `Removes what it added: ${added}.` : 'Everything in it was here before, so no files are deleted. It only leaves this list.',
        'What another bundle still needs stays.',
    ];
}

function workflowPoints(verb: PartVerb, item: SetupItem): string[] {
    const run = `specify workflow run ${item.id}`;
    switch (verb) {
        case 'add': return ['It shows on the board of a stock Spec Kit project once it is installed.'];
        case 'update': return [
            'Changes made to its file here are lost.', 'Spec Kit asks once more in the terminal.',
        ];
        case 'remove': return ['Its file and folder are deleted, with any change made to them here.', `Stops working: ${run}.`];
        case 'disable': return [`Spec Kit refuses ${run} until it is on again. Its file stays.`];
        case 'enable': return [`Works again: ${run}.`];
    }
}

function assistantPoints(verb: SetupVerb, item: SetupItem, active?: SetupItem): string[] {
    const beside = active && active.id !== item.id ? active : undefined;
    const turn = beside ? [`It is the default for a moment, so it gets the extensions' commands. ${beside.name} is the default again after.`] : [];
    const edited = detail(item, 'Edited');
    const extensions = `Changes you made to an extension's commands are lost, for it${beside ? ` and for ${beside.name}` : ''}.`;
    switch (verb) {
        case 'add': return [
            'Spec Kit writes its commands for it in this project.',
            ...(beside ? [`${beside.name} stays. If both keep commands in the same folder, one can write over the other's.`] : []), ...turn,
            ...(beside ? [extensions] : []),
            ...(item.external ? ['It is a package from outside Spec Kit and can run code on your machine. Spec Kit asks in the terminal whether you trust it.'] : []),
        ];
        case 'update': return [
            'Spec Kit writes its command files again.', ...turn,
            ...(edited ? [`Your changes are lost in: ${edited}.`, "Changes to Spec Kit's own scripts and templates in .specify can be lost too."] : []),
            extensions,
        ];
        case 'remove': return [
            "Its command files are deleted. Spec Kit's own that you edited stay, an extension's do not.",
            beside ? `${beside.name} stays the default.`
                : 'It is the default, so Spec Kit takes the next assistant here. With none left, no assistant has its commands.',
        ];
        case 'default': return [
            'Spec Kit writes its commands and templates for it first.', 'The others stay installed.',
            extensions,
            item.sends ? `Companion sends to ${item.sends} too, through its AI provider setting.`
                : 'Companion keeps the AI provider it has, since it has no way to follow this one.',
        ];
        default: return [];
    }
}

const NOUN: Record<SetupKind, string> = {
    extension: 'extension', bundle: 'bundle', workflow: 'workflow', preset: 'preset', assistant: 'assistant',
};

function pointsOf({ kind, verb, url }: SetupRequest, item: SetupItem, active?: SetupItem): string[] {
    if (kind === 'assistant') { return assistantPoints(verb, item, active); }
    if (verb === 'default') { return []; }
    switch (kind) {
        case 'preset': return presetPoints(verb, item);
        case 'extension': return extensionPoints(verb, url, item);
        case 'bundle': return bundlePoints(verb, item);
        case 'workflow': return workflowPoints(verb, item);
    }
}

/** What the dialog says before a change. */
export function question(request: SetupRequest, item: SetupItem, active?: SetupItem): Question {
    const { kind, verb } = request;
    const version = verb === 'update' && item.latest ? `${item.version} → ${item.latest}` : item.version;
    const by = verb === 'add' && item.author ? `by ${item.author}` : '';
    return {
        lead: [`Spec Kit ${NOUN[kind]}`, version, by].filter(Boolean).join(' · '),
        points: pointsOf(request, item, active),
    };
}
