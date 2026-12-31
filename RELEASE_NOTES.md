# YaiJS v1.6.2 Release Notes

### Added

- Interactive Example Showcase demo application presenting YaiJS features in a
  working app rather than standalone prose snippets, alongside the existing
  recipes.
- `tabSwitchHeightGuard` optionally applies a temporary height token to one
  explicit layout owner during user-triggered tab changes. It is disabled by
  default and never guesses an ancestor from a nested component.
- `YaiCore.promoteQueryRouteToHash()` promotes an encoded query route such as
  `?yaiq=parent%3Done` into the existing hash router before initialization.
- A Puppeteer-based Chromium deep-tree profiler (`npm run profile:browser`)
  complements the jsdom attribution profiler with handler and click-to-frame
  timings, browser layout/style metrics, and configurable long-run timeouts.
- The examples catalogue adds an on-demand Color Matrix recipe that generates
  Tabs across both color schemes and all eight accent variants, then
  initializes them in place. It exercises `YaiOnDemand` with generated markup
  alongside the existing `data-url` router: reopening a matrix tab from its
  hash route reconstructs the generated tree and reopens the exact panel.

### Changed

- Hot tab-switch paths use the direct controller/content markup contract rather
  than repeatedly running scoped selectors through a deep nested tree.
- The examples catalogue adds an on-demand RadioActive YEH recipe and uses the
  explicit height guard to keep its dynamically loaded content stable.
- Push-mode Tabs routers (`data-history-mode="push"`) now fire
  `eventHashchange` and `eventHashchangeSwitched` on tab clicks as well as on
  manual URL edits and back/forward navigation, because the push branch
  assigns `window.location.hash` and triggers the native `hashchange` event.
  Replace-mode routers remain silent on programmatic updates by design.

### Fixed

- YEH computes target-to-container distance in one ancestor walk instead of
  combining `contains()` with a second traversal. Distance caching no longer
  stores non-contained relationships that later dynamic injection could make
  valid.
- Remote-content cancel controls wait briefly before appearing, avoiding UI
  flicker for quick requests.
- Lifecycle hooks registered through `YaiCore.hook()` or `YEH.hook()` now
  actually fire. `YaiCore._executeHook()` previously delegated to
  `YEH._executeHook()` with the `YaiCore` instance, which made
  `YEH._getHookList()` fall through to `YaiCore.config.callable` (empty after
  construction) instead of reading the canonical `YEH.hooks` Map. Hooks now
  resolve from the correct store, and `YEH.hook()`, `unhook()`, and
  `clearHooks()` keep `config.callable` mirrored so inspection and debugging
  reflect the live registrations.


# YaiJS v1.6.1 Release Notes

## Quiet initial rendering

Initial default Tabs activation now skips transition-only height locking,
forced height resets, computed-style orientation measurement, and transient
processing lifecycle state. This removes avoidable startup reflows without
changing the reliable height stabilization used for real tab switches.

## Deep-tree safety and routing

- Inherited ARIA processing automatically stops at nesting level 100. Use
  `disableAccessibilityFromLevel: false` to disable the protection, or set
  `data-accessibility="true"` directly on a deep component to explicitly opt it in.
- A switch now writes one complete hash route after sibling cleanup, avoiding
  an intermediate history update.
- The core debounce helper retains component context and its configured key.

## Verification

- 241 automated tests passed; 5 browser-environment tests remain skipped.
- Browser bundles were rebuilt, including minified and gzip artifacts.

## Upgrade

```bash
npm install @yaijs/core@1.6.1
```

---

# YaiJS v1.6.0 Release Notes

## Page-wide event orchestration

YaiTabs now treats native listeners as a page-level contract: configured event
types live on `body` and `window`, while every static, nested, or AJAX-injected
component resolves its scope at interaction time. Listener count therefore
depends on configured event types and scopes, never on component count or
nesting depth.

`events.enableSwipe` configures swipe listeners and recovery handling from the
Tabs instance. `events.sharedActions` lets page controllers reuse the same hub
for their own `data-action` and `data-handler` controls.

## Dynamic content and navigation

- URL-backed Tabs support crawler-friendly `<a data-open>` controllers and use
  `href` as the fallback remote URL when `data-url` is absent.
- The examples catalogue accepts `?yaiq=` links and normalizes them into its
  nested hash route before initialization.
- Opt-in `data-abort-loading` adds a delegated cancel control for an active
  remote request and restores the preceding panel when cancelled.
- Lifecycle delivery is unified through `dispatchLifecycle()`: hooks receive
  canonical payloads, with optional matching namespaced CustomEvents.

## Resilience and composition

- Swipe cleanup safely handles text-node targets and releases outside a
  component or browser window; axis detection uses `data-nav` before lazy ARIA
  metadata exists.
- Sliding/swipe content owns its clipping boundary; root Tabs no longer impose
  redundant overflow clipping.
- Standalone YaiToggle works inside YaiTabs without sharing an event hub. When
  shared and standalone routes coexist, one native event toggles once.
- YaiViewport clears its pending scroll-end fallback timer on destruction.
- YEH hardens text-node routing, per-element debounce, duplicate registration,
  selective propagation, and protocol-relative URL handling.

## Browser bundles and examples

- Standard browser bundles expose YaiOnDemand, YaiTabs, YaiTabsSwipe,
  YaiToggle, YaiUtil, YaiViewport, and YEH, with minified and gzip artifacts.
- The examples catalogue, overview, benchmark, deep-tree profiler, and
  multi-handler demo document the page-level delegation contract and current
  stress-test setup.

## Verification

- 237 automated tests passed; 5 browser-environment tests remain skipped.
- Normal and coverage test runs completed without uncaught errors.
- Browser bundles and `npm pack --dry-run` completed successfully.

## Upgrade

```bash
npm install @yaijs/core@1.6.0
```

---

# YaiJS v1.5.3 Release Notes

## Nested URL routing that restores completely

Hash routing now survives successive `data-url` loads. A saved route can open
an outer catalogue panel, a URL-loaded nested hub, and a still deeper tab in
order after reload:

```text
#examples=examples&examples-sandbox=hooks&hooks-hub=markup
```

Hash targets are applied to newly injected markup before that component's
default tab is initialized. Deferred defaults are initialized directly instead
of simulated as user clicks, so they cannot discard hash entries for deeper
content that has not arrived yet.

## Reliable nested component initialization

- Dynamically injected nested Tabs retain their default-button and visibility
  metadata during lightweight initialization.
- Post-load default initialization correctly finds buttons in their direct
  `[data-controller]`, rather than searching inside `[data-content]`.
- These fixes apply at every nesting depth and cover both static nested markup
  and components fetched through `data-url`.

## Event handling and runtime hardening

- YEH normalizes text-node event targets before closest-scope routing.
- Per-element debouncing reuses its wrapper and delivers the latest event.
- Event registrations retain distinct handlers/configuration on the same
  element and event type.
- Selective `preventDefault` and `stopPropagation` policies are honoured per
  registration; Tabs claims only events it handles.
- URL validation rejects protocol-relative external URLs, content-loading hooks
  no longer run twice, and viewport scroll direction uses the prior scroll
  position.
- Swipe safely handles non-element event targets and completes/cancels gestures
  that leave the original component or browser window.

## Browser bundles

- The Standard bundle exports `YaiOnDemand` alongside Tabs, Toggle, Util,
  Viewport, and YEH.
- Browser builds ship only Core and Standard artifacts. The former Full entry
  remains a compatibility alias instead of a duplicate bundle.
- Browser JavaScript and minified Tabs CSS include `.gz` artifacts for accurate
  transfer-size inspection.

## Examples and documentation

- The central examples catalogue now includes a nested, left-navigation
  Examples hub and an on-demand Hooks recipe.
- YEH documentation now defines the body/window delegation contract: listener
  count follows configured event types and scopes, never component count.
- Fetched fragments remain markup only; the active Hooks panel dynamically
  imports its small module through `YaiOnDemand`.
- Catalogue content separates normal copy from full-width card-grid bands, so
  future examples can use their own Tabs themes without catalogue CSS leaking
  into them.
- Legacy standalone demo URLs point to the canonical example workspace.
- Removed duplicate standalone InputUtils and Toggle HTML demos, plus the
  obsolete YaiWorker planning/review archive.

## Verification

- `npm test -- --pool forks --reporter dot`: **218 passed, 5 skipped**.
- `npm run build:browser`: completed successfully.

## Upgrade

```bash
npm install @yaijs/core@1.5.3
```

---

# YaiJS v1.4.1 Release Notes

## YaiToggle in the default bundle

`YaiToggle` is now exported by the recommended default bundle. Import it from
`@yaijs/core`, `@yaijs/core/bundle`, or `dist/yai-bundle.js`; the minimal core
bundle remains unchanged. The standalone `@yaijs/core/toggle` import remains
available for lean Toggle-only usage.

## Simpler native disclosure markup

The Toggle guide and demo now show the native HTML `hidden` attribute as the
CSS-free default for basic disclosures. Use
`data-toggle-target-attr="!hidden"` with an initially `hidden` target. Class
toggling remains available when the off state needs styling or animation.

## Documentation and examples

- The Toggle demo routes its page-specific actions through YEH, without direct
  `addEventListener()` calls.
- Bundle documentation and TypeScript declarations now include `YaiToggle` in
  the default bundle.

## Verification

- 183 automated tests passed; 5 browser-environment tests remain skipped.
- `npm pack --dry-run` verified the v1.4.1 publish contents.

## Upgrade

```bash
npm install @yaijs/core@1.4.1
```

---

# YaiJS v1.2.2 Release Notes (upcoming)

## Dependency security maintenance

This patch updates the development and test toolchain to resolve current npm
security advisories without changing the YaiJS runtime API.

- Happy DOM is updated to 21.0.4, which includes the ESM compiler code-injection fix.
- Vitest, its UI and V8 coverage packages are updated to 4.1.12, including the
  patched `@vitest/mocker` dependency.
- Vite is updated to 6.4.5 to resolve the refreshed launch-editor advisories.

## Verification

- `npm install` completed successfully.
- 163 automated tests passed; 5 existing browser-environment tests remain skipped.
- `npm audit` reports zero vulnerabilities.

## Compatibility

This is a dependency-only maintenance release. The public YaiJS API and YaiTabs
behavior are unchanged.

---

# YaiJS v1.2.1 Release Notes

## Reliability hardening

This maintenance update strengthens the YEH event lifecycle and YaiWorker
operation protocol without changing the YaiTabs public API.

### YEH

- Listener registrations now retain their own native listener identity, so
  removal stays reliable after elements are detached or reordered.
- A physical browser event is handled once even when matching registrations
  overlap.
- Throttled and debounced handlers recover after user callback errors; their
  timer records cannot become stuck.
- Per-element debouncing no longer merges unnamed inputs, constructor hooks are
  preserved, and listener options are copied before YEH adds its own settings.

### YaiWorker

- Each `start()` operation now has a `runId`; delayed worker replies cannot
  settle a later run on a persistent worker.
- Transient workers clean up their AbortSignal subscription on every terminal
  path, including synchronous `postMessage` failures.
- Blob-worker CSP failures now explain that a pre-compiled `workerUrl` is
  required, and temporary Blob URLs are revoked.
- Relative `importScripts` URLs are resolved against the page URL before the
  Blob worker is created.
- Serialization validation no longer rejects ordinary property names, comments,
  or quoted prose while still rejecting bare DOM-global access.

### Verification

- 163 automated tests passed; 5 existing browser-environment tests remain
  skipped.
- The worker bridge source and published asset are tested for protocol parity.
- Ynforcer completed a dynamic YaiTabs stress run without errors: 122 steps in
  111.82 seconds, across 525 components and 5,201 elements. The page-wide
  listener snapshot was 46 listeners on 12 elements (3.83 average), including
  roughly 5–6 browser-engine listeners in Vivaldi; it is not a per-component
  YaiTabs metric.
- The run reported 98 forced-reflow and 77 long-`setTimeout` warnings. Under
  this workload—60 initial YaiTabs components, then dynamic additions—these are
  diagnostics to monitor, not failures.

## Compatibility

This is a maintenance release. Existing YaiTabs behavior remains unchanged.
Custom pre-compiled workers must echo the documented `runId` in their response
envelopes.

---

# YaiJS v1.2.0 Release Notes

## Correctness and lifecycle release

YaiJS v1.2.0 strengthens cleanup and lifecycle behavior in YEH and YaiWorker.
The YaiTabs API and the Example demo behavior are unchanged.

## Fixed

### YEH debounce cleanup

Removing an event listener or destroying a YEH instance now cancels its pending
debounced callback correctly. Delayed callbacks can no longer run after the
DOM listener that created them has been removed.

### YEH handler failure behavior

Handler and lifecycle-hook exceptions still reach the caller. Configured
`preventDefault()` and propagation handling now run reliably even when a hook
or handler throws. `afterHandleEvent` hooks run only after a successful handler.

### Safe YEH statistics

`getStats()` now returns timer counts instead of live internal Maps, so reading
diagnostics cannot mutate YEH timer state.

### YaiWorker CSP behavior

Serialized function tasks now fail immediately and clearly when a restrictive
CSP blocks Blob workers. The former static-asset fallback could not compile the
serialized task and only failed later inside the worker.

Use a pre-compiled worker with `workerUrl` in CSP-restricted environments:

```js
const worker = new YaiWorker(null, {
  workerUrl: '/workers/my-task.js'
});
```

### YaiWorker AbortSignal lifecycle

Persistent workers now register one external `AbortSignal` listener for the
whole worker lifetime, rather than one per `start()` call. `terminate()` removes
that subscription as part of its idempotent cleanup.

## Packaging and documentation

- The published worker bridge asset is verified against its injected source.
- Package consumers can import the explicit `./yeh/yeh.js` and
  `./worker/yai-worker.js` entry points.
- Documentation now states YEH's closest-handler, single-delivery semantics
  and the default propagation behavior.

## Compatibility

This release is compatible with existing YaiTabs and YEH usage.

The one intentional behavior correction is CSP handling for serialized
`YaiWorker` tasks: code that relied on the non-functional fallback must provide
`workerUrl` instead.

## Verification

- 139 tests passed; 5 existing browser-environment tests remain skipped.
- Verified a packed package can import YEH and YaiWorker source entry points.
- The unminified YaiTabs Example demo remains the recommended integration smoke test.

## Upgrade

```bash
npm install @yaijs/core@1.2.0
```
