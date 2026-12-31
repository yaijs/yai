"use strict";

/**
 * YEH (Yai Event Hub) - Lightweight DOM event router with closest-match resolution.
 * Each DOM event is delivered to one closest registered handler. Configure
 * `stopPropagationEvents` to stop only selected event types, or use the legacy
 * `stopPropagation` boolean when an instance needs all-or-nothing behavior.
 */
class YEH {
    constructor(eventMapping = {}, aliases = {}, config = {}) {
        this.config = {
            enableStats: false,
            methods: null,
            enableGlobalFallback: false,
            methodsFirst: false,
            passiveEvents: null,
            abortController: false,
            autoTargetResolution: false,
            targetResolutionEvents: null,
            enableConfigValidation: false,
            enableHandlerValidation: true,
            stopPropagation: true,
            stopPropagationEvents: null,
            enableDistanceCache: false,
            autoPreventDefault: [],
            callable: {},
            ...config,
        };
        this.eventMapping = eventMapping;
        this.aliases = aliases;
        this.enableStats = this.config.enableStats;
        this.methods = this.config.methods || {};
        this.enableGlobalFallback = this.config.enableGlobalFallback;
        this.methodsFirst = this.config.methodsFirst;
        this.eventListeners = new Map();
        this.elementHandlers = new WeakMap();
        this.eventHandlerMap = new Map();
        this.hooks = new Map();
        this.registrationIndex = 0;
        this.elementIds = new WeakMap();
        this.nextElementId = 0;
        this.handledNativeEvents = new WeakSet();
        this.throttleTimers = new Map();
        this.debounceTimers = new Map();
        this.userHasInteracted = false;
        this.passiveSupported = false;
        this.passiveEvents = this.config.passiveEvents || [
            'scroll', 'touchstart', 'touchmove', 'touchend', 'touchcancel',
            'wheel', 'mousewheel', 'pointermove', 'pointerenter', 'pointerleave',
            'resize', 'orientationchange', 'load', 'beforeunload', 'unload'
        ];
        // Preserve constructor hooks while always giving the hook API arrays to append to.
        this.config.callable = {
            ...this.config.callable,
            beforeHandleEvent: this.config.callable?.beforeHandleEvent || [],
            afterHandleEvent: this.config.callable?.afterHandleEvent || []
        };
        for (const [hookName, configured] of Object.entries(this.config.callable)) {
            const callbacks = YEH._normalizeHooks(configured);
            if (callbacks.length) this.hooks.set(hookName, [...callbacks]);
        }
        this.handlerPrefix = this.config.handlerPrefix !== undefined ? this.config.handlerPrefix : 'handle';
        this.abortController = this.config.abortController ? new AbortController() : null;
        this.autoTargetResolution = this.config.autoTargetResolution;
        this.targetResolutionEvents = this.config.targetResolutionEvents || ['click', 'touchstart', 'touchend', 'mousedown', 'mouseup'];
        // An explicit list is a precise propagation policy. `null` retains the
        // historical boolean behavior for existing YEH configurations.
        this.stopPropagationEvents = Array.isArray(this.config.stopPropagationEvents)
            ? new Set(this.config.stopPropagationEvents)
            : null;

        // DOM Distance Cache for performance optimization
        this.distanceCache = new WeakMap();
        this.enableDistanceCache = this.config.enableDistanceCache; // Default: enabled

        // Configurable actionable target patterns
        this.actionableConfig = {
            attributes: this.config.actionableAttributes || ['data-action'],
            classes: this.config.actionableClasses || ['yeh-event'],
            tags: this.config.actionableTags || [],
            enabled: this.config.enableActionableTargets !== false // Default: enabled
        };

        if (this.config.enableConfigValidation) {
            this.validateConfiguration();
        }

        this.detectPassiveSupport();
        this.registerEvents();
    }

    handleEvent(event) {
        const handlers = this.eventHandlerMap.get(event.type);
        if (!handlers || handlers.length === 0) return;

        // Browser events can originate from Text nodes. Public handlers receive
        // the actionable owning element, while document/window targets stay intact.
        const eventTarget = this._normalizeEventTarget(event.target || event.currentTarget);
        if (!eventTarget) return;

        this.checkUserInteraction(event);

        // Find the closest handler by checking which element is closest to event.target
        let closestHandler = null;
        let closestDistance = Infinity;

        for (const handlerInfo of handlers) {
            const distance = this.calculateDistanceWithCache(eventTarget, handlerInfo.element);

            if (distance !== Infinity && distance < closestDistance) {
                closestDistance = distance;
                closestHandler = handlerInfo;
            }
        }

        if (closestHandler) {
            const handler = this.resolveHandler(closestHandler.handler, event.type);
            if (handler) {
                // Use smart target resolution for problematic events if enabled
                let resolvedTarget = eventTarget;
                if (this.autoTargetResolution && this.targetResolutionEvents.includes(event.type)) {
                    const actionableTarget = this.findActionableTarget(eventTarget, closestHandler.element);

                    if (actionableTarget) {
                        resolvedTarget = actionableTarget;
                    } else if (this.actionableConfig.enabled) {
                        return; // If no actionable target found
                    }
                }
                // Find the actual closest matching element for this event target
                const actualClosestElement = this.findClosest(eventTarget, closestHandler.selector);

                let result;
                const eventConfig = closestHandler.config;
                const hookPayload = {
                    event,
                    target: resolvedTarget,
                    element: actualClosestElement,
                    eventType: event.type,
                    handler: closestHandler.handler
                };

                try {
                    // Before hooks may reject the operation by throwing.
                    this._executeHook('beforeHandleEvent', hookPayload);

                    // Call the actual handler. Exceptions deliberately propagate to callers.
                    result = handler.call(this, event, resolvedTarget, actualClosestElement);

                    // After hooks observe successful handlers only; a failed handler has no result.
                    this._executeHook('afterHandleEvent', {...hookPayload, result});

                } finally {
                    // These event-level guarantees must not depend on user handler success.
                    // The finally block preserves, rather than swallows, any original exception.
                    const shouldPreventDefault = typeof eventConfig === 'object' && eventConfig.preventDefault !== undefined
                        ? eventConfig.preventDefault
                        : this.config.autoPreventDefault.includes(event.type);
                    const shouldStopPropagation = typeof eventConfig === 'object' && eventConfig.stopPropagation !== undefined
                        ? eventConfig.stopPropagation
                        : this.stopPropagationEvents
                            ? this.stopPropagationEvents.has(event.type)
                            : this.config.stopPropagation !== false;

                    if (shouldPreventDefault && event.cancelable) {
                        event.preventDefault();
                    }

                    if (shouldStopPropagation) {
                        event.stopPropagation();
                    }
                }

                return;
            }
        }
    }

    static _normalizeHooks(configured) {
        if (typeof configured === 'function') return [configured];
        if (Array.isArray(configured)) return configured.filter(cb => typeof cb === 'function');
        return [];
    }

    _getHookList(hookName, instance = this, create = false) {
        // The canonical store is this YEH's `hooks` Map. When the caller asks
        // about this same instance (or omits one), read it directly.
        if (instance === this || !instance) {
            let list = this.hooks.get(hookName);
            if (!list && create) {
                list = [];
                this.hooks.set(hookName, list);
            }
            return list || [];
        }
        // A different instance may have its own hook resolver.
        if (typeof instance._getHookList === 'function') {
            return instance._getHookList(hookName, instance, create);
        }
        // Last resort: a foreign instance's static callable config.
        return YEH._normalizeHooks(instance.config?.callable?.[hookName]);
    }

    _executeHook(hookName, context = {}, instance = this) {
        const callbacks = this._getHookList(hookName, instance, false);
        if (!callbacks.length) return;

        const results = [];
        for (const callback of [...callbacks]) {
            if (typeof callback === 'function') {
                results.push(callback(context, instance));
            }
        }

        return results;
    }

    hook(hookName, callback, instance = this) {
        if (typeof callback !== 'function') return instance;

        if (instance === this) {
            const list = this._getHookList(hookName, instance, true);
            if (!list.includes(callback)) list.push(callback);
            // Mirror into config.callable so inspection/debugging sees reality.
            if (!this.config.callable) this.config.callable = {};
            const current = YEH._normalizeHooks(this.config.callable[hookName]);
            if (!current.includes(callback)) current.push(callback);
            this.config.callable[hookName] = current;
            return instance;
        }

        if (instance?.events === this && typeof this.hook === 'function') {
            const list = this._getHookList(hookName, this, true);
            if (!list.includes(callback)) list.push(callback);
            if (!this.config.callable) this.config.callable = {};
            const current = YEH._normalizeHooks(this.config.callable[hookName]);
            if (!current.includes(callback)) current.push(callback);
            this.config.callable[hookName] = current;
            return instance;
        }

        if (typeof instance?.hook === 'function') {
            instance.hook(hookName, callback);
        }

        return instance;
    }

    unhook(hookName, callback, instance = this) {
        if (instance === this) {
            const list = this.hooks.get(hookName);
            if (list) {
                const filtered = list.filter(cb => cb !== callback);
                if (filtered.length) this.hooks.set(hookName, filtered);
                else this.hooks.delete(hookName);
            }

            if (this.config.callable?.[hookName] != null) {
                const filtered = YEH._normalizeHooks(this.config.callable[hookName])
                    .filter(cb => cb !== callback);
                this.config.callable[hookName] = filtered.length ? filtered : null;
            }

            return instance;
        }

        if (typeof instance.unhook === 'function') instance.unhook(hookName, callback);

        return instance;
    }

    clearHooks(hookName, instance = this) {
        if (instance === this) {
            if (hookName) {
                this.hooks.delete(hookName);
                if (this.config.callable) this.config.callable[hookName] = null;
            }
            else {
                this.hooks.clear();

                if (this.config.callable) {
                    for (const key of Object.keys(this.config.callable)) {
                        this.config.callable[key] = null;
                    }
                }
            }

            return instance;
        }

        if (typeof instance.clearHooks === 'function') instance.clearHooks(hookName);

        return instance;
    }

    /**
     * Register a custom event listener dynamically
     * @param {string} type - Event type to listen for
     * @param {string|Function} handler - Handler method name or function closure
     * @param {string|Element} target - Target selector or element (defaults to 'document')
     * @returns {YEH} - Returns this for chaining
     */
    on(type, handler, target) {
        this.addEvent(target || 'document', { type, handler });
        return this;
    }

    subscribe(type, handler, target) {
        this.on(type, handler, target);
        return this;
    }

    emit(type, detail, target) {
        if (typeof target === 'string') {
            target = document.querySelector(target);
        }
        this.dispatch(type, detail, target || document);
        return this;
    }

    hasUserInteracted() {
        return this.userHasInteracted;
    }

    resetUserInteracted() {
        this.userHasInteracted = false;
    }

    checkUserInteraction(event) {
        if (!this.userHasInteracted && !this.passiveEvents.includes(event.type)) {
            this.userHasInteracted = true;
        }
    }

    /**
     * Calculate DOM distance with caching for performance optimization
     * @private
     */
    calculateDistanceWithCache(target, container) {
        if (!this.enableDistanceCache) {
            return this.calculateDOMDistance(target, container);
        }

        // Early returns for common cases
        if (container === document || container === window) {
            return 1000;
        }

        const targetCache = this.distanceCache.get(target);

        // Check container cache
        if (targetCache?.has(container)) {
            return targetCache.get(container);
        }

        const distance = this.calculateDOMDistance(target, container);
        // A non-contained target can become contained after DOM injection, so
        // only cache proven ancestor relationships.
        if (distance !== Infinity) {
            const cache = targetCache || new WeakMap();
            cache.set(container, distance);
            if (!targetCache) this.distanceCache.set(target, cache);
        }

        return distance;
    }

    /**
     * Calculate actual DOM distance between elements
     * @private
     */
    calculateDOMDistance(target, container) {
        if (container === document || container === window) {
            return 1000; // Low priority for document/window
        }

        let distance = 0;
        let current = target;

        while (current && current !== container) {
            current = current.parentNode;
            distance++;
        }

        return current === container ? distance : Infinity;
    }

    /**
     * Clear distance cache (useful for dynamic DOM changes)
     */
    clearDistanceCache() {
        this.distanceCache = new WeakMap();
    }

    /**
     * Validate configuration and provide helpful error messages
     * @private
     */
    validateConfiguration() {
        if (!this.eventMapping || typeof this.eventMapping !== 'object') {
            throw new Error('YEH: eventMapping must be a non-null object');
        }

        for (const [selector, config] of Object.entries(this.eventMapping)) {
            this.validateSelectorConfig(selector, config);
        }

        this.validateActionableConfig();
    }

    /**
     * Validate individual selector configuration
     * @private
     */
    validateSelectorConfig(selector, config) {
        if (!selector || typeof selector !== 'string') {
            throw new Error(`YEH: Selector must be a non-empty string, got: ${typeof selector}`);
        }

        if (!Array.isArray(config)) {
            if (!config || typeof config !== 'object' || !Array.isArray(config.events)) {
                throw new Error(`YEH: Config for selector "${selector}" must be an event array or {element, events} mapping`);
            }
            const element = config.element;
            const validElement = (typeof element === 'string' && element.trim()) ||
                (element && typeof element.addEventListener === 'function');
            if (!validElement) {
                throw new Error(`YEH: Expanded mapping "${selector}" must provide a non-empty selector or Element in "element"`);
            }
            config.events.forEach((eventConfig, index) => {
                this.validateEventConfig(typeof element === 'string' ? element : selector, eventConfig, index);
            });
            return;
        }

        if (config.length === 0) {
            throw new Error(`YEH: Config for selector "${selector}" cannot be empty`);
        }

        config.forEach((eventConfig, index) => {
            this.validateEventConfig(selector, eventConfig, index);
        });
    }

    /**
     * Validate individual event configuration
     * @private
     */
    validateEventConfig(selector, eventConfig, index) {
        if (typeof eventConfig === 'string') {
            if (!eventConfig.trim()) {
                throw new Error(`YEH: Event type for selector "${selector}" at index ${index} cannot be empty`);
            }
            return; // Simple string config is valid
        }

        if (!eventConfig || typeof eventConfig !== 'object') {
            throw new Error(`YEH: Event config for selector "${selector}" at index ${index} must be string or object, got: ${typeof eventConfig}`);
        }

        if (!eventConfig.type || typeof eventConfig.type !== 'string') {
            throw new Error(`YEH: Event config for selector "${selector}" at index ${index} must have a valid "type" property`);
        }

        // Validate throttle/debounce values
        if (eventConfig.throttle !== undefined) {
            if (typeof eventConfig.throttle !== 'number' || eventConfig.throttle <= 0) {
                throw new Error(`YEH: Throttle value for selector "${selector}" at index ${index} must be a positive number, got: ${eventConfig.throttle}`);
            }
        }

        if (eventConfig.debounce !== undefined) {
            if (typeof eventConfig.debounce !== 'number' || eventConfig.debounce <= 0) {
                throw new Error(`YEH: Debounce value for selector "${selector}" at index ${index} must be a positive number, got: ${eventConfig.debounce}`);
            }
        }

        // Can't have both throttle and debounce
        if (eventConfig.throttle && eventConfig.debounce) {
            throw new Error(`YEH: Event config for selector "${selector}" at index ${index} cannot have both throttle and debounce`);
        }

        // Validate handler name if provided
        if (eventConfig.handler !== undefined && typeof eventConfig.handler !== 'string') {
            throw new Error(`YEH: Handler for selector "${selector}" at index ${index} must be a string, got: ${typeof eventConfig.handler}`);
        }
    }

    /**
     * Validate actionable target configuration
     * @private
     */
    validateActionableConfig() {
        if (this.config.actionableAttributes !== undefined) {
            if (!Array.isArray(this.config.actionableAttributes)) {
                throw new Error('YEH: actionableAttributes must be an array of strings');
            }
            for (const attr of this.config.actionableAttributes) {
                if (typeof attr !== 'string' || !attr.trim()) {
                    throw new Error('YEH: actionableAttributes must contain non-empty strings');
                }
            }
        }

        if (this.config.actionableClasses !== undefined) {
            if (!Array.isArray(this.config.actionableClasses)) {
                throw new Error('YEH: actionableClasses must be an array of strings');
            }
            for (const className of this.config.actionableClasses) {
                if (typeof className !== 'string' || !className.trim()) {
                    throw new Error('YEH: actionableClasses must contain non-empty strings');
                }
            }
        }

        if (this.config.actionableTags !== undefined) {
            if (!Array.isArray(this.config.actionableTags)) {
                throw new Error('YEH: actionableTags must be an array of strings');
            }
            for (const tagName of this.config.actionableTags) {
                if (typeof tagName !== 'string' || !tagName.trim()) {
                    throw new Error('YEH: actionableTags must contain non-empty strings');
                }
            }
        }

        if (this.config.enableActionableTargets !== undefined && typeof this.config.enableActionableTargets !== 'boolean') {
            throw new Error('YEH: enableActionableTargets must be a boolean');
        }

        if (this.config.handlerPrefix !== undefined && typeof this.config.handlerPrefix !== 'string') {
            throw new Error('YEH: handlerPrefix must be a string');
        }
    }

    /**
     * Get DOM elements from selector string or element reference
     * @private
     */
    getElements(selector) {
        if (typeof selector === 'string') {
            if (selector === 'document') return [document];
            if (selector === 'window') return [window];
            return Array.from(document.querySelectorAll(selector));
        }
        return selector instanceof Element ? [selector] : [];
    }

    /**
     * Create a wrapped handler with throttle/debounce if needed
     * @private
     */
    createWrappedHandler(eventConfig, registration, eventType) {
        // Native removeEventListener needs the exact listener identity. Even plain
        // events get a dedicated wrapper so sibling registrations never share one.
        let handler = {handleEvent: (event) => this.#handleNativeEvent(event, () => this.handleEvent(event))};

        if (typeof eventConfig === 'object') {
            // Warn if mixing debounce/throttle with preventDefault
            if ((eventConfig.debounce || eventConfig.throttle) && eventConfig.preventDefault !== undefined) {
                console.warn(
                    `YEH: Mixing debounce/throttle with preventDefault on '${eventType}' event is not recommended. ` +
                    `preventDefault requires immediate execution, but debounce/throttle delays handler execution. ` +
                    `Use either rate-limiting (debounce/throttle) OR preventDefault, not both.`
                );
            }

            if (eventConfig.throttle) {
                const throttleKey = `${registration.id}-throttle`;
                registration.timerKeys.add(throttleKey);
                const options = {
                    leading: eventConfig.leading !== false,  // Default true
                    trailing: eventConfig.trailing !== false  // Default true
                };
                handler = {
                    handleEvent: this.throttle(
                        (event) => this.handleEvent(event),
                        eventConfig.throttle,
                        throttleKey,
                        options
                    )
                };
                const throttled = handler.handleEvent;
                handler.handleEvent = (event) => this.#handleNativeEvent(event, () => throttled(event));
            } else if (eventConfig.debounce) {
                const options = {
                    leading: eventConfig.leading === true,    // Default false
                    trailing: eventConfig.trailing !== false, // Default true
                    perElement: eventConfig.perElement !== false  // Default true for element isolation
                };

                // Per-element debounce: keep one debounced wrapper per target.
                if (options.perElement) {
                    handler = {
                        handleEvent: (event) => {
                            if (!this.#claimNativeEvent(event)) return;
                            // Generate a stable key for each target without retaining it strongly.
                            let elementId = null;
                            const target = this._normalizeEventTarget(event.target);

                            // Check if target is a DOM element with dataset property
                            if (target && target.dataset) {
                                elementId = target.dataset.yehDid || target.id || target.getAttribute('name');
                            }

                            // Fallback: assign a stable identifier through a WeakMap.
                            if (!elementId && target && (typeof target === 'object' || typeof target === 'function')) {
                                elementId = this.elementIds.get(target);
                                if (!elementId) {
                                    elementId = `element-${++this.nextElementId}`;
                                    this.elementIds.set(target, elementId);
                                }
                            }
                            const debounceKey = `${registration.id}-${elementId || 'target'}-debounce`;
                            registration.timerKeys.add(debounceKey);

                            const canCacheByTarget = target && (typeof target === 'object' || typeof target === 'function');
                            let debounced = canCacheByTarget
                                ? registration.debounceHandlers.get(target)
                                : registration.fallbackDebounceHandler;
                            if (!debounced) {
                                debounced = this.debounce(
                                    (latestEvent) => this.handleEvent(latestEvent),
                                    eventConfig.debounce,
                                    debounceKey,
                                    options
                                );
                                if (canCacheByTarget) registration.debounceHandlers.set(target, debounced);
                                else registration.fallbackDebounceHandler = debounced;
                            }
                            debounced(event);
                        }
                    };
                } else {
                    // Container-level debounce (legacy behavior)
                    handler = {
                        handleEvent: this.debounce(
                            (event) => this.handleEvent(event),
                            eventConfig.debounce,
                            `${registration.id}-debounce`,
                            options
                        )
                    };
                    registration.timerKeys.add(`${registration.id}-debounce`);
                    const debounced = handler.handleEvent;
                    handler.handleEvent = (event) => this.#handleNativeEvent(event, () => debounced(event));
                }
            }
        }

        return handler;
    }

    #claimNativeEvent(event) {
        if (this.handledNativeEvents.has(event)) return false;
        this.handledNativeEvents.add(event);
        return true;
    }

    #handleNativeEvent(event, dispatch) {
        if (this.#claimNativeEvent(event)) dispatch();
    }

    /**
     * Find the actionable target by walking up the DOM tree
     * Solves the SVG-in-button and nested element problems
     * Uses configurable actionable patterns for maximum flexibility
     */
    findActionableTarget(target, boundary) { // Return if resolution is disabled
        const normalizedTarget = this._normalizeEventTarget(target);
        if (!normalizedTarget) return null;
        if (!this.actionableConfig.enabled) return normalizedTarget;

        let current = normalizedTarget;

        // Walk up the DOM tree until we hit the boundary element
        while (current && current !== boundary && current !== document) {
            // Check for configured actionable attributes
            for (const attr of this.actionableConfig.attributes) {
                if (current.hasAttribute(attr)) {
                    return current;
                }
            }

            // Check for configured actionable classes
            if (current.classList) {
                for (const className of this.actionableConfig.classes) {
                    if (current.classList.contains(className)) {
                        return current;
                    }
                }
            }

            // Check for configured actionable tags
            if (this.actionableConfig.tags.includes(current.tagName)) {
                return current;
            }

            current = current.parentElement;
        }

        // If we reached the boundary and it's actionable, return it
        if (current === boundary) {
            // Check configured actionable attributes on boundary
            for (const attr of this.actionableConfig.attributes) {
                if (boundary.hasAttribute(attr)) {
                    return boundary;
                }
            }

            // Check configured actionable classes on boundary
            if (boundary.classList) {
                for (const className of this.actionableConfig.classes) {
                    if (boundary.classList.contains(className)) {
                        return boundary;
                    }
                }
            }
        }

        return null;
    }

    /**
     * Cross-browser closest() implementation
     * @param {Element} element - Starting element
     * @param {string} selector - CSS selector to match
     * @returns {Element|Document|Window|null} - Closest matching ancestor or null
     */
    findClosest(element, selector) {
        // Handle global selectors (document, window)
        if (selector === 'document') return document;
        if (selector === 'window') return window;

        const normalizedElement = this._normalizeEventTarget(element);
        if (!normalizedElement) return null;

        // Use native closest() if available (modern browsers)
        if (normalizedElement.closest) {
            return normalizedElement.closest(selector);
        }

        // Fallback for older browsers (IE11, old Chrome/Firefox)
        let current = normalizedElement;

        // Simple selector parsing for basic cases
        const isIdSelector = selector.startsWith('#');
        const isClassSelector = selector.startsWith('.');
        const cleanSelector = selector.slice(1); // Remove # or .

        while (current && current !== document) {
            if (isIdSelector && current.id === cleanSelector) {
                return current;
            } else if (isClassSelector && current.classList && current.classList.contains(cleanSelector)) {
                return current;
            } else if (!isIdSelector && !isClassSelector && current.tagName && current.tagName.toLowerCase() === selector.toLowerCase()) {
                return current;
            }
            current = current.parentElement;
        }

        return null;
    }

    /**
     * Convert non-Element event targets (notably Text nodes) to their owning
     * element without changing document/window targets used by global listeners.
     * @private
     */
    _normalizeEventTarget(target) {
        if (!target || target === document || target === window || typeof target.closest === 'function') {
            return target || null;
        }
        return target.parentElement || null;
    }

    /**
     * Resolve method name using event-type specific aliases
     * @param {string} methodName - Original method name
     * @param {string} eventType - Event type for scoped alias lookup
     * @returns {string} - Resolved method name (or original if no alias)
     */
    resolveMethodName(methodName, eventType) {
        const eventAliases = this.aliases[eventType];
        return (eventAliases && eventAliases[methodName]) || methodName;
    }

    /**
     * Enhanced handler resolution with methods object and global fallback support
     * @param {string|Function} handlerName - Handler method name to resolve or function closure
     * @param {string} eventType - Event type for scoped alias lookup
     * @returns {Function|null} - Resolved handler function or null if not found
     */
    resolveHandler(handlerName, eventType) {
        // Support direct function references (closures)
        if (typeof handlerName === 'function') {
            return handlerName;
        }

        // First resolve any aliases
        const resolvedName = this.resolveMethodName(handlerName, eventType);

        // Define resolution order based on methodsFirst setting
        const resolutionOrder = this.methodsFirst
            ? ['methods', 'class', 'global']
            : ['class', 'methods', 'global'];

        for (const source of resolutionOrder) {
            if (source === 'class') {
                if (typeof this[resolvedName] === 'function') {
                    return this[resolvedName];
                }
            } else if (source === 'methods') {
                if (this.methods) {
                    // First check event-scoped methods: methods.click.clickHandler
                    if (this.methods[eventType] && typeof this.methods[eventType][resolvedName] === 'function') {
                        return this.methods[eventType][resolvedName];
                    }
                    // Then check global methods: methods.globalHandler
                    if (typeof this.methods[resolvedName] === 'function') {
                        return this.methods[resolvedName];
                    }
                }
            } else if (source === 'global') {
                if (this.enableGlobalFallback && typeof window !== 'undefined' && typeof window[resolvedName] === 'function') {
                    return window[resolvedName];
                }
            }
        }

        return null;
    }

    /**
     * Validate that a resolved handler exists and is callable
     * @param {string|Function} handlerName - Original handler name for error reporting (or function closure)
     * @param {string} eventType - Event type for context
     * @param {Function|null} resolvedHandler - The resolved handler function
     * @param {string} resolvedName - The resolved method name after alias processing
     * @returns {boolean} - True if valid, false if validation disabled or handler missing
     * @private
     */
    validateResolvedHandler(handlerName, eventType, resolvedHandler, resolvedName) {
        // Skip validation for function closures
        if (typeof handlerName === 'function') {
            return true;
        }

        if (!this.config.enableHandlerValidation) {
            return !!resolvedHandler; // Skip validation but return boolean
        }

        if (!resolvedHandler) {
            const aliasMsg = resolvedName !== handlerName ? ` (resolved from alias '${handlerName}')` : '';
            console.warn(`YEH: Handler method '${resolvedName}'${aliasMsg} not found for event '${eventType}' (checked class, methods object, and global scope)`);
            return false;
        }

        return true;
    }

    /**
     * Dynamically add a single event listener to existing instance
     * @param {string} target - CSS selector for target element
     * @param {string|object} eventConfig - Event type string or config object
     * @returns {boolean} - True if added, false if already exists
     */
    addEvent(target, eventConfig) {
        // Normalize the event config
        const normalizedConfig = typeof eventConfig === 'string'
            ? { type: eventConfig }
            : eventConfig;

        // Check if event already exists to prevent duplicates
        if (this.hasEvent(target, normalizedConfig.type)) {
            return false; // Already exists
        }

        // Add to eventMapping
        if (!this.eventMapping[target]) {
            this.eventMapping[target] = [];
        }
        this.eventMapping[target].push(normalizedConfig);

        // Register the new event
        this.registerSingleEvent(target, normalizedConfig);

        return true; // Successfully added
    }

    /**
     * Remove a specific event listener from target
     * @param {string} target - CSS selector for target element
     * @param {string} eventType - Event type to remove
     * @returns {boolean} - True if removed, false if not found
     */
    removeEvent(target, eventType) {
        if (!this.eventMapping[target]) return false;

        // Find and remove from eventMapping
        const initialLength = this.eventMapping[target].length;
        this.eventMapping[target] = this.eventMapping[target].filter(config => {
            const configType = typeof config === 'string' ? config : config.type;
            return configType !== eventType;
        });

        // If nothing was removed, return false
        if (this.eventMapping[target].length === initialLength) {
            return false;
        }

        // Clean up empty target
        if (this.eventMapping[target].length === 0) {
            delete this.eventMapping[target];
        }

        // Remove from internal tracking
        this.unregisterSingleEvent(target, eventType);

        return true; // Successfully removed
    }

    /**
     * Check if an event is currently registered
     * @param {string} target - CSS selector for target element
     * @param {string} eventType - Event type to check
     * @returns {boolean} - True if event exists
     */
    hasEvent(target, eventType) {
        if (!this.eventMapping[target]) return false;

        return this.eventMapping[target].some(config => {
            const configType = typeof config === 'string' ? config : config.type;
            return configType === eventType;
        });
    }

    /**
     * Register a single event listener (internal helper)
     * @private
     */
    registerEventListener(element, eventConfig, selector) {
        const eventType = typeof eventConfig === 'string' ? eventConfig : eventConfig.type;

        // Generate handler method name with configurable prefix
        const handlerMethodName = typeof eventConfig === 'object' && eventConfig.handler
            ? eventConfig.handler
            : this.handlerPrefix
                ? `${this.handlerPrefix}${eventType.charAt(0).toUpperCase() + eventType.slice(1)}`
                : eventType;

        // Validate handler exists using enhanced resolution
        const validatedHandler = this.resolveHandler(handlerMethodName, eventType);
        const resolvedName = this.resolveMethodName(handlerMethodName, eventType);
        if (!this.validateResolvedHandler(handlerMethodName, eventType, validatedHandler, resolvedName)) {
            return false;
        }

        const registration = {
            id: `yeh-${++this.registrationIndex}`,
            selector,
            eventType,
            element,
            eventConfig,
            handlerMethodName,
            handler: null,
            options: null,
            timerKeys: new Set(),
            debounceHandlers: new WeakMap(),
            fallbackDebounceHandler: null
        };
        const options = this.getEventOptions(eventConfig);
        const handler = this.createWrappedHandler(eventConfig, registration, eventType);
        registration.handler = handler;
        registration.options = options;

        // Validate before attaching. If native attachment throws, no bookkeeping
        // has been mutated, so failed registration cannot retain the element.
        element.addEventListener(eventType, handler, options);

        this.eventListeners.set(registration.id, registration);
        const elementRegistrations = this.elementHandlers.get(element) || [];
        elementRegistrations.push(registration);
        this.elementHandlers.set(element, elementRegistrations);

        if (!this.eventHandlerMap.has(eventType)) {
            this.eventHandlerMap.set(eventType, []);
        }

        this.eventHandlerMap.get(eventType).push({
            element,
            handler: handlerMethodName,
            selector,
            config: eventConfig,
            registrationId: registration.id
        });
        return true;
    }

    /**
     * Register a single event (internal helper)
     * @private
     */
    registerSingleEvent(selector, eventConfig) {
        const eventType = typeof eventConfig === 'string' ? eventConfig : eventConfig.type;
        const elements = this.getElements(selector);

        if (elements.length === 0) return;

        elements.forEach(element => {
            const alreadyRegistered = Array.from(this.eventListeners.values()).some(registration =>
                registration.element === element &&
                registration.selector === selector &&
                registration.eventType === eventType
            );
            if (!alreadyRegistered) {
                this.registerEventListener(element, eventConfig, selector);
            }
        });
    }

    /**
     * Unregister a single event (internal helper)
     * @private
     */
    unregisterSingleEvent(selector, eventType) {
        const registrations = Array.from(this.eventListeners.values()).filter(registration =>
            registration.selector === selector && registration.eventType === eventType
        );
        registrations.forEach(registration => this.removeRegistration(registration));
    }

    /**
     * Registrations own native listeners and timer keys. Remove by stored identity
     * so detached or reordered DOM elements cannot leave strong records behind.
     * @private
     */
    removeRegistration(registration) {
        registration.element.removeEventListener(registration.eventType, registration.handler, registration.options);
        this.eventListeners.delete(registration.id);

        const elementRegistrations = this.elementHandlers.get(registration.element) || [];
        const remaining = elementRegistrations.filter(item => item.id !== registration.id);
        if (remaining.length) this.elementHandlers.set(registration.element, remaining);
        else this.elementHandlers.delete(registration.element);

        const handlers = this.eventHandlerMap.get(registration.eventType) || [];
        const remainingHandlers = handlers.filter(item => item.registrationId !== registration.id);
        if (remainingHandlers.length) this.eventHandlerMap.set(registration.eventType, remainingHandlers);
        else this.eventHandlerMap.delete(registration.eventType);

        this.cleanupEventTimers(registration);
    }

    getEventOptions(eventConfig) {
        const shouldBePassive = this.passiveSupported && this.passiveEvents.includes(eventConfig.type || eventConfig);

        if (typeof eventConfig === 'string') {
            const options = shouldBePassive ? { passive: true } : {};
            // Add signal if AbortController is enabled
            if (this.abortController) {
                options.signal = this.abortController.signal;
            }
            return Object.keys(options).length > 0 ? options : false;
        }

        const options = {...(eventConfig.options || {})};
        if (options.signal === false) delete options.signal;
        // Apply passive if event type supports it, unless explicitly disabled with passive: false
        if (shouldBePassive && options.passive !== false) {
            options.passive = true;
        }

        // Add signal if AbortController is enabled and not explicitly disabled
        if (this.abortController && options.signal !== false) {
            options.signal = this.abortController.signal;
        }

        return Object.keys(options).length > 0 ? options : false;
    }

    registerEvents() {
        Object.entries(this.eventMapping).forEach(([key, config]) => {
            const isSimplified = Array.isArray(config);
            const elementSelector = isSimplified ? key : config.element;
            const events = isSimplified ? config : config.events;

            const elements = this.getElements(elementSelector);
            if (elements.length === 0) return;

            elements.forEach((element) => {
                events.forEach(eventConfig => {
                    // Use the shared registration logic
                    this.registerEventListener(element, eventConfig, elementSelector);
                });
            });
        });
        return this;
    }

    /**
     * Clean up throttle/debounce timers for a specific event
     * @private
     */
    cleanupEventTimers(registration) {
        registration.timerKeys.forEach((key) => {
            const throttleRecord = this.throttleTimers.get(key);
            if (throttleRecord) {
                YEH._clearThrottleTimer(throttleRecord);
                this.throttleTimers.delete(key);
            }

            const debounceRecord = this.debounceTimers.get(key);
            if (debounceRecord) {
                YEH._clearDebounceTimer(debounceRecord);
                this.debounceTimers.delete(key);
            }
        });
        registration.timerKeys.clear();
    }

    abort() {
        if (this.abortController) {
            this.abortController.abort();
            this.abortController = null;
        }
        return this;
    }

    destroy() {
        // AbortController removes signal-bound listeners, but explicit removal is
        // still required for stable bookkeeping and non-signal listeners.
        if (this.abortController) {
            this.abort();
        }
        Array.from(this.eventListeners.values()).forEach(registration => this.removeRegistration(registration));

        this.elementHandlers = new WeakMap();
        this.distanceCache = new WeakMap();

        // Clean up throttle timers
        this.throttleTimers.forEach(YEH._clearThrottleTimer);
        this.throttleTimers.clear();

        // Debounce timer maps own their delayed callbacks. Clear their records so
        // callbacks cannot outlive the DOM listener lifecycle that created them.
        this.debounceTimers.forEach(YEH._clearDebounceTimer);
        this.debounceTimers.clear();

        return this;
    }

    /**
     * Get comprehensive statistics about the event handler instance
     * @returns {object|null} - Statistics object with various metrics, or null if stats disabled
     */
    getStats() {
        if (!this.enableStats) return null;

        const configs = Array.from(this.eventListeners.values());

        // Count event types
        const eventTypes = {};
        configs.forEach(registration => {
            eventTypes[registration.eventType] = (eventTypes[registration.eventType] || 0) + 1;
        });

        // Count unique elements
        const uniqueElements = new Set(configs.map(config => config.element));

        return {
            totalListeners: this.eventListeners.size,
            totalElements: uniqueElements.size,
            totalEventTypes: Object.keys(eventTypes).length,
            elementsWithListeners: Object.keys(this.eventMapping),
            eventTypes,
            userHasInteracted: this.userHasInteracted,
            activeTimers: {
                throttle: this.throttleTimers.size,
                debounce: this.debounceTimers.size,
            },
            distanceCache: {
                type: 'WeakMap (disabled by default)',
                enabled: this.enableDistanceCache,
            }
        };
    }

    debounce(fn, delay, key, options) {
        return YEH._debounceImplementation(fn, delay, key, this.debounceTimers, options);
    }

    throttle(fn, delay, key, options) {
        return YEH._throttleImplementation(fn, delay, key, this.throttleTimers, options);
    }

    detectPassiveSupport() {
        this.passiveSupported = YEH.isPassiveSupported();
    }

    dispatch(type, detail = null, target = document) {
        target.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
        return this;
    }

    /**
     * Static dispatch method for use without instance
     * @param {string} type - Event type to dispatch
     * @param {any} detail - Event detail payload
     * @param {Element} target - Target element (defaults to document)
     * @returns {CustomEvent} - The dispatched event
     */
    static dispatch(type, detail = null, target = document) {
        const event = new CustomEvent(type, { detail, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        return event;
    }

    /**
     * Shared debounce implementation used by both instance and static methods
     * Supports leading and trailing edge execution
     * @private
     * @static
     */
    static _debounceImplementation(fn, delay, key, timers, options = {}) {
        const { leading = false, trailing = true } = options;

        return function(...args) {
            const timerData = timers.get(key);
            const hadTimer = !!timerData;

            // Clear existing timer if present
            if (hadTimer) {
                clearTimeout(timerData.timerId);
            }

            const timerRecord = {timerId: null, args};
            timers.set(key, timerRecord);
            // Set the record before calling user code so an exception cannot strand the key.
            timerRecord.timerId = setTimeout(() => {
                if (timers.get(key) !== timerRecord) return;
                // Trailing edge: execute with latest arguments (unless leading-only)
                try {
                    if (trailing && (!leading || hadTimer)) {
                        fn.apply(this, args);
                    }
                } finally {
                    if (timers.get(key) === timerRecord) timers.delete(key);
                }
            }, delay);

            // Leading edge: execute after its cleanup record has been installed.
            if (leading && !hadTimer) fn.apply(this, args);
        };
    }

    /**
     * Clear one debounce record created by _debounceImplementation.
     * Timer maps own these records so delayed callbacks cannot outlive listener cleanup.
     * @private
     * @static
     */
    static _clearDebounceTimer(timerRecord) {
        if (timerRecord?.timerId) {
            clearTimeout(timerRecord.timerId);
        }
    }

    /**
     * Shared throttle implementation used by both instance and static methods.
     * One delay window owns at most one trailing call; a later window cannot run
     * a callback queued by an earlier one.
     * @private
     * @static
     */
    static _throttleImplementation(fn, delay, key, timers, options = {}) {
        const { leading = true, trailing = true } = options;

        return function(...args) {
            let timerRecord = timers.get(key);

            if (!timerRecord) {
                timerRecord = {
                    timerId: null,
                    lastArgs: leading ? null : args,
                    lastThis: leading ? null : this
                };
                timers.set(key, timerRecord);
                timerRecord.timerId = setTimeout(() => {
                    // A cleaned-up/replaced record must never invoke a stale callback.
                    if (timers.get(key) !== timerRecord) return;
                    try {
                        if (trailing && timerRecord.lastArgs) {
                            fn.apply(timerRecord.lastThis, timerRecord.lastArgs);
                        }
                    } finally {
                        if (timers.get(key) === timerRecord) timers.delete(key);
                    }
                }, delay);
                if (leading) fn.apply(this, args);
                return;
            }

            // Calls inside this window replace the one optional trailing callback.
            if (trailing) {
                timerRecord.lastArgs = args;
                timerRecord.lastThis = this;
            }
        };
    }

    /** @private */
    static _clearThrottleTimer(timerRecord) {
        if (timerRecord?.timerId) clearTimeout(timerRecord.timerId);
    }

    /**
     * Static debouncers share the default key by design. Supply a unique key
     * whenever independent callers must not cancel one another's trailing call.
     */
    static debounce(fn, delay, key = 'default', options) {
        if (!YEH._staticDebounceTimers) {
            YEH._staticDebounceTimers = new Map();
        }

        return YEH._debounceImplementation(fn, delay, key, YEH._staticDebounceTimers, options);
    }

    static throttle(fn, delay, key = 'default', options) {
        if (!YEH._staticThrottleTimers) {
            YEH._staticThrottleTimers = new Map();
        }

        return YEH._throttleImplementation(fn, delay, key, YEH._staticThrottleTimers, options);
    }

    /**
     * Check passive support globally (cached result shared across all instances)
     * @returns {boolean} - True if passive listeners are supported
     * @static
     */
    static isPassiveSupported() {
        if (YEH._passiveSupportCache !== undefined) {
            return YEH._passiveSupportCache;
        }

        YEH._passiveSupportCache = false;

        try {
            const opts = Object.defineProperty({}, 'passive', {
                get: () => {
                    YEH._passiveSupportCache = true;
                    return true;
                }
            });
            window.addEventListener('testPassive', null, opts);
            window.removeEventListener('testPassive', null, opts);
        } catch (e) {
            YEH._passiveSupportCache = false;
        }

        return YEH._passiveSupportCache;
    }
}

/**
 * Cache for passive event support detection
 * @type {boolean|undefined}
 * @private
 */
YEH._passiveSupportCache = undefined;

export {YEH};
export default YEH;
