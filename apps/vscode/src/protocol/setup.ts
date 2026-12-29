// What Project setup lists and what it can ask for. The host and the window both read this.
export const SETUP_KINDS = ['extension', 'bundle', 'workflow', 'preset', 'assistant'] as const;
export type SetupKind = typeof SETUP_KINDS[number];
/** The tabs of the window: a list per kind, then how the project keeps its specs. */
export const SETUP_TABS = [...SETUP_KINDS, 'keeping'] as const;
export type SetupTab = typeof SETUP_TABS[number];
/** What `specify` calls each kind. */
export const CLI_WORD: Record<SetupKind, string> = {
    extension: 'extension', bundle: 'bundle', workflow: 'workflow', preset: 'preset', assistant: 'integration',
};

/** One thing a workflow asks for before it runs. */
export interface RunInput {
    name: string;
    type: 'string' | 'number' | 'boolean';
    prompt: string;
    /** What it is when nobody changes it. */
    initial: string;
    required?: boolean;
    choices?: string[];
}

/** One thing installed in the project. */
export interface SetupItem {
    id: string;
    name: string;
    version: string;
    description: string;
    author: string;
    enabled: boolean;
    /** What it brings, counted: `5 commands · 18 hooks`. */
    facts: string;
    /** What the counts stand for, shown when the row opens. */
    details: Array<{ label: string; value: string }>;
    /** Its manifest, relative to the project. */
    file?: string;
    /** Its files are here and Spec Kit has no record of adding it, so it has no command to change it. */
    byHand?: boolean;
    /** Why it can't be read. */
    problem?: string;
    /** What goes wrong with it installed, such as a preset that replaces a file Companion writes from. */
    warning?: string;
    /** A newer version Spec Kit can put in its place by name. */
    latest?: string;
    /** What the newer version of a bundle brings. */
    next?: string;
    /** Lower wins. */
    priority?: number;
    /** Where its source is, for something in a catalog. */
    repository?: string;
    /** The Spec Kit versions it works with, as its catalog says. */
    requires?: string;
    /** Spec Kit adds its own copy, whatever version the catalog names. */
    bundled?: boolean;
    /** The archive a catalog names for it. */
    archive?: string;
    /** What a workflow asks for before a run; left out for one that can't run here. */
    inputs?: RunInput[];
    /** An assistant whose files need writing again, and whether that writes over changes made to them. */
    stale?: boolean;
    edited?: boolean;
    /** Something it needs is missing or old. An edit alone is the person's choice. */
    broken?: boolean;
    /** The assistant Spec Kit writes for first. */
    isDefault?: boolean;
    /** What Companion sends to once this assistant is the default; left out when its setting would stay as it is. */
    sends?: string;
    /** It comes as a package from outside Spec Kit. */
    external?: boolean;
}

/** What the project's catalogs hold and it does not have yet. */
export interface SetupCatalog {
    state: 'loading' | 'ready';
    /** A catalog could not be read, so the lists may be short. */
    failed: boolean;
    /** Spec Kit adds these by name. */
    available: SetupItem[];
    /** Spec Kit shows these and won't add them by name. */
    listed: SetupItem[];
}

export type SetupVerb = 'add' | 'update' | 'remove' | 'enable' | 'disable' | 'default';

/** What `specify` changes, one at a time. */
export interface SetupRequest {
    kind: SetupKind;
    id: string;
    verb: SetupVerb;
    /** Add from this address, past the catalogs. */
    url?: string;
    /** Remove it and keep its settings files. */
    keep?: boolean;
    /** The command the dialog showed. Another one never runs in its place. */
    shown?: string;
}

/** The change in flight, or the last one when it did not work. */
export interface SetupChange extends SetupRequest {
    name: string;
    /** `slow` when the terminal has said nothing for two minutes; `unchanged` when it ended and nothing is different. */
    state: 'running' | 'slow' | 'failed' | 'unchanged';
    /** The terminal can't say when it ends, so a person may stop waiting for it. */
    blind?: boolean;
    /** What the item had before, kept so a second try gives it back. */
    priority?: number;
}

export function changeRuns(change: SetupChange | null): change is SetupChange & { state: 'running' | 'slow' } {
    return change?.state === 'running' || change?.state === 'slow';
}

/** The address in a form no shell reads into, or null: https, no sign-in, only the characters an archive link uses. No `%`: cmd fills in %NAME% even inside quotes. */
export function cleanUrl(value: unknown): string | null {
    if (typeof value !== 'string') { return null; }
    const url = value.trim();
    if (!/^https:\/\/[A-Za-z0-9][A-Za-z0-9._~:/?#@=&+,-]+$/.test(url)) { return null; }
    try {
        const { username, password, hostname } = new URL(url);
        return hostname && !username && !password ? url : null;
    } catch { return null; }
}

export const SETUP_ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const COMMANDS: Record<SetupKind, Partial<Record<SetupVerb, string>>> = {
    extension: { add: 'add', update: 'update', remove: 'remove', enable: 'enable', disable: 'disable' },
    bundle: { add: 'install', update: 'update', remove: 'remove' },
    workflow: { add: 'add', update: 'update', remove: 'remove', enable: 'enable', disable: 'disable' },
    preset: { add: 'add', update: 'update', remove: 'remove', enable: 'enable', disable: 'disable' },
    assistant: { add: 'install', update: 'upgrade', remove: 'uninstall', default: 'use' },
};

/**
 * What a change runs, the text its dialog shows, one command a line; null for anything Spec Kit has no command for.
 * `active` is the project's default assistant.
 */
export function setupCommand(
    { kind, id, verb, url, keep }: SetupRequest, { priority, edited }: Pick<SetupItem, 'priority' | 'edited'> = {}, active?: string,
): string | null {
    const word = COMMANDS[kind]?.[verb];
    if (!word || typeof id !== 'string' || !SETUP_ID_PATTERN.test(id)) { return null; }
    if (url !== undefined) {
        const from = kind === 'extension' && verb === 'add' ? cleanUrl(url) : null;
        return from && `specify ${kind} add ${id} --from "${from}"`;
    }
    if (kind === 'assistant') {
        const beside = active !== undefined && active !== id && SETUP_ID_PATTERN.test(active);
        // Spec Kit refuses a second one it has not tried beside the first, and a refresh over edited files, without it.
        const force = (verb === 'add' && beside) || (verb === 'update' && edited) ? ' --force' : '';
        // It writes the extensions' commands only for the active one, so this one takes a turn and gives it back.
        const turn = beside && (verb === 'add' || verb === 'update') ? [id, active].map(one => `specify integration use ${one}`) : [];
        return [`specify integration ${word} ${id}${force}`, ...turn].join('\n');
    }
    const flags = kind === 'extension' && verb === 'remove' ? `${keep ? ' --keep-config' : ''} --force`
        : kind === 'preset' && (verb === 'update' || (verb === 'add' && priority)) ? ` --priority ${priority ?? 10}` : '';
    return `specify ${kind} ${word} ${id}${flags}`;
}

/** Whether Spec Kit asks its own question in the terminal, after the window's dialog. */
export function asksInTerminal({ kind, verb, url }: SetupRequest): boolean {
    return url !== undefined || verb === 'update' && (kind === 'extension' || kind === 'workflow');
}

/** How the project keeps its specs once they are built, in one of the three ways Companion works with. */
export interface SpecKeeping {
    /** A new spec for each change, changes written back into the spec, or no specs in git. */
    way: 'forward' | 'back' | 'constitution';
    /** The spec folders git keeps. */
    kept: string[];
    /** The spec folders git ignores. */
    ignored: string[];
    /** The ones with a committed spec, whatever the ignore file says now. */
    tracked: string[];
    /** Configured folders git can't be asked about: a pattern, a link, a repository of its own. */
    unread: string[];
    /** The project is in a git repository. */
    git: boolean;
}

/** What keeping specs out of git adds to `.gitignore`. */
export function ignoreLines(folders: string[]): string {
    return ['# Specs stay on this machine', ...folders.map(folder => `/${folder}/`)].join('\n');
}

export interface ProjectSetup {
    /** Whether the `specify` command is on this machine. */
    cli: boolean;
    installed: Record<SetupKind, SetupItem[]>;
    /** The kinds this Spec Kit is too old to have a command for. */
    unsupported: SetupKind[];
    /** Whether the project has a `.specify/extensions.yml` to open. */
    registry: boolean;
    catalogs: Record<SetupKind, SetupCatalog>;
    change: SetupChange | null;
    keeping: SpecKeeping;
}
