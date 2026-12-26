// Bundles `<speckit-viewer>` as one ES module, Preact and highlight.js inside, so a host needs no CDN.
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');

/** VS Code's icon font with its classes, as one stylesheet with the font inside. */
async function iconCss() {
    const { outputFiles } = await build({
        stdin: { contents: "@import '@vscode/codicons/dist/codicon.css';", resolveDir: pkg, loader: 'css' },
        bundle: true,
        write: false,
        minify: true,
        loader: { '.ttf': 'dataurl' },
        logLevel: 'warning',
    });
    return outputFiles[0].text;
}

export async function buildElement() {
    await build({
        define: { __CODICON_CSS__: JSON.stringify(await iconCss()) },
        banner: { js: '/* Icons: Codicons, (c) Microsoft, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/; codicon.css is MIT, https://github.com/microsoft/vscode-codicons */' },
        absWorkingDir: pkg,
        entryPoints: ['src/element/index.ts'],
        outfile: 'dist/element/index.js',
        bundle: true,
        format: 'esm',
        platform: 'browser',
        target: 'es2020',
        jsx: 'automatic',
        jsxImportSource: 'preact',
        minify: true,
        sourcemap: true,
        legalComments: 'linked',
        logLevel: 'warning',
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildElement();
