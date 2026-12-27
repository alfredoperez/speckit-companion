/**
 * The known value a report line states, or nothing. These files are written by people and assistants,
 * so a value may be decorated (`Verified ✅`, `verified (3/3 checks)`) or spelled with a space for a hyphen.
 * A value followed by more words, or by another option (`go/no-go`, `verified | partial`), is not a statement.
 */
export function knownValue<T extends string>(values: readonly T[], raw: string | undefined): T | undefined {
    return statedValue(values, raw)?.value;
}

/** The known value with what the line says after it, out of its brackets: `low (demand is absent)` leaves "demand is absent". */
export function statedValue<T extends string>(values: readonly T[], raw: string | undefined): { value: T; rest: string } | undefined {
    if (typeof raw !== 'string') return undefined;
    const stated = raw.trim().replace(/^\*\*(.*)\*\*$/, '$1').replace(/^[^a-z0-9]+/i, '');
    for (const value of [...values].sort((a, b) => b.length - a.length)) {
        const spelled = value
            .split(/[\s-]+/)
            .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('[\\s_-]+');
        const match = new RegExp(`^${spelled}(?![\\w–-])(?!\\s*[a-z0-9|/])`, 'i').exec(stated);
        if (!match) continue;
        const after = stated.slice(match[0].length).replace(/^[\s*_`.,;:]+/, '').trim();
        const bracketed = /^\(([^()]*)\)$/.exec(after);
        return { value, rest: /[\p{L}\p{N}?]/u.test(after) ? bracketed?.[1] ?? after : '' };
    }
    return undefined;
}

/** The `- **Label**: value` bullets of the block right under the title, keyed by label. */
export function parseReportHeader(markdown: string): { title?: string; fields: Map<string, string> } {
    const fields = new Map<string, string>();
    let title: string | undefined;
    let inBlock = false;
    for (const raw of markdown.split(/\r?\n/)) {
        const line = raw.trim();
        if (!title && /^#\s+/.test(line)) {
            title = line.replace(/^#\s+/, '');
            continue;
        }
        const field = /^[-*]\s+\*\*([^*]+)\*\*\s*:\s*(.*)$/.exec(line);
        if (field) {
            inBlock = true;
            const value = field[2]!.trim();
            if (value) fields.set(field[1]!.trim().toLowerCase(), value);
            continue;
        }
        if (line === '' && !inBlock) continue;
        break;
    }
    return { title, fields };
}
