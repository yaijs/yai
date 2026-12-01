import {dirname, resolve} from 'node:path';
import {readFile, rm, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build, transformWithEsbuild} from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'dist/browser');
const bundles = [
    {entry: 'dist/yai-bundle-core.js', fileName: 'yai-bundle-core.js'},
    {entry: 'dist/yai-bundle.js', fileName: 'yai-bundle.js'},
    {entry: 'dist/yai-bundle-full.js', fileName: 'yai-bundle-full.js'},
];

const buildBundle = ({entry, fileName}) => build({
    configFile: false,
    root,
    build: {
        outDir,
        emptyOutDir: false,
        sourcemap: false,
        minify: false,
        lib: {
            entry: resolve(root, entry),
            formats: ['es'],
            fileName: () => fileName,
        },
        rollupOptions: {
            output: {inlineDynamicImports: true},
        },
    },
});

const minifyBundle = async ({fileName}) => {
    const sourcePath = resolve(outDir, fileName);
    const result = await transformWithEsbuild(
        await readFile(sourcePath, 'utf8'),
        sourcePath,
        {loader: 'js', format: 'esm', target: 'esnext', minify: true, legalComments: 'none'}
    );
    await writeFile(resolve(outDir, fileName.replace('.js', '.min.js')), result.code);
};

const buildStyles = async () => {
    const sourcePath = resolve(root, 'tabs/yai-tabs.css');
    const source = await readFile(sourcePath, 'utf8');
    const result = await transformWithEsbuild(
        source,
        sourcePath,
        {loader: 'css', minify: true, legalComments: 'none'}
    );
    await writeFile(resolve(outDir, 'yai-tabs.css'), source);
    await writeFile(resolve(outDir, 'yai-tabs.min.css'), result.code);
};

await rm(outDir, {recursive: true, force: true});

for (const bundle of bundles) {
    await buildBundle(bundle);
    await minifyBundle(bundle);
}

await buildStyles();
