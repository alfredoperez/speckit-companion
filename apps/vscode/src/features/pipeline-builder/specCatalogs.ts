// Which catalogs a project reads, and which of them Spec Kit installs from by name.
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';
import { getProviderDisplayName } from '../../ai-providers/aiProvider';
import { providerForAgent } from '../../speckit/specKitAgent';
import { RELEASE_URL } from '../../speckit/specKitExtensionInstall';
import { CLI_WORD, SETUP_ID_PATTERN, SetupCatalog, SetupItem, SetupKind, cleanUrl } from '../../protocol/setup';

export interface SpecCatalog {
    name: string;
    url: string;
    installAllowed: boolean;
}

const HTTPS = /^https:\/\/[^\s/]+/i;

/** The path of a catalog kept in a file, as `file://…` or as a plain path, which Spec Kit takes for bundles only. */
function localFile(url: string): string | undefined {
    if (/^file:/i.test(url)) { return fileURLToPath(url); }
    return path.isAbsolute(url) ? url : undefined;
}

/** The catalogs one `<kind>-catalogs.yml` names; null when it names none, empty when Spec Kit would refuse the file. */
function configured(file: string): SpecCatalog[] | null {
    let text: string;
    try { text = fs.readFileSync(file, 'utf8'); } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : [];
    }
    let doc: unknown;
    try { doc = yaml.load(text); } catch { return []; }
    if (doc === undefined || doc === null) { return null; }
    if (typeof doc !== 'object' || Array.isArray(doc)) { return []; }
    const rows = (doc as { catalogs?: unknown }).catalogs;
    if (rows === undefined || rows === null) { return null; }
    if (!Array.isArray(rows)) { return []; }
    const found: Array<SpecCatalog & { priority: number }> = [];
    for (const [index, row] of rows.entries()) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) { return []; }
        const url = String(row.url ?? '').trim();
        if (!url) { continue; }
        const priority = row.priority === undefined ? index + 1 : Number(row.priority);
        if (!HTTPS.test(url) || typeof row.priority === 'boolean' || row.priority === null || !Number.isFinite(priority)) { return []; }
        found.push({
            url, priority: Math.trunc(priority),
            name: String(row.name ?? '').trim() || `catalog-${found.length + 1}`,
            installAllowed: typeof row.install_allowed === 'string'
                ? ['true', 'yes', '1'].includes(row.install_allowed.trim().toLowerCase())
                : Boolean(row.install_allowed),
        });
    }
    if (!found.length) { return null; }
    return found.sort((one, two) => one.priority - two.priority)
        .map(({ name, url, installAllowed }) => ({ name, url, installAllowed }));
}

const BUILTIN: Record<string, string> = { 'builtin://default': 'catalog.json', 'builtin://community': 'catalog.community.json' };

/** Bundles stack their catalogs: a project's or a person's file adds to the two built in, or replaces one by its id. */
function bundleCatalogs(root: string, home: string): SpecCatalog[] {
    const base = 'https://raw.githubusercontent.com/github/spec-kit/main/bundles';
    const stack = new Map([
        ['default', { url: 'builtin://default', priority: 1, installAllowed: true }],
        ['community', { url: 'builtin://community', priority: 20, installAllowed: false }],
    ]);
    for (const folder of [home, root]) {
        let text: string;
        try { text = fs.readFileSync(path.join(folder, '.specify', 'bundle-catalogs.yml'), 'utf8'); } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') { continue; }
            return [];
        }
        try {
            const doc = (yaml.load(text) ?? {}) as { schema_version?: unknown; catalogs?: Array<Record<string, unknown>> | null };
            if (String(doc.schema_version ?? '1').split('.')[0] !== '1') { return []; }
            for (const row of doc.catalogs ?? []) {
                const [id, url, priority] = [String(row.id ?? '').trim(), String(row.url ?? '').trim(), Number(row.priority ?? NaN)];
                if (!id || !url || !Number.isInteger(priority)) { return []; }
                stack.set(id, { url, priority, installAllowed: row.install_policy === 'install-allowed' });
            }
        } catch { return []; }
    }
    return [...stack].sort(([a, one], [b, two]) => one.priority - two.priority || (a < b ? -1 : 1))
        .map(([name, { url, installAllowed }]) => ({
            name, installAllowed, url: Object.hasOwn(BUILTIN, url) ? `${base}/${BUILTIN[url]}`
                // A path is read from the project, where Spec Kit runs; an address keeps its scheme.
                : /^[a-z][a-z\d+.-]+:/i.test(url) ? url : path.resolve(root, url),
        }));
}

/** Spec Kit's own order: the environment, the project's file, the user's file, then its two public catalogs. */
export function activeCatalogs(root: string, kind: SetupKind, home = os.homedir()): SpecCatalog[] {
    if (kind === 'bundle') { return bundleCatalogs(root, home); }
    const fromEnv = process.env[`SPECKIT_${CLI_WORD[kind].toUpperCase()}_CATALOG_URL`]?.trim();
    if (fromEnv) { return HTTPS.test(fromEnv) ? [{ name: 'custom', url: fromEnv, installAllowed: true }] : []; }
    const file = path.join('.specify', `${CLI_WORD[kind]}-catalogs.yml`);
    const base = `https://raw.githubusercontent.com/github/spec-kit/main/${CLI_WORD[kind]}s`;
    return configured(path.join(root, file)) ?? configured(path.join(home, file)) ?? [
        { name: 'default', url: `${base}/catalog.json`, installAllowed: true },
        { name: 'community', url: `${base}/catalog.community.json`, installAllowed: false },
    ];
}

/** The catalogs an add by name is sure to work from: Spec Kit takes the first catalog that lists an id, so one it only lists hides those after it. */
export function installableCatalogs(root: string, kind: SetupKind): SpecCatalog[] {
    const all = activeCatalogs(root, kind);
    const stop = all.findIndex(catalog => !catalog.installAllowed);
    return stop < 0 ? all : all.slice(0, stop);
}

const FRESH_MS = 60 * 60 * 1000;
const FETCH_MS = 10_000;
const MAX_BYTES = 8 * 1024 * 1024;

type Entries = Record<string, Record<string, unknown>>;

/** Fetches and parses one file, or takes the copy kept outside the project while it is fresh. */
async function fetchKept<T>(url: string, cacheDir: string, again: boolean, parse: (body: string) => T): Promise<T> {
    const local = localFile(url);
    if (local) { return parse(await fs.promises.readFile(local, 'utf8')); }
    if (!HTTPS.test(url)) { throw new Error('only https addresses are read'); }
    const file = path.join(cacheDir, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);
    if (!again) {
        try {
            if (Date.now() - fs.statSync(file).mtimeMs < FRESH_MS) { return parse(fs.readFileSync(file, 'utf8')); }
        } catch { /* no copy, or one that can't be read: fetch it */ }
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!response.ok || !HTTPS.test(response.url || url)) { throw new Error(`the catalog answered ${response.status}`); }
    const body = await response.text();
    if (body.length > MAX_BYTES) { throw new Error('the catalog is too large'); }
    const read = parse(body);
    try {
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(file, body);
    } catch { /* the copy only saves the next fetch */ }
    return read;
}

function entriesOf(url: string, kind: SetupKind, cacheDir: string, again: boolean): Promise<Entries> {
    return fetchKept(url, cacheDir, again, body => {
        const listed = (JSON.parse(body) as Record<string, unknown> | null)?.[`${CLI_WORD[kind]}s`];
        if (!listed || typeof listed !== 'object' || Array.isArray(listed)) { throw new Error(`no ${CLI_WORD[kind]}s in the catalog`); }
        return listed as Entries;
    });
}

/** What a bundle adds, from its own manifest: `extension bug 1.0.2, workflow bugfix 1.0.1`. */
async function bundleParts(url: string, cacheDir: string, again: boolean): Promise<string> {
    return fetchKept(url, cacheDir, again, body => {
        const provides = (yaml.load(body) as { provides?: Record<string, unknown> } | null)?.provides;
        if (!provides) { throw new Error('no parts in the bundle'); }
        return Object.entries(provides).flatMap(([kind, rows]) => (Array.isArray(rows) ? rows : [])
            .map((row: Record<string, unknown>) => `${kind.replace(/s$/, '')} ${word(row.id)} ${word(row.version)}`.trim())).join(', ');
    });
}

const word = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Spec Kit's own stand-ins: files for no assistant, and one that only works with a folder typed by hand. */
const NO_ASSISTANT = new Set(['none', 'generic']);

/** What Companion calls the assistant it can send to; undefined for one it can't. */
export function sendsTo(id: string): string | undefined {
    const provider = providerForAgent(id);
    return provider && getProviderDisplayName(provider);
}

function catalogItem(kind: SetupKind, id: string, entry: Record<string, unknown>): SetupItem {
    const repository = word(entry.repository);
    const requires = word((entry.requires as Record<string, unknown> | undefined)?.speckit_version);
    // Companion publishes its newest build at one address; the catalog can be releases behind.
    const archive = kind === 'extension' && id === 'companion' ? RELEASE_URL : cleanUrl(entry.download_url);
    const brings = (entry.provides ?? {}) as Record<string, unknown>;
    const counts = ['extension', 'workflow', 'preset', 'step', 'bundle', 'command', 'hook'].flatMap(noun => {
        const count = Number(brings[`${noun}s`]);
        return Number.isInteger(count) && count > 0 ? [`${count} ${noun}${count === 1 ? '' : 's'}`] : [];
    });
    if (kind === 'assistant') {
        const sends = sendsTo(id) ? 'Companion can send to it' : "Companion can't send to it";
        const description = word(entry.description);
        return {
            id, name: word(entry.name) || id, version: '', description, author: '', enabled: true,
            facts: sends, details: description ? [{ label: 'Prompts', value: sends }] : [],
            ...(entry.download_url ? { external: true } : {}),
            ...(/^https:\/\/\S+$/i.test(repository) ? { repository } : {}),
        };
    }
    const [description, facts] = [word(entry.description), counts.join(' · ')];
    return {
        id, name: word(entry.name) || id, version: word(entry.version), description, author: word(entry.author), enabled: true, facts,
        // A bundle's own list of parts, read later, takes the place of the count.
        details: description && facts && kind !== 'bundle' ? [{ label: 'Brings', value: facts }] : [],
        ...(archive ? { archive } : {}),
        ...(requires ? { requires } : {}), ...(entry.bundled ? { bundled: true } : {}),
        ...(/^https:\/\/\S+$/i.test(repository) ? { repository } : {}),
    };
}

/** Everything the project's catalogs list for one kind, each entry taken from the first catalog that has it, as Spec Kit does. */
export async function readCatalog(root: string, kind: SetupKind, cacheDir: string, again = false): Promise<SetupCatalog> {
    const catalogs = activeCatalogs(root, kind);
    const read = await Promise.allSettled(catalogs.map(catalog => entriesOf(catalog.url, kind, cacheDir, again)));
    const result: SetupCatalog = {
        state: 'ready', failed: !catalogs.length || read.some(answer => answer.status === 'rejected'), available: [], listed: [],
    };
    const seen = new Set<string>();
    read.forEach((answer, index) => {
        // An unread catalog may list an id first, so nothing after it is sure to be addable.
        const sure = catalogs[index].installAllowed && read.slice(0, index).every(earlier => earlier.status === 'fulfilled');
        for (const [id, entry] of answer.status === 'fulfilled' ? Object.entries(answer.value) : []) {
            if (seen.has(id) || !SETUP_ID_PATTERN.test(id) || (kind === 'assistant' && NO_ASSISTANT.has(id))) { continue; }
            seen.add(id);
            if (!entry || typeof entry !== 'object') { continue; }
            (sure ? result.available : result.listed).push(catalogItem(kind, id, entry));
        }
    });
    if (kind === 'bundle') {
        await Promise.all(result.available.map(async item => {
            const parts = await bundleParts(item.archive ?? '', cacheDir, again).catch(() => '');
            if (parts) { item.details = [{ label: 'Brings', value: parts }]; }
        }));
    }
    return result;
}

const RELEASE = /^v?(\d+(?:\.\d+)*)(.*)$/;

/** Orders two versions by their numbers; a dev or pre-release comes before its release. Null when either is no version. */
function order(one: string, two: string): number | null {
    const [a, b] = [RELEASE.exec(one.trim()), RELEASE.exec(two.trim())];
    if (!a || !b) { return null; }
    const [x, y] = [a[1].split('.').map(Number), b[1].split('.').map(Number)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const by = (x[i] ?? 0) - (y[i] ?? 0);
        if (by) { return by; }
    }
    return Number(Boolean(b[2])) - Number(Boolean(a[2]));
}

/** Whether `next` is a later release than `now`. */
export function isNewer(next: string, now: string): boolean {
    return (order(next, now) ?? 0) > 0;
}

/** Whether this Spec Kit is one the entry works with. Unsure is no: an update removes the old copy before it finds out. */
export function worksWith(requires: string | undefined, cli: string): boolean {
    return !requires || requires.split(',').every(part => {
        const [, sign, version] = /^\s*(>=|<=|==|!=|>|<)\s*(\S+)\s*$/.exec(part) ?? [];
        const by = version ? order(cli, version) : null;
        if (by === null) { return false; }
        switch (sign) {
            case '>=': return by >= 0;
            case '<=': return by <= 0;
            case '==': return by === 0;
            case '!=': return by !== 0;
            case '>': return by > 0;
            default: return by < 0;
        }
    });
}
