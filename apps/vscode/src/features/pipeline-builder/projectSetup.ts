// What a project has installed, read from its files: the manifest first, the registry second, since the registry can hold an old version.
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { SetupItem, SetupKind } from '../../protocol/setup';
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
        const common = { enabled: entry.enabled !== false, file };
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
                { label: 'Priority', value: text(entry.priority) || '10' },
            ],
        };
    });
}

function workflows(root: string): SetupItem[] {
    const registry = load(path.join(root, SPECIFY, 'workflows', 'workflow-registry.json'), JSON.parse)?.workflows;
    return installed(root, 'workflows', isDoc(registry) ? registry : {}, 'workflow.yml', (doc, entry, folder) => {
        const meta = isDoc(doc.workflow) ? doc.workflow : {};
        const steps = docs(doc.steps);
        return {
            id: text(meta.id) || folder, name: text(meta.name) || folder,
            version: text(meta.version) || text(entry.version),
            description: text(meta.description), author: text(meta.author),
            facts: tally(steps.length, 'step'),
            details: steps.length ? [{ label: 'Steps', value: steps.map(step => text(step.id)).filter(Boolean).join(', ') }] : [],
        };
    });
}

function bundles(root: string): SetupItem[] {
    const records = load(path.join(root, SPECIFY, 'bundle-records.json'), JSON.parse)?.bundles;
    return docs(records).filter(record => text(record.bundle_id)).map(record => {
        const parts = docs(record.required_components ?? record.contributed_components)
            .map(part => `${text(part.kind).replace(/s$/, '')} ${text(part.id)} ${text(part.version)}`.trim());
        return {
            id: text(record.bundle_id), name: text(record.bundle_id), version: text(record.version),
            description: '', author: '', enabled: true,
            facts: parts.length ? `Added ${parts.join(', ')}` : '', details: [],
        };
    });
}

function presets(root: string): SetupItem[] {
    return readSpecPresets(root).map(preset => ({
        id: preset.id, name: preset.name, version: preset.version, description: preset.description, author: '',
        enabled: preset.enabled, facts: tally(preset.items.length, 'file'), details: [],
        file: path.join(SPECIFY, 'presets', preset.id, 'preset.yml'), problem: preset.problem,
    }));
}

const READERS: Record<SetupKind, (root: string) => SetupItem[]> = {
    extension: extensions, bundle: bundles, workflow: workflows, preset: presets,
};

export function readInstalled(root: string): Record<SetupKind, SetupItem[]> {
    return { extension: extensions(root), bundle: bundles(root), workflow: workflows(root), preset: presets(root) };
}

/** The manifest of something this project really has, so no other path can be opened. */
export function setupFile(root: string, kind: SetupKind, id: string): string | null {
    const file = READERS[kind]?.(root).find(item => item.id === id)?.file;
    return file ? path.join(root, file) : null;
}
