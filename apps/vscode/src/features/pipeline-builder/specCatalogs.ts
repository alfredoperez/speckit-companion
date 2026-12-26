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

/** The catalogs one `<kind>-catalogs.yml` names, or null when it names none. */
function configured(file: string): SpecCatalog[] | null {
    let rows: unknown;
    try {
        rows = (yaml.load(fs.readFileSync(file, 'utf8')) as { catalogs?: unknown } | null)?.catalogs;
    } catch { return null; }
    if (!Array.isArray(rows)) { return null; }
    const found = rows
        .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object' && Boolean(String((row as Record<string, unknown>).url ?? '').trim()))
        .map((row, index) => ({
            name: String(row.name ?? '').trim() || `catalog-${index + 1}`,
            url: String(row.url).trim(),
            installAllowed: typeof row.install_allowed === 'string'
                ? ['true', 'yes', '1'].includes(row.install_allowed.trim().toLowerCase())
                : Boolean(row.install_allowed),
            priority: Number.isInteger(Number(row.priority)) && row.priority != null ? Number(row.priority) : index + 1,
        }))
        .sort((a, b) => a.priority - b.priority)
        .map(({ name, url, installAllowed }) => ({ name, url, installAllowed }));
    return found.length ? found : null;
}

/** Spec Kit's own order: the environment, the project's file, the user's file, then its two public catalogs. */
export function activeCatalogs(root: string, kind: CatalogKind, home = os.homedir()): SpecCatalog[] {
    const fromEnv = process.env[`SPECKIT_${kind.toUpperCase()}_CATALOG_URL`]?.trim();
    if (fromEnv) { return [{ name: 'custom', url: fromEnv, installAllowed: true }]; }
    const file = path.join('.specify', `${kind}-catalogs.yml`);
    const base = `https://raw.githubusercontent.com/github/spec-kit/main/${kind}s`;
    return configured(path.join(root, file)) ?? configured(path.join(home, file)) ?? [
        { name: 'default', url: `${base}/catalog.json`, installAllowed: true },
        { name: 'community', url: `${base}/catalog.community.json`, installAllowed: false },
    ];
}
