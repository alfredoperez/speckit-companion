// Which catalogs a project reads, and which of them Spec Kit installs from by name.
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as yaml from 'js-yaml';

export type CatalogKind = 'preset';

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
export function activeCatalogs(root: string, kind: CatalogKind, home = os.homedir()): SpecCatalog[] {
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
export function installableCatalogs(root: string, kind: CatalogKind): SpecCatalog[] {
    const all = activeCatalogs(root, kind);
    const stop = all.findIndex(catalog => !catalog.installAllowed);
    return stop < 0 ? all : all.slice(0, stop);
}
