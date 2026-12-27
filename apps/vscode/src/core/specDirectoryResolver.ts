import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { ConfigKeys } from './constants';

export interface SpecDirectoryInfo {
    name: string;
    /** Relative to the project root; starts with `..` for a worktree outside it. */
    path: string;
    /** The worktree tag, for a spec from another checkout of the repository. */
    worktree?: string;
}

/** Each worktree's specs, with paths relative to the project root so every root-join reaches them. */
export async function resolveWorktreeSpecs(
    projectRoot: string,
    worktrees: { path: string; tag: string }[],
): Promise<SpecDirectoryInfo[]> {
    const lists = await Promise.all(worktrees.map(async w =>
        (await resolveSpecDirectories(w.path)).map(spec => ({
            name: spec.name,
            path: path.relative(projectRoot, path.join(w.path, spec.path)).replace(/\\/g, '/'),
            worktree: w.tag,
        })),
    ));
    return lists.flat();
}

/**
 * Check if a pattern contains glob wildcards
 */
function hasGlob(pattern: string): boolean {
    return /[*?{]/.test(pattern);
}

/**
 * Get a forward-slash-normalized relative path from an absolute path and workspace root.
 */
function toRelativePath(absolutePath: string, workspaceRoot: string): string {
    const normalized = absolutePath.replace(/\\/g, '/');
    const normalizedRoot = workspaceRoot.replace(/\\/g, '/');
    if (normalized.startsWith(normalizedRoot)) {
        return normalized.substring(normalizedRoot.length + 1);
    }
    return normalized;
}

/** A folder glob as regex source, read the way VS Code reads one: `**` crosses folders, `{a,b}` is either, `[a-c]` is one letter. */
function globSource(glob: string): string {
    let open = 0;
    const source = glob.replace(/\*\*\/|\*\*|\[[^\]/]+\]|[*?{},.+^$()|[\]\\]/g, token => {
        switch (token) {
            case '**/': return '(?:[^/]+/)*?';
            case '**': return '.+';
            case '*': return '[^/]*';
            case '?': return '[^/]';
            case '{': open++; return '(?:';
            case '}': return open > 0 ? (open--, ')') : '\\}';
            case ',': return open > 0 ? '|' : ',';
        }
        return token.length > 1 ? token.replace(/^\[!/, '[^') : `\\${token}`;
    });
    return source + ')'.repeat(open);
}

/** A pattern with a typo, such as `[z-a]`, matches nothing, as it does in VS Code. */
function matchGlob(source: string, relativePath: string): RegExpExecArray | null {
    try {
        return new RegExp(`^${source}`).exec(relativePath);
    } catch {
        return null;
    }
}

/** The folder at the start of a path that a pattern names, when the path goes on inside it. */
function folderOf(relativePath: string, pattern: string): string | undefined {
    return matchGlob(`${globSource(pattern)}(?=/)`, relativePath)?.[0];
}

/** A pattern ending in `**` names every folder below it, so the spec is the nearest one up that holds a spec. */
function nearestSpec(workspaceRoot: string, folder: string, pattern: string): string {
    for (let at = folder; folderOf(`${at}/`, pattern); at = path.posix.dirname(at)) {
        if (['spec.md', '.spec-context.json'].some(file => fs.existsSync(path.join(workspaceRoot, at, file)))) return at;
    }
    return folder;
}

/**
 * Get configured spec directory patterns from settings
 */
export function getConfiguredPatterns(): string[] {
    const config = vscode.workspace.getConfiguration(ConfigKeys.namespace);
    // Keep this fallback in sync with the package.json `specDirectories` default;
    // it is only reached when the contribution isn't loaded (bare config), and a
    // divergence would silently drop `.specify/specs` and reintroduce #270.
    return config.get<string[]>('specDirectories', ['specs', '.specify/specs']).map(p => p.replace(/\\/g, '/').replace(/\/+$/, '')).filter(Boolean);
}

/** Configured patterns as spec folders: a glob ending in a plain name reads as its children. */
function getSpecFolderPatterns(): string[] {
    return getConfiguredPatterns().map(asSpecFolderPattern);
}

// A glob ending in a plain name, like apps/<glob>/specs, names a folder of specs the way a plain name does.
function asSpecFolderPattern(pattern: string): string {
    const last = pattern.split('/').pop() ?? '';
    return hasGlob(pattern) && !/[*?{[]/.test(last) ? `${pattern}/*` : pattern;
}

/**
 * Reference-doc paths declared by any custom workflow's `steering` array. These
 * are folders a workflow reads (e.g. GSD's `.planning/codebase`) but that are
 * NOT specs, so spec detection must skip them — otherwise a reference folder
 * that happens to sit under a configured spec pattern shows up as an un-created
 * spec with a phantom phase-stepper. Collected across ALL custom workflows so
 * the exclusion holds regardless of which workflow a given spec selected. (#425)
 */
export function getSteeringExclusionPaths(): string[] {
    const config = vscode.workspace.getConfiguration(ConfigKeys.namespace);
    const workflows = config.get<Array<{ steering?: Array<{ path?: string }> }>>('customWorkflows', []) ?? [];
    const paths: string[] = [];
    for (const wf of workflows) {
        for (const source of wf?.steering ?? []) {
            const p = source?.path;
            if (typeof p === 'string' && p.trim()) {
                paths.push(p.replace(/\\/g, '/').replace(/\/+$/, ''));
            }
        }
    }
    return paths;
}

/** True when `relativePath` IS a steering source or lives inside one. */
function isSteeringExcluded(relativePath: string, exclusions: string[]): boolean {
    const p = relativePath.replace(/\\/g, '/').replace(/\/+$/, '');
    return exclusions.some(ex => p === ex || p.startsWith(`${ex}/`));
}

/**
 * Check if a directory contains at least one .md file in its immediate children.
 */
async function directoryHasMarkdown(dirPath: string): Promise<boolean> {
    try {
        const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(dirPath));
        return entries.some(([name, type]) => type === vscode.FileType.File && name.endsWith('.md'));
    } catch {
        return false;
    }
}

/**
 * Check if a directory contains a .spec-context.json file.
 */
async function directoryHasSpecContext(dirPath: string): Promise<boolean> {
    try {
        await vscode.workspace.fs.stat(vscode.Uri.file(path.join(dirPath, '.spec-context.json')));
        return true;
    } catch {
        return false;
    }
}

/**
 * Resolve all configured spec directory patterns into spec folder entries.
 * - Simple names (no globs): list children of that directory, each child is a spec folder
 * - Glob patterns: each match IS a spec folder directly; one ending in a plain name lists its children
 */
export async function resolveSpecDirectories(workspaceRoot: string): Promise<SpecDirectoryInfo[]> {
    const patterns = getSpecFolderPatterns();
    const steeringExclusions = getSteeringExclusionPaths();
    const specs: SpecDirectoryInfo[] = [];
    const seenPaths = new Set<string>();

    for (const pattern of patterns) {
        if (hasGlob(pattern)) {
            // Glob pattern: each match is a spec folder
            const matches = await expandGlobPattern(workspaceRoot, pattern);
            for (const match of matches) {
                if (!seenPaths.has(match.path) && !isSteeringExcluded(match.path, steeringExclusions)) {
                    seenPaths.add(match.path);
                    specs.push(match);
                }
            }
        } else {
            // Simple directory: list children as spec folders
            const dirPath = path.join(workspaceRoot, pattern);
            try {
                const entries = await vscode.workspace.fs.readDirectory(vscode.Uri.file(dirPath));
                for (const [name, type] of entries) {
                    if (type === vscode.FileType.Directory) {
                        const specPath = `${pattern}/${name}`;
                        if (!seenPaths.has(specPath) && !isSteeringExcluded(specPath, steeringExclusions)) {
                            const childPath = path.join(dirPath, name);
                            const hasContent = await directoryHasMarkdown(childPath) || await directoryHasSpecContext(childPath);
                            if (hasContent) {
                                seenPaths.add(specPath);
                                specs.push({ name, path: specPath });
                            }
                        }
                    }
                }
            } catch {
                // Directory doesn't exist, skip
            }
        }
    }

    return specs;
}

/**
 * Expand a glob pattern to find spec directories
 */
async function expandGlobPattern(workspaceRoot: string, pattern: string): Promise<SpecDirectoryInfo[]> {
    const results: SpecDirectoryInfo[] = [];

    // Use a marker file approach: find any .md file inside matching directories
    // Then derive the directory from the match
    const filePattern = new vscode.RelativePattern(workspaceRoot, `${pattern}/*.md`);
    const files = await vscode.workspace.findFiles(filePattern, '**/node_modules/**');

    const seenDirs = new Set<string>();
    for (const file of files) {
        const dir = path.dirname(file.fsPath);
        if (seenDirs.has(dir)) {
            continue;
        }
        seenDirs.add(dir);

        const relativePath = path.relative(workspaceRoot, dir).replace(/\\/g, '/');
        const name = path.basename(dir);
        results.push({ name, path: relativePath });
    }

    // Also check for directories that match the pattern directly (may have no .md files at root)
    // Look for .md files in subdirectories (e.g., openspec/changes/*/specs/*/spec.md)
    const deepFilePattern = new vscode.RelativePattern(workspaceRoot, `${pattern}/**/*.md`);
    const deepFiles = await vscode.workspace.findFiles(deepFilePattern, '**/node_modules/**');
    for (const file of deepFiles) {
        const relativePath = folderOf(path.relative(workspaceRoot, file.fsPath).replace(/\\/g, '/'), pattern);
        if (!relativePath) continue;
        const dirAbsolute = path.join(workspaceRoot, relativePath);
        if (!seenDirs.has(dirAbsolute)) {
            // Only include if the directory itself has .md files or .spec-context.json
            const hasContent = await directoryHasMarkdown(dirAbsolute) || await directoryHasSpecContext(dirAbsolute);
            if (hasContent) {
                seenDirs.add(dirAbsolute);
                results.push({ name: path.basename(dirAbsolute), path: relativePath });
            }
        }
    }

    // Also look for directories with .spec-context.json (in-progress specs)
    const contextFilePattern = new vscode.RelativePattern(workspaceRoot, `${pattern}/.spec-context.json`);
    const contextFiles = await vscode.workspace.findFiles(contextFilePattern, '**/node_modules/**');
    for (const file of contextFiles) {
        const dir = path.dirname(file.fsPath);
        if (seenDirs.has(dir)) {
            continue;
        }
        seenDirs.add(dir);

        const relativePath = path.relative(workspaceRoot, dir).replace(/\\/g, '/');
        const name = path.basename(dir);
        results.push({ name, path: relativePath });
    }

    // Also look for the feature spec directly (`<name>.spec.md`, or the stock `spec.md`)
    const specFilePattern = new vscode.RelativePattern(workspaceRoot, `${pattern}/{spec.md,*.spec.md}`);
    const specFiles = await vscode.workspace.findFiles(specFilePattern, '**/node_modules/**');
    for (const file of specFiles) {
        const dir = path.dirname(file.fsPath);
        if (seenDirs.has(dir)) {
            continue;
        }
        seenDirs.add(dir);

        const relativePath = path.relative(workspaceRoot, dir).replace(/\\/g, '/');
        const name = path.basename(dir);
        results.push({ name, path: relativePath });
    }

    return results;
}

/**
 * Derive the change root from a spec directory path.
 * For a pattern like "openspec/changes/STAR/specs/STAR" and spec dir
 * "openspec/changes/nav-bar/specs/navigation/", the change root is
 * "openspec/changes/nav-bar/" (everything before the "/specs/" boundary).
 *
 * Returns absolute path or null if no change root (traditional flat layout).
 */
export function deriveChangeRoot(specDirAbsolute: string, workspaceRoot: string): string | null {
    const patterns = getConfiguredPatterns();
    const relativePath = toRelativePath(specDirAbsolute, workspaceRoot);

    for (const pattern of patterns) {
        // A folder of specs (apps/<glob>/specs) sits in a project, not a change: no change root.
        if (!hasGlob(pattern) || asSpecFolderPattern(pattern) !== pattern) continue;

        const specsAt = pattern.indexOf('/specs/');
        if (specsAt <= 0) continue;

        const [change, inside] = [pattern.slice(0, specsAt), pattern.slice(specsAt)];
        const matched = matchGlob(`(${globSource(change)})${globSource(inside)}(?:/|$)`, relativePath);
        if (matched) return path.join(workspaceRoot, matched[1]);
    }

    return null;
}

/**
 * Check if a file path is inside any configured spec directory.
 * Returns the spec folder relative path if found, undefined otherwise.
 */
export function isInsideSpecDirectory(filePath: string, workspaceRoot: string): string | undefined {
    const patterns = getSpecFolderPatterns();
    const relativePath = toRelativePath(filePath, workspaceRoot);

    // A file inside a workflow's steering (reference-doc) source is never a spec file.
    if (isSteeringExcluded(relativePath, getSteeringExclusionPaths())) {
        return undefined;
    }

    for (const pattern of patterns) {
        if (hasGlob(pattern)) {
            // For glob patterns, try to match the directory structure
            const result = folderOf(relativePath, pattern);
            if (result) {
                return pattern.endsWith('**') ? nearestSpec(workspaceRoot, result, pattern) : result;
            }
        } else {
            // Simple pattern: check if file is under pattern/specName/
            const prefix = pattern + '/';
            if (relativePath.startsWith(prefix)) {
                const rest = relativePath.substring(prefix.length);
                const specName = rest.split('/')[0];
                if (specName) {
                    return `${pattern}/${specName}`;
                }
            }
        }
    }

    return undefined;
}

/**
 * Get file watcher glob patterns for all configured spec directories.
 * Returns patterns suitable for vscode.workspace.createFileSystemWatcher
 */
export function getFileWatcherPatterns(): { specs: string[]; tasks: string[]; markdown: string[]; specContext: string[] } {
    const patterns = getConfiguredPatterns();
    const specs: string[] = [];
    const tasks: string[] = [];
    const markdown: string[] = [];
    // `.spec-context.json` lives directly in each spec dir. A dedicated glob lets
    // the viewer-refresh watcher target the context file under every configured
    // spec directory (specs default `specDirectories`), not only `.claude/`. VS
    // Code `**` globs match dotfiles, so the leading `.` is fine.
    const specContext: string[] = [];

    for (const pattern of patterns) {
        specs.push(`**/${pattern}/**/*`);
        tasks.push(`**/${pattern}/**/tasks.md`);
        markdown.push(`**/${pattern}/**/*.md`);
        specContext.push(`**/${pattern}/**/.spec-context.json`);
    }

    return { specs, tasks, markdown, specContext };
}

/**
 * Check if a set of specs has duplicate names (for disambiguation in tree view)
 */
export function hasDuplicateNames(specs: SpecDirectoryInfo[]): Set<string> {
    const nameCounts = new Map<string, number>();
    for (const spec of specs) {
        nameCounts.set(spec.name, (nameCounts.get(spec.name) || 0) + 1);
    }
    const duplicates = new Set<string>();
    for (const [name, count] of nameCounts) {
        if (count > 1) {
            duplicates.add(name);
        }
    }
    return duplicates;
}
