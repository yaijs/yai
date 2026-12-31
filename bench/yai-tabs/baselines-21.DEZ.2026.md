### 21. Dez 2026

## Post traversal optimization

The current source removes the duplicate `contains()` walk in
`YEH.calculateDOMDistance` and uses direct controller/content child lookups in
the hot tab-switch path. These figures are structural jsdom counters; compare
hops and selector calls, not the noisy wall-clock timing alone.

| Injections | DOM level | Deepest hops | Selectors | `contains()` | jsdom | Hops/level | ms/hop |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 47 | 1,223 | 6 | 3 | 16 ms | 26.0 | 0.0127 |
| 25 | 107 | 1,613 | 6 | 3 | 76 ms | 15.1 | 0.0474 |
| 200 | 807 | 12,113 | 6 | 3 | 5,878 ms | 15.0 | 0.4853 |

For comparison, the prior 25-loop baseline below measured 3,625 hops, 9
selector calls, and 4 `contains()` calls. At 200 injections it measured
27,250 hops, so the optimized 807-level path removes 55.6% of measured parent
hops. The root-click invariant improved from 87 to 37 hops. Larger jsdom runs
remain intentionally optional because they can take minutes and do not
represent browser wall-clock performance.

* **Fixed invariants:**
  - 3 native listeners, 4 `contains()`, 9 selectors, 7 `closest()`, root click = 87 hops / 2 ms.
* **Slope per 100 levels (~25 loops):**
  - ~3,375 hops on deepest click (with `--no-accessibility`).


# Warm up, 25 loops, 107 DOM level

`node bench/yai-tabs/profile.mjs 25 --no-accessibility`

```log
deepest click after 25 injections: 3625 parent hops, 4 contains(), 9 selector calls, 7 closest() — 75ms (jsdom)
YaiCore._getCached                           4 calls       1206 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls        806 hops        0 contains
YEH.findClosest                              4 calls        804 hops        0 contains
YaiTabs.openTab                              1 calls        403 hops        3 contains
YEH.calculateDOMDistance                     1 calls        400 hops        1 contains
YaiTabs._cleanupSiblingContainers            1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YaiTabs.isElementVisible                     1 calls          1 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

root click / subtree re-activation: 87 parent hops, 4 contains(), 9 selector calls, 7 closest() — 2ms (jsdom)
YaiTabs.openTab                              1 calls          8 hops        3 contains
YEH.calculateDOMDistance                     1 calls          5 hops        1 contains
YaiCore._getCached                           4 calls         34 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls         16 hops        0 contains
YEH.findClosest                              4 calls         14 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          5 hops        0 contains
YaiTabs.isElementVisible                     1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

tree: 7726 elements, 390 containers, max nesting 106 (level 107), 3 native listeners (accessibility disabled)
```

# More warm up, 100 loops, 407 DOM level

`bench/yai-tabs/profile.mjs 100 --no-accessibility`

```log
deepest click after 100 injections: 13750 parent hops, 4 contains(), 9 selector calls, 7 closest() — 1452ms (jsdom)
YaiCore._getCached                           4 calls       4581 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls       3056 hops        0 contains
YEH.findClosest                              4 calls       3054 hops        0 contains
YaiTabs.openTab                              1 calls       1528 hops        3 contains
YEH.calculateDOMDistance                     1 calls       1525 hops        1 contains
YaiTabs._cleanupSiblingContainers            1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YaiTabs.isElementVisible                     1 calls          1 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

root click / subtree re-activation: 87 parent hops, 4 contains(), 9 selector calls, 7 closest() — 2ms (jsdom)
YaiTabs.openTab                              1 calls          8 hops        3 contains
YEH.calculateDOMDistance                     1 calls          5 hops        1 contains
YaiCore._getCached                           4 calls         34 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls         16 hops        0 contains
YEH.findClosest                              4 calls         14 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          5 hops        0 contains
YaiTabs.isElementVisible                     1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

tree: 30001 elements, 1515 containers, max nesting 406 (level 407), 3 native listeners (accessibility disabled)
```

# Starting to sweat a little, 150 loops, 607 DOM level

`bench/yai-tabs/profile.mjs 150 --no-accessibility`

```log
node bench/yai-tabs/profile.mjs 150 --no-accessibility

deepest click after 150 injections: 20500 parent hops, 4 contains(), 9 selector calls, 7 closest() — 3335ms (jsdom)
YaiCore._getCached                           4 calls       6831 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls       4556 hops        0 contains
YEH.findClosest                              4 calls       4554 hops        0 contains
YaiTabs.openTab                              1 calls       2278 hops        3 contains
YEH.calculateDOMDistance                     1 calls       2275 hops        1 contains
YaiTabs._cleanupSiblingContainers            1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YaiTabs.isElementVisible                     1 calls          1 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

root click / subtree re-activation: 87 parent hops, 4 contains(), 9 selector calls, 7 closest() — 2ms (jsdom)
YaiTabs.openTab                              1 calls          8 hops        3 contains
YEH.calculateDOMDistance                     1 calls          5 hops        1 contains
YaiCore._getCached                           4 calls         34 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls         16 hops        0 contains
YEH.findClosest                              4 calls         14 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          5 hops        0 contains
YaiTabs.isElementVisible                     1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

tree: 44851 elements, 2265 containers, max nesting 606 (level 607), 3 native listeners (accessibility disabled)
```

# Starting to sweat a little, 200 loops, 807 DOM level

`bench/yai-tabs/profile.mjs 200 --no-accessibility`

```log
node bench/yai-tabs/profile.mjs 200 --no-accessibility

deepest click after 200 injections: 27250 parent hops, 4 contains(), 9 selector calls, 7 closest() — 6146ms (jsdom)
YaiCore._getCached                           4 calls       9081 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls       6056 hops        0 contains
YEH.findClosest                              4 calls       6054 hops        0 contains
YaiTabs.openTab                              1 calls       3028 hops        3 contains
YEH.calculateDOMDistance                     1 calls       3025 hops        1 contains
YaiTabs._cleanupSiblingContainers            1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YaiTabs.isElementVisible                     1 calls          1 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

root click / subtree re-activation: 87 parent hops, 4 contains(), 9 selector calls, 7 closest() — 2ms (jsdom)
YaiTabs.openTab                              1 calls          8 hops        3 contains
YEH.calculateDOMDistance                     1 calls          5 hops        1 contains
YaiCore._getCached                           4 calls         34 hops        0 contains
YaiTabs._setLastActiveTab                    1 calls         16 hops        0 contains
YEH.findClosest                              4 calls         14 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          5 hops        0 contains
YaiTabs.isElementVisible                     1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains

tree: 59701 elements, 3015 containers, max nesting 806 (level 807), 3 native listeners (accessibility disabled)
```


## After update

```log
node bench/yai-tabs/profile.mjs 200 --no-accessibility

deepest click after 200 injections: 12113 parent hops, 3 contains(), 6 selector calls, 7 closest() — 5878ms (jsdom)
YEH.findClosest                              4 calls       6054 hops        0 contains
YaiTabs.openTab                              1 calls       3028 hops        3 contains
YEH.calculateDOMDistance                     1 calls       3025 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YaiTabs.isElementVisible                     1 calls          1 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains
YEH.resolveHandler                           1 calls          0 hops        0 contains
YEH.findActionableTarget                     1 calls          0 hops        0 contains

root click / subtree re-activation: 37 parent hops, 3 contains(), 6 selector calls, 7 closest() — 2ms (jsdom)
YaiTabs.openTab                              1 calls          8 hops        3 contains
YEH.findClosest                              4 calls         14 hops        0 contains
YEH.calculateDOMDistance                     1 calls          5 hops        0 contains
YaiTabs._cleanupSiblingContainers            1 calls          5 hops        0 contains
YaiTabs.isElementVisible                     1 calls          3 hops        0 contains
YaiTabs._getControllerOpener                 1 calls          2 hops        0 contains
YEH._normalizeEventTarget                    6 calls          0 hops        0 contains
YEH.checkUserInteraction                     1 calls          0 hops        0 contains
YEH.calculateDistanceWithCache               1 calls          0 hops        0 contains
YEH.resolveMethodName                        1 calls          0 hops        0 contains
YEH.resolveHandler                           1 calls          0 hops        0 contains
YEH.findActionableTarget                     1 calls          0 hops        0 contains

tree: 59701 elements, 3015 containers, max nesting 806 (level 807), 3 native listeners (accessibility disabled)
deepest efficiency: 15.0 hops/level, 0.4853ms/hop
```

