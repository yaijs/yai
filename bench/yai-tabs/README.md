# YaiTabs deep-tree profiler

`profile.mjs` is a manual jsdom attribution profiler for `tabs/dynamic/mega-tree-full-max.html`. It removes the fixture's intentional delays, recursively injects the real fragment, and reports JavaScript-visible DOM operations by method.

```bash
node bench/yai-tabs/profile.mjs 25
# Mirror max.html's deep-stress configuration.
node bench/yai-tabs/profile.mjs 50 --no-accessibility
```

Treat the millisecond value as jsdom-only. Parent hops, `contains()`, selector calls, and the listener count are the useful comparative signals. The profiler intentionally monkey-patches DOM and component prototypes, so it is never part of automated tests or production code.

## Chromium timing profiler

`profile-browser.mjs` runs the same recursive fixture in a real headless
Chromium instance. It reports browser switch time and Chrome layout/style/script
metric deltas; it does not replace the jsdom profiler's operation attribution.
Its handler time is synchronous JavaScript only; its click-to-frame time waits
for two animation frames and represents the user-visible browser result. It
serves repository files from an ephemeral loopback server and removes the
fixture's intentional loading delays.

```bash
npm run profile:browser -- 25 --no-accessibility
```

Each recursive injection and the Chrome DevTools protocol have a six-hour wait
budget by default. For an intentional unbounded exploration, disable that
guard explicitly:

```bash
npm run profile:browser -- 500 --no-accessibility --timeout=0
```

On Ubuntu installations where AppArmor blocks unprivileged user namespaces,
the script uses Chromium's local-development `--no-sandbox` fallback. Do not
reuse that launch option for an untrusted remote browser session.

Use `--timeout=<milliseconds>` when a shorter diagnostic timeout is useful.
