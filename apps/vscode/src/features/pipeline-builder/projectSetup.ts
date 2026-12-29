// What a project has installed, read from its files: the manifest first, the registry second, since the registry can hold an old version.
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { SETUP_ID_PATTERN, SetupCatalog, SetupItem, SetupKind, SetupRequest } from '../../protocol/setup';
import { inputsOf } from '../workflow-runs/runDefinition';
import { defaultAgent } from '../../speckit/specKitUpgrade';
import { readAssistants } from './assistants';
import { isNewer, worksWith } from './specCatalogs';
import { readSpecPresets } from './specPresets';

type Doc = Record<string, unknown>;

const SPECIFY = '.specify';
const MAX_BYTES = 1024 * 1024;

const isDoc = (value: unknown): value is Doc => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const docs = (value: unknown): Doc[] => (Array.isArray(value) ? value.filter(isDoc) : []);
const text = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

function load(file: string, parse: (body: string) => unknown): Doc | null {
    try {
        if (fs.statSync(file).size > MAX_BYTES) { return null; }
        const doc = parse(fs.readFileSync(file, 'utf8'));
        return isDoc(doc) ? doc : null;
    } catch { return null; }
}

function folders(dir: string): string[] {
    try {
        return fs.readdirSync(dir, { withFileTypes: true })
            .filter(entry => !entry.name.startsWith('.') && (entry.isDirectory() || entry.isSymbolicLink()))
            .map(entry => entry.name).sort();
    } catch { return []; }
}

function tally(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

const facts = (...parts: Array<string | false>): string => parts.filter(Boolean).join(' · ');

/** Every folder with a manifest, then what the registry lists with no folder. */
function installed(
    root: string, home: string, registry: Doc, manifest: string,
    read: (doc: Doc, entry: Doc, folder: string) => Omit<SetupItem, 'enabled' | 'file'>,
): SetupItem[] {
    const dir = path.join(root, SPECIFY, home);
    const found = folders(dir).flatMap((folder): SetupItem[] => {
        const entry = isDoc(registry[folder]) ? registry[folder] : {};
        const file = path.join(SPECIFY, home, folder, manifest);
        const common = { enabled: entry.enabled !== false, file, ...(isDoc(registry[folder]) ? {} : { byHand: true }) };
        if (!fs.existsSync(path.join(root, file))) { return []; }
        const doc = load(path.join(root, file), yaml.load);
        if (doc) { return [{ ...read(doc, entry, folder), ...common }]; }
        return [{
            ...common, ...bare(folder, entry), problem: `${manifest} could not be read`,
        }];
    });
    const gone = Object.entries(registry)
        .filter(([id]) => !fs.existsSync(path.join(dir, id, manifest)))
        .map(([id, entry]): SetupItem => ({
            ...bare(id, isDoc(entry) ? entry : {}),
            enabled: false, problem: 'Listed in the registry, but its files are gone',
        }));
    return [...found, ...gone];
}

function bare(id: string, entry: Doc): Omit<SetupItem, 'enabled'> {
    return {
        id, name: text(entry.name) || id, version: text(entry.version), description: text(entry.description),
        author: '', facts: '', details: [],
    };
}

function extensions(root: string): SetupItem[] {
    const registry = load(path.join(root, SPECIFY, 'extensions', '.registry'), JSON.parse)?.extensions;
    return installed(root, 'extensions', isDoc(registry) ? registry : {}, 'extension.yml', (doc, entry, folder) => {
        const meta = isDoc(doc.extension) ? doc.extension : {};
        const provides = isDoc(doc.provides) ? doc.provides : {};
        const commands = docs(provides.commands).map(command => text(command.name)).filter(Boolean);
        const hooks = isDoc(doc.hooks)
            ? Object.values(doc.hooks).reduce<number>((count, value) => count + (Array.isArray(value) ? value.length : 1), 0) : 0;
        return {
            id: folder, name: text(meta.name) || folder, version: text(meta.version) || text(entry.version),
            description: text(meta.description), author: text(meta.author),
            facts: facts(tally(commands.length, 'command'), hooks > 0 && tally(hooks, 'hook')),
            details: [
                ...(commands.length ? [{ label: 'Commands', value: commands.join(', ') }] : []),
                ...(hooks > 0 ? [{ label: 'Hooks', value: String(hooks) }] : []),
                { label: 'Priority', value: text(entry.priority) || '10' },
            ],
        };
    });
}

function workflows(root: string, catalog?: SetupCatalog): SetupItem[] {
    const registry = load(path.join(root, SPECIFY, 'workflows', 'workflow-registry.json'), JSON.parse)?.workflows;
    return installed(root, 'workflows', isDoc(registry) ? registry : {}, 'workflow.yml', (doc, entry, folder) => {
        const meta = isDoc(doc.workflow) ? doc.workflow : {};
        const steps = docs(doc.steps);
        const id = text(meta.id) || folder;
        const version = text(meta.version) || text(entry.version);
        // Spec Kit updates only what it added from a catalog, not what `init` or an address brought.
        const { latest } = entry.source === 'catalog' ? withLatest({ ...bare(id, entry), enabled: true, version }, catalog) : {};
        return {
            id, latest, version, name: text(meta.name) || folder,
            description: text(meta.description), author: text(meta.author),
            ...(id === folder && SETUP_ID_PATTERN.test(id) && steps.length && { inputs: inputsOf(doc) }),
            facts: tally(steps.length, 'step'),
            details: steps.length ? [{ label: 'Steps', value: steps.map(step => text(step.id)).filter(Boolean).join(', ') }] : [],
        };
    });
}

function bundles(root: string): SetupItem[] {
    const records = load(path.join(root, SPECIFY, 'bundle-records.json'), JSON.parse)?.bundles;
    return docs(records).filter(record => text(record.bundle_id)).map(record => {
        const named = (parts: unknown) => docs(parts)
            .map(part => `${text(part.kind).replace(/s$/, '')} ${text(part.id)} ${text(part.version)}`.trim()).join(', ');
        // It only takes back what it added: a part that was here before it stays.
        const [parts, own] = [named(record.required_components ?? record.contributed_components), named(record.contributed_components)];
        return {
            id: text(record.bundle_id), name: text(record.bundle_id), version: text(record.version),
            description: '', author: '', enabled: true,
            facts: parts ? `Brings ${parts}` : '',
            details: [...(parts ? [{ label: 'Brings', value: parts }] : []), ...(own ? [{ label: 'Added', value: own }] : [])],
        };
    });
}

function presets(root: string, catalog: SetupCatalog | undefined, cli: string): SetupItem[] {
    return readSpecPresets(root).map(preset => {
        const replaces = preset.items
            .map(item => (item.strategy === 'replace' ? item.replaces : `${item.replaces} (${item.strategy})`)).join(', ');
        const priority = `${preset.priority} (lower wins)`;
        return {
            id: preset.id, name: preset.name || preset.id, version: preset.version, description: preset.description, author: '',
            enabled: preset.enabled, facts: facts(tally(preset.items.length, 'file'), `priority ${priority}`),
            details: [
                ...(replaces ? [{ label: 'Replaces', value: replaces }] : []),
                { label: 'From', value: preset.source === 'local' && !preset.byName ? 'a folder or an address' : preset.source === 'local' ? 'Spec Kit' : `the ${preset.source} catalog` },
                { label: 'Priority', value: priority },
            ],
            priority: preset.priority,
            // An update removes it first, so one that can't be added again by name never gets the offer.
            latest: preset.byName ? newer(catalog, preset, cli) : undefined,
            warning: preset.clashes.length
                ? `Overlaps ${preset.clashes.join(', ')}: Companion's hooks or templates may be bypassed.` : undefined,
            file: preset.problem ? undefined : path.join(SPECIFY, 'presets', preset.id, 'preset.yml'), problem: preset.problem,
        };
    });
}

/** The version an update would put in place of a preset; none when Spec Kit would remove it and then refuse, or add back the copy it ships. */
function newer(catalog: SetupCatalog | undefined, item: { id: string; version: string }, cli: string): string | undefined {
    const entry = catalog?.available.find(offered => offered.id === item.id);
    return entry && !entry.bundled && isNewer(entry.version, item.version) && worksWith(entry.requires, cli)
        ? entry.version : undefined;
}

/** Any newer version, for a kind whose failed update leaves the old one in place. */
function withLatest(item: SetupItem, catalog?: SetupCatalog): SetupItem {
    const entry = catalog?.available.find(offered => offered.id === item.id);
    return entry && isNewer(entry.version, item.version)
        ? { ...item, latest: entry.version, bundled: entry.bundled } : item;
}

export type SetupCatalogs = Record<SetupKind, SetupCatalog>;

export function unreadCatalogs(): SetupCatalogs {
    const unread: SetupCatalog = { state: 'loading', failed: false, available: [], listed: [] };
    return { extension: unread, bundle: unread, workflow: unread, preset: unread, assistant: unread };
}

export function readInstalled(root: string, catalogs?: SetupCatalogs, cli = ''): Record<SetupKind, SetupItem[]> {
    return {
        extension: extensions(root).map(item => withLatest(item, catalogs?.extension)),
        bundle: bundles(root).map(item => {
            const entry = [...catalogs?.bundle.available ?? [], ...catalogs?.bundle.listed ?? []].find(({ id }) => id === item.id);
            return {
                ...withLatest(item, catalogs?.bundle), description: entry?.description ?? '',
                next: catalogs?.bundle.available.find(({ id }) => id === item.id)?.details.find(({ label }) => label === 'Brings')?.value,
            };
        }),
        workflow: workflows(root, catalogs?.workflow),
        preset: presets(root, catalogs?.preset, cli),
        assistant: readAssistants(root, catalogs?.assistant, cli),
    };
}

/** What the catalogs hold that the project does not have. */
export function notInstalled(catalogs: SetupCatalogs, installed: Record<SetupKind, SetupItem[]>): SetupCatalogs {
    const left = (kind: SetupKind): SetupCatalog => {
        const has = new Set(installed[kind].map(item => item.id));
        const rest = (items: SetupItem[]) => items.filter(item => !has.has(item.id));
        return { ...catalogs[kind], available: rest(catalogs[kind].available), listed: rest(catalogs[kind].listed) };
    };
    return {
        extension: left('extension'), bundle: left('bundle'), workflow: left('workflow'), preset: left('preset'), assistant: left('assistant'),
    };
}

/** Answers from the project's files whether a change is there. */
export function changeCheck(root: string, { kind, id, verb, url }: SetupRequest, cli = ''): () => boolean {
    const now = () => readInstalled(root, undefined, cli)[kind].find(item => item.id === id);
    const before = now()?.version;
    const count = readInstalled(root)[kind].length;
    const active = defaultAgent(root);
    return () => {
        const item = now();
        // An archive can carry another id than the row it was added from.
        if (url !== undefined) { return Boolean(item) || readInstalled(root)[kind].length > count; }
        if (verb === 'remove') { return !item; }
        if (!item) { return false; }
        if (verb === 'default') { return Boolean(item.isDefault); }
        // An add and a refresh lend the default's place to this one, so they are done once it is given back.
        if (kind === 'assistant') { return !item.stale && (!active || defaultAgent(root) === active); }
        if (verb === 'update') { return item.version !== before; }
        return verb === 'add' || item.enabled === (verb === 'enable');
    };
}

/** The manifest of something this project really has, so no other path can be opened. */
export function setupFile(root: string, kind: SetupKind, id: string): string | null {
    const file = readInstalled(root)[kind]?.find(item => item.id === id)?.file;
    return file ? path.join(root, file) : null;
}
