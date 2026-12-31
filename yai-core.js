"use strict";

import {YEH} from './yeh/yeh.js';

/**
 * YaiCore - Foundation class for all Yai components
 * Provides shared utilities, event handler factory, and common patterns
 *
 * @method debounce           this.events.debounce
 * @method throttle           this.events.throttle
 * @method resolveMethodName  this.events.resolveMethodName
 */
class YaiCore {
    constructor(customConfig = {}) {
        const retiredConfigKeys = {
            callbacks: 'callable',
            emitable: 'lifecycle.domEvents',
        };
        for (const [retired, replacement] of Object.entries(retiredConfigKeys)) {
            if (Object.prototype.hasOwnProperty.call(customConfig, retired)) {
                throw new Error(`YaiCore: "${retired}" was removed; use "${replacement}" instead.`);
            }
        }
        const retiredLifecycleNames = ['afterLoad', 'loadingContent'];
        for (const name of retiredLifecycleNames) {
            if (Object.prototype.hasOwnProperty.call(customConfig.callable || {}, name)) {
                throw new Error(`YaiCore: lifecycle hook "${name}" was removed; use a current canonical lifecycle name.`);
            }
        }
        if (customConfig.tabSwitchHeightGuard != null
            && typeof customConfig.tabSwitchHeightGuard !== 'string') {
            throw new TypeError('YaiCore: "tabSwitchHeightGuard" must be a CSS selector string or null.');
        }

        // Shared configuration with sensible defaults
        const baseConfig = this.getDefaultConfig();

        this.config = baseConfig;

        this._safeShallowMerge(this.config, customConfig);

        /**
         * Shared state management
         */
        this.isProcessing = false;
        this.processingContainers = new Set();

        /**
         * Fetch abort controllers for dynamic content loading
         */
        this._fetchControllers = new Map();

        /**
         * High-performance DOM element cache - direct implementation
         */
        this._domCache = new Map();
        this._cacheStats = {
            hits: 0,
            misses: 0,
            totalQueries: 0
        };

        /**
         * Event handler will be created by factory method
         */
        this.events = null;
        this._isDestroyed = false;
        this._pendingHooks = [];
    }

    /**
     * Default configuration shared across all Yai components
     */
    getDefaultConfig() {
        return {
            // Enable fetching URLs using `data-url` attribute on tab opener button.
            dynamicContent: true,
            errorPlaceholder: 'Failed to load content',
            // Optional exact selector for one layout owner whose direct content
            // receives the temporary tab-switch height guard.
            tabSwitchHeightGuard: null,

            // HTML sanitization - configurable list of elements to remove
            dangerousElements: ['script', 'object', 'embed', 'link[rel="import"]'],

            // Accessibility
            autoAccessibility: true,

            // Common selectors (can be overridden)
            selectors: {
                active: 'active',
                isLoading: 'yai-loading',
            },

            // Event system defaults
            events: {
                autoTargetResolution: true,
                enableDistanceCache: false,
                actionableAttributes: ['data-yai-action'],
                actionableClasses: [],
                actionableTags: [],
                setListener: null,
            },

            // Dispatch
            dispatchName: 'yai.component',
            lifecycle: {
                // Hooks are always local and synchronous. DOM CustomEvents are
                // opt-in because bubbling them is only useful for integrations.
                domEvents: false,
            },

            // Lifecycle callback hooks for eventListeners
            callable: {
                // Event hub, configurable listeners
                // in tabs, where devs can hook in
                eventClick: null,
                eventKeydown: null,
                eventHashchange: null,
                // Essential hooks only
                routeLoading: null,     // On hash change, while opening tabs based on location.hash
                routeLoaded: null,      // When hash-based routing completes, remove page loader
                globalMouseWatch: null, // Hook for Mouse events on defined element
                afterInit: null,
                contentLoading: null,   // When dynamic content fetch starts (show loading UI)
                contentPostLoading: null, // After Dynamic content is injected, but still is loading
                contentLoaded: null,    // When dynamic content has loaded successfully
                contentSettled: null,   // When loading ends, including errors or aborts
                validateUrl: null,      // Custom URL validation for dynamic content loading
                sanitizeHtml: null,     // Custom HTML sanitization for dynamic content
                contentReady: null,     // When content is ready for animation
                tabClicked: null,       // When a tab button gets clicked
                removingActiveContent: null,
            },
        };
    }

    /**
     * Static list of events that don't need data-attributes for auto-generation
     * These events are naturally captured through event delegation
     * Based on YEH's passiveEvents list + keyboard/mouse/focus events
     */
    static getSkipAutoGenerateEvents() {
        return [
            // Window/passive events
            'scroll', 'touchstart', 'touchmove', 'touchend', 'touchcancel',
            'wheel', 'mousewheel', 'pointermove', 'pointerenter', 'pointerleave',
            'resize', 'orientationchange', 'load', 'beforeunload', 'unload', 'hashchange',
            // Keyboard events (naturally captured)
            'keydown', 'keyup', 'keypress',
            // Mouse events (naturally captured)
            'mousedown', 'mousemove', 'mouseup', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
            // Focus events (naturally captured)
            'focus', 'blur', 'focusin', 'focusout'
        ];
    }

    /**
     * Factory method to create Yai Event Hub with component-specific config
     * @param {Object} selectors - Event listener selectors
     * @param {Object} aliases - Event method aliases
     * @param {Object} options - Additional event handler options
     * @returns {YEH} Configured event handler instance
     */
    createEventHandler(selectors, aliases, options = {}) {
        const eventOptions = this.deepMerge(this.config.events, options);

        // Default event types required for tabs functionality
        const defaultEvents = ['click', 'keydown', 'hashchange'];

        // Extract event types from selectors (first parameter, not eventOptions!)
        const configuredEvents = this._extractEventTypes(selectors);

        // Find custom events
        const customEvents = configuredEvents.filter(event => !defaultEvents.includes(event));

        // Auto-generate callable hooks for custom events
        this._generateCallableHooks(customEvents);

        // Auto-generate method handlers for custom events if not provided
        this._generateMethodHandlers(customEvents, options);

        // Auto-generate data-attributes for all configured events
        this._autoGenerateActionableAttributes(configuredEvents, eventOptions);

        const methods = {
            click:      { handleClick: (...args) => this.handleEventProxy(...args) },
            keydown:    { handleKeydown: (...args) => this.handleKeydown(...args) },
            hashchange: { handleHashchange: (...args) => this.handleHashchange(...args) },
        };

        if (options.methods) {
            this._safeShallowMerge(methods, options.methods);
        }

        // Keep the bridge available regardless of whether a callback
        // is configured; global mouse listeners resolve this method by name.
        methods.globalMouseWatch = (...args) => this.globalMouseWatch(...args);

        const finalOptions = {
            ...eventOptions,
            ...options,
            callable: {
                ...this.config.callable,
                ...(options.callable || {}),
            },
            actionableAttributes: eventOptions.actionableAttributes,
            methods: methods,
            enableHandlerValidation: true
        };

        this.events = new YEH(selectors, aliases, finalOptions);

        for (const {hookName, callback} of this._pendingHooks) {
            this.events.hook(hookName, callback, this.events);
        }

        this._pendingHooks.length = 0;

        return this.events;
    }

    /**
     * Global Mouse/Touch Watcher - Universal Event Bridge
     *
     * Centralized hook for global mouse/touch events. Enables cross-component
     * coordination, drag cancellation, and stuck state recovery.
     *
     * See TypeScript definitions (yai-core.d.ts) for full documentation.
     *
     * @param {MouseEvent|TouchEvent} event - The original DOM event
     * @param {Element} target - The event target element
     * @param {Element} container - The closest component container element
     */
    globalMouseWatch(event, target, container) {
        this.dispatchLifecycle('globalMouseWatch', {event, target, container});
    }

    // Helper method to extract event types from setListener config
    _extractEventTypes(setListener) {
        const events = new Set();

        for (const selector in setListener) {
            const listeners = setListener[selector];

            listeners.forEach(listener => {
                if (typeof listener === 'string') {
                    events.add(listener);
                } else if (listener.type) {
                    events.add(listener.type);
                }
            });
        }

        return Array.from(events);
    }

    _isDangerousKey(key) {
        const dangerous = ['__proto__', 'constructor', 'prototype'];
        return dangerous.includes(key);
    }

    // Generate callable hooks for custom events
    _generateCallableHooks(customEvents) {
        customEvents.forEach(eventType => {
            if (this._isDangerousKey(eventType)) return;

            const callableName = `event${this._capitalize(eventType)}`;

            // Only add if not already defined
            if (!Object.prototype.hasOwnProperty.call(this.config.callable, callableName)) {
                this.config.callable[callableName] = null;
            }
        });
    }

    // Generate default method handlers for custom events if not provided
    _generateMethodHandlers(customEvents, options) {
        if (!options.methods) {
            options.methods = {};
        }

        customEvents.forEach(eventType => {
            if (this._isDangerousKey(eventType)) return;

            const methodName = `handle${this._capitalize(eventType)}`;

            // Only add default handler if not already provided
            if (!options.methods[eventType] || !options.methods[eventType][methodName]) {
                if (!options.methods[eventType]) {
                    options.methods[eventType] = {};
                }
                options.methods[eventType][methodName] = (...args) => {
                    const [event, target, container] = args;
                    const action = target.dataset[eventType]
                        || (this.config.events?.sharedActions
                            ? target.dataset.action || target.dataset.handler || null
                            : null);
                    // A delegated listener commonly lives on body. Components
                    // should still expose their nearest root as hook scope.
                    const componentContainer = this.config.rootSelector
                        ? this.events?.findClosest(target, this.config.rootSelector) || container
                        : container;

                    this.dispatchLifecycle(`event${this._capitalize(eventType)}`, {
                        event, target, container: componentContainer, action,
                    });
                };
            }
        });
    }

    // Auto-generate data-attributes for configured events
    _autoGenerateActionableAttributes(configuredEvents, eventOptions) {
        // Get skip list from static method (can be checked via YaiCore.getSkipAutoGenerateEvents())
        const skipEvents = YaiCore.getSkipAutoGenerateEvents();

        const autoAttributes = configuredEvents
            .filter(eventType => !skipEvents.includes(eventType))
            .map(eventType => `data-${eventType}`);

        // Merge: manual actionableAttributes + auto-generated + customAttributes
        if (!eventOptions.actionableAttributes) {
            eventOptions.actionableAttributes = [];
        }

        const customAttributes = eventOptions.customAttributes || [];

        eventOptions.actionableAttributes = [
            ...new Set([
                ...eventOptions.actionableAttributes,
                ...autoAttributes,
                ...customAttributes
            ])
        ];
    }

    // Utility to capitalize event names (mouseenter -> Mouseenter)
    _capitalize(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    /**
     * Safe shallow merge without prototype pollution risk
     */
    _safeShallowMerge(target, source) {
        if (!source || typeof source !== 'object') return;

        for (const key in source) {
            if (Object.prototype.hasOwnProperty.call(source, key) &&
                key !== '__proto__' &&
                key !== 'constructor' &&
                key !== 'prototype') {
                target[key] = source[key];
            }
        }
    }

    /**
     * Deep merge utility for configuration objects
     */
    deepMerge(target, source) {
        return YaiCore.deepMerge(target, source);
    }

    /**
     * Static deep merge utility for configuration objects
     */
    static deepMerge(target, source) {
        // Handle null/undefined sources
        if (source == null || typeof source !== 'object') {
            return target;
        }

        // Always start with a fresh object or use existing target
        const result = target && typeof target === 'object' ? Object.create(null) : {};

        // Copy target properties safely if target is an object
        if (target && typeof target === 'object') {
            for (const key in target) {
                if (Object.prototype.hasOwnProperty.call(target, key) &&
                    key !== '__proto__' &&
                    key !== 'constructor' &&
                    key !== 'prototype') {
                    result[key] = target[key];
                }
            }
        }

        // Merge source properties safely
        for (const key in source) {
            // Skip dangerous keys and prototype properties
            if (!Object.prototype.hasOwnProperty.call(source, key) ||
                key === '__proto__' ||
                key === 'constructor' ||
                key === 'prototype') {
                continue;
            }

            const sourceVal = source[key];
            const targetVal = result[key];

            // Only merge if both values are plain objects (not arrays, not null)
            if (sourceVal && typeof sourceVal === 'object' &&
                !Array.isArray(sourceVal) &&
                targetVal && typeof targetVal === 'object' &&
                !Array.isArray(targetVal)) {
                // Recursive merge for objects
                result[key] = YaiCore.deepMerge(targetVal, sourceVal);
            } else {
                result[key] = sourceVal;
            }
        }

        return result;
    }

    /**
     * Create a safe copy of configuration by removing prototype pollution vectors
     * @param {Object} config - Configuration object to sanitize
     * @returns {Object} - Safe configuration copy
     */
    _safeCopyConfig(config) {
        if (!config || typeof config !== 'object' || Array.isArray(config)) {
            return {};
        }

        const safeConfig = Object.create(null);

        for (const key in config) {
            // Skip prototype properties and dangerous keys
            if (!Object.prototype.hasOwnProperty.call(config, key) ||
                key === '__proto__' ||
                key === 'constructor' ||
                key === 'prototype') {
                continue;
            }

            const value = config[key];

            // Recursively sanitize nested objects (but avoid circular references)
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                safeConfig[key] = this._safeCopyConfig(value);
            } else {
                safeConfig[key] = value;
            }
        }

        return safeConfig;
    }

    /**
     * Generate unique IDs for components
     */
    static generateId(prefix = 'yai') {
        return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    }

    /**
     * Get element(s) with caching
     * @param {string} selector - CSS selector
     * @param {Object} options - Query options
     * @param {boolean} options.multiple - Return all matches (querySelectorAll)
     * @param {boolean} options.refresh - Force fresh DOM query
     * @param {Element|Document} options.scope - Query scope (default: document)
     * @returns {Element|NodeList|null}
     */
    _getCached(selector, options = {}) {
        this._cacheStats.totalQueries++;

        const {
            multiple = false,
            refresh = false,
            scope = document
        } = options;

        // Skip caching for :scope selectors or any scoped queries (not document-level)
        if (selector.includes(':scope') || scope !== document || refresh) {
            this._cacheStats.misses++;
            const method = multiple ? 'querySelectorAll' : 'querySelector';
            return scope[method](selector);
        }

        // Create cache key for non-scope selectors
        const scopeId = scope === document ? 'doc' : (scope.id || 'scope');
        const cacheKey = `${selector}:${multiple ? 'all' : 'one'}:${scopeId}`;

        // Return cached value if available
        if (this._domCache.has(cacheKey)) {
            const cached = this._domCache.get(cacheKey);
            // Validate cached value - ensure elements are still in DOM
            if (this._validateCached(cached, multiple)) {
                this._cacheStats.hits++;
                return cached;
            } else {
                // Remove invalid cache entry
                this._domCache.delete(cacheKey);
            }
        }

        // Query the DOM if not in cache
        this._cacheStats.misses++;
        const method = multiple ? 'querySelectorAll' : 'querySelector';
        const elements = scope[method](selector);

        // Only cache if we found something and it's not a scope selector
        if (elements && (multiple ? elements.length > 0 : elements.nodeType)) {
            this._domCache.set(cacheKey, elements);
        }

        return elements;
    }

    /**
     * Validate cached elements are still in DOM
     */
    _validateCached(cached, multiple) {
        if (!cached) return false;

        if (multiple) {
            // A static NodeList is stale as soon as any cached match was removed.
            // Fresh queries remain the caller's opt-in for newly added matches.
            return cached.length > 0 && Array.from(cached).every(el => el.isConnected);
        } else {
            // For single element, check if it's still connected
            return cached.nodeType && cached.isConnected;
        }
    }

    /**
     * Cached DOM queries - performance optimized alternatives to querySelector
     */
    $(selector, options = {}) {
        return this._getCached(selector, { ...options, multiple: false });
    }

    $$(selector, options = {}) {
        return this._getCached(selector, { ...options, multiple: true });
    }

    /**
     * Get elements within a specific container scope
     */
    find(selector, container = document, options = {}) {
        return this._getCached(selector, { ...options, scope: container, multiple: false });
    }

    findAll(selector, container = document, options = {}) {
        return this._getCached(selector, { ...options, scope: container, multiple: true });
    }

    /**
     * Refresh cache for specific selectors or entire cache
     */
    refreshCache(selector = null) {
        if (selector) {
            // Remove all cache entries for this selector
            for (const key of this._domCache.keys()) {
                if (key.startsWith(selector + ':')) {
                    this._domCache.delete(key);
                }
            }
        } else {
            this._domCache.clear();
            this._cacheStats = { hits: 0, misses: 0, totalQueries: 0 };
        }
        return this;
    }

    /**
     * Get cache performance statistics
     */
    getCacheStats() {
        const hitRate = this._cacheStats.totalQueries > 0
            ? (this._cacheStats.hits / this._cacheStats.totalQueries * 100).toFixed(2)
            : 0;

        return {
            ...this._cacheStats,
            hitRate: `${hitRate}%`,
            cacheSize: this._domCache.size
        };
    }

    /**
     * Resolve template selectors with replacements
     */
    resolveSelector(selector, replacements = {}) {
        if (typeof selector !== 'string') throw new TypeError('Selector must be a string');

        let resolved = selector;
        for (const [key, value] of Object.entries(replacements)) {
            resolved = resolved.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
        }

        return resolved;
    }

    /**
     * Resolve alias to method name using YEH's built-in resolver
     */
    resolveAlias(alias, eventType) {
        return this.events ? this.events.resolveMethodName(alias, eventType) : null;
    }

    simulateClick(element) {
        this.constructor.simulateClickEvent(element);
    }

    static simulateClickEvent(element) {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }

    yaiFocus(target, preventScroll = true) {
        if (target) {
            target.focus({ preventScroll })
        }
    }

    /**
     * Deliver one canonical lifecycle signal to local hooks and, when enabled,
     * a namespaced DOM CustomEvent with the exact same payload.
     */
    dispatchLifecycle(name, details = {}, target = null) {
        const payload = {context: this, ...details};
        const hookResults = this._executeHook(name, payload);

        if (this.config.lifecycle?.domEvents === true) {
            const eventTarget = target || payload.container || payload.target || document;
            if (eventTarget?.dispatchEvent) {
                eventTarget.dispatchEvent(new CustomEvent(`${this.config.dispatchName}.${name}`, {
                    bubbles: true,
                    detail: payload,
                }));
            }
        }
        return hookResults;
    }

    debounce(callback, timeout, key = 'debounced') {
        const invoke = () => callback.call(this, key);
        const debounced = this.events
            ? this.events.debounce(invoke, timeout, key)
            : YEH.debounce(invoke, timeout, key);
        debounced();
    }

    /**
     * Processing/Loading state management
     */
    _setProcessingState(container, isProcessing) {
        if (isProcessing) {
            container.classList.add('processing');
            container.style.overflow = 'hidden';
            this.processingContainers.add(container);
            this.isProcessing = true;
        } else {
            container.classList.remove('processing');
            container.style.overflow = '';
            this.processingContainers.delete(container);
            this.isProcessing = this.processingContainers.size > 0;
        }

        // Dispatch processing state change using standardized events
        this.dispatchLifecycle(isProcessing ? 'processingStart' : 'processingEnd', {
            container: container,
            globalProcessing: this.isProcessing
        });
    }

    /**
     * Check if any containers are currently processing
     */
    isAnyProcessing() {
        return this.isProcessing;
    }

    /**
     * Check if specific container is processing
     */
    isContainerProcessing(container) {
        return this.processingContainers.has(container);
    }

    /**
     * Parse URL hash into object
     */
    parseHash() {
        const hash = window.location.hash.slice(1);
        if (!hash) return {};

        try {
            const params = new URLSearchParams(hash);
            return Object.fromEntries(params);
        } catch (e) {
            console.warn('YaiTabs: Failed to parse hash', hash);
            return {};
        }
    }

    /**
     * Promote an encoded route from a query parameter into location.hash.
     * Useful for crawlers and share targets that do not retain URL fragments.
     * Leaves unrelated query parameters intact and returns whether it changed
     * the current URL. Call before a hash-based router initializes.
     */
    static promoteQueryRouteToHash(parameter = 'yaiq') {
        if (typeof window === 'undefined'
            || typeof window.history?.replaceState !== 'function'
            || !parameter
        ) {
            return false;
        }

        const requestUrl = new URL(window.location.href);
        const queryRoute = requestUrl.searchParams.get(parameter);
        if (window.location.hash || !queryRoute) return false;

        const entries = [...new URLSearchParams(queryRoute)].filter(([key, value]) => key && value);
        if (!entries.length) return false;

        requestUrl.searchParams.delete(parameter);
        requestUrl.hash = new URLSearchParams(entries).toString();
        window.history.replaceState(null, '', requestUrl);
        return true;
    }

    /**
     * Update URL hash from routeMap (immediate)
     * @param {Element} container - Optional container to determine history mode
     * @param {boolean} forceReplace - Force replace state (for programmatic sync)
     */
    updateHash(container = null, forceReplace = false) {
        const params = new URLSearchParams();
        for (const [refPath, tabId] of this.routeMap) {
            if (tabId) params.set(refPath, tabId);
        }
        const newHash = params.toString();

        if (newHash !== window.location.hash.slice(1)) {
            this.dispatchLifecycle('updatingHash', {
                newHash, container: container && container.closest('[data-yai-tabs]')
            });
            // Default: 'replace' for cleaner URL history
            const historyMode = container?.dataset.historyMode || 'replace';

            if ((historyMode === 'replace' || forceReplace) && history.replaceState) {
                if (newHash === '') {
                    // Clear hash completely to avoid page scroll
                    const cleanUrl = window.location.origin + window.location.pathname + window.location.search;
                    history.replaceState(null, '', cleanUrl);
                } else {
                    history.replaceState(null, '', '#' + newHash);
                }
            } else {
                // push state (routable mini-app)
                if (newHash === '') {
                    // Clear hash completely to avoid page scroll
                    const cleanUrl = window.location.origin + window.location.pathname + window.location.search;
                    history.pushState(null, '', cleanUrl);
                } else {
                    window.location.hash = newHash;
                }
            }
        }
    }

    /**
     * Resolve the element that should carry the temporary height token.
     * Preference:
     *   1. Explicit `tabSwitchHeightGuard` selector (first match inside container).
     *   2. Nearest [data-yai-tabs] ancestor of container.
     *   3. Matching [data-yai-tabs] child of container.
     * Returns null when none exists.
     */
    _findPreserveContentHeight(container = document) {
        const selector = this.config.tabSwitchHeightGuard;
        if (typeof selector === 'string' && selector.trim()) {
            const match = container.querySelector(selector);
            if (match) return match;
        }
        if (!this.config.rootSelector) return;

        const parent = container.closest?.(this.config.rootSelector);
        if (parent) return parent;

        const child = container.querySelector?.(this.config.rootSelector);
        return child || null;
    }

    _preserveContentHeight(container = document) {
        const owner = this._findPreserveContentHeight(container);
        if (!owner) return;

        const height = owner.offsetHeight;
        owner.style.setProperty('--yai-tabs-content-guard-height', `${height}px`);
    }

    _resetContentHeight(container = document) {
        const owner = this._findPreserveContentHeight(container);
        if (!owner) return;

        owner.style.removeProperty('--yai-tabs-content-guard-height');
        owner.offsetHeight; // force layout flush so the token is gone before paint
    }

    /**
     * Cancel any in-flight fetch request for a container
     */
    _cancelFetch(container) {
        const controller = this._fetchControllers.get(container);
        if (!controller) return false;

        controller.abort();
        if (this._fetchControllers.get(container) === controller) {
            this._fetchControllers.delete(container);
        }
        return true;
    }

    /**
     * Cancel the active dynamic-content request for one component root.
     * @param {Element} container - The component root that owns the request
     * @returns {boolean} Whether a request was cancelled
     */
    cancelContentLoad(container) {
        return this._cancelFetch(container);
    }

    /**
     * Dynamic content loading via fetch
     */
    async _loadContent(
        url,
        targetSelector,
        container,
        append = false,
        target = null,
        sourceEvent = null,
        {resetContentHeight = true} = {}
    ) {
        if (!this.config.dynamicContent) return;

        const content = this.find(targetSelector, container);
        if (!content) return;

        // Cancel any existing fetch for this container
        this._cancelFetch(container);

        // Create and register the request before lifecycle consumers run. This
        // lets UI controls cancel this exact request immediately.
        const controller = new AbortController();
        this._fetchControllers.set(container, controller);

        this.dispatchLifecycle('contentLoading', {
            url, targetSelector, container, content, target, event: sourceEvent, controller,
            parentContainer: content.closest('[data-yai-tabs]'), isLoading: true,
        });

        // Prefer the opener supplied by the component. Anchors may use href as
        // their URL fallback and therefore have no data-url attribute to find.
        const triggerElement = target || this.find(`[data-url="${url}"]`, container);

        if (!content.hasAttribute('aria-live')) {
            content.setAttribute('aria-live', 'polite');
        }

        // Check for delay attribute on the target element
        let delay = 0;
        if (target && target.hasAttribute('data-delay')) {
            delay = parseInt(target.getAttribute('data-delay'), 10) || 0;
        }

        let completed = false;
        try {
            // Delays are part of the request lifecycle so cancellation always
            // reaches the terminal cleanup in finally.
            if (delay > 0) {
                const delayCompleted = await this._waitForAbortableDelay(delay, controller.signal);
                if (!delayCompleted) return;
            }

            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const html = await response.text();

            // Sanitize HTML before injecting
            const sanitizedHtml = this._sanitizeHtml(html);

            if (append) {
                content.insertAdjacentHTML('beforeend', sanitizedHtml);
            } else {
                content.innerHTML = sanitizedHtml;
            }

            // Initialize any nested YaiTabs components in the loaded content
            this._initializeNestedComponents(content);

            // Process content while loading post injection in a hook
            this.dispatchLifecycle('contentPostLoading', { html, url, targetSelector, container: content, target, event: sourceEvent, content });

            // Process content async while loading indicator is still visible
            await this._processWhileLoading(content, target, triggerElement);

            // Apply post-fetch delays (data-post-delay, data-min-loading)
            const delayCompleted = await this._applyPostFetchDelays(target, controller.signal);
            if (delayCompleted === false) return;

            // Remove load trigger attributes for DOM caching only if content was viewed
            if (triggerElement && !triggerElement.hasAttribute('data-url-refresh')) {
                triggerElement.setAttribute('data-yai-url-loaded', '');
                triggerElement.removeAttribute('data-url');
                triggerElement.removeAttribute('data-target');
                triggerElement.removeAttribute('data-append');
            }

            // Post-process the loaded content
            this._postProcessContent(content);

            // Execute contentReady hook (perfect timing for animations)
            this.dispatchLifecycle('contentLoaded', { html, url, targetSelector, container, append, target, event: sourceEvent, content });
            this.dispatchLifecycle('contentReady', { html, url, targetSelector, container, append, target, event: sourceEvent, content });
            completed = true;
        }
        catch (error) {
            // Handle AbortError (request was cancelled)
            if (error.name === 'AbortError' || controller.signal.aborted) return;

            console.warn('Failed to load content:', error);
            const errorText = this.createErrorMessage(this.config.errorPlaceholder);

            content.innerHTML = `<div class="alert alert-danger yp-3">${errorText}</div>`;
            content.classList.add('error-occurred');
            content.classList.add('active');

            // Dispatch error event using standardized events
            this.dispatchLifecycle('contentError', { url, targetSelector, container, content, target, event: sourceEvent, error });
        }
        finally {
            // Clear ARIA busy state
            content.setAttribute('aria-busy', 'false');

            // Initial tab activation never locked a previous panel height.
            // Avoid an unnecessary layout flush for that first content load.
            if (resetContentHeight) this._resetContentHeight(container);

            // Terminal cleanup runs once for success, failure, or abort.
            this.dispatchLifecycle('contentSettled', {
                url, targetSelector, container, content, append, target, event: sourceEvent, controller,
                aborted: controller.signal.aborted, completed, isLoading: false,
            });

            // A superseding request owns this map entry. Never let an older
            // request erase it while its own abort cleanup finishes.
            if (this._fetchControllers.get(container) === controller) {
                this._fetchControllers.delete(container);
            }
        }
    }

    /**
     * Error message helper
     */
    createErrorMessage(error) {
        // Escape error message to prevent injection
        return String(error).replace(/[<>'"&]/g, (char) => {
            const escapeMap = { '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;' };
            return escapeMap[char];
        });
    }

    /**
     * Calculate nesting level more efficiently
     */
    _calculateNestingLevel(container) {
        let level = 0;
        let parent = container.parentElement;
        while (parent) {
            if (parent.matches(this.config.rootSelector)) level++;
            parent = parent.parentElement;
        }
        return level;
    }

    /**
     * Initialize nested components in dynamically loaded content
     */
    _initializeNestedComponents(content) {
        // Find any nested YaiTabs components that need initialization
        const nestedContainers = this.findAll('[data-yai-tabs]', content);

        nestedContainers.forEach(nestedContainer => {
            // Skip if already initialized (has event listeners attached)
            if (nestedContainer.hasAttribute('data-yai-initialized')) return;

            // Mark as initialized to prevent duplicate initialization
            nestedContainer.setAttribute('data-yai-initialized', 'true');

            // Dispatch event to initialize nested component (legacy dispatch for cross-component communication)
            this.dispatchLifecycle('initializeNested', {
                container: nestedContainer,
                parentContainer: content.closest('[data-yai-tabs]')
            });
        });
    }

    /**
     * Content loading start callback hook - override in components for custom loading behavior
     * @param {Element} container - The container to set loading state on
     * @param {boolean} isLoading - Whether to show loading state
     * @param {Element} target - The button/element that triggered the loading
     */
    contentLoading() {}

    /**
     * Content loaded callback hook - override in components for custom loading behavior
     * @param {Element} container - The container to remove loading state from
     * @param {Element} target - The button/element that triggered the loading
     */
    contentLoaded() {}

    /**
     * Execute a lifecycle callback hook with context data
     * @param {string} hookName - Name of the callback hook
     * @param {Object} context - Context data to pass to the callback
     * @param {Object} [instance] - Optional instance to check for hooks (defaults to this)
     * @returns {*} Result from callback execution
     */
    _executeHook(hookName, context = {}, instance = this) {
        if (!this.events || typeof this.events._executeHook !== 'function') {
            const queued = this._pendingHooks
                .filter(entry => entry.hookName === hookName)
                .map(entry => entry.callback);
            const configured = YaiCore._normalizeCallable(this.config?.callable?.[hookName]);
            const callbacks = [...configured, ...queued];

            if (!callbacks.length) return undefined;
            const results = callbacks.map(callback => callback(context, instance));
            return Array.isArray(this.config?.callable?.[hookName]) ? results : results[0];
        }
        const targetInstance = (instance === this) ? this.events : instance;
        return this.events._executeHook(hookName, context, targetInstance);
    }

    /**
     * Normalize configured hooks without requiring callers to choose between
     * the original single-function form and YEH's callback-array form.
     */
    static _normalizeCallable(hook) {
        if (hook == null) return [];
        if (typeof hook === 'function') return [hook];
        if (Array.isArray(hook)) return hook.filter(callback => typeof callback === 'function');
        return [];
    }

    /**
     * Set a lifecycle callback hook
     * @param {string} hookName - Name of the callback hook
     * @param {Function} callback - Callback function to execute
     * @returns {YaiCore} Returns this for chaining
     */
    hook(hookName, callback, instance = this) {
        if (!this.events) {
            for (const cb of YaiCore._normalizeCallable(callback)) {
                this._pendingHooks.push({hookName, callback: cb});
            }
            return this;
        }
        const targetInstance = instance === this ? this.events : instance;
        this.events.hook(hookName, callback, targetInstance);
        return this;
    }

    unhook(hookName, callback) {
        if (!this.events) {
            this._pendingHooks = this._pendingHooks.filter(
                entry => !(entry.hookName === hookName && entry.callback === callback)
            );
            return this;
        }
        this.events.unhook(hookName, callback, this.events);
        return this;
    }

    clearHooks(hookName) {
        if (!this.events) {
            this._pendingHooks = hookName
                ? this._pendingHooks.filter(entry => entry.hookName !== hookName)
                : [];
            return this;
        }
        this.events.clearHooks(hookName, this.events);
        return this;
    }

    /**
     * Release event, request, and DOM-cache resources. Safe to call repeatedly.
     * @returns {YaiCore}
     */
    destroy() {
        if (this._isDestroyed) return this;
        this._isDestroyed = true;

        this.dispatchLifecycle('beforeDestroy');
        if (this.events) {
            try { this.events.destroy(); } catch (_) { }
            this.events = null;
        }
        for (const controller of this._fetchControllers.values()) {
            try { controller.abort(); } catch (_) { }
        }
        this._fetchControllers.clear();
        this._domCache.clear();
        this.processingContainers.clear();
        this.isProcessing = false;
        this.dispatchLifecycle('afterDestroy');
        return this;
    }

    /**
     * Validate URL for dynamic content loading
     * Supports custom validation via callback, with sensible defaults
     * @param {string} url - The URL to validate
     * @returns {boolean} - True if URL is safe to load
     */
    _validateUrl(url) {
        // Use custom validation callback if provided
        const customValidator = this.config.callable.validateUrl;
        if (typeof customValidator === 'function') {
            return customValidator.call(this, url);
        }

        // Default validation logic
        if (!url || typeof url !== 'string') {
            console.warn(`${this.config.dispatchName}: Invalid URL provided for dynamic content loading`);
            return false;
        }

        // Trim whitespace and normalize
        url = url.trim();

        // Block dangerous URL schemes using the same logic as _isDangerousUrl
        if (this._isDangerousUrl(url)) {
            console.warn(`${this.config.dispatchName}: Blocked potentially dangerous URL scheme:`, url);
            return false;
        }

        if (url.startsWith('//')) {
            console.warn(`${this.config.dispatchName}: Protocol-relative URLs are not supported:`, url);
            return false;
        }

        // Allow relative paths and absolute URLs with safe schemes.
        if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../') ||
            url.startsWith('#') || url.startsWith('?')) {
            return true;
        }

        // For absolute URLs, validate properly
        try {
            const parsedUrl = new URL(url);

            // Only allow http, https, and relative protocols
            if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
                console.warn(`${this.config.dispatchName}: Unsupported URL protocol:`, parsedUrl.protocol);
                return false;
            }

            return true;
        } catch (e) {
            // If URL parsing fails, it might be a relative URL
            if (!url.includes('://') && !url.includes(' ')) {
                return true;
            }

            console.warn(`${this.config.dispatchName}: Invalid URL format:`, url);
            return false;
        }
    }

    /**
     * Sanitize HTML content for dynamic loading
     * Supports custom sanitization via callback, with sensible defaults
     * Preserves safe HTML formatting while blocking dangerous elements
     * @param {string} html - The HTML content to sanitize
     * @returns {string} - Sanitized HTML content
     */
    _sanitizeHtml(html) {
        // Use custom sanitization callback if provided
        const customSanitizer = this.config.callable.sanitizeHtml;
        if (typeof customSanitizer === 'function') {
            return customSanitizer.call(this, html);
        }

        // Default sanitization logic
        if (!html || typeof html !== 'string') {
            return '';
        }

        // Create a temporary DOM element for parsing
        const temp = document.createElement('div');
        temp.innerHTML = html;

        // Remove dangerous elements (configurable via config.dangerousElements)
        if (this.config.dangerousElements && this.config.dangerousElements.length > 0) {
            const selector = this.config.dangerousElements.join(', ');
            const dangerousElements = temp.querySelectorAll(selector);
            dangerousElements.forEach(el => el.remove());
        }

        // Remove event handler attributes from all elements
        const allElements = temp.querySelectorAll('*');
        allElements.forEach(el => {
            // Remove all on* event attributes
            Array.from(el.attributes).forEach(attr => {
                if (attr.name.startsWith('on') && attr.name.length > 2) {
                    el.removeAttribute(attr.name);
                }
            });

            // Remove dangerous URLs from href and other attributes
            this._removeDangerousUrls(el);
        });

        return temp.innerHTML;
    }

    /**
     * Check if a URL is dangerous
     * @param {string} url - URL to check
     * @returns {boolean} - True if dangerous
     */
    _isDangerousUrl(url) {
        if (!url || typeof url !== 'string') {
            return false;
        }

        const trimmedUrl = url.trim().toLowerCase();

        // List of dangerous URL schemes
        const dangerousSchemes = [
            'javascript:',
            'vbscript:',
            'data:',
            'file:',
            'jar:',
            'livescript:',
            'mocha:',
            'feed:',
            'about:'
        ];

        // Check for dangerous schemes
        if (dangerousSchemes.some(scheme => trimmedUrl.startsWith(scheme))) {
            return true;
        }

        // Additional check for data: URLs that contain scripts
        if (trimmedUrl.startsWith('data:')) {
            // Block data URLs that might contain scripts or HTML
            const dangerousDataPattern = /^data:(?:text\/(?:javascript|html|xml)|application\/(?:x-javascript|xml|xhtml\+xml|json)|image\/svg\+xml)/i;
            if (dangerousDataPattern.test(trimmedUrl)) {
                return true;
            }

            // Also block base64 encoded data URLs that could be dangerous
            if (trimmedUrl.includes('base64') && trimmedUrl.length > 1000) {
                return true; // Very long base64 data URLs might be suspicious
            }
        }

        return false;
    }

    /**
     * Remove dangerous URLs from an element's attributes
     * @param {Element} el - DOM element to sanitize
     */
    _removeDangerousUrls(el) {
        const urlAttributes = ['href', 'src', 'action', 'formaction', 'background', 'poster', 'cite', 'data', 'codebase', 'profile'];

        urlAttributes.forEach(attr => {
            if (el.hasAttribute(attr)) {
                const url = el.getAttribute(attr);
                if (this._isDangerousUrl(url)) {
                    el.removeAttribute(attr);
                }
            }
        });

        // Special handling for form attributes
        if (el.tagName.toLowerCase() === 'form') {
            const action = el.getAttribute('action');
            if (this._isDangerousUrl(action)) {
                el.setAttribute('action', '#'); // Safe fallback
            }
        }

        // Special handling for object/embed tags
        if (['object', 'embed', 'applet'].includes(el.tagName.toLowerCase())) {
            const data = el.getAttribute('data');
            if (this._isDangerousUrl(data)) {
                el.removeAttribute('data');
            }
        }
    }

    /**
     * Post-process loaded content (override in components)
     * Base implementation is minimal - components should override for specific processing
     * @param {Element} container - The container with newly loaded content
     */
    _postProcessContent() {}

    /**
     * Process content while loading indicator is still visible
     * This phase runs AFTER initialization but BEFORE data-attributes are removed
     * All original data-attributes (data-url, data-target, etc.) are still intact
     *
     * Override this method in subclasses to:
     * - Transform/manipulate data-url or other attributes before cleanup
     * - Extract metadata from data-attributes for later use
     * - Setup observers or event listeners on fresh content
     * - Perform any custom processing during loading phase
     *
     * @param {Element} _content - The content container that received the HTML
     * @param {Element} _target - The button/element that triggered the loading
     * @param {Element} _triggerElement - The element with data-url attribute
     */
    async _processWhileLoading(_content, _target, _triggerElement) {
        // Empty hook - override in subclasses for custom processing
    }

    /** Wait for a delay unless an owning content request is aborted. */
    _waitForAbortableDelay(delay, signal = null) {
        if (!delay) return Promise.resolve(!signal?.aborted);
        if (!signal) {
            return new Promise(resolve => setTimeout(() => resolve(true), delay));
        }
        if (signal.aborted) return Promise.resolve(false);

        return new Promise(resolve => {
            const timeout = setTimeout(finish, delay, true);
            const onAbort = () => finish(false);
            signal.addEventListener('abort', onAbort, {once: true});

            function finish(completed) {
                clearTimeout(timeout);
                signal.removeEventListener('abort', onAbort);
                resolve(completed);
            }
        });
    }

    /**
     * Apply post-fetch delays - override in components for custom loading behavior.
     * @param {Element} target - The button/element that triggered the loading
     * @param {AbortSignal|null} signal - Active request signal
     * @returns {Promise<boolean>} False when the request was cancelled
     */
    async _applyPostFetchDelays(target, signal = null) {
        if (!target) return !signal?.aborted;

        // Check for post-delay attribute
        const postDelay = parseInt(target.getAttribute('data-post-delay'), 10) || 0;

        // Check for minimum loading time attribute
        const minLoading = parseInt(target.getAttribute('data-min-loading'), 10) || 0;

        // Apply the longer of the two delays
        const delayTime = Math.max(postDelay, minLoading);

        return this._waitForAbortableDelay(delayTime, signal);
    }

    /**
     * Get user preferences and device capabilities
     * Uses a clean, straightforward approach without complex transforms
     */
    static getUserPreferences() {
        // Pre-check touch capability once (most reliable method)
        const hasTouchCapability = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

        const deviceDetectionConfig = {
            reduceMotion: { mediaQuery: '(prefers-reduced-motion: reduce)', fallback: false },
            highContrast: { mediaQuery: '(prefers-contrast: high)',         fallback: false },
            isMobile:     { mediaQuery: '(max-width: 768px)',               fallback: false },
            hasHover:     { mediaQuery: '(hover: hover)',                   fallback: true },
            finePointer:  { mediaQuery: '(pointer: fine)',                  fallback: true },
            dataSaver:    { mediaQuery: '(prefers-reduced-data: reduce)',   fallback: false },
            darkContrast: { mediaQuery: '(prefers-color-scheme: dark) and (prefers-contrast: high)', fallback: false },
            colorScheme:  { mediaQuery: '(prefers-color-scheme: dark)', fallback: 'light', transform: (m) => m ? 'dark' : 'light' },
            touchDevice:  { mediaQuery: '(pointer: coarse)', fallback: hasTouchCapability },
            hasTouch:     { fallback:    hasTouchCapability },
        };

        const prefs = {};
        Object.entries(deviceDetectionConfig).forEach(([key, config]) => {
            if (config.mediaQuery && typeof window.matchMedia !== 'undefined') {
                try {
                    const matches = window.matchMedia(config.mediaQuery).matches;
                    prefs[key] = config.transform ? config.transform(matches) : matches;
                } catch (error) {
                    prefs[key] = config.fallback;
                }
            } else {
                prefs[key] = config.fallback;
            }
        });

        return prefs;
    }

    /**
     * Auto focus helper
     */
    static autoFocusContent(container, setFocus = true) {
        if (setFocus) {
            const activePanel = container.querySelector(':scope > [data-content] > [data-tab].active');
            if (activePanel) {
                const firstFocusable = activePanel.querySelector('button, [href], input, select, textarea, [tabindex="0"]');
                if (firstFocusable) {
                    firstFocusable.focus({ preventScroll: true });
                }
            }
        }
    }

    /**
     * Accessibility utilities
     */
    static _setupAccessibility(container, config = {}) {
        const {
            role = 'region',
            label = 'Interactive component',
            idPrefix = 'yai'
        } = config;

        if (!container.hasAttribute('role')) {
            container.setAttribute('role', role);
        }

        if (!container.hasAttribute('aria-label') && !container.hasAttribute('aria-labelledby')) {
            container.setAttribute('aria-label', label);
        }

        return YaiCore.generateId(idPrefix);
    }

    /**
     * Clear accessibility attributes
     */
    static _clearAccessibilityAttributes(element) {
        const attributes = [
            'role', 'aria-selected', 'aria-controls', 'aria-labelledby',
            'tabindex', 'aria-hidden', 'aria-expanded', 'aria-disabled'
        ];

        attributes.forEach(attr => element.removeAttribute(attr));
    }
}

export {YaiCore};
export default YaiCore;
