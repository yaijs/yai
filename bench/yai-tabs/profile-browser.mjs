/**
 * Real-Chromium counterpart to profile.mjs.
 *
 * It serves the repository locally, removes intentional fixture delays, grows
 * the recursive fixture, and measures one deep switch in Chromium. It does not
 * monkey-patch the DOM: use profile.mjs for operation attribution.
 *
 * Run: npm run profile:browser -- 25 --no-accessibility
 */
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {extname, normalize, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer';

const argumentsList = process.argv.slice(2);
const injections = Number(argumentsList.find(argument => /^\d+$/.test(argument)) || 25);
const noAccessibility = argumentsList.includes('--no-accessibility');
const timeoutArgument = argumentsList.find(argument => argument.startsWith('--timeout='));
const sixHours = 6 * 60 * 60 * 1000;
const waitTimeout = timeoutArgument ? Number(timeoutArgument.slice('--timeout='.length)) : sixHours;
if (!Number.isFinite(injections) || injections < 1) throw new Error('Provide a positive number of injections.');
if (!Number.isFinite(waitTimeout) || waitTimeout < 0) throw new Error('--timeout must be a non-negative number of milliseconds.');
const repositoryRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const fixturePath = '/docs/examples/yai-tabs/fixtures/mega-tree-full.html';
const profilePath = '/docs/examples/yai-tabs/fixtures/__yai-browser-profile__.html';
const mimeTypes = {
    '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
};

const removeFixtureDelays = source => source.replace(/\sdata-(delay|post-delay)="[^"]*"/g, '');
const profileDocument = () => `<!doctype html>
<html><head><meta charset="utf-8"><link rel="stylesheet" href="/tabs/yai-tabs.css"></head>
<body><main id="app"></main><script type="module">
import {YaiTabs} from '/tabs/yai-tabs.js';
const fixture = await fetch('${fixturePath}').then(response => response.text());
document.querySelector('#app').innerHTML = fixture;
if (${noAccessibility}) document.querySelector('#app [data-yai-tabs]')?.setAttribute('data-accessibility', 'false');
window.__yaiProfileTabs = new YaiTabs({autoAccessibility: ${!noAccessibility}});
window.__yaiProfileReady = true;
</script></body></html>`;

const server = createServer(async (request, response) => {
    try {
        const requestUrl = new URL(request.url, 'http://127.0.0.1');
        if (requestUrl.pathname === profilePath) {
            response.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'});
            response.end(profileDocument());
            return;
        }

        const relativePath = normalize(requestUrl.pathname).replace(/^[/\\]+/, '');
        const absolutePath = resolve(repositoryRoot, relativePath);
        if (!absolutePath.startsWith(`${repositoryRoot}${sep}`) || !(await stat(absolutePath)).isFile()) {
            response.writeHead(404).end('Not found');
            return;
        }

        let body = await readFile(absolutePath);
        if (requestUrl.pathname === fixturePath) body = Buffer.from(removeFixtureDelays(body.toString()));
        response.writeHead(200, {
            'content-type': mimeTypes[extname(absolutePath)] || 'application/octet-stream',
            'cache-control': 'no-store',
        });
        response.end(body);
    } catch {
        response.writeHead(404).end('Not found');
    }
});

const listen = () => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const close = () => new Promise(resolve => server.close(resolve));
const metricsDifference = (before, after) => Object.fromEntries(
    Object.keys(after).filter(key => typeof after[key] === 'number')
        .map(key => [key, after[key] - (before[key] || 0)]),
);

await listen();
const {port} = server.address();
const origin = `http://127.0.0.1:${port}`;
let browser;

try {
    // Ubuntu systems with AppArmor user-namespace restrictions cannot launch
    // Chromium's sandbox from this local developer script. The server binds to
    // loopback and serves only repository files.
    browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox'],
        // A very deep tree can keep a single evaluate()/waitForFunction() call
        // busy for minutes. Match the explicit benchmark wait budget instead
        // of Puppeteer's default protocol timeout.
        protocolTimeout: waitTimeout,
    });
    const page = await browser.newPage();
    await page.setViewport({width: 1440, height: 900, deviceScaleFactor: 1});
    await page.goto(`${origin}${profilePath}`, {waitUntil: 'networkidle0'});
    await page.waitForFunction(() => window.__yaiProfileReady === true);

    for (let index = 0; index < injections; index++) {
        const componentsBefore = await page.evaluate(() => document.querySelectorAll('[data-yai-tabs]').length);
        await page.evaluate(() => {
            const candidates = [...document.querySelectorAll('[data-url]')];
            const deepest = candidates.reduce((selected, element) => {
                let depth = 0;
                for (let parent = element.parentElement; parent; parent = parent.parentElement) depth++;
                return !selected || depth > selected.depth ? {element, depth} : selected;
            }, null)?.element;
            if (!deepest) throw new Error('Profiler target not found: [data-url]');
            deepest.click();
        });
        // A deep branch can take minutes to parse and initialise. The default
        // six-hour budget supports an exploratory long run; --timeout=0
        // deliberately disables both guards.
        await page.waitForFunction(
            previous => document.querySelectorAll('[data-yai-tabs]').length > previous,
            {timeout: waitTimeout},
            componentsBefore,
        );
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), {timeout: waitTimeout});
        if ((index + 1) % 25 === 0 || index + 1 === injections) {
            console.log(`injected ${index + 1}/${injections}`);
        }
    }

    const client = await page.createCDPSession();
    await client.send('Performance.enable');
    const before = await client.send('Performance.getMetrics');
    const beforeMetrics = Object.fromEntries(before.metrics.map(({name, value}) => [name, value]));
    const result = await page.evaluate(async () => {
        const candidates = [...document.querySelectorAll('[data-open]:not([data-url])')];
        const deepest = candidates.reduce((selected, element) => {
            let depth = 0;
            for (let parent = element.parentElement; parent; parent = parent.parentElement) depth++;
            return !selected || depth > selected.depth ? {element, depth} : selected;
        }, null)?.element;
        if (!deepest) throw new Error('Profiler target not found: [data-open]:not([data-url])');

        const started = performance.now();
        deepest.click();
        const handlerMs = performance.now() - started;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const containers = [...document.querySelectorAll('[data-yai-tabs]')];
        const maxNesting = Math.max(...containers.map(container => Number(container.dataset.nesting || 0)));
        return {
            handlerMs,
            frameMs: performance.now() - started,
            elements: document.querySelectorAll('*').length,
            containers: containers.length,
            maxNesting,
            listeners: window.__yaiProfileTabs.events.eventListeners.size,
        };
    });
    // CDP's cumulative renderer counters can arrive just after the frame. Give
    // Chromium one brief turn to publish the completed-frame measurements.
    await new Promise(resolve => setTimeout(resolve, 50));
    const after = await client.send('Performance.getMetrics');
    const metricDelta = metricsDifference(beforeMetrics, Object.fromEntries(after.metrics.map(({name, value}) => [name, value])));

    console.log(`\nChromium deep switch after ${injections} injections: ${result.handlerMs.toFixed(2)}ms handler, ${result.frameMs.toFixed(2)}ms click-to-frame`);
    console.log(`tree: ${result.elements} elements, ${result.containers} containers, max nesting ${result.maxNesting} (level ${result.maxNesting + 1}), ${result.listeners} native listeners (${noAccessibility ? 'accessibility disabled' : 'accessibility enabled'})`);
    console.log(`browser metrics: layout +${metricDelta.LayoutCount || 0}, style recalc +${metricDelta.RecalcStyleCount || 0}, script +${((metricDelta.ScriptDuration || 0) * 1000).toFixed(2)}ms, layout +${((metricDelta.LayoutDuration || 0) * 1000).toFixed(2)}ms`);
} finally {
    await browser?.close();
    await close();
}
