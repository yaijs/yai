# YaiJS HTML demo and fixture inventory

This source inventory informed the examples-only organisation. The copies now live under the module directories listed below; source pages outside `docs/examples/` remain untouched.

## Migration rules

1. Keep the existing public URLs working. They are linked from the README, documentation, and likely external pages.
2. Keep complete, user-facing demo copies in `docs/examples/<class>/<scenario>/`.
3. Keep fetched HTML fragments at a stable runtime URL. A blank placeholder or a page containing a link is not a valid replacement for a `data-url` response.
4. Library source stays in its normal module location. For example, `utils/yai-util.js` remains the implementation; its showcase belongs at `docs/examples/yai-util/index.html`, optionally with a small `example.js` beside it.
5. `docs/examples/index.html` is the central showcase. It links to focused pages rather than duplicating their demonstrations.

## User-facing demos — safe candidates for a later move

| Current path | Purpose | Proposed canonical location | Legacy page strategy |
| --- | --- | --- | --- |
| `tabs/Example.html` | Main YaiTabs demo: nested components, dynamic content, styling, YEH patterns | `docs/examples/yai-tabs/overview/index.html` | Legacy page now links here |
| `tabs/Benchmark.html` | Recursive YaiTabs stress test | `docs/examples/yai-tabs/benchmark/index.html` | Legacy page now links here |
| `worker/Example.html` | YaiWorker self-calibrating progress demo | `docs/examples/yai-worker/index.html` | Legacy page now links here |
| `yeh/RadioActive-YEH.html` | YEH reactivity demonstration | `docs/examples/yeh/radioactive/index.html` | Legacy page now links here |
| `docs/utilities/yai-on-demand/README.md` | YaiOnDemand usage guide | `docs/examples/yai-on-demand/index.html` | Focused runnable demo |

## Runtime fixtures — do not turn into link placeholders

These documents are loaded as HTML content by YaiTabs. They are part of the tabs demonstration's runtime contract rather than catalog entries.

| Current path | Role | Recommended destination/strategy |
| --- | --- | --- |
| `tabs/dynamic/basic-yai-tabs.html` | Small dynamically fetched tabs fragment | Keep its URL, or serve a real redirect that preserves fetched HTML semantics |
| `docs/examples/yai-tabs/fixtures/basic-yai-tabs-nested.html` | Four-level nested Tabs response used by the overview's copy-paste demonstration | Keep as a real `data-url` response |
| `tabs/dynamic/dynamic-content-1.html` | Dynamic content fixture | Keep stable with the tabs demo fixtures |
| `tabs/dynamic/dynamic-content-2.html` | Dynamic content fixture | Keep stable with the tabs demo fixtures |
| `tabs/dynamic/dynamic-content-3.html` | Dynamic content fixture | Keep stable with the tabs demo fixtures |
| `tabs/dynamic/mega-tree-full.html` | Recursive stress-test fixture | Keep stable with the benchmark fixtures |
| `tabs/dynamic/mega-tree-full-max.html` | Maximum recursive stress-test fixture and profiler input | Keep stable with the benchmark fixtures |

The examples copies now live in `docs/examples/yai-tabs/fixtures/`. Their explicit `data-url` paths were updated only inside the examples copies. The original fixture paths remain unchanged.

## Central showcase shape

```text
docs/examples/
├── index.html                       # catalogue application
├── content/
│   ├── examples.html                 # nested category for compact experiments
│   └── examples/hooks.html           # markup-only, fetched Hooks example
├── modules/hooks-example.js          # imported on demand by the Hooks panel
├── yai-tabs/
│   ├── overview/index.html
│   ├── benchmark/index.html
│   └── fixtures/                    # runtime HTML responses for copied Tabs pages
├── yeh/radioactive/index.html
├── yai-worker/index.html
├── yai-toggle/index.html
├── yai-on-demand/
│   ├── index.html
│   └── content/remote.html          # real data-url response
├── yai-input-utils/index.html
└── yai-util/index.html              # future focused utility showcase
```

The catalog should stay an index, not a second all-in-one mega-demo. Each class gets one focused overview page; additional scenarios get their own subdirectory when they become numerous.

## Link migration status

- The README, documentation index, component guides, and package demo command
  point to the central examples catalogue and focused example directories.
- The Tabs overview and benchmark examples link to each other inside that
  catalogue.
- The original standalone files remain as source copies and can retain their
  local cross-links until they are replaced with redirect placeholders.
