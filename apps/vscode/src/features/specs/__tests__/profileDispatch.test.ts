import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { resolveDispatchForRoot } from '../profileDispatch';

const installExtension = (wsRoot: string): void => {
    fs.mkdirSync(path.join(wsRoot, '.specify', 'extensions', 'companion'), { recursive: true });
};

describe('resolveDispatchForRoot — missing-extension safety', () => {
    let wsRoot: string;

    beforeEach(() => {
        wsRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dispatch-root-'));
        fs.mkdirSync(path.join(wsRoot, '.specify'), { recursive: true });
    });
    afterEach(() => {
        fs.rmSync(wsRoot, { recursive: true, force: true });
    });

    it('downgrades a companion specify to stock + fellBack when the extension is missing', () => {
        const r = resolveDispatchForRoot('speckit.companion.specify', wsRoot);
        expect(r.command).toBe('speckit.specify');
        expect(r.fellBack).toBe(true);
    });

    it.each(['specify', 'plan', 'tasks', 'implement'])('downgrades %s to its own stock twin', step => {
        expect(resolveDispatchForRoot(`speckit.companion.${step}`, wsRoot).command).toBe(`speckit.${step}`);
    });

    it('keeps the companion specify when the extension is installed', () => {
        installExtension(wsRoot);
        const r = resolveDispatchForRoot('speckit.companion.specify', wsRoot);
        expect(r.command).toBe('speckit.companion.specify');
        expect(r.fellBack).toBe(false);
    });

    it('no fallback for a stock command (no companion command in play)', () => {
        const r = resolveDispatchForRoot('speckit.specify', wsRoot);
        expect(r.command).toBe('speckit.specify');
        expect(r.fellBack).toBe(false);
    });

    it('downgrades when no workspace root is known', () => {
        const r = resolveDispatchForRoot('speckit.companion.specify', undefined);
        expect(r.command).toBe('speckit.specify');
        expect(r.fellBack).toBe(true);
    });

    it('suppresses resume (no stock twin) when the extension is missing — the sidebar Resume guard', () => {
        const r = resolveDispatchForRoot('speckit.companion.resume', wsRoot);
        expect(r.command).toBeNull();
        expect(r.fellBack).toBe(true);
    });

    it('keeps resume when the extension is installed', () => {
        installExtension(wsRoot);
        const r = resolveDispatchForRoot('speckit.companion.resume', wsRoot);
        expect(r.command).toBe('speckit.companion.resume');
        expect(r.fellBack).toBe(false);
    });
});
