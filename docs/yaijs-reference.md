# YaiJS technical reference

CDN: `https://cdn.jsdelivr.net/npm/@yaijs/core@latest/*`

```html
<link rel="stylesheet" href="../../dist/browser/yai-tabs.css">

<div
  data-yai-tabs
  data-swipe
  data-theme="default"
  data-color-scheme="light"
  data-color-accent="secondary"
  data-ref-path="page"
>
<!-- Tab buttons -->
<nav data-controller>
    <button data-open="1" data-default>Heavy Task</button>
    <button data-open="2">Infos</button>
</nav>
<!-- Tab contents -->
<div data-content>
  <div data-tab="1">
    Executing some heavy tasks...
  </div>
  <div data-tab="2" data-yai-on-demand="catalogue.infoProcessor">
    Info tab with a button <button data-click="methodToRun">Infos</button>
  </div>
</div>
</div>

This setup creates after init 15 listeners.

<script type="module">
  import {
    YaiCore,
    YaiOnDemand,
    YaiTabs,
    YaiToggle,
    YaiViewport
  } from '../../dist/yai-bundle.js';

  // Register scripts for lazy execution on demand. Can be mixed with `data-url`.
  //
  // `data-yai-on-demand="catalogue.colorMatrix"`
  YaiOnDemand.register('catalogue.colorMatrix', async context => {
    const { mountColorMatrixExample } = await import('./modules/color-matrix.js');
    mountColorMatrixExample(context);
  });

  // YaiTabs
  const tabs = new YaiTabs({
    tabSwitchHeightGuard: '[data-content]',
    events: {
      sharedActions: true,
      autoAccessibility: true,
      lazyNestedComponents: true,
      setListener: {
        window: [{ type: 'hashchange', debounce: 400 }],
        body: [
          'click', 'keydown', 'submit', 'change',
          { type: 'input', debounce: 280, perElement: true },
        ],
      },
      // This wires in the swiper with all defaults. Every html markup with `data-swipe` can swipe
      enableSwipe: {
        config: {},
      },
      // Force the library to search for eventHandler functions first in the `methods` object.
      methodsFirst: false,
      // Override handle methods and provide method for the app - This will route all
      // click events with `data-click` to this method.
      // This map enables also to use the same method names for each eventtype.
      // If aliases are used in `data-attributes`
      methods: {
        click: {
          handleClick: (event) => { console.log('App handleClick'); },
        },
        input: {
          // ...
        }
      },
    },
  });


  // Viewport Tracker
  // This setup marks the body element with the following classes,
  // which enables a lot of little thigs we can do.
  //
  // 'yvp-is-page-top'
  // 'yvp-is-scrolled'
  // 'yvp-is-page-end'
  const viewport = new YaiViewport({
    throttle: { resize: 500, scroll: 100, scrollend: 150 },
    threshold: {
      pageTop: 50, pageEnd: 70, pageScrolled: 50, elementVisible: -150
    }
  }).track(`footer`);

  // YaiToggle, instead adding more listeners, re-use tabs instance
  // Is active and already working
  const toggles = new YaiToggle({ listen: false })
    .setInstance(tabs)
    .watchHooks();


  // Hooks for the same event can be called multiple times, they fire in definition order

  // Handle events
  tabs.hook('eventClick', ({ event, target, action }) => {
    if (!target || !action) return;
    //...
  });

  // Unlock keyboard navigation and features. The component must be focussed in order to work
  tabs.hook('eventKeydown', ({ key }) => {
    console.log(key);
  });

  // Input events (debounced via setListener). Fires only for elements
  // with a matching[data-input] attribute so we don't spam on every keystroke.
  tabs.hook('eventInput', ({ action, context }) => {
    console.log(action, context)
  });

  // Change events for selects, checkboxes, radios, etc.
  tabs.hook('eventChange', ({ action, context }) => {
    console.log(action, context)
  });

  // Submit events, handle only forms with `[data-yai-form]` and skip the rest
  tabs.hook('eventSubmit', ({ event, target }) => {
    const form = target?.closest?.('form[data-yai-form]');
    if (!form) return;
    event?.preventDefault?.();
    event?.stopPropagation?.();
  });

  /**
   * Viewport hooks - Every part of YaiJS throws some events and hooks
   * Lazy elements tracker, no observer needed
   * At least one element must be tracked in order to have this work.
   */
  viewport
    .track(`
      .panel, footer
    `)
    .hook('elementLeavingTop', ({ element, rect, state }) => {
      console.log('elementLeavingTop', element, rect, state )
    })
    .hook('elementLeavingBottom', ({ element, rect, state }) => {
    })
    .hook('elementVisibleCheck', ({ element }) => {
      // This can be used to activate componentss, when they come into view
      // Or one-shot tracker, that untracks each element by removing the data-attribute
    });

</script>
```

# Dynamic Event Handler Generation

Event handlers are **auto-generated from config**:

```javascript
const appConfig = {
  eventHandler: {
    selector: {
      body: [
        'click',
        'submit',
        'focus',
        'blur',
        'mouseenter',
        'mouseleave',
        'keydown',
        'keyup',
        'dblclick',
        'contextmenu',
        { type: 'input', debounce: 750 },
        { type: 'change', debounce: 750 },
        { type: 'scroll', throttle: 200 },
        { type: 'resize', throttle: 200 },
        // ... ANY event type, that can be used in elements!
      ],
    },
    config: {
      // actionableAttributes auto-generated!
    }
  },
};

// `YaiInputUtils` extends YEH
const inputUtils = new YaiInputUtils({ appConfig });
```

**What Gets Auto-Generated:**

```javascript
// Methods created automatically:
handleClick()
handleSubmit()
handleFocus()
handleBlur()
handleMouseenter()
handleMouseleave()
handleKeydown()
handleKeyup()
handleDblclick()
handleContextmenu()
handleInput()
handleChange()
handleScroll()
handleResize()

// Attributes created automatically:
actionableAttributes: [
    'data-click',
    'data-submit',
    'data-focus',
    'data-blur',
    'data-mouseenter',
    'data-mouseleave',
    'data-keydown',
    'data-keyup',
    'data-dblclick',
    'data-contextmenu',
    'data-input',
    'data-change',
    'data-scroll',
    'data-resize',
]
```

## Benefits

### ✅ Zero Boilerplate
```javascript
// OLD: Add 3 lines per event type
handleMouseenter() { this.handleInputProxy('mouseenter', ...arguments) }

// NEW: Just add to config
'mouseenter',
```

### ✅ Infinite Extensibility
```html
<!-- Want hover effects? Just add to config -->
<div data-mouseenter="showTooltip" data-mouseleave="hideTooltip">
    Hover me
</div>

<!-- Want keyboard shortcuts? Just add to config -->
<div data-keydown="handleShortcut">
    Press keys
</div>

<!-- Want double-click? Just add to config -->
<button data-dblclick="advancedAction">
    Double-click me
</button>
```

### ✅ Dynamic Content Ready
```javascript
// Inject HTML with any event attribute - it just works!
app.innerHTML += `
    <button data-click="dynamicAction">
        Added at runtime
    </button>
    <input data-focus="trackFocus" data-blur="trackBlur">
`;

// No registration needed - event delegation handles it!
```

## Utility CSS classes

While developing a new app / component, skip CSS till the component is written and works.
These classes are scoped to `[data-yai-tabs]`, so they can only be used in components.

```css
.yp-3 { padding: var(--yai-tabs-padding-3); }
.yp-2 { padding: var(--yai-tabs-padding-2); }
.yp-1 { padding: var(--yai-tabs-padding-1); }
.yp-0 { padding: var(--yai-tabs-padding-0, 0); }
.ypb-0 { padding-bottom: var(--yai-tabs-padding-0, 0); }
.ypt-0 { padding-top: var(--yai-tabs-padding-top-0, 0); }
.ypx-0 { padding-left: var(--yai-tabs-padding-0, 0); padding-right: var(--yai-tabs-padding-0, 0); }
.ym-0 { margin: var(--yai-tabs-margin-0, 0); }
.ymb-0 { margin-bottom: var(--yai-tabs-margin-bottom-0, 0); }
[data-spaceless] { padding: 0; }
[data-uppercase] { text-transform: uppercase; }
[data-lowercase] { text-transform: lowercase; }
.text-nowrap { white-space: nowrap; }
.yai-grid { display: grid; }
.yai-flex { display: flex; }
.yai-flex-wrap { flex-wrap: wrap; }
.yai-gap-s { gap: var(--yai-tabs-gap-s, .4rem); }
.yai-gap-m { gap: var(--yai-tabs-gap-m, .75rem); }
.yai-gap-l { gap: var(--yai-tabs-gap-l, 1rem); }
.yai-align-center { align-items: center; }
.yai-justify-center { justify-content: center; }
.yai-justify-between { justify-content: space-between; }
.yai-text-center { text-align: center; }
```

## Performance Impact

**Zero Overhead:**
- Handler generation happens once at construction
- No runtime reflection or dynamic lookups
- Methods are created before `super()`, just like manual methods
- No additional event listeners added

**Example:**
```javascript
selector: {
    '#app': ['click', 'input', 'change', 'submit'],  // = 4 listeners
    '[data-focus]': ['focus'],                        // = N listeners (per element)
}
// Total: 4 + N listeners (where N = elements with data-focus at init)
```

**Key Insight:** Listener count scales with **config size**, not **DOM size**!


## Conclusion

1. Add event type to config → Handler auto-created
2. Add `data-{event}` to HTML → Attribute auto-recognized
3. Inject dynamic content → Event delegation handles it

**The entire app is event-delegated and ready for dynamic content from day one.**

