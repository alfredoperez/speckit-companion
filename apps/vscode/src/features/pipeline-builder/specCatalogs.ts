// Which catalogs a project reads, and which of them Spec Kit installs from by name.
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { SETUP_ID_PATTERN, SetupCatalog, SetupItem, SetupKind } from '../../protocol/setup';

export interface SpecCatalog {
    name: string;
    url: string;
    installAllowed: boolean;
}

const HTTPS = /^https:\/\/[^\s/]+/i;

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

/** Spec Kit's own order: the environment, the project's file, the user's file, then its two public catalogs. */
export function activeCatalogs(root: string, kind: SetupKind, home = os.homedir()): SpecCatalog[] {
    const fromEnv = process.env[`SPECKIT_${kind.toUpperCase()}_CATALOG_URL`]?.trim();
    if (fromEnv) { return HTTPS.test(fromEnv) ? [{ name: 'custom', url: fromEnv, installAllowed: true }] : []; }
    const file = path.join('.specify', `${kind}-catalogs.yml`);
    const base = `https://raw.githubusercontent.com/github/spec-kit/main/${kind}s`;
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

/** One catalog's entries, from the copy kept outside the project while it is fresh. */
async function entriesOf(url: string, kind: SetupKind, cacheDir: string, again: boolean): Promise<Entries> {
    const file = path.join(cacheDir, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);
    const parse = (body: string): Entries => {
        const listed = (JSON.parse(body) as Record<string, unknown> | null)?.[`${kind}s`];
        if (!listed || typeof listed !== 'object' || Array.isArray(listed)) { throw new Error(`no ${kind}s in the catalog`); }
        return listed as Entries;
    };
    if (!again) {
        try {
            if (Date.now() - fs.statSync(file).mtimeMs < FRESH_MS) { return parse(fs.readFileSync(file, 'utf8')); }
        } catch { /* no copy, or one that can't be read: fetch it */ }
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!response.ok || !HTTPS.test(response.url || url)) { throw new Error(`the catalog answered ${response.status}`); }
    const body = await response.text();
    if (body.length > MAX_BYTES) { throw new Error('the catalog is too large'); }
    const entries = parse(body);
    try {
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(file, body);
    } catch { /* the copy only saves the next fetch */ }
    return entries;
}

const word = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function catalogItem(id: string, entry: Record<string, unknown>): SetupItem {
    const repository = word(entry.repository);
    return {
        id, name: word(entry.name) || id, version: word(entry.version), description: word(entry.description),
        author: word(entry.author), enabled: true, facts: '', details: [],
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
            if (seen.has(id) || !SETUP_ID_PATTERN.test(id) || !entry || typeof entry !== 'object') { continue; }
            seen.add(id);
            (sure ? result.available : result.listed).push(catalogItem(id, entry));
        }
    });
    return result;
}

/** Whether `next` is a later release than `now`. Anything but dotted numbers is not compared. */
export function isNewer(next: string, now: string): boolean {
    const parts = (version: string) => (/^v?\d+(\.\d+)*$/.test(version) ? version.replace(/^v/, '').split('.').map(Number) : null);
    const [a, b] = [parts(next), parts(now)];
    if (!a || !b) { return false; }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const by = (a[i] ?? 0) - (b[i] ?? 0);
        if (by) { return by > 0; }
    }
    return false;
}
