// The assistants a project is set up for, and whether the files Spec Kit wrote for each are still as it wrote them.
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { followedProvider } from '../../speckit/integrationProvider';
import { getProviderDisplayName } from '../../ai-providers/aiProvider';
import { SETUP_ID_PATTERN, SetupCatalog, SetupItem } from '../../protocol/setup';
import { defaultAgent, installedAgents } from '../../speckit/specKitUpgrade';
import { isNewer, sendsTo } from './specCatalogs';

const MAX_BYTES = 1024 * 1024;

type Doc = Record<string, unknown>;
const isDoc = (value: unknown): value is Doc => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function readJson(root: string, ...rel: string[]): Doc | null {
    try {
        const doc: unknown = JSON.parse(fs.readFileSync(path.join(root, '.specify', ...rel), 'utf8'));
        return isDoc(doc) ? doc : null;
    } catch { return null; }
}

export interface AssistantFiles {
    all: string[]; missing: string[]; edited: string[]; version: string;
    /** The assistants that wrote some of these files after it did, into a folder both use. */
    shared: string[];
}

/** What became of the files Spec Kit wrote for an assistant; null when it keeps no readable record. */
export function assistantFiles(root: string, id: string, installed: string[] = []): AssistantFiles | null {
    const written = (one: string) => readJson(root, 'integrations', `${one}.manifest.json`);
    const manifest = written(id);
    if (!manifest || !isDoc(manifest.files)) { return null; }
    const others = installed.filter(one => one !== id).map(one => ({ one, files: written(one)?.files }));
    const shared = new Set<string>();
    const replaced = presetCommands(root);
    const [all, missing, edited]: string[][] = [[], [], []];
    for (const [rel, hash] of Object.entries(manifest.files)) {
        // A settings or hook file is shared with the person, so a change there is no fault.
        if (!rel.includes('speckit') || (isDoc(manifest.ownership_modes) && rel in manifest.ownership_modes) || path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) { continue; }
        all.push(rel);
        const file = path.join(root, rel);
        try {
            const stat = fs.lstatSync(file);
            const now = stat.isFile() && stat.size <= MAX_BYTES
                ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null;
            if (now === hash) { continue; }
            const owner = others.find(({ files }) => now !== null && isDoc(files) && files[rel] === now);
            if (owner) { shared.add(owner.one); } else if (!replaced.some(name => dashed(rel).includes(`/${name}`))) { edited.push(rel); }
        } catch { missing.push(rel); }
    }
    return { all, missing, edited, shared: [...shared], version: typeof manifest.version === 'string' ? manifest.version : '' };
}

/** `speckit.plan` and `speckit-plan` are one command, spelled for a command file and for a skill. */
const dashed = (name: string) => name.replace(/\./g, '-');

/** The commands a preset writes its own version of, which Spec Kit's record of the first version does not follow. */
function presetCommands(root: string): string[] {
    const presets = readJson(root, 'presets', '.registry')?.presets;
    const names = (value: unknown): string[] => (typeof value === 'string' ? [dashed(value)]
        : value && typeof value === 'object' ? Object.values(value).flatMap(names) : []);
    return Object.values(isDoc(presets) ? presets : {})
        .flatMap(entry => (isDoc(entry) ? [...names(entry.registered_commands), ...names(entry.registered_skills)] : []));
}

/** The extensions whose commands are not in this assistant's folder: Spec Kit writes them only for the default. */
function withoutCommands(root: string, files: string[]): string[] {
    const own = files.find(file => dashed(file).includes('speckit-specify'));
    const registry = readJson(root, 'extensions', '.registry')?.extensions;
    if (!own || !isDoc(registry)) { return []; }
    return Object.entries(registry).flatMap(([extension, entry]) => {
        if (!SETUP_ID_PATTERN.test(extension) || !isDoc(entry) || entry.enabled === false) { return []; }
        const command = extensionCommand(root, extension);
        // Forge spells its own commands with dots and an extension's with dashes.
        const there = [command, dashed(command)].some(name => fs.existsSync(path.join(root, own.replace(/speckit[.-]specify/, name))));
        return command && !there ? [extension] : [];
    });
}

/** The first command an extension brings; empty when it brings none. */
function extensionCommand(root: string, extension: string): string {
    try {
        const doc = yaml.load(fs.readFileSync(path.join(root, '.specify', 'extensions', extension, 'extension.yml'), 'utf8')) as Doc | null;
        const commands = isDoc(doc?.provides) ? doc.provides.commands : undefined;
        const name = Array.isArray(commands) && isDoc(commands[0]) ? commands[0].name : undefined;
        return typeof name === 'string' && /^[\w.-]+$/.test(name) ? name : '';
    } catch { return ''; }
}

/** `Skills in .claude/skills`, from the first file of it. */
function home(files: string[]): string {
    const first = files[0];
    if (!first) { return ''; }
    return path.posix.basename(first) === 'SKILL.md'
        ? `Skills in ${path.posix.dirname(path.posix.dirname(first))}` : `Commands in ${path.posix.dirname(first)}`;
}

const count = (files: string[]) => `${files.length} command file${files.length === 1 ? '' : 's'}`;
const are = (files: string[]) => (files.length === 1 ? 'is' : 'are');

export function readAssistants(root: string, catalog?: SetupCatalog, cli = ''): SetupItem[] {
    const active = defaultAgent(root);
    const installed = installedAgents(root);
    return installed.map(id => {
        const known = [...catalog?.available ?? [], ...catalog?.listed ?? []].find(entry => entry.id === id);
        const follows = followedProvider(id);
        const files = assistantFiles(root, id, installed);
        const lacks = files ? withoutCommands(root, files.all) : [];
        const wrong = files ? [
            ...(files.missing.length ? [`${count(files.missing)} ${are(files.missing)} missing`] : []),
            ...(files.edited.length ? [`${count(files.edited)} ${are(files.edited)} edited`] : []),
            ...(lacks.length ? [`No commands from ${lacks.join(', ')}`] : []),
            ...(cli && files.version && isNewer(cli, files.version) ? [`Its files come from Spec Kit ${files.version}`] : []),
        ] : [];
        const facts = [
            home(files?.all ?? []), files?.shared.length ? `shared with ${files.shared.join(', ')}` : '',
            files?.all.length && !wrong.length && !files.shared.length && 'every file in place',
        ].filter(Boolean).join(' · ');
        return {
            id, name: known?.name ?? sendsTo(id) ?? id, version: '', description: known?.description ?? '', author: '', enabled: true,
            facts,
            details: [
                ...(known?.description && facts ? [{ label: 'Files', value: facts }] : []),
                ...(files?.missing.length ? [{ label: 'Missing', value: files.missing.join(', ') }] : []),
                ...(files?.edited.length ? [{ label: 'Edited', value: files.edited.join(', ') }] : []),
            ],
            ...(files ? {} : { problem: 'Spec Kit has no readable record of its files' }),
            ...(wrong.length > (files?.edited.length ? 1 : 0) || !files ? { broken: true } : {}),
            ...(wrong.length ? { warning: `${wrong.join('. ')}.`, stale: true } : {}),
            ...(files?.edited.length ? { edited: true } : {}),
            ...(id === active ? { isDefault: true } : {}), ...(follows ? { sends: getProviderDisplayName(follows) } : {}),
        };
    });
}
