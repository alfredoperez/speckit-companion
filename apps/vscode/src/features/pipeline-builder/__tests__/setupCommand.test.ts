import { cleanUrl, setupCommand } from '../../../protocol/setup';

describe('what reaches the terminal', () => {
    it.each([
        'http://a.test/x.zip', 'https://user:key@a.test/x.zip', 'https://a.test/$(id).zip', 'https://a.test/`id`',
        'https://a.test/x" ; rm', "https://a.test/x'", 'https://a.test/%PATH%', 'https://a.test/%DB_PASSWORD%20.zip', 'file:///etc/passwd', 'https://', 7,
    ])('refuses the address %s', url => { expect(cleanUrl(url)).toBeNull(); });

    it('takes an archive link, quoted', () => {
        expect(setupCommand({ kind: 'extension', id: 'ado', verb: 'add', url: 'https://a.test/v1.zip?x=1&y=2' }))
            .toBe('specify extension add ado --from "https://a.test/v1.zip?x=1&y=2"');
    });

    it('refuses an id with anything but lowercase, digits and dashes', () => {
        expect(setupCommand({ kind: 'preset', id: 'x; id', verb: 'add' })).toBeNull();
        expect(setupCommand({ kind: 'extension', id: '--force', verb: 'remove' })).toBeNull();
    });

    it('keeps the settings when asked', () => {
        expect(setupCommand({ kind: 'extension', id: 'git', verb: 'remove', keep: true }))
            .toBe('specify extension remove git --keep-config --force');
    });
});
