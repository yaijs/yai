# YaiOnDemand

`YaiOnDemand` runs application code when a marked content root is explicitly activated by YaiTabs or YaiToggle. It has no observer, polling loop, startup scan, or listener of its own.

## Basic registration

```js
import { YaiOnDemand } from '@yaijs/core/on-demand';

YaiOnDemand.register('media.sources', ({ element }) => {
    for (const image of element.querySelectorAll('img[data-src]')) {
        const url = new URL(image.dataset.src, location.href);
        if (url.origin !== location.origin || !url.pathname.startsWith('/assets/')) continue;
        image.src = url.href;
        image.removeAttribute('data-src');
    }
});
```

```html
<button data-open="gallery" data-url="./gallery.html">Gallery</button>
<section data-tab="gallery" data-yai-on-demand="media.sources"></section>
```

## Declarative manifest registration (`registerManifest`)

Use `YaiOnDemand.registerManifest()` to register multiple modules from a standardized contract instead of writing repetitive `register()` wrappers:

```js
import { YaiOnDemand } from '@yaijs/core/on-demand';

const onDemandSetup = [
    {
        namespace: 'catalogue',
        name: 'colorMatrix',
        exportName: 'mountColorMatrix',
        options: { theme: 'default' },
        loader: () => import('./modules/color-matrix/color-matrix.js'),
    },
];

YaiOnDemand.registerManifest(onDemandSetup, { strictExports: true });
```

### Manifest entry fields

| Field | Type | Description |
| --- | --- | --- |
| `namespace` | `string` (optional) | Prefix combined with `name` as `${namespace}.${name}` |
| `name` | `string` | Callback key (must match `/^[A-Za-z][A-Za-z0-9_.-]*$/`) |
| `exportName` / `export` | `string` (optional) | Named export to invoke on the loaded module (defaults to `default`, falling back to `mount`) |
| `options` | `object` (optional) | Default metadata merged into `context.metadata` (per-call metadata wins) |
| `loader` | `function` (optional) | Module loader `() => import(...)`; alternatively pass `loaders: { [key]: fn }` in the second argument |
| `replace` | `boolean` (optional) | Allow replacing an already registered callback for this key |

`registerManifest(entries, options)` checks `signal.aborted` before and after awaiting `loader()`, and returns the list of registered keys. Set `strictExports: false` to warn instead of throwing when an export is missing or not a function.

### Optional folder convention & CSS loading

Keeping the core library bundler-neutral means `YaiOnDemand` does not hardcode relative `./modules/...` paths. In app code, you can layer a small normalizer on top of `registerManifest()` to enforce a folder-per-module layout (`./modules/<kebab-name>/<kebab-name>.js` with `mount<PascalName>`) and opt-in stylesheet loading via a `styles` property:

```js
const onDemandSetup = [
    {
        namespace: 'catalogue',
        name: 'colorMatrix',
        styles: ['./modules/color-matrix/color-matrix.css'], // (array|string) Optional styles to load first
        options: { theme: 'default' },
    },
];
```

Only inject stylesheets when `styles` is explicitly set, and deduplicate `<link>` tags by `href` so `data-yai-on-demand-mode="always"` never duplicates CSS.

## Execution & lifecycle

For `data-url`, Tabs fetches and injects the response first, restores the active panel, then runs the callback. If the user leaves before it becomes active, the callback does not run.

Callbacks run once per root by default. Use `data-yai-on-demand-mode="always"` for refreshed/append content, or replace the marked root. Markers inside loaded HTML are not scanned; put the marker on the panel root or call `YaiOnDemand.run(root)` explicitly.

Async callbacks receive an `AbortSignal`. Use it with `fetch`, check it directly before DOM writes, and make non-cooperative widget mounting idempotent. Treat all DOM data attributes as untrusted input.

## Static API

* `YaiOnDemand.register(name, callback, options?)`
* `YaiOnDemand.registerManifest(entries, options?)`
* `YaiOnDemand.unregister(name, callback)`
* `YaiOnDemand.has(name)`
* `YaiOnDemand.run(element, context?)`
* `YaiOnDemand.cancel(element)`
* `YaiOnDemand.cancelOwner(owner)`
* `YaiOnDemand.getState(element)` — `'idle' | 'pending' | 'completed' | 'failed' | 'aborted'`
