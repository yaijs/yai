import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanupDOM, createMockContainer} from './setup.js';

// Mock YEH for testing
class MockYEH {
  constructor(selectors, aliases, config) {
    this.selectors = selectors;
    this.aliases = aliases;
    this.config = config;
  }
  emit() {}
  on() {}
  subscribe() {}
  dispatch() {}
  destroy() {}
  _executeHook() {}
  hook() {}
}

global.YEH = MockYEH;

// Import YaiCore
const YaiCorePath = '../yai-core.js';
const YaiCore = (await import(YaiCorePath)).default || (await import(YaiCorePath)).YaiCore;

describe('YaiCore', () => {
  let container;

  beforeEach(() => {
    cleanupDOM();
    container = createMockContainer();
  });

  afterEach(() => {
    cleanupDOM();
  });

  describe('Initialization', () => {
    it('should create instance with default config', () => {
      const core = new YaiCore();

      expect(core).toBeDefined();
      expect(core.config).toBeDefined();
      expect(core.config.dynamicContent).toBe(true);
      expect(core.config.autoAccessibility).toBe(true);
    });

    it('should merge custom config with defaults', () => {
      const core = new YaiCore({
        dynamicContent: false,
        customOption: 'test',
      });

      expect(core.config.dynamicContent).toBe(false);
      expect(core.config.customOption).toBe('test');
      expect(core.config.autoAccessibility).toBe(true); // default preserved
    });

    it('disables DOM lifecycle events by default', () => {
      const core = new YaiCore();

      expect(core.config.lifecycle.domEvents).toBe(false);
    });

    it('allows DOM lifecycle events to be enabled explicitly', () => {
      const core = new YaiCore({
        lifecycle: {domEvents: true},
      });

      expect(core.config.lifecycle.domEvents).toBe(true);
    });
  });

  describe('Debounce helper', () => {
    it('coalesces repeated calls under one key and preserves the core context', () => {
      vi.useFakeTimers();
      const core = new YaiCore();
      const callback = vi.fn();

      core.debounce(callback, 40, 'core-debounce-regression');
      core.debounce(callback, 40, 'core-debounce-regression');
      vi.advanceTimersByTime(40);

      expect(callback).toHaveBeenCalledOnce();
      expect(callback).toHaveBeenCalledWith('core-debounce-regression');
      expect(callback.mock.contexts[0]).toBe(core);
      vi.useRealTimers();
    });
  });

  describe('Query route promotion', () => {
    it('moves a valid encoded route into the hash without dropping other query parameters', () => {
      const originalUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      history.replaceState(null, '', '?theme=light&yaiq=examples%3Dexamples%26examples-sandbox%3Dhooks');

      expect(YaiCore.promoteQueryRouteToHash()).toBe(true);
      expect(window.location.search).toBe('?theme=light');
      expect(window.location.hash).toBe('#examples=examples&examples-sandbox=hooks');
      expect(YaiCore.promoteQueryRouteToHash()).toBe(false);

      history.replaceState(null, '', originalUrl);
    });
  });

  describe('Dynamic content safety', () => {
    it('rejects protocol-relative URLs while allowing root-relative URLs', () => {
      const core = new YaiCore();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      expect(core._validateUrl('/content/panel.html')).toBe(true);
      expect(core._validateUrl('//example.com/panel.html')).toBe(false);

      warn.mockRestore();
    });

    it('runs contentLoaded once after a successful dynamic load', async () => {
      const contentLoaded = vi.fn();
      const core = new YaiCore({callable: {contentLoaded}});
      container.innerHTML = '<section id="content"></section>';
      const target = document.createElement('button');
      const fetchMock = vi.fn().mockResolvedValue({ok: true, text: async () => '<p>Loaded</p>'});
      vi.stubGlobal('fetch', fetchMock);

      await core._loadContent('/content/panel.html', '#content', container, false, target);

      expect(fetchMock).toHaveBeenCalledOnce();
      expect(contentLoaded).toHaveBeenCalledOnce();
      vi.unstubAllGlobals();
    });

    it('settles a request cancelled during its pre-fetch delay', async () => {
      const contentSettled = vi.fn();
      const core = new YaiCore({callable: {contentSettled}});
      container.innerHTML = '<section id="content"></section>';
      const target = document.createElement('button');
      target.setAttribute('data-delay', '1000');
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const loading = core._loadContent('/content/panel.html', '#content', container, false, target);
      expect(core.cancelContentLoad(container)).toBe(true);
      await loading;

      expect(fetchMock).not.toHaveBeenCalled();
      expect(contentSettled).toHaveBeenCalledWith(expect.objectContaining({aborted: true}), core);
      expect(core._fetchControllers.has(container)).toBe(false);
      vi.unstubAllGlobals();
    });
  });

  describe('Security - Prototype Pollution Protection', () => {
    it('should reject __proto__ in config', () => {
      const maliciousConfig = JSON.parse('{"__proto__": {"polluted": true}}');

      const core = new YaiCore(maliciousConfig);

      expect(Object.prototype.polluted).toBeUndefined();
    });

    it('should reject constructor in config', () => {
      const core = new YaiCore({
        constructor: { malicious: true },
      });

      // Should not pollute
      expect(core.config.constructor.malicious).toBeUndefined();
    });

    it('should safely merge nested objects', () => {
      const config1 = { nested: { safe: true } };
      const config2 = { nested: { __proto__: { polluted: true } } };

      const merged = YaiCore.deepMerge(config1, config2);

      expect(Object.prototype.polluted).toBeUndefined();
      expect(merged.nested.safe).toBe(true);
    });
  });

  describe('Deep Merge', () => {
    it('should deep merge objects correctly', () => {
      const target = {
        a: 1,
        b: { c: 2, d: 3 },
      };

      const source = {
        b: { d: 4, e: 5 },
        f: 6,
      };

      const result = YaiCore.deepMerge(target, source);

      expect(result.a).toBe(1);
      expect(result.b.c).toBe(2);
      expect(result.b.d).toBe(4);
      expect(result.b.e).toBe(5);
      expect(result.f).toBe(6);
    });

    it('should not merge arrays (replace instead)', () => {
      const target = { arr: [1, 2, 3] };
      const source = { arr: [4, 5] };

      const result = YaiCore.deepMerge(target, source);

      expect(result.arr).toEqual([4, 5]);
    });

    it('should handle null/undefined sources', () => {
      const target = { a: 1 };

      expect(YaiCore.deepMerge(target, null)).toEqual(target);
      expect(YaiCore.deepMerge(target, undefined)).toEqual(target);
    });
  });

  describe('Event Handler Factory', () => {
    it('should create YEH instance', () => {
      const core = new YaiCore();

      const selectors = {
        '.button': ['click'],
      };

      const aliases = {
        click: { open: 'openTab' },
      };

      const handler = core.createEventHandler(selectors, aliases);

      expect(handler).toBeDefined();
      expect(core.events).toBeDefined();
    });

    it('should merge event config with defaults', () => {
      const core = new YaiCore({
        events: {
          enableDistanceCache: true,
        },
      });

      const handler = core.createEventHandler({}, {}, {
        autoTargetResolution: true,
      });

      expect(handler.config.enableDistanceCache).toBe(true);
      expect(handler.config.autoTargetResolution).toBe(true);
    });
  });

  describe('DOM Caching', () => {
    it('should cache querySelector results', () => {
      container.innerHTML = '<div id="test">Test</div>';

      const core = new YaiCore();

      // First query - cache miss
      const result1 = core._getCached('#test');

      // Second query - cache hit
      const result2 = core._getCached('#test');

      expect(result1).toBe(result2);
      expect(core._cacheStats.hits).toBeGreaterThan(0);
    });

    it('should skip caching for :scope selectors', () => {
      container.innerHTML = '<div class="parent"><div class="child"></div></div>';

      const core = new YaiCore();
      const parent = container.querySelector('.parent');

      // :scope selectors should not be cached
      core._getCached(':scope > .child', { scope: parent });

      expect(core._cacheStats.hits).toBe(0);
    });

    it('should refresh cache when requested', () => {
      container.innerHTML = '<div id="test">Original</div>';

      const core = new YaiCore();

      const result1 = core._getCached('#test');
      expect(result1.textContent).toBe('Original');

      // Change DOM - old element is removed, cache auto-invalidates
      container.innerHTML = '<div id="test">Changed</div>';

      // Cache detects old element is disconnected, re-queries automatically
      const result2 = core._getCached('#test');
      expect(result2.textContent).toBe('Changed');

      // With refresh - forces fresh query
      const result3 = core._getCached('#test', { refresh: true });
      expect(result3.textContent).toBe('Changed');
    });

    it('should support querySelectorAll', () => {
      container.innerHTML = `
        <div class="item">1</div>
        <div class="item">2</div>
        <div class="item">3</div>
      `;

      const core = new YaiCore();

      const items = core._getCached('.item', { multiple: true });

      expect(items.length).toBe(3);
    });

    it('invalidates a cached NodeList when one cached match is removed', () => {
      container.innerHTML = '<div class="item">1</div><div class="item">2</div><div class="item">3</div>';
      const core = new YaiCore();
      const cached = core._getCached('.item', { multiple: true });

      cached[1].remove();
      const current = core._getCached('.item', { multiple: true });

      expect(current).not.toBe(cached);
      expect(current).toHaveLength(2);
      expect([...current].every(element => element.isConnected)).toBe(true);
    });
  });

  describe('Helper Methods', () => {
    it('should generate unique IDs', () => {
      const id1 = YaiCore.generateId();
      const id2 = YaiCore.generateId();

      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
    });

    it('should generate IDs with custom prefix', () => {
      const id = YaiCore.generateId('custom');

      expect(id).toContain('custom-');
    });
  });

  describe('Event Emission', () => {
    it('dispatches one lifecycle name to hooks and optional DOM events', () => {
      const hook = vi.fn();
      const core = new YaiCore({
        callable: {beforeInit: hook},
        lifecycle: {domEvents: true},
      });
      const eventName = `${core.config.dispatchName}.beforeInit`;
      let payload = null;

      document.addEventListener(eventName, event => { payload = event.detail; }, {once: true});

      core.dispatchLifecycle('beforeInit', {test: true});

      expect(hook).toHaveBeenCalledWith(expect.objectContaining({test: true, context: core}), core);
      expect(payload).toBe(hook.mock.calls[0][0]);
    });

    it('does not expose DOM lifecycle events unless explicitly enabled', () => {
      const core = new YaiCore();
      const listener = vi.fn();
      document.addEventListener(`${core.config.dispatchName}.beforeInit`, listener);

      core.dispatchLifecycle('beforeInit');

      expect(listener).not.toHaveBeenCalled();
      document.removeEventListener(`${core.config.dispatchName}.beforeInit`, listener);
    });
  });

  describe('Hook System', () => {
    it('normalizes single and array callables before the event hub exists', () => {
      const single = vi.fn(() => 'single');
      const first = vi.fn(() => 'first');
      const second = vi.fn(() => 'second');
      const core = new YaiCore({
        callable: {contentSettled: single, contentReady: [first, null, second]}
      });

      expect(core._executeHook('contentSettled', {})).toBe('single');
      expect(core._executeHook('contentReady', {})).toEqual(['first', 'second']);
      expect(single).toHaveBeenCalledOnce();
      expect(first).toHaveBeenCalledOnce();
      expect(second).toHaveBeenCalledOnce();
    });

    it('appends pre-hub hooks using the normalized callable shape', () => {
      const first = vi.fn();
      const second = vi.fn();
      const core = new YaiCore({callable: {contentSettled: first}});

      core.hook('contentSettled', second);
      core._executeHook('contentSettled', {});

      expect(first).toHaveBeenCalledOnce();
      expect(second).toHaveBeenCalledOnce();
    });

    it('should execute hooks when defined', () => {
      let hookCalled = false;

      const core = new YaiCore({
        callable: {
          contentSettled: (context) => {
            hookCalled = true;
            return context;
          },
        },
      });

      core._executeHook('contentSettled', { test: true });

      expect(hookCalled).toBe(true);
    });

    it('rejects the removed callbacks alias', () => {
      const hook = vi.fn();
      expect(() => new YaiCore({callbacks: {contentReady: hook}}))
        .toThrow('"callbacks" was removed; use "callable" instead.');
    });

    it('rejects retired lifecycle aliases', () => {
      expect(() => new YaiCore({callable: {afterLoad: vi.fn()}}))
        .toThrow('lifecycle hook "afterLoad" was removed');
      expect(() => new YaiCore({callable: {loadingContent: vi.fn()}}))
        .toThrow('lifecycle hook "loadingContent" was removed');
    });

    it('should pass context and instance to hooks', () => {
      let receivedContext = null;
      let receivedInstance = null;

      const core = new YaiCore({
        callable: {
          contentReady: (context, instance) => {
            receivedContext = context;
            receivedInstance = instance;
          },
        },
      });

      const testContext = { url: 'test.html' };
      core._executeHook('contentReady', testContext); // Use default instance (core)

      expect(receivedContext).toBe(testContext);
      expect(receivedInstance).toBe(core);
    });

    it('should return hook result', () => {
      const core = new YaiCore({
        callable: {
          sanitizeHtml: (context) => {
            return 'sanitized: ' + context.html;
          },
        },
      });

      // Execute hook and capture return value
      const result = core._executeHook('sanitizeHtml', { html: '<script>alert(1)</script>' });

      expect(result).toBe('sanitized: <script>alert(1)</script>');
    });

    it('should handle missing hooks gracefully', () => {
      const core = new YaiCore();

      const result = core._executeHook('nonexistentHook', {});

      expect(result).toBeUndefined();
    });
  });

  describe('Hash Routing', () => {
    it('should parse hash parameters', () => {
      window.location.hash = '#key1=value1&key2=value2';

      const core = new YaiCore();
      const params = core.parseHash();

      expect(params.key1).toBe('value1');
      expect(params.key2).toBe('value2');
    });

    it('should handle empty hash', () => {
      window.location.hash = '';

      const core = new YaiCore();
      const params = core.parseHash();

      expect(params).toEqual({});
    });

    it('should decode URI components', () => {
      window.location.hash = '#key=hello%20world';

      const core = new YaiCore();
      const params = core.parseHash();

      expect(params.key).toBe('hello world');
    });

    it('should update hash from routeMap', () => {
      const core = new YaiCore();
      core.routeMap = new Map([
        ['main-tabs', '1'],
        ['nested-tabs', '2'],
      ]);

      core.updateHash();

      const hash = window.location.hash.slice(1);
      expect(hash).toContain('main-tabs=1');
      expect(hash).toContain('nested-tabs=2');
    });

    it('should clear hash when routeMap is empty', () => {
      window.location.hash = '#something=here';

      const core = new YaiCore();
      core.routeMap = new Map();

      core.updateHash();

      expect(window.location.hash).toBe('');
    });
  });

  describe('Lifecycle cleanup', () => {
    it('handles null-prototype callable config when generating custom hooks', () => {
      const core = new YaiCore();
      core.config.callable = Object.create(null);

      expect(() => core._generateCallableHooks(['mousedown'])).not.toThrow();
      expect(core.config.callable.eventMousedown).toBeNull();
    });

    it('keeps globalMouseWatch available regardless of callback configuration', () => {
      const core = new YaiCore({callable: {globalMouseWatch: null}});
      const events = core.createEventHandler({document: ['mousemove']}, {});

      expect(events.methods.globalMouseWatch).toEqual(expect.any(Function));
      core.destroy();
    });

    it('releases event, fetch, DOM-cache, and processing state exactly once', () => {
      const afterDestroy = vi.fn();
      const core = new YaiCore({callable: {afterDestroy}});
      const eventHub = {destroy: vi.fn(), dispatch: vi.fn()};
      const controller = {abort: vi.fn()};
      core.events = eventHub;
      core._fetchControllers.set('request', controller);
      core._domCache.set('element', document.createElement('div'));
      core.processingContainers.add(document.body);
      core.isProcessing = true;

      expect(core.destroy()).toBe(core);
      expect(eventHub.destroy).toHaveBeenCalledOnce();
      expect(controller.abort).toHaveBeenCalledOnce();
      expect(core.events).toBeNull();
      expect(core._fetchControllers.size).toBe(0);
      expect(core._domCache.size).toBe(0);
      expect(core.processingContainers.size).toBe(0);
      expect(core.isProcessing).toBe(false);
      expect(afterDestroy).toHaveBeenCalledOnce();

      core.destroy();
      expect(eventHub.destroy).toHaveBeenCalledOnce();
      expect(controller.abort).toHaveBeenCalledOnce();
    });
  });

  describe('User Preferences', () => {
    it('should detect user preferences', () => {
      const prefs = YaiCore.getUserPreferences(); // Static method

      expect(prefs).toBeDefined();
      expect(typeof prefs.touchDevice).toBe('boolean');
      expect(typeof prefs.reduceMotion).toBe('boolean');
      expect(typeof prefs.highContrast).toBe('boolean');
      expect(['dark', 'light']).toContain(prefs.colorScheme);
    });
  });

  describe('Processing State', () => {
    it('should track processing state', () => {
      const core = new YaiCore();
      core.createEventHandler({}, {});

      expect(core.isProcessing).toBe(false);

      const mockContainer = document.createElement('div');
      core._setProcessingState(mockContainer, true);

      expect(core.isProcessing).toBe(true);
      expect(core.processingContainers.has(mockContainer)).toBe(true);
    });

    it('should emit processing events', () => {
      const core = new YaiCore({lifecycle: {domEvents: true}});
      core.createEventHandler({}, {});

      let startEmitted = false;
      let endEmitted = false;

      const onStart = () => {
        startEmitted = true;
      };

      const onEnd = () => {
        endEmitted = true;
      };
      document.addEventListener(`${core.config.dispatchName}.processingStart`, onStart);
      document.addEventListener(`${core.config.dispatchName}.processingEnd`, onEnd);

      const mockContainer = document.createElement('div');
      document.body.append(mockContainer);

      core._setProcessingState(mockContainer, true);
      expect(startEmitted).toBe(true);

      core._setProcessingState(mockContainer, false);
      expect(endEmitted).toBe(true);

      document.removeEventListener(`${core.config.dispatchName}.processingStart`, onStart);
      document.removeEventListener(`${core.config.dispatchName}.processingEnd`, onEnd);
      mockContainer.remove();
      core.destroy();
    });
  });

  describe('Content Height Guard', () => {
    it('does nothing unless a height guard selector is configured', () => {
      const content = document.createElement('div');
      Object.defineProperty(content, 'offsetHeight', {configurable: true, value: 240});
      document.body.append(content);

      new YaiCore()._preserveContentHeight();

      expect(content.style.getPropertyValue('--yai-tabs-content-guard-height')).toBe('');
    });
  });

  describe('Fetch Abort Controllers', () => {
    it('should create abort controller for fetch', () => {
      const core = new YaiCore();
      const mockContainer = document.createElement('div');

      core._fetchControllers.set(mockContainer, new AbortController());

      expect(core._fetchControllers.has(mockContainer)).toBe(true);
    });

    it('should cancel fetch on abort', () => {
      const core = new YaiCore();
      const mockContainer = document.createElement('div');

      const controller = new AbortController();
      core._fetchControllers.set(mockContainer, controller);

      let aborted = false;
      controller.signal.addEventListener('abort', () => {
        aborted = true;
      });

      core._cancelFetch(mockContainer);

      expect(aborted).toBe(true);
      expect(core._fetchControllers.has(mockContainer)).toBe(false);
      expect(core.cancelContentLoad(mockContainer)).toBe(false);
    });
  });
});
