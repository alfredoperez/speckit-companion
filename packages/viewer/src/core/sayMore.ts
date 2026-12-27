/** What a step's command can carry besides the step itself: a line of guidance, and for implement one part of tasks.md. */
import { proseLines, taskCheckboxMarker } from './taskCheckboxes';

export interface TaskPart {
    /** The heading as tasks.md has it, which is how the assistant finds it. */
    heading: string;
    open: number;
}

/** The `##` sections of tasks.md that still have open tasks, in order. */
export function openParts(tasksMd: string): TaskPart[] {
    const parts: TaskPart[] = [];
    let heading = '';
    for (const line of proseLines(tasksMd)) {
        const title = line.match(/^##\s+(.+?)\s*$/)?.[1];
        if (title) heading = title;
        if (taskCheckboxMarker(line) !== ' ') continue;
        const last = parts[parts.length - 1];
        if (last?.heading === heading) last.open++;
        else parts.push({ heading, open: 1 });
    }
    return parts;
}

/** "Phase 3: User Story 1 - Pay by card (Priority: P1) 🎯 MVP" reads as "User Story 1 - Pay by card". */
export function partLabel({ heading, open }: TaskPart): string {
    const name = heading.replace(/\s*\(Priority:.*$/i, '').replace(/^Phase \d+:\s*(?=User Story)/i, '');
    return `${name}, ${open} open`;
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The words that follow the spec folder on the command line, or undefined when the button was only pressed. */
export function wordsFor(guidance?: string, part?: string): string | undefined {
    const said = [
        part && `Build only this part of tasks.md, and leave the other tasks open: ${JSON.stringify(oneLine(part))}.`,
        guidance && oneLine(guidance),
    ].filter(Boolean).join(' ');
    return said ? ` ${said}` : undefined;
}
