# AGENTS.md — YaiJS

YaiJS is a lightweight, delegation-first Vanilla JS UI library (~30 KB JS + ~6 KB CSS gzipped). Prefer declarative HTML attributes and centralized event delegation over per-element listeners or manual component lifecycles.

For deep hook maps, dynamic event handler generation, CSS utility classes, and advanced patterns, see `docs/yaijs-reference.md` (or ask the user to attach it if repo/remote access is unavailable).

## Exports & Assets
- **CDN base:** `https://cdn.jsdelivr.net/npm/@yaijs/core@latest`
- **JS exports:** `YaiCore`, `YaiOnDemand`, `YaiTabs`, `YaiTabsSwipe`, `YaiToggle`, `YaiUtil`, `YaiViewport`, `YEH`
- **Local dev bundle:** `./dist/yai-bundle.js`
- **Minified browser bundle:** `./dist/browser/yai-bundle.min.js`
- **Stylesheet:** `./dist/browser/yai-tabs.css` (includes theme/accent tokens and `.yai-btn-{accent}` helpers)

## Core Rules (Do / Don't)
- **DO** wire interactions via `YEH` / `YaiTabs` hooks (`eventClick`, `eventInput`, `eventChange`, `eventSubmit`, `eventKeydown`) and `data-*` attributes.
- **DO** share the Tabs event hub when using `YaiToggle` inside `[data-yai-tabs]`:
  `new YaiToggle({ listen: false }).setInstance(tabs).watchHooks();`
- **DO** treat fetched HTML fragments as markup only; register lazy JS mounts with `YaiOnDemand.register(key, callback)` and pass `AbortSignal` to `fetch` when async.
- **DO** call `component.initializeAllContainers(host)` only when injected markup contains `[data-yai-tabs]` that need initial ARIA / default-tab state.
- **DO** add `data-swipe-ignore` on interactive playgrounds or dense controls where swipe gestures would interfere.
- **DON'T** attach per-element `addEventListener` calls next to `YaiTabs`, `YaiToggle`, or `YEH` instances.
- **DON'T** write manual listener teardown/cleanup routines before `.remove()` for delegated controls.
- **DON'T** re-initialize the whole page after `innerHTML` injection.
- **DON'T** rely on `<script>` tags inside AJAX-loaded HTML fragments to execute.
- **DON'T** pass untrusted strings into `createElement()` or treat `data-*` attributes as trusted HTML.

## Markup & Attribute Contracts
- **Tabs container:** `[data-yai-tabs]` > optional `[data-tabs-header]` + `nav[data-controller]` (`[data-open]`, `data-default`) + `[data-content]` (`[data-tab]`) + optional `[data-tabs-footer]`.
- **Theming & chrome (container):**
  - `data-theme`: `default` | `minimal`
  - `data-color-scheme`: `light` | `dark`
  - `data-color-accent`: `primary` | `secondary` | `success` | `warning` | `danger` | `dark` | `light` | `funky`
  - `data-border-style`: `subtle` (switches chrome dividers to neutral scheme hairlines)
  - `data-nav`: `top` | `right` | `bottom` | `left`
  - `data-behavior`: `fade` | `slide-up` | `slide-down` | `slide-left` | `slide-right` | `blur` | `zoom` | `flip` | `instant`
  - `data-ref-path`: hash routing key (e.g. `data-ref-path="page"` → `#page=2`)
  - `data-swipe`: per-component flag (not inherited)
- **Controller (`nav[data-controller]`):**
  - `data-variant`: `primary` | `secondary` | `success` | `warning` | `danger` | `dark` | `light` | `funky` (set on `nav[data-controller]`, **not** inherited from parent tabs)
  - `data-align`: `start` | `center` | `end`
  - `data-grow`: distributes button width via flex-grow
- **Tab triggers & panels:**
  - Trigger: `data-open="<id>"`, `data-default`, `data-url="<url>"`, `data-url-refresh`, `data-delay="<ms>"`, `data-min-loading="<ms>"`
  - Panel: `data-tab="<id>"`, `data-spaceless`, `data-yai-on-demand="<key>"`, `data-yai-on-demand-mode="always"` (optional; default runs once per root)
- **Toggles (`YaiToggle`):**
  - `data-click="toggleTarget"`, `data-toggle-target`, `data-toggle-target-attr` (e.g. `!hidden`), `data-toggle-target-class`, `data-toggle-self-attr`, `data-toggle-self-class`, `data-toggle-self-content="Off:On"`, `data-toggle-group="<accordion>"`, `data-toggle-scope`

## Minimal Boilerplate

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="[https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/browser/yai-tabs.css](https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/browser/yai-tabs.css)">
</head>
<body>
  <div
    data-yai-tabs
    data-swipe
    data-theme="default"
    data-color-scheme="light"
    data-color-accent="secondary"
    data-border-style="subtle"
    data-ref-path="page"
  >
    <nav data-controller>
      <button type="button" data-open="1" data-default data-min-loading="1000">Heavy Task</button>
      <button type="button" data-open="2">Infos</button>
    </nav>
    <div data-content>
      <div data-tab="1" data-spaceless>Executing some heavy tasks...</div>
      <div data-tab="2" data-spaceless data-yai-on-demand="catalogue.infoProcessor">
        Info tab <button type="button" data-click="methodToRun">Run</button>
      </div>
    </div>
  </div>

  <script type="module">
    import { YaiTabs, YaiOnDemand, YaiToggle } from '[https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/browser/yai-bundle.js](https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/browser/yai-bundle.js)';

    // Register lazy mounts once; fetched HTML never executes inline <script> tags.
    YaiOnDemand.register('catalogue.infoProcessor', async (context) => {
      const { infoProcessor } = await import('./modules/info-processor.js');
      infoProcessor(context); // export const infoProcessor = ({ element, component, signal }) => {}
    });

    // One delegated setup for the session; route actions via hooks, not per-element listeners.
    const tabs = new YaiTabs({
      events: {
        autoAccessibility: true,
        lazyNestedComponents: true,
        setListener: {
          window: [{ type: 'hashchange', debounce: 400 }],
          body: [
            'click', 'keydown', 'submit', 'change',
            { type: 'input', debounce: 280, perElement: true },
          ],
        },
        enableSwipe: {
          config: {
            boundaryBehavior: { circular: true },
          },
        },
      },
    });

    // Share the Tabs event hub instead of adding a second document listener.
    new YaiToggle({ listen: false }).setInstance(tabs).watchHooks();

    tabs.hook('eventClick', ({ event, target, container, action, context }) => {
      // Triggers outside tab containers have container === null/undefined.
      console.log(event, target, container, action, context);
    });
  </script>
</body>
</html>

```

## Notes for Coding Agents

* `[data-ref-path]` maps active tab state to `location.hash` (e.g. `#page=2`).
* `[data-open]` IDs are scoped per component and can be reused safely in nested tabs.
* When `setListener` is provided in `new YaiTabs({ events: { setListener } })`, it **replaces** the defaults—always include `click`, `keydown`, and `window: hashchange` if you need navigation and routing.
* `YaiOnDemand` markers inside dynamically loaded HTML are **not** auto-scanned; put `data-yai-on-demand` on the panel root or call `YaiOnDemand.run(root)` explicitly.

## Verification Checklist

* [ ] Zero new `addEventListener` calls for delegated actions
* [ ] `YaiToggle` inside `[data-yai-tabs]` shares the Tabs hub (`listen: false`)
* [ ] Works after `innerHTML` inject and `.remove()` without cleanup code
* [ ] Nested `[data-yai-tabs]` resolves scope at event time
* [ ] Theme/scheme/accent combinations preserve contrast and ARIA attributes
