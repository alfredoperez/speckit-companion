/** For a test built on made-up Unix paths or a Unix shell: it says nothing about Windows, so it is skipped there. */
export const itPosix = process.platform === 'win32' ? it.skip : it;
