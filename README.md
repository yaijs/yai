# YaiJS

**Advanced web components with YEH (Yai Event Hub) - Enterprise-grade tabs with efficient event delegation**

Build deeply nested, event-heavy interfaces with constant-time listener delegation and zero manual lifecycle handling. Everything you need in one package.

[![NPM version](https://img.shields.io/npm/v/@yaijs/core)](https://npmjs.org/package/@yaijs/core)
[![Tests](https://github.com/yaijs/yai/actions/workflows/test.yml/badge.svg)](https://github.com/yaijs/yai/actions/workflows/test.yml)
[![License](https://img.shields.io/npm/l/@yaijs/core.svg)](https://github.com/yaijs/yai/blob/main/LICENSE)

---

## Why YaiJS?

- **DRY Event Delegation** – One `handleEvent` dispatcher routes every event type across selected elements—zero duplicate bindings even across nested or dynamically injected components
- **Event Orchestration** – Declaratively configure multi-target routing, per-event debouncing, touch/mouse adaptation, and passive listeners in one unified `events` map
- **YEH Integrated** – Event hub included directly in `@yaijs/core` package
- **Enterprise Tabs** – Feature-complete with accessibility, dynamic loading, routing, animations
- **Pure ESM** – Works from `file://`, CDN, or bundler with zero build required
- **Event Hub Pattern** – Turn any tab into a complete application event system

### Copy-Paste Composability (Zero Re-Init)

Traditional UI libraries bind state and listeners to DOM instances at startup—so copying, injecting, or nesting one component inside another breaks outer selectors or requires manual re-initialization.

Because YaiJS is completely stateless and resolves scope dynamically at interaction time via `YEH`, **any component is pure portable HTML**:
- Nest `YaiTabs` inside `YaiTabs` (or inside `YaiToggle` accordions) arbitrarily deep by simply pasting markup.
- Inject raw HTML fragments via `innerHTML`, `data-url`, IndexedDB, or even sanitized RSS feeds—everything works the instant it enters the DOM with **zero lifecycle hooks or re-mounting**.

---

## Examples

**[Explore the YaiJS examples catalogue →](https://yaijs.github.io/yai/docs/examples/)**

The catalogue is a small YaiTabs application itself: it dynamically loads focused
examples for YaiTabs, YEH, YaiWorker, and utilities. It keeps the broad demos,
benchmarks, and runtime fixtures discoverable without turning the main README
into another mega-demo.

---

## Real World Usage

YaiJS isn't just for small components—it powers full-scale production applications.

The privacy-focused browser speed dial and new-tab extension **Speedtab** completely migrated its core architectural foundation from VueJS to YaiJS[cite: 3, 4]. Instead of relying on a heavy runtime framework, Speedtab utilizes YaiJS and its integrated event hub (YEH) to orchestrate its entire reactive application shell.

By switching to a stateless, attribute-driven architecture, Speedtab handles modular layouts, global navigation routing, and infinite nested notes on a minimal event footprint—drastically reducing extension weight, slashing boot times, and eliminating memory overhead[cite: 3, 4, 5].

- **Extension Store:** [Speedtab Speed Dial on Chrome Web Store](https://chromewebstore.google.com/detail/speedtab/adkjbdepojalajhfkoobiedddlnoamff)
- **GitHub Repository:** [5ElementsDesign/Speedtab](https://github.com/5ElementsDesign/Speedtab)

---

## Quick Start

### CDN (No Build Required)

[YaiTabs Live Demo On JSFiddle](https://jsfiddle.net/ha40njk9/)

```html
<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@yaijs/core@latest/tabs/yai-tabs.css">
</head>
<body>
  <div data-yai-tabs data-theme="default">
    <nav data-controller>
      <button data-tab-action="open" data-open="1">Tab 1</button>
      <button data-tab-action="open" data-open="2">Tab 2</button>
    </nav>
    <div data-content>
      <div data-tab="1">Content 1</div>
      <div data-tab="2">Content 2</div>
    </div>
  </div>

  <script type="module">
    import { YaiTabs } from 'https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/yai-bundle.js';
    new YaiTabs();
  </script>
</body>
</html>
```

### NPM Installation

```bash
npm install @yaijs/core
```

```javascript
import { YaiTabs, YEH } from '@yaijs/core';

const tabs = new YaiTabs({
    defaultBehavior: 'fade',
    autoFocus: true
});

// Or extend YEH directly for custom event orchestration
class AppBus extends YEH {
    constructor() {
        super({ '#app': ['click', 'input', 'change'] });
    }
}
```

---

## Component Highlights

### YEH Event Hub

**[Complete YEH Documentation →](https://yaijs.github.io/yai/docs/yeh/)**

- Scope-aware event delegation
- Automatic target resolution for nested elements
- Built-in throttle/debounce helpers
- Chainable API (`.on().emit()`)
- Multi-handler resolution
- Performance metrics and stats

### YaiTabs

**[Complete YaiTabs Documentation →](https://yaijs.github.io/yai/docs/components/tabs.html)** | **[Live Demo →](https://yaijs.github.io/yai/docs/examples/yai-tabs/overview/)**

- 9 animation behaviors (fade, slide, zoom, flip, blur, etc.) + instant mode
- 4 navigation positions (top, right, bottom, left)
- WCAG 2.1 AA compliance with full ARIA support
- Hash-based routing with state preservation
- Dynamic content loading via `data-url` with abort controllers
- Touch/swipe navigation (YaiTabsSwipe)
- Built-in hooks: `tabOpened`, `tabReady`, `eventClick`, `eventInput`, etc.

### Utilities

**[Complete Documentation →](https://yaijs.github.io/yai/docs/utilities/overview.html)**

- **YaiInputUtils** – Headless form utilities with validation, counters, and keyboard shortcuts ([Demo →](https://yaijs.github.io/yai/docs/examples/yai-input-utils/))
- **YaiTabsSwipe** – Circular navigation, nested ascend/descend, axis locking
- **YaiViewport** – Observer-free visibility tracking with throttled events ([Demo →](https://jsfiddle.net/cmp5zynh/))
- **YaiAutoSwitch** – Automated tab cycling for demos; available by direct import
- **YaiToggle** – Declarative toggles, accordions, and content swaps with no init scan ([Guide →](https://yaijs.github.io/yai/docs/utilities/yai-toggle/))
- **YaiUtil** – Small DOM helpers for declarative UI work; available from the Standard and Full bundles
- **YaiOnDemand** – Explicit activation-time callbacks for Tabs and Toggle content, with no observer or startup scan ([Guide →](https://yaijs.github.io/yai/docs/utilities/yai-on-demand/README.md))

---

### Browser bundles

The regular `dist/yai-bundle*.js` entry modules remain readable and tree-shakeable. Run `npm run build:browser` before a release to create independent, single-file browser ESM bundles in `dist/browser/`. Each Core, Standard, and Full variant is emitted in readable and `.min.js` form, alongside matching `yai-tabs.css` and `yai-tabs.min.css`. The directory is regenerated on every build.

---

## Event Hub & Hooks

YaiTabs doubles as an application event hub. Add any event type and get automatic hooks:

```javascript
const tabs = new YaiTabs({
    events: {
        setListener: {
            window: [{type: 'hashchange', debounce: 500}],
            body: ['click', 'keydown', 'input', 'change', 'submit']
        }
    }
});

// All events are automatically available as hooks
tabs.hook('eventClick', ({ event, target, container, action }) => {
    console.log('Click action:', action); // Extracted from data-click
});

tabs.hook('eventInput', ({ event, target, container, action }) => {
    console.log('Input action:', action); // Extracted from data-input
});

tabs.hook('tabOpened', ({ detail }) => {
    console.log('Tab opened:', detail.id);
});
```

**Multiple hooks per event:**

```javascript
tabs
    .hook('tabOpened', (ctx) => trackAnalytics(ctx))
    .hook('tabOpened', (ctx) => updateUI(ctx))
    .hook('tabOpened', (ctx) => loadContent(ctx));
```

---

## Documentation

- **[Documentation Hub](https://yaijs.github.io/yai/docs/)** – Complete framework documentation
- **[YaiTabs Guide](https://yaijs.github.io/yai/docs/components/tabs.html)** – Component reference with examples
- **[Utilities Overview](https://yaijs.github.io/yai/docs/utilities/overview.html)** – YaiTabsSwipe, YaiViewport utilities
- **[YaiWorker Overview](https://yaijs.github.io/yai/docs/worker/)** - Ultra-lightweight WebWorker manager
- **[YEH Event Hub](https://yaijs.github.io/yai/docs/yeh/)** – Event system foundation

---

## Live Examples

- **[YaiTabs Page Demo](https://yaijs.github.io/yai/docs/examples/yai-tabs/overview/)** – 50+ nested components with all features
- **[Performance Benchmark](https://yaijs.github.io/yai/docs/examples/yai-tabs/benchmark/)** – Stress test with 400+ nesting levels through recursive injected AJAX
- **[YaiWorker Demo](https://yaijs.github.io/yai/docs/examples/yai-worker/)** - Self-calibrating progress bar
- **[YaiInputUtils Demo](https://yaijs.github.io/yai/docs/examples/yai-input-utils/)** – Headless input tools
- **[JSFiddle](https://jsfiddle.net/tqku5gzj/)** – Quick start playground

---

## Browser Support

- **Modern ES Modules:** Opera 48+, Chrome 61+, Firefox 60+, Safari 11+, Edge 16+
- **Tested:** Safari 15.6 (macOS 2015), Chrome 106 (Android), Opera/Chrome/Brave/Firefox (Ubuntu 24.04)
- **Legacy:** Use bundler with polyfills for older browsers

---

## Resources

- **[GitHub Repository](https://github.com/yaijs/yai)** – Source code and issues
- **[NPM Package](https://npmjs.org/package/@yaijs/core)** – Install via npm
- **[Report Issues](https://github.com/yaijs/yai/issues)** – Bug reports and feature requests
- **[GitHub Pages](https://yaijs.github.io/yai/)** – Live documentation site
- __Real World Usage__
  - **[Speedtab on Chrome Web Store](https://chromewebstore.google.com/detail/speedtab/adkjbdepojalajhfkoobiedddlnoamff)**
  - **[Speedtab Github Repo](https://github.com/5ElementsDesign/Speedtab)**

## Author

- **Engin Ypsilon**
