// The assistants a project is set up for, and whether the files Spec Kit wrote for each are still as it wrote them.
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { followedProvider } from '../../speckit/integrationProvider';
import { getProviderDisplayName } from '../../ai-providers/aiProvider';
import { SetupCatalog, SetupItem } from '../../protocol/setup';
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
    const [all, missing, edited]: string[][] = [[], [], []];
    for (const [rel, hash] of Object.entries(manifest.files)) {
        // Its settings file is shared with the person, so a change there is no fault.
        if (!rel.includes('speckit') || path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) { continue; }
        all.push(rel);
        const file = path.join(root, rel);
        try {
            const stat = fs.lstatSync(file);
            const now = stat.isFile() && stat.size <= MAX_BYTES
                ? createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null;
            if (now === hash) { continue; }
            const owner = others.find(({ files }) => now !== null && isDoc(files) && files[rel] === now);
            if (owner) { shared.add(owner.one); } else { edited.push(rel); }
        } catch { missing.push(rel); }
    }
    return { all, missing, edited, shared: [...shared], version: typeof manifest.version === 'string' ? manifest.version : '' };
}

/** The extensions whose commands Spec Kit gave to another assistant and not to this one: it writes them only for the active one. */
function withoutCommands(root: string, id: string): string[] {
    const registry = readJson(root, 'extensions', '.registry')?.extensions;
    return Object.entries(isDoc(registry) ? registry : {}).flatMap(([extension, entry]) => {
        if (!isDoc(entry) || entry.enabled === false || !isDoc(entry.registered_commands)) { return []; }
        // An assistant that takes them as skills is not named here, so any skill counts as there.
        const skills = Array.isArray(entry.registered_skills) && entry.registered_skills.length > 0;
        return !skills && Object.keys(entry.registered_commands).length && !(id in entry.registered_commands) ? [extension] : [];
    });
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
        const lacks = files ? withoutCommands(root, id) : [];
        const wrong = files ? [
            ...(files.missing.length ? [`${count(files.missing)} ${are(files.missing)} missing`] : []),
            ...(files.edited.length ? [`${count(files.edited)} ${are(files.edited)} edited`] : []),
            ...(lacks.length ? [`No commands from ${lacks.join(', ')}`] : []),
            ...(cli && files.version && isNewer(cli, files.version) ? [`Its files come from Spec Kit ${files.version}`] : []),
        ] : [];
        return {
            id, name: known?.name ?? sendsTo(id) ?? id, version: '', description: known?.description ?? '', author: '', enabled: true,
            facts: [
                home(files?.all ?? []), files?.shared.length ? `shared with ${files.shared.join(', ')}` : '',
                files?.all.length && !wrong.length && !files.shared.length && 'every file in place',
            ].filter(Boolean).join(' · '),
            details: [
                ...(files?.missing.length ? [{ label: 'Missing', value: files.missing.join(', ') }] : []),
                ...(files?.edited.length ? [{ label: 'Edited', value: files.edited.join(', ') }] : []),
            ],
            ...(files ? {} : { problem: 'Spec Kit has no readable record of its files' }),
            ...(wrong.length ? { warning: `${wrong.join('. ')}.`, stale: true } : {}),
            ...(files?.edited.length ? { edited: true } : {}),
            ...(id === active ? { isDefault: true } : {}), ...(follows ? { sends: getProviderDisplayName(follows) } : {}),
        };
    });
}
