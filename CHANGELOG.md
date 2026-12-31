# Changelog

All notable changes to YaiJS are documented here. This file follows the
spirit of [Keep a Changelog](https://keepachangelog.com/) and uses
[Semantic Versioning](https://semver.org/).

## [1.6.2]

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

## [1.6.1] - 2026-12-19

### Changed

- Default Tabs activation no longer performs transition-only height locking,
  forced height resets, orientation measurement, or processing lifecycle work.
  Initial renders remain quiet while user-triggered switches retain layout
  stabilization.
- Deep trees now stop inherited ARIA processing at nesting level 100 by default.
  Set `disableAccessibilityFromLevel: false` to opt out, or use an explicit
  `data-accessibility="true"` on an individual container to opt it back in.

### Fixed

- One tab switch now reconstructs and writes its complete hash route once,
  after sibling-route cleanup, rather than publishing an intermediate route.
- YaiCore's debounce helper preserves its component context and consistently
  supplies its debounce key.

## [1.6.0] - 2026-12-05

### Added

- Page-wide event orchestration for YaiTabs: configured event types are
  registered once on `body` and `window`, while nested and dynamically loaded
  components resolve their scope at interaction time without adding listeners.
- `events.sharedActions` lets page-specific `data-action` and `data-handler`
  controls reuse a YaiTabs instance's delegated event hub.
- `events.enableSwipe` configures pointer listeners and `YaiTabsSwipe` from
  the Tabs instance, including its global drag-recovery handling.
- Lifecycle delivery is unified through `dispatchLifecycle()`: local hooks
  always receive canonical payloads, and matching namespaced CustomEvents are
  available when `lifecycle.domEvents` is enabled.
- `YaiSearchAndClick` supports an optional `roadMap.goOut` sequence so long
  recursive runs can finish on a stable summary panel.
- Opt-in `data-abort-loading` controls for remote Tabs content. Each active
  root request gets a temporary delegated cancel button and restores the prior
  panel when cancelled.
- Deep-tree profiler support for `--no-accessibility`, plus maximum nesting
  depth in its final report.
- Swipe orientation detection now uses declarative `data-nav` placement before
  lazy ARIA orientation metadata is available.

- URL-backed Tabs controllers can use real `<a data-open>` elements. A normal
  click opens the panel in place; modified, new-tab, download, and non-fetchable
  links retain their native browser behavior.
- Anchor `href` values act as the remote-content fallback when `data-url` is
  absent, enabling direct document links alongside YaiTabs navigation.
- The examples catalogue accepts fragment-safe deep links through `?yaiq=` and
  normalizes them into its existing hash route before Tabs initializes.

### Fixed

- Deep nested sibling cleanup now walks only direct sibling panels instead of
  repeatedly searching entire ancestor subtrees.
- Loading state applies to the active content area and its opener instead of
  the document body; nested remote content retains the correct loading UI.
- Cancelling during `data-delay` or a minimum-loading delay now always reaches
  terminal cleanup, without an older request clearing a newer request's state.
- Native `[autofocus]` fields in an active tab panel regain focus after remote
  content is ready, without focusing inactive nested panels.
- Swipe cleanup reliably completes when a pointer leaves the component or
  browser window, and safely handles non-element event targets.
- Text-node targets, duplicate same-event registrations, per-element debounce
  delivery, selective propagation/default behavior, protocol-relative URLs,
  duplicate content hooks, and viewport scroll direction are all hardened.
- Canonical lifecycle names replace obsolete aliases such as `afterLoad` and
  `loadingContent`.
- Cached anchor-backed content no longer re-fetches its fallback `href` after
  a panel is closed and reopened.
- Example-card links now work both inside the injected catalogue and when a
  `content/*.html` fragment is opened directly.
- Orientation hints are owned by their swipe root and live beside, rather than
  inside, mutable tab content, preventing nested or remote panels from
  replacing the hint.
- Standalone YaiToggle instances now work inside YaiTabs without sharing an
  event hub; a native event is claimed once when standalone and shared Toggle
  routes coexist.
- YaiViewport clears its pending scroll-end fallback timer during destruction.

### Changed

- The YaiTabs overview and benchmark now demonstrate the actual page-level
  delegation contract, current deep-tree measurements, and final Ynforcer run
  summaries instead of obsolete per-component listener counts.
- Core CSS avoids broad `transition: all` rules; behavior selectors and
  compositor hints are scoped to direct panels, with a nesting-depth guard for
  extreme recursive trees.
- Root Tabs no longer impose redundant overflow clipping; content remains the
  dedicated boundary for slide and swipe movement.
- Browser builds expose the Standard bundle as the complete public browser
  entry and retain the Full name only as a compatibility alias.
- Old standalone/demo content has been consolidated into the examples
  catalogue, with legacy URLs pointing to the canonical workspace.

## [1.5.3] - 2026-12-03

### Added

- Complete nested hash restoration across successive `data-url` loads.
- Standard browser bundle exports for `YaiOnDemand`, alongside Tabs, Toggle,
  Util, Viewport, and YEH.
- Precompressed browser JavaScript and minified Tabs CSS artifacts.
- A central examples catalogue with a nested Examples hub and an on-demand
  Hooks recipe.

### Fixed

- Nested default-tab initialization and URL-loaded component setup at every
  depth.
- YEH text-node target handling, per-element debounce delivery, distinct
  same-event registrations, and selective propagation/default policies.
- Protocol-relative URL rejection, duplicate content-loaded hooks, viewport
  scroll direction, and swipe cleanup after gestures leave a component.

## Earlier releases

See [GitHub Releases](https://github.com/yaijs/yai/releases) and
[RELEASE_NOTES.md](./RELEASE_NOTES.md) for the release history before this
changelog was introduced.

[Unreleased]: https://github.com/yaijs/yai/compare/v1.6.1...HEAD
[1.6.1]: https://github.com/yaijs/yai/releases/tag/v1.6.1
[1.6.0]: https://github.com/yaijs/yai/releases/tag/v1.6.0
[1.5.3]: https://github.com/yaijs/yai/releases/tag/v1.5.3
