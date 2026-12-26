// What Project setup lists and what it can ask for. The host and the window both read this.
export const SETUP_KINDS = ['extension', 'bundle', 'workflow', 'preset'] as const;
export type SetupKind = typeof SETUP_KINDS[number];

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
    /** Why it can't be read. */
    problem?: string;
}

export interface ProjectSetup {
    /** Whether the `specify` command is on this machine. */
    cli: boolean;
    installed: Record<SetupKind, SetupItem[]>;
    /** Whether the project has a `.specify/extensions.yml` to open. */
    registry: boolean;
}
