import * as fs from 'fs';
import * as path from 'path';

const MAX_BYTES = 256 * 1024;

/** What spec-kit's registry says about one installed extension, or undefined when it lists none or cannot be read. */
export function registryEntry(root: string, id: string): Record<string, unknown> | undefined {
    try {
        const file = path.join(root, '.specify', 'extensions', '.registry');
        const stat = fs.statSync(file);
        if (!stat.isFile() || stat.size > MAX_BYTES) return undefined;
        const listed = JSON.parse(fs.readFileSync(file, 'utf-8'))?.extensions;
        const entry = listed && Object.prototype.hasOwnProperty.call(listed, id) ? listed[id] : undefined;
        return entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : undefined;
    } catch {
        return undefined;
    }
}
