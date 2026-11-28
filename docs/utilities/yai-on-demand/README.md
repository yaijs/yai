# YaiOnDemand

`YaiOnDemand` runs application code when a marked content root is explicitly
activated by YaiTabs or YaiToggle. It has no observer, polling loop, startup
scan, or listener of its own.

```js
import {YaiOnDemand} from '@yaijs/core/on-demand';

YaiOnDemand.register('media.sources', ({element}) => {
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

For `data-url`, Tabs fetches and injects the response first, restores the active
panel, then runs the callback. If the user leaves before it becomes active, the
callback does not run.

Callbacks run once per root by default. Use `data-yai-on-demand-mode="always"`
for refreshed/append content, or replace the marked root. Markers inside loaded
HTML are not scanned; put the marker on the panel root or call
`YaiOnDemand.run(root)` explicitly.

Async callbacks receive an `AbortSignal`. Use it with `fetch`, check it directly
before DOM writes, and make non-cooperative widget mounting idempotent. Treat
all DOM data attributes as untrusted input.
