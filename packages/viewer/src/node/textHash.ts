import { createHash } from 'crypto';

/** SHA-256 of a document with line endings and outer blank space normalised, so a fresh clone hashes the same. */
export function textHash(text: string): string {
    return createHash('sha256').update(text.replace(/\r\n/g, '\n').trim()).digest('hex');
}
