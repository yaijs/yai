var __defProp = Object.defineProperty;
var __typeError = (msg) => {
  throw TypeError(msg);
};
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
var __accessCheck = (obj, member, msg) => member.has(obj) || __typeError("Cannot " + msg);
var __privateAdd = (obj, member, value) => member.has(obj) ? __typeError("Cannot add the same private member more than once") : member instanceof WeakSet ? member.add(obj) : member.set(obj, value);
var __privateMethod = (obj, member, method) => (__accessCheck(obj, member, "access private method"), method);
var _YEH_instances, claimNativeEvent_fn, handleNativeEvent_fn;
const callbacks = /* @__PURE__ */ new Map();
const states = /* @__PURE__ */ new WeakMap();
const owners = /* @__PURE__ */ new WeakMap();
const warnings = /* @__PURE__ */ new WeakMap();
const loadedStyles = /* @__PURE__ */ new Set();
const NAME = /^[A-Za-z][A-Za-z0-9_.-]*$/;
const diagnostic = (element, name, message) => {
  let names = warnings.get(element);
  if (!names) warnings.set(element, names = /* @__PURE__ */ new Set());
  if (!names.has(`${name}:${message}`)) {
    names.add(`${name}:${message}`);
    console.warn(`YaiOnDemand: ${message} (${name})`);
  }
};
const result = (status, element, name, mode, reused = false, extra = {}) => ({ status, element, name, mode, reused, ...extra });
const reason = (error) => ({ name: (error == null ? void 0 : error.name) || "Error", message: String((error == null ? void 0 : error.message) || error || "Callback failed") });
const isThenable = (value) => value && typeof value.then === "function";
const normalizeStyles = (styles) => {
  if (!styles) return [];
  const list = Array.isArray(styles) ? styles : [styles];
  return list.filter((href) => typeof href === "string" && href.trim().length > 0).map((href) => href.trim());
};
const loadStylesheet = (href, signal) => {
  if (typeof document === "undefined") return Promise.resolve();
  if (signal == null ? void 0 : signal.aborted) return Promise.resolve();
  const resolved = new URL(href, document.baseURI || location.href).href;
  if (loadedStyles.has(resolved)) return Promise.resolve();
  const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find((el) => el.href === resolved);
  if (existing) {
    loadedStyles.add(resolved);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    var _a;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = resolved;
    link.dataset.yaiOnDemandStyles = "";
    const onAbort = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      var _a2;
      link.onload = null;
      link.onerror = null;
      (_a2 = signal == null ? void 0 : signal.removeEventListener) == null ? void 0 : _a2.call(signal, "abort", onAbort);
    };
    link.onload = () => {
      cleanup();
      loadedStyles.add(resolved);
      resolve();
    };
    link.onerror = () => {
      cleanup();
      reject(new Error(`Failed to load stylesheet: ${href}`));
    };
    (_a = signal == null ? void 0 : signal.addEventListener) == null ? void 0 : _a.call(signal, "abort", onAbort, { once: true });
    document.head.appendChild(link);
  });
};
const applyStyles = async (styles, signal) => {
  const hrefs = normalizeStyles(styles);
  for (const href of hrefs) {
    if (signal == null ? void 0 : signal.aborted) return;
    await loadStylesheet(href, signal);
  }
};
const resolveKey = (entry) => {
  if (!entry || typeof entry !== "object") throw new TypeError("YaiOnDemand: manifest entry must be an object");
  const name = typeof entry.name === "string" ? entry.name.trim() : "";
  const namespace = typeof entry.namespace === "string" ? entry.namespace.trim() : "";
  const key = namespace ? `${namespace}.${name}` : name;
  if (!key || !NAME.test(key)) throw new TypeError(`YaiOnDemand: invalid manifest key (${key || "empty"})`);
  return key;
};
const createManifestCallback = (entry, loaders, options = {}) => {
  const key = resolveKey(entry);
  const exportName = entry.exportName || entry.export || "default";
  const strictExports = options.strictExports ?? true;
  const loader = typeof entry.loader === "function" ? entry.loader : loaders && typeof loaders[key] === "function" ? loaders[key] : null;
  if (typeof loader !== "function") {
    throw new TypeError(`YaiOnDemand: missing loader for manifest entry (${key})`);
  }
  return async (context) => {
    var _a, _b, _c;
    if ((_a = context == null ? void 0 : context.signal) == null ? void 0 : _a.aborted) return;
    await applyStyles(entry.styles, context == null ? void 0 : context.signal);
    if ((_b = context == null ? void 0 : context.signal) == null ? void 0 : _b.aborted) return;
    const mod = await loader(context);
    if ((_c = context == null ? void 0 : context.signal) == null ? void 0 : _c.aborted) return;
    let handler = null;
    if (typeof mod === "function") {
      handler = mod;
    } else if (mod && typeof mod === "object") {
      handler = mod[exportName] ?? (exportName === "default" ? mod.mount : null);
    }
    if (typeof handler !== "function") {
      const msg = `export "${exportName}" is not a function`;
      if (strictExports) throw new TypeError(`YaiOnDemand: ${msg} (${key})`);
      diagnostic(context.element, key, msg);
      return;
    }
    const mergedContext = entry.options ? { ...context, metadata: { ...entry.options, ...context.metadata } } : context;
    return handler(mergedContext);
  };
};
class YaiOnDemand {
  static register(name, callback, options = {}) {
    if (typeof name !== "string" || !NAME.test(name)) throw new TypeError("YaiOnDemand: invalid callback name");
    if (typeof callback !== "function") throw new TypeError("YaiOnDemand: callback must be a function");
    const existing = callbacks.get(name);
    if (existing && existing !== callback && !options.replace) throw new Error(`YaiOnDemand: callback already registered (${name})`);
    callbacks.set(name, callback);
    return callback;
  }
  static registerManifest(entries, options = {}) {
    if (!Array.isArray(entries)) throw new TypeError("YaiOnDemand: manifest must be an array");
    const loaders = options.loaders && typeof options.loaders === "object" ? options.loaders : null;
    const registered = [];
    for (const entry of entries) {
      const key = resolveKey(entry);
      const callback = createManifestCallback(entry, loaders, options);
      const entryOptions = { ...options, ...entry.replace !== void 0 ? { replace: entry.replace } : {} };
      this.register(key, callback, entryOptions);
      registered.push(key);
    }
    return registered;
  }
  static unregister(name, callback) {
    return callbacks.get(name) === callback ? (callbacks.delete(name), true) : false;
  }
  static has(name) {
    return callbacks.has(name);
  }
  static getState(element) {
    var _a;
    return element instanceof Element ? ((_a = states.get(element)) == null ? void 0 : _a.status) || "idle" : "idle";
  }
  static cancel(element) {
    const record = element instanceof Element && states.get(element);
    if (!record || record.status !== "pending") return false;
    record.status = "aborted";
    record.controller.abort();
    record.finish(result("aborted", element, record.name, record.mode));
    return true;
  }
  static cancelOwner(owner) {
    if (!owner || typeof owner !== "object" && typeof owner !== "function") return 0;
    const records = owners.get(owner);
    if (!records) return 0;
    return [...records].reduce((count, record) => count + (this.cancel(record.element) ? 1 : 0), 0);
  }
  static run(element, context = {}) {
    var _a;
    try {
      if (!(element instanceof Element)) return Promise.resolve(result("ignored", null, null, null));
      const name = (_a = element.dataset.yaiOnDemand) == null ? void 0 : _a.trim();
      if (!name) return Promise.resolve(result("ignored", element, null, null));
      const mode = element.dataset.yaiOnDemandMode === "always" ? "always" : "once";
      const current = states.get(element);
      if ((current == null ? void 0 : current.status) === "pending") return current.promise.then((value2) => ({ ...value2, reused: true }));
      if (mode === "once" && (current == null ? void 0 : current.status) === "completed") return Promise.resolve(result("completed", element, name, mode, true));
      const callback = callbacks.get(name);
      if (!callback) {
        diagnostic(element, name, "callback is not registered; register before activation or run manually");
        return Promise.resolve(result("missing", element, name, mode));
      }
      const controller = new AbortController();
      const owner = context.owner && (typeof context.owner === "object" || typeof context.owner === "function") ? context.owner : null;
      let resolve;
      const record = { element, name, mode, controller, status: "pending", promise: new Promise((done) => resolve = done), finish: null };
      record.finish = (value2) => {
        var _a2;
        if (record.finished) return;
        record.finished = true;
        (_a2 = owners.get(owner)) == null ? void 0 : _a2.delete(record);
        if (states.get(element) === record) states.set(element, { ...record, status: value2.status });
        resolve(value2);
      };
      states.set(element, record);
      if (owner) {
        let set = owners.get(owner);
        if (!set) owners.set(owner, set = /* @__PURE__ */ new Set());
        set.add(record);
      }
      const callbackContext = { ...context, element, component: context.component || null, owner, trigger: context.trigger || null, event: context.event || null, action: context.action || "manual", signal: controller.signal, mode, metadata: { ...context.metadata } };
      let value;
      try {
        value = callback(callbackContext);
      } catch (error) {
        record.status = "failed";
        record.finish(result("failed", element, name, mode, false, { reason: reason(error) }));
        return record.promise;
      }
      if (!isThenable(value)) {
        if (controller.signal.aborted) record.finish(result("aborted", element, name, mode));
        else {
          record.status = "completed";
          record.finish(result("completed", element, name, mode, false, { value }));
        }
        return record.promise;
      }
      Promise.resolve(value).then((value2) => record.finish(controller.signal.aborted ? result("aborted", element, name, mode) : result("completed", element, name, mode, false, { value: value2 })), (error) => record.finish(controller.signal.aborted ? result("aborted", element, name, mode) : result("failed", element, name, mode, false, { reason: reason(error) })));
      return record.promise;
    } catch (error) {
      return Promise.resolve(result("failed", element instanceof Element ? element : null, null, null, false, { reason: reason(error) }));
    }
  }
}
const _YEH = class _YEH {
  constructor(eventMapping = {}, aliases = {}, config = {}) {
    __privateAdd(this, _YEH_instances);
    var _a, _b;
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
      ...config
    };
    this.eventMapping = eventMapping;
    this.aliases = aliases;
    this.enableStats = this.config.enableStats;
    this.methods = this.config.methods || {};
    this.enableGlobalFallback = this.config.enableGlobalFallback;
    this.methodsFirst = this.config.methodsFirst;
    this.eventListeners = /* @__PURE__ */ new Map();
    this.elementHandlers = /* @__PURE__ */ new WeakMap();
    this.eventHandlerMap = /* @__PURE__ */ new Map();
    this.hooks = /* @__PURE__ */ new Map();
    this.registrationIndex = 0;
    this.elementIds = /* @__PURE__ */ new WeakMap();
    this.nextElementId = 0;
    this.handledNativeEvents = /* @__PURE__ */ new WeakSet();
    this.throttleTimers = /* @__PURE__ */ new Map();
    this.debounceTimers = /* @__PURE__ */ new Map();
    this.userHasInteracted = false;
    this.passiveSupported = false;
    this.passiveEvents = this.config.passiveEvents || [
      "scroll",
      "touchstart",
      "touchmove",
      "touchend",
      "touchcancel",
      "wheel",
      "mousewheel",
      "pointermove",
      "pointerenter",
      "pointerleave",
      "resize",
      "orientationchange",
      "load",
      "beforeunload",
      "unload"
    ];
    this.config.callable = {
      ...this.config.callable,
      beforeHandleEvent: ((_a = this.config.callable) == null ? void 0 : _a.beforeHandleEvent) || [],
      afterHandleEvent: ((_b = this.config.callable) == null ? void 0 : _b.afterHandleEvent) || []
    };
    for (const [hookName, configured] of Object.entries(this.config.callable)) {
      const callbacks2 = _YEH._normalizeHooks(configured);
      if (callbacks2.length) this.hooks.set(hookName, [...callbacks2]);
    }
    this.handlerPrefix = this.config.handlerPrefix !== void 0 ? this.config.handlerPrefix : "handle";
    this.abortController = this.config.abortController ? new AbortController() : null;
    this.autoTargetResolution = this.config.autoTargetResolution;
    this.targetResolutionEvents = this.config.targetResolutionEvents || ["click", "touchstart", "touchend", "mousedown", "mouseup"];
    this.stopPropagationEvents = Array.isArray(this.config.stopPropagationEvents) ? new Set(this.config.stopPropagationEvents) : null;
    this.distanceCache = /* @__PURE__ */ new WeakMap();
    this.enableDistanceCache = this.config.enableDistanceCache;
    this.actionableConfig = {
      attributes: this.config.actionableAttributes || ["data-action"],
      classes: this.config.actionableClasses || ["yeh-event"],
      tags: this.config.actionableTags || [],
      enabled: this.config.enableActionableTargets !== false
      // Default: enabled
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
    const eventTarget = this._normalizeEventTarget(event.target || event.currentTarget);
    if (!eventTarget) return;
    this.checkUserInteraction(event);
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
        let resolvedTarget = eventTarget;
        if (this.autoTargetResolution && this.targetResolutionEvents.includes(event.type)) {
          const actionableTarget = this.findActionableTarget(eventTarget, closestHandler.element);
          if (actionableTarget) {
            resolvedTarget = actionableTarget;
          } else if (this.actionableConfig.enabled) {
            return;
          }
        }
        const actualClosestElement = this.findClosest(eventTarget, closestHandler.selector);
        let result2;
        const eventConfig = closestHandler.config;
        const hookPayload = {
          event,
          target: resolvedTarget,
          element: actualClosestElement,
          eventType: event.type,
          handler: closestHandler.handler
        };
        try {
          this._executeHook("beforeHandleEvent", hookPayload);
          result2 = handler.call(this, event, resolvedTarget, actualClosestElement);
          this._executeHook("afterHandleEvent", { ...hookPayload, result: result2 });
        } finally {
          const shouldPreventDefault = typeof eventConfig === "object" && eventConfig.preventDefault !== void 0 ? eventConfig.preventDefault : this.config.autoPreventDefault.includes(event.type);
          const shouldStopPropagation = typeof eventConfig === "object" && eventConfig.stopPropagation !== void 0 ? eventConfig.stopPropagation : this.stopPropagationEvents ? this.stopPropagationEvents.has(event.type) : this.config.stopPropagation !== false;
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
    if (typeof configured === "function") return [configured];
    if (Array.isArray(configured)) return configured.filter((cb) => typeof cb === "function");
    return [];
  }
  _getHookList(hookName, instance = this, create = false) {
    var _a, _b;
    if (instance === this || !instance) {
      let list = this.hooks.get(hookName);
      if (!list && create) {
        list = [];
        this.hooks.set(hookName, list);
      }
      return list || [];
    }
    if (typeof instance._getHookList === "function") {
      return instance._getHookList(hookName, instance, create);
    }
    return _YEH._normalizeHooks((_b = (_a = instance.config) == null ? void 0 : _a.callable) == null ? void 0 : _b[hookName]);
  }
  _executeHook(hookName, context = {}, instance = this) {
    const callbacks2 = this._getHookList(hookName, instance, false);
    if (!callbacks2.length) return;
    const results = [];
    for (const callback of [...callbacks2]) {
      if (typeof callback === "function") {
        results.push(callback(context, instance));
      }
    }
    return results;
  }
  hook(hookName, callback, instance = this) {
    if (typeof callback !== "function") return instance;
    if (instance === this) {
      const list = this._getHookList(hookName, instance, true);
      if (!list.includes(callback)) list.push(callback);
      if (!this.config.callable) this.config.callable = {};
      const current = _YEH._normalizeHooks(this.config.callable[hookName]);
      if (!current.includes(callback)) current.push(callback);
      this.config.callable[hookName] = current;
      return instance;
    }
    if ((instance == null ? void 0 : instance.events) === this && typeof this.hook === "function") {
      const list = this._getHookList(hookName, this, true);
      if (!list.includes(callback)) list.push(callback);
      if (!this.config.callable) this.config.callable = {};
      const current = _YEH._normalizeHooks(this.config.callable[hookName]);
      if (!current.includes(callback)) current.push(callback);
      this.config.callable[hookName] = current;
      return instance;
    }
    if (typeof (instance == null ? void 0 : instance.hook) === "function") {
      instance.hook(hookName, callback);
    }
    return instance;
  }
  unhook(hookName, callback, instance = this) {
    var _a;
    if (instance === this) {
      const list = this.hooks.get(hookName);
      if (list) {
        const filtered = list.filter((cb) => cb !== callback);
        if (filtered.length) this.hooks.set(hookName, filtered);
        else this.hooks.delete(hookName);
      }
      if (((_a = this.config.callable) == null ? void 0 : _a[hookName]) != null) {
        const filtered = _YEH._normalizeHooks(this.config.callable[hookName]).filter((cb) => cb !== callback);
        this.config.callable[hookName] = filtered.length ? filtered : null;
      }
      return instance;
    }
    if (typeof instance.unhook === "function") instance.unhook(hookName, callback);
    return instance;
  }
  clearHooks(hookName, instance = this) {
    if (instance === this) {
      if (hookName) {
        this.hooks.delete(hookName);
        if (this.config.callable) this.config.callable[hookName] = null;
      } else {
        this.hooks.clear();
        if (this.config.callable) {
          for (const key of Object.keys(this.config.callable)) {
            this.config.callable[key] = null;
          }
        }
      }
      return instance;
    }
    if (typeof instance.clearHooks === "function") instance.clearHooks(hookName);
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
    this.addEvent(target || "document", { type, handler });
    return this;
  }
  subscribe(type, handler, target) {
    this.on(type, handler, target);
    return this;
  }
  emit(type, detail, target) {
    if (typeof target === "string") {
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
    if (container === document || container === window) {
      return 1e3;
    }
    const targetCache = this.distanceCache.get(target);
    if (targetCache == null ? void 0 : targetCache.has(container)) {
      return targetCache.get(container);
    }
    const distance = this.calculateDOMDistance(target, container);
    if (distance !== Infinity) {
      const cache = targetCache || /* @__PURE__ */ new WeakMap();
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
      return 1e3;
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
    this.distanceCache = /* @__PURE__ */ new WeakMap();
  }
  /**
   * Validate configuration and provide helpful error messages
   * @private
   */
  validateConfiguration() {
    if (!this.eventMapping || typeof this.eventMapping !== "object") {
      throw new Error("YEH: eventMapping must be a non-null object");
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
    if (!selector || typeof selector !== "string") {
      throw new Error(`YEH: Selector must be a non-empty string, got: ${typeof selector}`);
    }
    if (!Array.isArray(config)) {
      if (!config || typeof config !== "object" || !Array.isArray(config.events)) {
        throw new Error(`YEH: Config for selector "${selector}" must be an event array or {element, events} mapping`);
      }
      const element = config.element;
      const validElement = typeof element === "string" && element.trim() || element && typeof element.addEventListener === "function";
      if (!validElement) {
        throw new Error(`YEH: Expanded mapping "${selector}" must provide a non-empty selector or Element in "element"`);
      }
      config.events.forEach((eventConfig, index) => {
        this.validateEventConfig(typeof element === "string" ? element : selector, eventConfig, index);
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
    if (typeof eventConfig === "string") {
      if (!eventConfig.trim()) {
        throw new Error(`YEH: Event type for selector "${selector}" at index ${index} cannot be empty`);
      }
      return;
    }
    if (!eventConfig || typeof eventConfig !== "object") {
      throw new Error(`YEH: Event config for selector "${selector}" at index ${index} must be string or object, got: ${typeof eventConfig}`);
    }
    if (!eventConfig.type || typeof eventConfig.type !== "string") {
      throw new Error(`YEH: Event config for selector "${selector}" at index ${index} must have a valid "type" property`);
    }
    if (eventConfig.throttle !== void 0) {
      if (typeof eventConfig.throttle !== "number" || eventConfig.throttle <= 0) {
        throw new Error(`YEH: Throttle value for selector "${selector}" at index ${index} must be a positive number, got: ${eventConfig.throttle}`);
      }
    }
    if (eventConfig.debounce !== void 0) {
      if (typeof eventConfig.debounce !== "number" || eventConfig.debounce <= 0) {
        throw new Error(`YEH: Debounce value for selector "${selector}" at index ${index} must be a positive number, got: ${eventConfig.debounce}`);
      }
    }
    if (eventConfig.throttle && eventConfig.debounce) {
      throw new Error(`YEH: Event config for selector "${selector}" at index ${index} cannot have both throttle and debounce`);
    }
    if (eventConfig.handler !== void 0 && typeof eventConfig.handler !== "string") {
      throw new Error(`YEH: Handler for selector "${selector}" at index ${index} must be a string, got: ${typeof eventConfig.handler}`);
    }
  }
  /**
   * Validate actionable target configuration
   * @private
   */
  validateActionableConfig() {
    if (this.config.actionableAttributes !== void 0) {
      if (!Array.isArray(this.config.actionableAttributes)) {
        throw new Error("YEH: actionableAttributes must be an array of strings");
      }
      for (const attr of this.config.actionableAttributes) {
        if (typeof attr !== "string" || !attr.trim()) {
          throw new Error("YEH: actionableAttributes must contain non-empty strings");
        }
      }
    }
    if (this.config.actionableClasses !== void 0) {
      if (!Array.isArray(this.config.actionableClasses)) {
        throw new Error("YEH: actionableClasses must be an array of strings");
      }
      for (const className of this.config.actionableClasses) {
        if (typeof className !== "string" || !className.trim()) {
          throw new Error("YEH: actionableClasses must contain non-empty strings");
        }
      }
    }
    if (this.config.actionableTags !== void 0) {
      if (!Array.isArray(this.config.actionableTags)) {
        throw new Error("YEH: actionableTags must be an array of strings");
      }
      for (const tagName of this.config.actionableTags) {
        if (typeof tagName !== "string" || !tagName.trim()) {
          throw new Error("YEH: actionableTags must contain non-empty strings");
        }
      }
    }
    if (this.config.enableActionableTargets !== void 0 && typeof this.config.enableActionableTargets !== "boolean") {
      throw new Error("YEH: enableActionableTargets must be a boolean");
    }
    if (this.config.handlerPrefix !== void 0 && typeof this.config.handlerPrefix !== "string") {
      throw new Error("YEH: handlerPrefix must be a string");
    }
  }
  /**
   * Get DOM elements from selector string or element reference
   * @private
   */
  getElements(selector) {
    if (typeof selector === "string") {
      if (selector === "document") return [document];
      if (selector === "window") return [window];
      return Array.from(document.querySelectorAll(selector));
    }
    return selector instanceof Element ? [selector] : [];
  }
  /**
   * Create a wrapped handler with throttle/debounce if needed
   * @private
   */
  createWrappedHandler(eventConfig, registration, eventType) {
    let handler = { handleEvent: (event) => __privateMethod(this, _YEH_instances, handleNativeEvent_fn).call(this, event, () => this.handleEvent(event)) };
    if (typeof eventConfig === "object") {
      if ((eventConfig.debounce || eventConfig.throttle) && eventConfig.preventDefault !== void 0) {
        console.warn(
          `YEH: Mixing debounce/throttle with preventDefault on '${eventType}' event is not recommended. preventDefault requires immediate execution, but debounce/throttle delays handler execution. Use either rate-limiting (debounce/throttle) OR preventDefault, not both.`
        );
      }
      if (eventConfig.throttle) {
        const throttleKey = `${registration.id}-throttle`;
        registration.timerKeys.add(throttleKey);
        const options = {
          leading: eventConfig.leading !== false,
          // Default true
          trailing: eventConfig.trailing !== false
          // Default true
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
        handler.handleEvent = (event) => __privateMethod(this, _YEH_instances, handleNativeEvent_fn).call(this, event, () => throttled(event));
      } else if (eventConfig.debounce) {
        const options = {
          leading: eventConfig.leading === true,
          // Default false
          trailing: eventConfig.trailing !== false,
          // Default true
          perElement: eventConfig.perElement !== false
          // Default true for element isolation
        };
        if (options.perElement) {
          handler = {
            handleEvent: (event) => {
              if (!__privateMethod(this, _YEH_instances, claimNativeEvent_fn).call(this, event)) return;
              let elementId = null;
              const target = this._normalizeEventTarget(event.target);
              if (target && target.dataset) {
                elementId = target.dataset.yehDid || target.id || target.getAttribute("name");
              }
              if (!elementId && target && (typeof target === "object" || typeof target === "function")) {
                elementId = this.elementIds.get(target);
                if (!elementId) {
                  elementId = `element-${++this.nextElementId}`;
                  this.elementIds.set(target, elementId);
                }
              }
              const debounceKey = `${registration.id}-${elementId || "target"}-debounce`;
              registration.timerKeys.add(debounceKey);
              const canCacheByTarget = target && (typeof target === "object" || typeof target === "function");
              let debounced = canCacheByTarget ? registration.debounceHandlers.get(target) : registration.fallbackDebounceHandler;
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
          handler.handleEvent = (event) => __privateMethod(this, _YEH_instances, handleNativeEvent_fn).call(this, event, () => debounced(event));
        }
      }
    }
    return handler;
  }
  /**
   * Find the actionable target by walking up the DOM tree
   * Solves the SVG-in-button and nested element problems
   * Uses configurable actionable patterns for maximum flexibility
   */
  findActionableTarget(target, boundary) {
    const normalizedTarget = this._normalizeEventTarget(target);
    if (!normalizedTarget) return null;
    if (!this.actionableConfig.enabled) return normalizedTarget;
    let current = normalizedTarget;
    while (current && current !== boundary && current !== document) {
      for (const attr of this.actionableConfig.attributes) {
        if (current.hasAttribute(attr)) {
          return current;
        }
      }
      if (current.classList) {
        for (const className of this.actionableConfig.classes) {
          if (current.classList.contains(className)) {
            return current;
          }
        }
      }
      if (this.actionableConfig.tags.includes(current.tagName)) {
        return current;
      }
      current = current.parentElement;
    }
    if (current === boundary) {
      for (const attr of this.actionableConfig.attributes) {
        if (boundary.hasAttribute(attr)) {
          return boundary;
        }
      }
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
    if (selector === "document") return document;
    if (selector === "window") return window;
    const normalizedElement = this._normalizeEventTarget(element);
    if (!normalizedElement) return null;
    if (normalizedElement.closest) {
      return normalizedElement.closest(selector);
    }
    let current = normalizedElement;
    const isIdSelector = selector.startsWith("#");
    const isClassSelector = selector.startsWith(".");
    const cleanSelector = selector.slice(1);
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
    if (!target || target === document || target === window || typeof target.closest === "function") {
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
    return eventAliases && eventAliases[methodName] || methodName;
  }
  /**
   * Enhanced handler resolution with methods object and global fallback support
   * @param {string|Function} handlerName - Handler method name to resolve or function closure
   * @param {string} eventType - Event type for scoped alias lookup
   * @returns {Function|null} - Resolved handler function or null if not found
   */
  resolveHandler(handlerName, eventType) {
    if (typeof handlerName === "function") {
      return handlerName;
    }
    const resolvedName = this.resolveMethodName(handlerName, eventType);
    const resolutionOrder = this.methodsFirst ? ["methods", "class", "global"] : ["class", "methods", "global"];
    for (const source of resolutionOrder) {
      if (source === "class") {
        if (typeof this[resolvedName] === "function") {
          return this[resolvedName];
        }
      } else if (source === "methods") {
        if (this.methods) {
          if (this.methods[eventType] && typeof this.methods[eventType][resolvedName] === "function") {
            return this.methods[eventType][resolvedName];
          }
          if (typeof this.methods[resolvedName] === "function") {
            return this.methods[resolvedName];
          }
        }
      } else if (source === "global") {
        if (this.enableGlobalFallback && typeof window !== "undefined" && typeof window[resolvedName] === "function") {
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
    if (typeof handlerName === "function") {
      return true;
    }
    if (!this.config.enableHandlerValidation) {
      return !!resolvedHandler;
    }
    if (!resolvedHandler) {
      const aliasMsg = resolvedName !== handlerName ? ` (resolved from alias '${handlerName}')` : "";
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
    const normalizedConfig = typeof eventConfig === "string" ? { type: eventConfig } : eventConfig;
    if (this.hasEvent(target, normalizedConfig.type)) {
      return false;
    }
    if (!this.eventMapping[target]) {
      this.eventMapping[target] = [];
    }
    this.eventMapping[target].push(normalizedConfig);
    this.registerSingleEvent(target, normalizedConfig);
    return true;
  }
  /**
   * Remove a specific event listener from target
   * @param {string} target - CSS selector for target element
   * @param {string} eventType - Event type to remove
   * @returns {boolean} - True if removed, false if not found
   */
  removeEvent(target, eventType) {
    if (!this.eventMapping[target]) return false;
    const initialLength = this.eventMapping[target].length;
    this.eventMapping[target] = this.eventMapping[target].filter((config) => {
      const configType = typeof config === "string" ? config : config.type;
      return configType !== eventType;
    });
    if (this.eventMapping[target].length === initialLength) {
      return false;
    }
    if (this.eventMapping[target].length === 0) {
      delete this.eventMapping[target];
    }
    this.unregisterSingleEvent(target, eventType);
    return true;
  }
  /**
   * Check if an event is currently registered
   * @param {string} target - CSS selector for target element
   * @param {string} eventType - Event type to check
   * @returns {boolean} - True if event exists
   */
  hasEvent(target, eventType) {
    if (!this.eventMapping[target]) return false;
    return this.eventMapping[target].some((config) => {
      const configType = typeof config === "string" ? config : config.type;
      return configType === eventType;
    });
  }
  /**
   * Register a single event listener (internal helper)
   * @private
   */
  registerEventListener(element, eventConfig, selector) {
    const eventType = typeof eventConfig === "string" ? eventConfig : eventConfig.type;
    const handlerMethodName = typeof eventConfig === "object" && eventConfig.handler ? eventConfig.handler : this.handlerPrefix ? `${this.handlerPrefix}${eventType.charAt(0).toUpperCase() + eventType.slice(1)}` : eventType;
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
      timerKeys: /* @__PURE__ */ new Set(),
      debounceHandlers: /* @__PURE__ */ new WeakMap(),
      fallbackDebounceHandler: null
    };
    const options = this.getEventOptions(eventConfig);
    const handler = this.createWrappedHandler(eventConfig, registration, eventType);
    registration.handler = handler;
    registration.options = options;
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
    const eventType = typeof eventConfig === "string" ? eventConfig : eventConfig.type;
    const elements = this.getElements(selector);
    if (elements.length === 0) return;
    elements.forEach((element) => {
      const alreadyRegistered = Array.from(this.eventListeners.values()).some(
        (registration) => registration.element === element && registration.selector === selector && registration.eventType === eventType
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
    const registrations = Array.from(this.eventListeners.values()).filter(
      (registration) => registration.selector === selector && registration.eventType === eventType
    );
    registrations.forEach((registration) => this.removeRegistration(registration));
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
    const remaining = elementRegistrations.filter((item) => item.id !== registration.id);
    if (remaining.length) this.elementHandlers.set(registration.element, remaining);
    else this.elementHandlers.delete(registration.element);
    const handlers = this.eventHandlerMap.get(registration.eventType) || [];
    const remainingHandlers = handlers.filter((item) => item.registrationId !== registration.id);
    if (remainingHandlers.length) this.eventHandlerMap.set(registration.eventType, remainingHandlers);
    else this.eventHandlerMap.delete(registration.eventType);
    this.cleanupEventTimers(registration);
  }
  getEventOptions(eventConfig) {
    const shouldBePassive = this.passiveSupported && this.passiveEvents.includes(eventConfig.type || eventConfig);
    if (typeof eventConfig === "string") {
      const options2 = shouldBePassive ? { passive: true } : {};
      if (this.abortController) {
        options2.signal = this.abortController.signal;
      }
      return Object.keys(options2).length > 0 ? options2 : false;
    }
    const options = { ...eventConfig.options || {} };
    if (options.signal === false) delete options.signal;
    if (shouldBePassive && options.passive !== false) {
      options.passive = true;
    }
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
        events.forEach((eventConfig) => {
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
        _YEH._clearThrottleTimer(throttleRecord);
        this.throttleTimers.delete(key);
      }
      const debounceRecord = this.debounceTimers.get(key);
      if (debounceRecord) {
        _YEH._clearDebounceTimer(debounceRecord);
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
    if (this.abortController) {
      this.abort();
    }
    Array.from(this.eventListeners.values()).forEach((registration) => this.removeRegistration(registration));
    this.elementHandlers = /* @__PURE__ */ new WeakMap();
    this.distanceCache = /* @__PURE__ */ new WeakMap();
    this.throttleTimers.forEach(_YEH._clearThrottleTimer);
    this.throttleTimers.clear();
    this.debounceTimers.forEach(_YEH._clearDebounceTimer);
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
    const eventTypes = {};
    configs.forEach((registration) => {
      eventTypes[registration.eventType] = (eventTypes[registration.eventType] || 0) + 1;
    });
    const uniqueElements = new Set(configs.map((config) => config.element));
    return {
      totalListeners: this.eventListeners.size,
      totalElements: uniqueElements.size,
      totalEventTypes: Object.keys(eventTypes).length,
      elementsWithListeners: Object.keys(this.eventMapping),
      eventTypes,
      userHasInteracted: this.userHasInteracted,
      activeTimers: {
        throttle: this.throttleTimers.size,
        debounce: this.debounceTimers.size
      },
      distanceCache: {
        type: "WeakMap (disabled by default)",
        enabled: this.enableDistanceCache
      }
    };
  }
  debounce(fn, delay, key, options) {
    return _YEH._debounceImplementation(fn, delay, key, this.debounceTimers, options);
  }
  throttle(fn, delay, key, options) {
    return _YEH._throttleImplementation(fn, delay, key, this.throttleTimers, options);
  }
  detectPassiveSupport() {
    this.passiveSupported = _YEH.isPassiveSupported();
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
      if (hadTimer) {
        clearTimeout(timerData.timerId);
      }
      const timerRecord = { timerId: null, args };
      timers.set(key, timerRecord);
      timerRecord.timerId = setTimeout(() => {
        if (timers.get(key) !== timerRecord) return;
        try {
          if (trailing && (!leading || hadTimer)) {
            fn.apply(this, args);
          }
        } finally {
          if (timers.get(key) === timerRecord) timers.delete(key);
        }
      }, delay);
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
    if (timerRecord == null ? void 0 : timerRecord.timerId) {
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
      if (trailing) {
        timerRecord.lastArgs = args;
        timerRecord.lastThis = this;
      }
    };
  }
  /** @private */
  static _clearThrottleTimer(timerRecord) {
    if (timerRecord == null ? void 0 : timerRecord.timerId) clearTimeout(timerRecord.timerId);
  }
  /**
   * Static debouncers share the default key by design. Supply a unique key
   * whenever independent callers must not cancel one another's trailing call.
   */
  static debounce(fn, delay, key = "default", options) {
    if (!_YEH._staticDebounceTimers) {
      _YEH._staticDebounceTimers = /* @__PURE__ */ new Map();
    }
    return _YEH._debounceImplementation(fn, delay, key, _YEH._staticDebounceTimers, options);
  }
  static throttle(fn, delay, key = "default", options) {
    if (!_YEH._staticThrottleTimers) {
      _YEH._staticThrottleTimers = /* @__PURE__ */ new Map();
    }
    return _YEH._throttleImplementation(fn, delay, key, _YEH._staticThrottleTimers, options);
  }
  /**
   * Check passive support globally (cached result shared across all instances)
   * @returns {boolean} - True if passive listeners are supported
   * @static
   */
  static isPassiveSupported() {
    if (_YEH._passiveSupportCache !== void 0) {
      return _YEH._passiveSupportCache;
    }
    _YEH._passiveSupportCache = false;
    try {
      const opts = Object.defineProperty({}, "passive", {
        get: () => {
          _YEH._passiveSupportCache = true;
          return true;
        }
      });
      window.addEventListener("testPassive", null, opts);
      window.removeEventListener("testPassive", null, opts);
    } catch (e) {
      _YEH._passiveSupportCache = false;
    }
    return _YEH._passiveSupportCache;
  }
};
_YEH_instances = new WeakSet();
claimNativeEvent_fn = function(event) {
  if (this.handledNativeEvents.has(event)) return false;
  this.handledNativeEvents.add(event);
  return true;
};
handleNativeEvent_fn = function(event, dispatch) {
  if (__privateMethod(this, _YEH_instances, claimNativeEvent_fn).call(this, event)) dispatch();
};
let YEH = _YEH;
YEH._passiveSupportCache = void 0;
class YaiCore {
  constructor(customConfig = {}) {
    const retiredConfigKeys = {
      callbacks: "callable",
      emitable: "lifecycle.domEvents"
    };
    for (const [retired, replacement] of Object.entries(retiredConfigKeys)) {
      if (Object.prototype.hasOwnProperty.call(customConfig, retired)) {
        throw new Error(`YaiCore: "${retired}" was removed; use "${replacement}" instead.`);
      }
    }
    const retiredLifecycleNames = ["afterLoad", "loadingContent"];
    for (const name of retiredLifecycleNames) {
      if (Object.prototype.hasOwnProperty.call(customConfig.callable || {}, name)) {
        throw new Error(`YaiCore: lifecycle hook "${name}" was removed; use a current canonical lifecycle name.`);
      }
    }
    if (customConfig.tabSwitchHeightGuard != null && typeof customConfig.tabSwitchHeightGuard !== "string") {
      throw new TypeError('YaiCore: "tabSwitchHeightGuard" must be a CSS selector string or null.');
    }
    const baseConfig = this.getDefaultConfig();
    this.config = baseConfig;
    this._safeShallowMerge(this.config, customConfig);
    this.isProcessing = false;
    this.processingContainers = /* @__PURE__ */ new Set();
    this._fetchControllers = /* @__PURE__ */ new Map();
    this._domCache = /* @__PURE__ */ new Map();
    this._cacheStats = {
      hits: 0,
      misses: 0,
      totalQueries: 0
    };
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
      errorPlaceholder: "Failed to load content",
      // Optional exact selector for one layout owner whose direct content
      // receives the temporary tab-switch height guard.
      tabSwitchHeightGuard: null,
      // HTML sanitization - configurable list of elements to remove
      dangerousElements: ["script", "object", "embed", 'link[rel="import"]'],
      // Accessibility
      autoAccessibility: true,
      // Common selectors (can be overridden)
      selectors: {
        active: "active",
        isLoading: "yai-loading"
      },
      // Event system defaults
      events: {
        autoTargetResolution: true,
        enableDistanceCache: false,
        actionableAttributes: ["data-yai-action"],
        actionableClasses: [],
        actionableTags: [],
        setListener: null
      },
      // Dispatch
      dispatchName: "yai.component",
      lifecycle: {
        // Hooks are always local and synchronous. DOM CustomEvents are
        // opt-in because bubbling them is only useful for integrations.
        domEvents: false
      },
      // Lifecycle callback hooks for eventListeners
      callable: {
        // Event hub, configurable listeners
        // in tabs, where devs can hook in
        eventClick: null,
        eventKeydown: null,
        eventHashchange: null,
        // Essential hooks only
        routeLoading: null,
        // On hash change, while opening tabs based on location.hash
        routeLoaded: null,
        // When hash-based routing completes, remove page loader
        globalMouseWatch: null,
        // Hook for Mouse events on defined element
        afterInit: null,
        contentLoading: null,
        // When dynamic content fetch starts (show loading UI)
        contentPostLoading: null,
        // After Dynamic content is injected, but still is loading
        contentLoaded: null,
        // When dynamic content has loaded successfully
        contentSettled: null,
        // When loading ends, including errors or aborts
        validateUrl: null,
        // Custom URL validation for dynamic content loading
        sanitizeHtml: null,
        // Custom HTML sanitization for dynamic content
        contentReady: null,
        // When content is ready for animation
        tabClicked: null,
        // When a tab button gets clicked
        removingActiveContent: null
      }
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
      "scroll",
      "touchstart",
      "touchmove",
      "touchend",
      "touchcancel",
      "wheel",
      "mousewheel",
      "pointermove",
      "pointerenter",
      "pointerleave",
      "resize",
      "orientationchange",
      "load",
      "beforeunload",
      "unload",
      "hashchange",
      // Keyboard events (naturally captured)
      "keydown",
      "keyup",
      "keypress",
      // Mouse events (naturally captured)
      "mousedown",
      "mousemove",
      "mouseup",
      "mouseover",
      "mouseout",
      "mouseenter",
      "mouseleave",
      // Focus events (naturally captured)
      "focus",
      "blur",
      "focusin",
      "focusout"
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
    const defaultEvents = ["click", "keydown", "hashchange"];
    const configuredEvents = this._extractEventTypes(selectors);
    const customEvents = configuredEvents.filter((event) => !defaultEvents.includes(event));
    this._generateCallableHooks(customEvents);
    this._generateMethodHandlers(customEvents, options);
    this._autoGenerateActionableAttributes(configuredEvents, eventOptions);
    const methods = {
      click: { handleClick: (...args) => this.handleEventProxy(...args) },
      keydown: { handleKeydown: (...args) => this.handleKeydown(...args) },
      hashchange: { handleHashchange: (...args) => this.handleHashchange(...args) }
    };
    if (options.methods) {
      this._safeShallowMerge(methods, options.methods);
    }
    methods.globalMouseWatch = (...args) => this.globalMouseWatch(...args);
    const finalOptions = {
      ...eventOptions,
      ...options,
      callable: {
        ...this.config.callable,
        ...options.callable || {}
      },
      actionableAttributes: eventOptions.actionableAttributes,
      methods,
      enableHandlerValidation: true
    };
    this.events = new YEH(selectors, aliases, finalOptions);
    for (const { hookName, callback } of this._pendingHooks) {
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
    this.dispatchLifecycle("globalMouseWatch", { event, target, container });
  }
  // Helper method to extract event types from setListener config
  _extractEventTypes(setListener) {
    const events = /* @__PURE__ */ new Set();
    for (const selector in setListener) {
      const listeners = setListener[selector];
      listeners.forEach((listener) => {
        if (typeof listener === "string") {
          events.add(listener);
        } else if (listener.type) {
          events.add(listener.type);
        }
      });
    }
    return Array.from(events);
  }
  _isDangerousKey(key) {
    const dangerous = ["__proto__", "constructor", "prototype"];
    return dangerous.includes(key);
  }
  // Generate callable hooks for custom events
  _generateCallableHooks(customEvents) {
    customEvents.forEach((eventType) => {
      if (this._isDangerousKey(eventType)) return;
      const callableName = `event${this._capitalize(eventType)}`;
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
    customEvents.forEach((eventType) => {
      if (this._isDangerousKey(eventType)) return;
      const methodName = `handle${this._capitalize(eventType)}`;
      if (!options.methods[eventType] || !options.methods[eventType][methodName]) {
        if (!options.methods[eventType]) {
          options.methods[eventType] = {};
        }
        options.methods[eventType][methodName] = (...args) => {
          var _a, _b;
          const [event, target, container] = args;
          const action = target.dataset[eventType] || (((_a = this.config.events) == null ? void 0 : _a.sharedActions) ? target.dataset.action || target.dataset.handler || null : null);
          const componentContainer = this.config.rootSelector ? ((_b = this.events) == null ? void 0 : _b.findClosest(target, this.config.rootSelector)) || container : container;
          this.dispatchLifecycle(`event${this._capitalize(eventType)}`, {
            event,
            target,
            container: componentContainer,
            action
          });
        };
      }
    });
  }
  // Auto-generate data-attributes for configured events
  _autoGenerateActionableAttributes(configuredEvents, eventOptions) {
    const skipEvents = YaiCore.getSkipAutoGenerateEvents();
    const autoAttributes = configuredEvents.filter((eventType) => !skipEvents.includes(eventType)).map((eventType) => `data-${eventType}`);
    if (!eventOptions.actionableAttributes) {
      eventOptions.actionableAttributes = [];
    }
    const customAttributes = eventOptions.customAttributes || [];
    eventOptions.actionableAttributes = [
      .../* @__PURE__ */ new Set([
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
    if (!source || typeof source !== "object") return;
    for (const key in source) {
      if (Object.prototype.hasOwnProperty.call(source, key) && key !== "__proto__" && key !== "constructor" && key !== "prototype") {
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
    if (source == null || typeof source !== "object") {
      return target;
    }
    const result2 = target && typeof target === "object" ? /* @__PURE__ */ Object.create(null) : {};
    if (target && typeof target === "object") {
      for (const key in target) {
        if (Object.prototype.hasOwnProperty.call(target, key) && key !== "__proto__" && key !== "constructor" && key !== "prototype") {
          result2[key] = target[key];
        }
      }
    }
    for (const key in source) {
      if (!Object.prototype.hasOwnProperty.call(source, key) || key === "__proto__" || key === "constructor" || key === "prototype") {
        continue;
      }
      const sourceVal = source[key];
      const targetVal = result2[key];
      if (sourceVal && typeof sourceVal === "object" && !Array.isArray(sourceVal) && targetVal && typeof targetVal === "object" && !Array.isArray(targetVal)) {
        result2[key] = YaiCore.deepMerge(targetVal, sourceVal);
      } else {
        result2[key] = sourceVal;
      }
    }
    return result2;
  }
  /**
   * Create a safe copy of configuration by removing prototype pollution vectors
   * @param {Object} config - Configuration object to sanitize
   * @returns {Object} - Safe configuration copy
   */
  _safeCopyConfig(config) {
    if (!config || typeof config !== "object" || Array.isArray(config)) {
      return {};
    }
    const safeConfig = /* @__PURE__ */ Object.create(null);
    for (const key in config) {
      if (!Object.prototype.hasOwnProperty.call(config, key) || key === "__proto__" || key === "constructor" || key === "prototype") {
        continue;
      }
      const value = config[key];
      if (value && typeof value === "object" && !Array.isArray(value)) {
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
  static generateId(prefix = "yai") {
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
    if (selector.includes(":scope") || scope !== document || refresh) {
      this._cacheStats.misses++;
      const method2 = multiple ? "querySelectorAll" : "querySelector";
      return scope[method2](selector);
    }
    const scopeId = scope === document ? "doc" : scope.id || "scope";
    const cacheKey = `${selector}:${multiple ? "all" : "one"}:${scopeId}`;
    if (this._domCache.has(cacheKey)) {
      const cached = this._domCache.get(cacheKey);
      if (this._validateCached(cached, multiple)) {
        this._cacheStats.hits++;
        return cached;
      } else {
        this._domCache.delete(cacheKey);
      }
    }
    this._cacheStats.misses++;
    const method = multiple ? "querySelectorAll" : "querySelector";
    const elements = scope[method](selector);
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
      return cached.length > 0 && Array.from(cached).every((el) => el.isConnected);
    } else {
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
      for (const key of this._domCache.keys()) {
        if (key.startsWith(selector + ":")) {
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
    const hitRate = this._cacheStats.totalQueries > 0 ? (this._cacheStats.hits / this._cacheStats.totalQueries * 100).toFixed(2) : 0;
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
    if (typeof selector !== "string") throw new TypeError("Selector must be a string");
    let resolved = selector;
    for (const [key, value] of Object.entries(replacements)) {
      resolved = resolved.replace(new RegExp(`\\{${key}\\}`, "g"), value);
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
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  }
  yaiFocus(target, preventScroll = true) {
    if (target) {
      target.focus({ preventScroll });
    }
  }
  /**
   * Deliver one canonical lifecycle signal to local hooks and, when enabled,
   * a namespaced DOM CustomEvent with the exact same payload.
   */
  dispatchLifecycle(name, details = {}, target = null) {
    var _a;
    const payload = { context: this, ...details };
    const hookResults = this._executeHook(name, payload);
    if (((_a = this.config.lifecycle) == null ? void 0 : _a.domEvents) === true) {
      const eventTarget = target || payload.container || payload.target || document;
      if (eventTarget == null ? void 0 : eventTarget.dispatchEvent) {
        eventTarget.dispatchEvent(new CustomEvent(`${this.config.dispatchName}.${name}`, {
          bubbles: true,
          detail: payload
        }));
      }
    }
    return hookResults;
  }
  debounce(callback, timeout, key = "debounced") {
    const invoke = () => callback.call(this, key);
    const debounced = this.events ? this.events.debounce(invoke, timeout, key) : YEH.debounce(invoke, timeout, key);
    debounced();
  }
  /**
   * Processing/Loading state management
   */
  _setProcessingState(container, isProcessing) {
    if (isProcessing) {
      container.classList.add("processing");
      container.style.overflow = "hidden";
      this.processingContainers.add(container);
      this.isProcessing = true;
    } else {
      container.classList.remove("processing");
      container.style.overflow = "";
      this.processingContainers.delete(container);
      this.isProcessing = this.processingContainers.size > 0;
    }
    this.dispatchLifecycle(isProcessing ? "processingStart" : "processingEnd", {
      container,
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
      console.warn("YaiTabs: Failed to parse hash", hash);
      return {};
    }
  }
  /**
   * Promote an encoded route from a query parameter into location.hash.
   * Useful for crawlers and share targets that do not retain URL fragments.
   * Leaves unrelated query parameters intact and returns whether it changed
   * the current URL. Call before a hash-based router initializes.
   */
  static promoteQueryRouteToHash(parameter = "yaiq") {
    var _a;
    if (typeof window === "undefined" || typeof ((_a = window.history) == null ? void 0 : _a.replaceState) !== "function" || !parameter) {
      return false;
    }
    const requestUrl = new URL(window.location.href);
    const queryRoute = requestUrl.searchParams.get(parameter);
    if (window.location.hash || !queryRoute) return false;
    const entries = [...new URLSearchParams(queryRoute)].filter(([key, value]) => key && value);
    if (!entries.length) return false;
    requestUrl.searchParams.delete(parameter);
    requestUrl.hash = new URLSearchParams(entries).toString();
    window.history.replaceState(null, "", requestUrl);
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
      this.dispatchLifecycle("updatingHash", {
        newHash,
        container: container && container.closest("[data-yai-tabs]")
      });
      const historyMode = (container == null ? void 0 : container.dataset.historyMode) || "replace";
      if ((historyMode === "replace" || forceReplace) && history.replaceState) {
        if (newHash === "") {
          const cleanUrl = window.location.origin + window.location.pathname + window.location.search;
          history.replaceState(null, "", cleanUrl);
        } else {
          history.replaceState(null, "", "#" + newHash);
        }
      } else {
        if (newHash === "") {
          const cleanUrl = window.location.origin + window.location.pathname + window.location.search;
          history.pushState(null, "", cleanUrl);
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
    var _a, _b;
    const selector = this.config.tabSwitchHeightGuard;
    if (typeof selector === "string" && selector.trim()) {
      const match = container.querySelector(selector);
      if (match) return match;
    }
    if (!this.config.rootSelector) return;
    const parent = (_a = container.closest) == null ? void 0 : _a.call(container, this.config.rootSelector);
    if (parent) return parent;
    const child = (_b = container.querySelector) == null ? void 0 : _b.call(container, this.config.rootSelector);
    return child || null;
  }
  _preserveContentHeight(container = document) {
    const owner = this._findPreserveContentHeight(container);
    if (!owner) return;
    const height = owner.offsetHeight;
    owner.style.setProperty("--yai-tabs-content-guard-height", `${height}px`);
  }
  _resetContentHeight(container = document) {
    const owner = this._findPreserveContentHeight(container);
    if (!owner) return;
    owner.style.removeProperty("--yai-tabs-content-guard-height");
    owner.offsetHeight;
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
  async _loadContent(url, targetSelector, container, append = false, target = null, sourceEvent = null, { resetContentHeight = true } = {}) {
    if (!this.config.dynamicContent) return;
    const content2 = this.find(targetSelector, container);
    if (!content2) return;
    this._cancelFetch(container);
    const controller = new AbortController();
    this._fetchControllers.set(container, controller);
    this.dispatchLifecycle("contentLoading", {
      url,
      targetSelector,
      container,
      content: content2,
      target,
      event: sourceEvent,
      controller,
      parentContainer: content2.closest("[data-yai-tabs]"),
      isLoading: true
    });
    const triggerElement = target || this.find(`[data-url="${url}"]`, container);
    if (!content2.hasAttribute("aria-live")) {
      content2.setAttribute("aria-live", "polite");
    }
    let delay = 0;
    if (target && target.hasAttribute("data-delay")) {
      delay = parseInt(target.getAttribute("data-delay"), 10) || 0;
    }
    let completed = false;
    try {
      if (delay > 0) {
        const delayCompleted2 = await this._waitForAbortableDelay(delay, controller.signal);
        if (!delayCompleted2) return;
      }
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const html = await response.text();
      const sanitizedHtml = this._sanitizeHtml(html);
      if (append) {
        content2.insertAdjacentHTML("beforeend", sanitizedHtml);
      } else {
        content2.innerHTML = sanitizedHtml;
      }
      this._initializeNestedComponents(content2);
      this.dispatchLifecycle("contentPostLoading", { html, url, targetSelector, container: content2, target, event: sourceEvent, content: content2 });
      await this._processWhileLoading(content2, target, triggerElement);
      const delayCompleted = await this._applyPostFetchDelays(target, controller.signal);
      if (delayCompleted === false) return;
      if (triggerElement && !triggerElement.hasAttribute("data-url-refresh")) {
        triggerElement.setAttribute("data-yai-url-loaded", "");
        triggerElement.removeAttribute("data-url");
        triggerElement.removeAttribute("data-target");
        triggerElement.removeAttribute("data-append");
      }
      this._postProcessContent(content2);
      this.dispatchLifecycle("contentLoaded", { html, url, targetSelector, container, append, target, event: sourceEvent, content: content2 });
      this.dispatchLifecycle("contentReady", { html, url, targetSelector, container, append, target, event: sourceEvent, content: content2 });
      completed = true;
    } catch (error) {
      if (error.name === "AbortError" || controller.signal.aborted) return;
      console.warn("Failed to load content:", error);
      const errorText = this.createErrorMessage(this.config.errorPlaceholder);
      content2.innerHTML = `<div class="alert alert-danger yp-3">${errorText}</div>`;
      content2.classList.add("error-occurred");
      content2.classList.add("active");
      this.dispatchLifecycle("contentError", { url, targetSelector, container, content: content2, target, event: sourceEvent, error });
    } finally {
      content2.setAttribute("aria-busy", "false");
      if (resetContentHeight) this._resetContentHeight(container);
      this.dispatchLifecycle("contentSettled", {
        url,
        targetSelector,
        container,
        content: content2,
        append,
        target,
        event: sourceEvent,
        controller,
        aborted: controller.signal.aborted,
        completed,
        isLoading: false
      });
      if (this._fetchControllers.get(container) === controller) {
        this._fetchControllers.delete(container);
      }
    }
  }
  /**
   * Error message helper
   */
  createErrorMessage(error) {
    return String(error).replace(/[<>'"&]/g, (char) => {
      const escapeMap = { "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "&": "&amp;" };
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
  _initializeNestedComponents(content2) {
    const nestedContainers = this.findAll("[data-yai-tabs]", content2);
    nestedContainers.forEach((nestedContainer) => {
      if (nestedContainer.hasAttribute("data-yai-initialized")) return;
      nestedContainer.setAttribute("data-yai-initialized", "true");
      this.dispatchLifecycle("initializeNested", {
        container: nestedContainer,
        parentContainer: content2.closest("[data-yai-tabs]")
      });
    });
  }
  /**
   * Content loading start callback hook - override in components for custom loading behavior
   * @param {Element} container - The container to set loading state on
   * @param {boolean} isLoading - Whether to show loading state
   * @param {Element} target - The button/element that triggered the loading
   */
  contentLoading() {
  }
  /**
   * Content loaded callback hook - override in components for custom loading behavior
   * @param {Element} container - The container to remove loading state from
   * @param {Element} target - The button/element that triggered the loading
   */
  contentLoaded() {
  }
  /**
   * Execute a lifecycle callback hook with context data
   * @param {string} hookName - Name of the callback hook
   * @param {Object} context - Context data to pass to the callback
   * @param {Object} [instance] - Optional instance to check for hooks (defaults to this)
   * @returns {*} Result from callback execution
   */
  _executeHook(hookName, context = {}, instance = this) {
    var _a, _b, _c, _d;
    if (!this.events || typeof this.events._executeHook !== "function") {
      const queued = this._pendingHooks.filter((entry) => entry.hookName === hookName).map((entry) => entry.callback);
      const configured = YaiCore._normalizeCallable((_b = (_a = this.config) == null ? void 0 : _a.callable) == null ? void 0 : _b[hookName]);
      const callbacks2 = [...configured, ...queued];
      if (!callbacks2.length) return void 0;
      const results = callbacks2.map((callback) => callback(context, instance));
      return Array.isArray((_d = (_c = this.config) == null ? void 0 : _c.callable) == null ? void 0 : _d[hookName]) ? results : results[0];
    }
    const targetInstance = instance === this ? this.events : instance;
    return this.events._executeHook(hookName, context, targetInstance);
  }
  /**
   * Normalize configured hooks without requiring callers to choose between
   * the original single-function form and YEH's callback-array form.
   */
  static _normalizeCallable(hook) {
    if (hook == null) return [];
    if (typeof hook === "function") return [hook];
    if (Array.isArray(hook)) return hook.filter((callback) => typeof callback === "function");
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
        this._pendingHooks.push({ hookName, callback: cb });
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
        (entry) => !(entry.hookName === hookName && entry.callback === callback)
      );
      return this;
    }
    this.events.unhook(hookName, callback, this.events);
    return this;
  }
  clearHooks(hookName) {
    if (!this.events) {
      this._pendingHooks = hookName ? this._pendingHooks.filter((entry) => entry.hookName !== hookName) : [];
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
    this.dispatchLifecycle("beforeDestroy");
    if (this.events) {
      try {
        this.events.destroy();
      } catch (_) {
      }
      this.events = null;
    }
    for (const controller of this._fetchControllers.values()) {
      try {
        controller.abort();
      } catch (_) {
      }
    }
    this._fetchControllers.clear();
    this._domCache.clear();
    this.processingContainers.clear();
    this.isProcessing = false;
    this.dispatchLifecycle("afterDestroy");
    return this;
  }
  /**
   * Validate URL for dynamic content loading
   * Supports custom validation via callback, with sensible defaults
   * @param {string} url - The URL to validate
   * @returns {boolean} - True if URL is safe to load
   */
  _validateUrl(url) {
    const customValidator = this.config.callable.validateUrl;
    if (typeof customValidator === "function") {
      return customValidator.call(this, url);
    }
    if (!url || typeof url !== "string") {
      console.warn(`${this.config.dispatchName}: Invalid URL provided for dynamic content loading`);
      return false;
    }
    url = url.trim();
    if (this._isDangerousUrl(url)) {
      console.warn(`${this.config.dispatchName}: Blocked potentially dangerous URL scheme:`, url);
      return false;
    }
    if (url.startsWith("//")) {
      console.warn(`${this.config.dispatchName}: Protocol-relative URLs are not supported:`, url);
      return false;
    }
    if (url.startsWith("/") || url.startsWith("./") || url.startsWith("../") || url.startsWith("#") || url.startsWith("?")) {
      return true;
    }
    try {
      const parsedUrl = new URL(url);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        console.warn(`${this.config.dispatchName}: Unsupported URL protocol:`, parsedUrl.protocol);
        return false;
      }
      return true;
    } catch (e) {
      if (!url.includes("://") && !url.includes(" ")) {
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
    const customSanitizer = this.config.callable.sanitizeHtml;
    if (typeof customSanitizer === "function") {
      return customSanitizer.call(this, html);
    }
    if (!html || typeof html !== "string") {
      return "";
    }
    const temp = document.createElement("div");
    temp.innerHTML = html;
    if (this.config.dangerousElements && this.config.dangerousElements.length > 0) {
      const selector = this.config.dangerousElements.join(", ");
      const dangerousElements = temp.querySelectorAll(selector);
      dangerousElements.forEach((el) => el.remove());
    }
    const allElements = temp.querySelectorAll("*");
    allElements.forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name.startsWith("on") && attr.name.length > 2) {
          el.removeAttribute(attr.name);
        }
      });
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
    if (!url || typeof url !== "string") {
      return false;
    }
    const trimmedUrl = url.trim().toLowerCase();
    const dangerousSchemes = [
      "javascript:",
      "vbscript:",
      "data:",
      "file:",
      "jar:",
      "livescript:",
      "mocha:",
      "feed:",
      "about:"
    ];
    if (dangerousSchemes.some((scheme) => trimmedUrl.startsWith(scheme))) {
      return true;
    }
    if (trimmedUrl.startsWith("data:")) {
      const dangerousDataPattern = /^data:(?:text\/(?:javascript|html|xml)|application\/(?:x-javascript|xml|xhtml\+xml|json)|image\/svg\+xml)/i;
      if (dangerousDataPattern.test(trimmedUrl)) {
        return true;
      }
      if (trimmedUrl.includes("base64") && trimmedUrl.length > 1e3) {
        return true;
      }
    }
    return false;
  }
  /**
   * Remove dangerous URLs from an element's attributes
   * @param {Element} el - DOM element to sanitize
   */
  _removeDangerousUrls(el) {
    const urlAttributes = ["href", "src", "action", "formaction", "background", "poster", "cite", "data", "codebase", "profile"];
    urlAttributes.forEach((attr) => {
      if (el.hasAttribute(attr)) {
        const url = el.getAttribute(attr);
        if (this._isDangerousUrl(url)) {
          el.removeAttribute(attr);
        }
      }
    });
    if (el.tagName.toLowerCase() === "form") {
      const action = el.getAttribute("action");
      if (this._isDangerousUrl(action)) {
        el.setAttribute("action", "#");
      }
    }
    if (["object", "embed", "applet"].includes(el.tagName.toLowerCase())) {
      const data = el.getAttribute("data");
      if (this._isDangerousUrl(data)) {
        el.removeAttribute("data");
      }
    }
  }
  /**
   * Post-process loaded content (override in components)
   * Base implementation is minimal - components should override for specific processing
   * @param {Element} container - The container with newly loaded content
   */
  _postProcessContent() {
  }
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
  }
  /** Wait for a delay unless an owning content request is aborted. */
  _waitForAbortableDelay(delay, signal = null) {
    if (!delay) return Promise.resolve(!(signal == null ? void 0 : signal.aborted));
    if (!signal) {
      return new Promise((resolve) => setTimeout(() => resolve(true), delay));
    }
    if (signal.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
      const timeout = setTimeout(finish, delay, true);
      const onAbort = () => finish(false);
      signal.addEventListener("abort", onAbort, { once: true });
      function finish(completed) {
        clearTimeout(timeout);
        signal.removeEventListener("abort", onAbort);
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
    if (!target) return !(signal == null ? void 0 : signal.aborted);
    const postDelay = parseInt(target.getAttribute("data-post-delay"), 10) || 0;
    const minLoading = parseInt(target.getAttribute("data-min-loading"), 10) || 0;
    const delayTime = Math.max(postDelay, minLoading);
    return this._waitForAbortableDelay(delayTime, signal);
  }
  /**
   * Get user preferences and device capabilities
   * Uses a clean, straightforward approach without complex transforms
   */
  static getUserPreferences() {
    const hasTouchCapability = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const deviceDetectionConfig = {
      reduceMotion: { mediaQuery: "(prefers-reduced-motion: reduce)", fallback: false },
      highContrast: { mediaQuery: "(prefers-contrast: high)", fallback: false },
      isMobile: { mediaQuery: "(max-width: 768px)", fallback: false },
      hasHover: { mediaQuery: "(hover: hover)", fallback: true },
      finePointer: { mediaQuery: "(pointer: fine)", fallback: true },
      dataSaver: { mediaQuery: "(prefers-reduced-data: reduce)", fallback: false },
      darkContrast: { mediaQuery: "(prefers-color-scheme: dark) and (prefers-contrast: high)", fallback: false },
      colorScheme: { mediaQuery: "(prefers-color-scheme: dark)", fallback: "light", transform: (m) => m ? "dark" : "light" },
      touchDevice: { mediaQuery: "(pointer: coarse)", fallback: hasTouchCapability },
      hasTouch: { fallback: hasTouchCapability }
    };
    const prefs = {};
    Object.entries(deviceDetectionConfig).forEach(([key, config]) => {
      if (config.mediaQuery && typeof window.matchMedia !== "undefined") {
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
      const activePanel = container.querySelector(":scope > [data-content] > [data-tab].active");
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
      role = "region",
      label = "Interactive component",
      idPrefix = "yai"
    } = config;
    if (!container.hasAttribute("role")) {
      container.setAttribute("role", role);
    }
    if (!container.hasAttribute("aria-label") && !container.hasAttribute("aria-labelledby")) {
      container.setAttribute("aria-label", label);
    }
    return YaiCore.generateId(idPrefix);
  }
  /**
   * Clear accessibility attributes
   */
  static _clearAccessibilityAttributes(element) {
    const attributes = [
      "role",
      "aria-selected",
      "aria-controls",
      "aria-labelledby",
      "tabindex",
      "aria-hidden",
      "aria-expanded",
      "aria-disabled"
    ];
    attributes.forEach((attr) => element.removeAttribute(attr));
  }
}
let SwipeImplementation = null;
class YaiTabs extends YaiCore {
  /** Register the optional Swipe utility without making the core bundle import it. */
  static registerSwipe(SwipeClass) {
    SwipeImplementation = SwipeClass;
    return this;
  }
  constructor(customConfig = {}) {
    const tabsConfig = {
      rootSelector: "[data-yai-tabs]",
      /** @var string Tabs container selector, can handle multiple */
      closable: true,
      /** @var bool Closable tabs, click on active tab button closes the tab */
      defaultBehavior: "fade",
      /** @var string Default animation behavior if no data-behavior is specified */
      autoFocus: true,
      /** @var bool Automatically focus the first container's active tab on init */
      autoAccessibility: true,
      /** @var bool Enable comprehensive ARIA accessibility setup */
      // Protect pathological DOM trees by disabling inherited ARIA work
      // from this nesting level onward. Set to false to opt out, or use
      // data-accessibility="true" on a specific container to opt back in.
      disableAccessibilityFromLevel: 50,
      autoDisambiguate: false,
      /** @var bool Logacy function, was never used; 500 Level DOM depth with copy & pase */
      lazyNestedComponents: true,
      /** @var bool On init, marks nested tab components as lazy "data-yai-tabs-lazy" */
      timeout: {
        debounce: {
          hashchange: 500
        }
      },
      // Override eventHandler configs
      events: {
        autoTargetResolution: true,
        // Body delegation must not block sibling utilities outside a
        // Tabs component. Tab handlers stop only events they claim.
        stopPropagation: false,
        // Tabs resolve their owning component from the event target. Keep
        // pointer events raw so body-delegated Swipe also receives releases
        // that happen outside the component.
        targetResolutionEvents: ["click"],
        actionableAttributes: ["data-tab-action", "data-open", "data-yai-abort-control"],
        // data-click auto-generated by YaiCore
        actionableClasses: [],
        actionableTags: [],
        // Allow a page controller to subscribe to Tabs' body-wide
        // event stream for data-action/data-handler controls.
        sharedActions: false,
        enableSwipe: null
      },
      dispatchName: "yai.tabs"
      // prefix for optional lifecycle CustomEvents
    };
    super(YaiCore.deepMerge(tabsConfig, customConfig));
    this.device = YaiCore.getUserPreferences();
    this.tabOpenAttribute = this.config.autoDisambiguate ? "data-original-id" : "data-open";
    this.tabTabAttribute = this.config.autoDisambiguate ? "data-original-id" : "data-tab";
    this.rootIndex = 0;
    this._onDemandDetails = /* @__PURE__ */ new WeakMap();
    this._contentLoadStates = /* @__PURE__ */ new WeakMap();
    this._abortButtons = /* @__PURE__ */ new WeakMap();
    this.swipe = null;
    this._swipeReset = null;
    this._markRootContainers();
    this.routeMap = /* @__PURE__ */ new Map();
    this.createEventHandler(
      this._getEventListeners(),
      this.config.events.setAliases,
      this.config.events
    );
    this.handleHooks();
    this.enableSwipe();
    if (this.config.lazyNestedComponents) {
      this._activateLazyComponents();
    }
    if (this.config.autoDisambiguate) {
      this._autoDisambiguateIds();
    }
    this.processHashBeforeInit();
    this.init();
  }
  _getSwipeSetup() {
    var _a;
    const configured = (_a = this.config.events) == null ? void 0 : _a.enableSwipe;
    if (!configured) return null;
    return configured === true ? {} : configured;
  }
  _getEventListeners() {
    const listeners = this.config.events.setListener || {
      window: [{ type: "hashchange", debounce: this.config.timeout.debounce.hashchange }],
      body: ["click", "keydown"]
    };
    this.config.events.actionableAttributes = [
      .../* @__PURE__ */ new Set([...this.config.events.actionableAttributes || [], "data-yai-abort-control"])
    ];
    if (this.config.events.sharedActions) {
      this.config.events.actionableAttributes = [
        .../* @__PURE__ */ new Set([
          ...this.config.events.actionableAttributes || [],
          "data-action",
          "data-handler"
        ])
      ];
    }
    const swipe = this._getSwipeSetup();
    if (!swipe) return listeners;
    const pointerEvents = swipe.setListener || (this.device.hasTouch ? ["touchstart", "touchmove", "touchend", "touchcancel"] : ["mousedown", "mousemove", "mouseup"]);
    if (!Array.isArray(pointerEvents)) {
      throw new TypeError("YaiTabs: events.enableSwipe.setListener must be an array.");
    }
    const addEvents = (selector, events) => {
      listeners[selector] = [...listeners[selector] || [], ...events];
    };
    addEvents("body", pointerEvents);
    const globalReleaseEvents = this.device.hasTouch ? ["touchend", "touchcancel"] : ["mouseup"];
    globalReleaseEvents.forEach((type) => {
      const alreadyRegistered = (listeners.window || []).some(
        (listener) => (typeof listener === "string" ? listener : listener.type) === type
      );
      if (!alreadyRegistered) {
        addEvents("window", [{ type, handler: "globalMouseWatch" }]);
      }
    });
    if (!(listeners.window || []).some(
      (listener) => (typeof listener === "string" ? listener : listener.type) === "blur"
    )) {
      addEvents("window", [{ type: "blur", handler: "globalMouseWatch" }]);
    }
    this.config.events.customAttributes = [
      .../* @__PURE__ */ new Set([...this.config.events.customAttributes || [], "data-swipe"])
    ];
    return listeners;
  }
  /**
   * Enable delegated swipe navigation once. The standard/full bundles register
   * the implementation; core-only consumers can register it explicitly.
   */
  enableSwipe() {
    if (this.swipe) return this.swipe;
    const setup = this._getSwipeSetup();
    if (!setup) return null;
    if (typeof SwipeImplementation !== "function") {
      throw new Error("YaiTabs: Swipe support requires YaiTabsSwipe from the standard bundle or YaiTabs.registerSwipe(YaiTabsSwipe).");
    }
    this.swipe = new SwipeImplementation({
      axis: this.device.hasTouch ? "horizontal" : "auto",
      ...setup.config
    }).setInstance(this).watchHooks();
    return this.swipe;
  }
  /**
   * Auto handled hooks
   */
  handleHooks() {
    this.hook("contentLoading", ({ container, content: content2, isLoading, target, controller }) => {
      this.toggleLoading(content2, isLoading, target);
      this._addAbortControl(container, content2, controller);
    }).hook("contentSettled", ({ container, content: content2, isLoading, target, controller, aborted, completed }) => {
      this._removeAbortControl(container, content2, controller);
      const superseded = this._fetchControllers.has(container) && this._fetchControllers.get(container) !== controller;
      if (superseded) return;
      this.toggleLoading(content2, isLoading, target);
      if (aborted) {
        this._restoreAbortedContent(container, content2, target);
      } else if (completed) {
        this._finalizeDeferredRefresh(content2);
      } else {
        this._contentLoadStates.delete(content2);
      }
      this._onDemandDetails.delete(content2);
    }).hook("removingActiveContent", ({ target, container, button, content: content2 }) => {
      var _a;
      if (content2) YaiOnDemand.cancel(content2);
      if (typeof ((_a = button == null ? void 0 : button.dataset) == null ? void 0 : _a.urlRefresh) !== "undefined" && content2) {
        const nextContent = this.find(
          `:scope > [data-content] > [data-tab="${target == null ? void 0 : target.dataset.open}"]`,
          container
        );
        const pendingLoad = nextContent && this._contentLoadStates.get(nextContent);
        if (pendingLoad) {
          pendingLoad.deferredRefreshContent = content2;
          return;
        }
        setTimeout(() => {
          content2.innerHTML = "";
        }, 250);
      }
    }).hook("tabSwitching", ({ action }) => {
      var _a, _b;
      if (action === "switching") {
        (_b = (_a = document.activeElement) == null ? void 0 : _a.blur) == null ? void 0 : _b.call(_a);
      }
    }).hook("contentReady", ({ event, content: content2, target, url, container }) => {
      const activation = this._onDemandDetails.get(content2);
      if (target) {
        if (target.style.minWidth) {
          target.style.minWidth = "auto";
        }
        if (target.dataset.restoreText) {
          target.textContent = target.dataset.restoreText;
        }
        if (target.classList.contains("active")) {
          content2.classList.add("active");
          const isExplicitActivation = (activation == null ? void 0 : activation.isDefaultInitialization) === false;
          const autofocusTarget = isExplicitActivation && this._getVisibleAutofocusTarget(content2);
          if (autofocusTarget) {
            setTimeout(() => {
              if (target.classList.contains("active") && this.isElementVisible(autofocusTarget)) {
                this.yaiFocus(autofocusTarget);
              }
            });
          } else if ((isExplicitActivation || this.config.autoFocus) && target.dataset.autoFocus !== "false") {
            setTimeout(() => {
              if (target.classList.contains("active")) this.yaiFocus(target);
            }, 150);
          }
        }
      }
      this._updateAriaStates(container);
      this._dispatchOnDemand(content2, { target, container, activation });
      this._onDemandDetails.delete(content2);
    });
  }
  _dispatchOnDemand(content2, { target, container, activation = {} }) {
    if (!(content2 == null ? void 0 : content2.hasAttribute("data-yai-on-demand"))) return;
    if (target && (!target.classList.contains("active") || !content2.classList.contains("active"))) return;
    void YaiOnDemand.run(content2, { component: this, owner: this, trigger: target || null, event: null, action: "tab-open", metadata: { container, ...activation } });
  }
  /**
   * Mark root containers and optionally apply lazy component optimization
   * Always sets data-root on root containers, and conditionally makes nested components lazy
   */
  _getScopedElements(rootElement = document, selector) {
    var _a;
    if (!(rootElement == null ? void 0 : rootElement.querySelectorAll)) return [];
    const elements = ((_a = rootElement.matches) == null ? void 0 : _a.call(rootElement, selector)) ? [rootElement] : [];
    return elements.concat(Array.from(rootElement.querySelectorAll(selector)));
  }
  _markRootContainers(rootElement = document) {
    const allTabContainers = this._getScopedElements(rootElement, this.config.rootSelector);
    allTabContainers.forEach((container) => {
      var _a;
      const parentTabContainer = (_a = container.parentElement) == null ? void 0 : _a.closest(this.config.rootSelector);
      if (parentTabContainer) {
        if (this.config.lazyNestedComponents) {
          const attributeValue = container.getAttribute("data-yai-tabs") || "";
          container.setAttribute("data-yai-tabs-lazy", attributeValue);
          container.removeAttribute("data-yai-tabs");
          container.setAttribute("data-lazy-component", "true");
        }
      } else {
        this.rootIndex++;
        container.setAttribute("data-root", `r-${this.rootIndex}`);
      }
    });
  }
  /**
   * Activate lazy components after event registration
   * Converts placeholder attributes back to real ones so YEH delegation works
   */
  _activateLazyComponents(rootElement = document) {
    this._getScopedElements(rootElement, "[data-yai-tabs-lazy]").forEach((container) => {
      const originalValue = container.getAttribute("data-yai-tabs-lazy") || "";
      container.setAttribute("data-yai-tabs", originalValue);
      container.removeAttribute("data-yai-tabs-lazy");
    });
  }
  /**
   * @DEPRECATED Never needed this. YEH can iterate hundreds of nested level with equal identifiers
   * Auto-disambiguate identical data-open/data-tab values across different containers
   * Runs before hash processing to ensure reproducible, deterministic results
   * @param {Element} [scope=document] - Optional scope to limit processing to new content
   */
  _autoDisambiguateIds(scope = document) {
    if (scope === document) {
      document.querySelectorAll("[data-disambiguated]").forEach((el) => {
        el.removeAttribute("data-disambiguated");
      });
    }
    const allContainers = scope.querySelectorAll(this.config.rootSelector);
    const containersByDepth = /* @__PURE__ */ new Map();
    allContainers.forEach((container) => {
      let depth = 0;
      let current = container.parentElement;
      while (current && current !== document.body) {
        const parentTabContainer = current.closest(`${this.config.rootSelector}, [data-yai-tabs-lazy]`);
        if (parentTabContainer && parentTabContainer !== container) {
          depth++;
          current = parentTabContainer.parentElement;
        } else {
          break;
        }
      }
      if (!containersByDepth.has(depth)) {
        containersByDepth.set(depth, []);
      }
      containersByDepth.get(depth).push(container);
    });
    containersByDepth.forEach((containers, depth) => {
      const seenIds = /* @__PURE__ */ new Map();
      containers.forEach((container) => {
        const buttons = container.querySelectorAll(":scope > [data-controller] [data-open]");
        const panels = container.querySelectorAll(":scope > [data-content] > [data-tab]");
        const containerPairs = /* @__PURE__ */ new Map();
        buttons.forEach((button) => {
          const id = button.dataset.open;
          if (!containerPairs.has(id)) {
            containerPairs.set(id, { buttons: [], panels: [] });
          }
          containerPairs.get(id).buttons.push(button);
        });
        panels.forEach((panel) => {
          const id = panel.dataset.tab;
          if (!containerPairs.has(id)) {
            containerPairs.set(id, { buttons: [], panels: [] });
          }
          containerPairs.get(id).panels.push(panel);
        });
        containerPairs.forEach((pair2, id) => {
          if (!seenIds.has(id)) {
            seenIds.set(id, []);
          }
          seenIds.get(id).push({
            buttons: pair2.buttons,
            panels: pair2.panels,
            container
          });
        });
      });
      seenIds.forEach((usages, id) => {
        usages.sort((a, b) => containers.indexOf(a.container) - containers.indexOf(b.container));
        usages.forEach((usage, index) => {
          let suffix = "";
          let num = index;
          do {
            suffix = String.fromCharCode(97 + num % 26) + suffix;
            num = Math.floor(num / 26) - 1;
          } while (num >= 0);
          let levelPrefix;
          if (depth === 0) {
            levelPrefix = "root";
          } else {
            levelPrefix = `L${depth}`;
          }
          const uniqueId = `${id}${suffix}${levelPrefix}`;
          [...usage.buttons, ...usage.panels].forEach((element) => {
            if (element.hasAttribute("data-disambiguated")) {
              return;
            }
            if (element.dataset.open) {
              element.setAttribute("data-original-id", element.dataset.open);
              element.setAttribute("data-open", uniqueId);
            } else {
              element.setAttribute("data-original-id", element.dataset.tab);
              element.setAttribute("data-tab", uniqueId);
            }
            element.setAttribute("data-disambiguated", "true");
          });
        });
      });
    });
  }
  init() {
    this.initializeAllContainers();
    this._initTimeout = setTimeout(() => {
      document.querySelectorAll(this.config.rootSelector).forEach((container) => {
        this._updateAriaStates(container);
      });
      this.dispatchLifecycle("afterInit");
    }, 50);
    if (!("inert" in HTMLElement.prototype)) {
      console.warn("YaiTabs: `inert` not supported. Hidden panels may be clickable in this browser. Upgrade for full accessibility.");
    }
  }
  /**
   * Release Tabs-specific asynchronous state before the shared core cleanup.
   * @returns {YaiTabs}
   */
  destroy() {
    var _a, _b;
    YaiOnDemand.cancelOwner(this);
    (_a = this.swipe) == null ? void 0 : _a.destroy();
    this.swipe = null;
    this._swipeReset = null;
    if (this._initTimeout) {
      clearTimeout(this._initTimeout);
      this._initTimeout = null;
    }
    (_b = this.routeMap) == null ? void 0 : _b.clear();
    super.destroy();
    return this;
  }
  /**
   * Unified container initialization system
   * Single DOM scan, complete setup, internal state building
   */
  initializeAllContainers(rootElement = document) {
    const containers = this._getScopedElements(rootElement, this.config.rootSelector);
    if (!containers.length) return;
    const rootContainers = containers.filter((container) => container.hasAttribute("data-root"));
    const nestedContainers = containers.filter((container) => !container.hasAttribute("data-root"));
    const rootInitData = rootContainers.map((container, index) => {
      const containerId = container.id || YaiTabs.generateId("yai-tabs-container");
      if (!container.id) container.id = containerId;
      return {
        container,
        containerId,
        index,
        nestingLevel: this._calculateNestingLevel(container),
        navElement: this.find(":scope > [data-controller]", container),
        buttons: Array.from(this.findAll(":scope > [data-controller] [data-open]", container)),
        panels: Array.from(this.findAll(":scope > [data-content] [data-tab]", container)),
        defaultButton: this.find(":scope > [data-controller] [data-default]", container),
        isVisible: this.isContainerVisible(container),
        isRoot: true
      };
    });
    const nestedInitData = nestedContainers.map((container, index) => {
      const containerId = container.id || YaiTabs.generateId("yai-tabs-nested");
      if (!container.id) container.id = containerId;
      return {
        container,
        containerId,
        index: rootContainers.length + index,
        // Continue index from root containers
        nestingLevel: this._calculateNestingLevel(container),
        defaultButton: this.find(":scope > [data-controller] [data-default]", container),
        isVisible: this.isContainerVisible(container),
        isRoot: false
      };
    });
    rootInitData.forEach((data) => this._processContainer(data));
    nestedInitData.forEach((data) => this._processNestedContainer(data));
  }
  /**
   * Process individual container with complete context
   */
  _processContainer(data) {
    const { container, defaultButton, isVisible } = data;
    container.setAttribute("data-nesting", data.nestingLevel.toString());
    if (!container.hasAttribute("data-behavior") && this.config.defaultBehavior) {
      container.setAttribute("data-behavior", this.config.defaultBehavior);
    }
    if (this._hasAccessibilityEnabled(container)) {
      this._setupCompleteAccessibility(data);
    }
    if (defaultButton && defaultButton.dataset.open && isVisible) {
      this.openTab(defaultButton, null, container, true);
    }
  }
  /**
   * Lightweight initialization for nested components
   * Minimal setup since they rely on root component's event delegation
   */
  _processNestedContainer(data) {
    var _a;
    const { container, defaultButton, isVisible } = data;
    const getInRootContainer = container.closest("[data-root]");
    if (!container.id) {
      container.id = YaiTabs.generateId("yai-tabs-nested");
    }
    container.setAttribute("data-nesting", data.nestingLevel.toString());
    if (getInRootContainer && ((_a = getInRootContainer.dataset) == null ? void 0 : _a.root)) {
      container.setAttribute("data-in-root", getInRootContainer.dataset.root);
    }
    if (!container.hasAttribute("data-behavior") && this.config.defaultBehavior) {
      container.setAttribute("data-behavior", this.config.defaultBehavior);
    }
    if (this._hasAccessibilityEnabled(container)) {
      YaiTabs._setupContainerAccessibility(container, this.config);
    }
    if (defaultButton && defaultButton.dataset.open && isVisible) {
      this.openTab(defaultButton, null, container, true);
    }
  }
  /**
   * Lazy ARIA orientation detection - only when user interacts with tabs
   * More reliable than initialization-time detection for dynamic content
   */
  _updateAriaOrientation(container) {
    if (!this._hasAccessibilityEnabled(container)) return;
    const nav = this.find(":scope > [data-controller]", container);
    if (!nav) return;
    const computedStyle = window.getComputedStyle(nav);
    const flexDirection = computedStyle.flexDirection;
    const isVertical = flexDirection === "column" || flexDirection === "column-reverse";
    nav.setAttribute("aria-orientation", isVertical ? "vertical" : "horizontal");
  }
  /**
   * Check if element has custom event attributes (data-click, data-input, etc.)
   */
  _isCustomEvent(element) {
    return this.events.config.actionableAttributes.some((attr) => element.hasAttribute(attr)) || this.events.config.actionableClasses.some((className) => element.classList.contains(className));
  }
  /** Return the controller opener that owns a target within this Tabs scope. */
  _getControllerOpener(target, tabContainer) {
    var _a;
    const opener = this.events.findClosest(target, "[data-open], [data-tab-action]");
    if (!opener) return null;
    const controller = (_a = opener.closest) == null ? void 0 : _a.call(opener, "[data-controller]");
    return (controller == null ? void 0 : controller.closest(this.config.rootSelector)) === tabContainer ? opener : null;
  }
  /** Direct children are part of the stable Tabs markup contract. */
  _getDirectController(container) {
    return Array.from((container == null ? void 0 : container.children) || []).find((element) => {
      var _a;
      return (_a = element.matches) == null ? void 0 : _a.call(element, "[data-controller]");
    }) || null;
  }
  _getDirectContent(container) {
    return Array.from((container == null ? void 0 : container.children) || []).find((element) => {
      var _a;
      return (_a = element.matches) == null ? void 0 : _a.call(element, "[data-content]");
    }) || null;
  }
  _getDirectPanel(container, tabId) {
    var _a;
    return Array.from(((_a = this._getDirectContent(container)) == null ? void 0 : _a.children) || []).find((panel) => {
      var _a2;
      return ((_a2 = panel.matches) == null ? void 0 : _a2.call(panel, "[data-tab]")) && panel.dataset.tab === String(tabId);
    }) || null;
  }
  _getDirectActiveButton(container) {
    var _a;
    return ((_a = this._getDirectController(container)) == null ? void 0 : _a.querySelector("[data-open].active")) || null;
  }
  _getDirectActivePanel(container) {
    var _a;
    return Array.from(((_a = this._getDirectContent(container)) == null ? void 0 : _a.children) || []).find((panel) => {
      var _a2;
      return (_a2 = panel.matches) == null ? void 0 : _a2.call(panel, "[data-tab].active");
    }) || null;
  }
  _getDirectButtons(container) {
    var _a;
    return Array.from(((_a = this._getDirectController(container)) == null ? void 0 : _a.querySelectorAll("[data-open]")) || []);
  }
  /** Keep native new-tab, download, and modified-link behavior intact. */
  _isInterceptableTabLink(event, target) {
    if ((target == null ? void 0 : target.tagName) !== "A") return true;
    const linkTarget = target.getAttribute("target");
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !target.hasAttribute("download") && (!linkTarget || linkTarget.toLowerCase() === "_self") && Boolean(target.dataset.url || target.hasAttribute("data-yai-url-loaded") || this._getContentUrl(target));
  }
  /** Resolve remote content from data-url, or from a regular anchor fallback. */
  _getContentUrl(target) {
    var _a, _b;
    if (target.hasAttribute("data-yai-url-loaded") && !target.hasAttribute("data-url-refresh")) {
      return null;
    }
    const dataUrl = (_a = target.dataset.url) == null ? void 0 : _a.trim();
    if (dataUrl) return dataUrl;
    if (target.tagName !== "A") return null;
    const href = (_b = target.getAttribute("href")) == null ? void 0 : _b.trim();
    if (!href || href.startsWith("#") || /^(?:javascript|mailto|tel):/i.test(href)) {
      return null;
    }
    return href;
  }
  /** Deliver opted-in page actions through the existing Tabs event hub. */
  _dispatchSharedAction(event, target, container = null) {
    var _a, _b, _c;
    const action = ((_a = target == null ? void 0 : target.dataset) == null ? void 0 : _a[event.type]) || ((_b = target == null ? void 0 : target.dataset) == null ? void 0 : _b.action) || ((_c = target == null ? void 0 : target.dataset) == null ? void 0 : _c.handler) || null;
    if (!action) return false;
    this.dispatchLifecycle(`event${this._capitalize(event.type)}`, {
      event,
      target,
      container,
      action
    });
    return true;
  }
  /**
   * Click event handler - properly routes events to handlers or hooks
   */
  handleEventProxy(event, target) {
    if (event.type !== "click") return;
    const tabContainer = this.events.findClosest(target, this.config.rootSelector);
    if (!tabContainer) {
      if (this.config.events.sharedActions) {
        this._dispatchSharedAction(event, target);
      }
      return;
    }
    const abortControl = this.events.findClosest(target, "[data-yai-abort-control]");
    if ((abortControl == null ? void 0 : abortControl.closest(this.config.rootSelector)) === tabContainer) {
      event.preventDefault();
      event.stopPropagation();
      this.cancelContentLoad(tabContainer);
      return;
    }
    const opener = this._getControllerOpener(target, tabContainer);
    const actionTarget = opener || target;
    const hasExternalAction = !actionTarget.dataset.tabAction && Boolean(actionTarget.dataset.handler || actionTarget.dataset.action);
    if (hasExternalAction) {
      if (this.config.events.sharedActions) {
        this._dispatchSharedAction(event, actionTarget, tabContainer);
      }
      return;
    }
    const customEvent = Boolean(opener) || this._isCustomEvent(actionTarget);
    if (!customEvent) return;
    const tabAction = (opener == null ? void 0 : opener.dataset.tabAction) || ((opener == null ? void 0 : opener.hasAttribute("data-open")) ? "open" : null);
    if (tabAction) {
      const method = this[tabAction];
      if (typeof method !== "function") {
        console.warn(`YaiTabs: data-tab-action="${tabAction}" has no matching method`);
        return;
      }
      if (!this._isInterceptableTabLink(event, opener)) return;
      if (opener.tagName === "A") event.preventDefault();
      event.stopPropagation();
      this.dispatchLifecycle("tabClicked", {
        event,
        target: opener,
        container: tabContainer
      });
      return method.call(this, opener, event, tabContainer);
    }
    const action = actionTarget.dataset[event.type];
    if (action) {
      this.dispatchLifecycle(`event${this._capitalize(event.type)}`, {
        event,
        target: actionTarget,
        container: tabContainer,
        action
      });
    }
  }
  /**
   * Handle hash change events
   */
  handleHashchange(event, target) {
    this.dispatchLifecycle("eventHashchange", { event, target });
    const hashParams = this.parseHash();
    const scrollPos = window.pageYOffset || document.documentElement.scrollTop;
    let allActiveTabs = document.querySelectorAll(`[data-yai-tabs][data-ref-path] .active[${this.tabOpenAttribute}]`);
    if (allActiveTabs.length) {
      allActiveTabs = [...allActiveTabs].reverse();
      allActiveTabs.forEach((activeTab) => {
        const container = activeTab.closest(this.config.rootSelector);
        const refPath = container.dataset.refPath;
        if (!(hashParams[refPath] && hashParams[refPath] === activeTab.getAttribute(this.tabOpenAttribute))) {
          this.simulateClick(activeTab);
        }
      });
    }
    for (const [refPath, tabId] of Object.entries(hashParams)) {
      const tabContainer = this.$(`${this.config.rootSelector}[data-ref-path="${refPath}"]`);
      if (!tabContainer) continue;
      const targetTab = this.find(`[data-controller] [${this.tabOpenAttribute}="${tabId}"]`, tabContainer);
      const currentActive = this.find(`[data-controller] .active[${this.tabOpenAttribute}]`, tabContainer);
      const currentOriginalId = (currentActive == null ? void 0 : currentActive.getAttribute(this.tabOpenAttribute)) || (currentActive == null ? void 0 : currentActive.dataset.open);
      if (targetTab && currentOriginalId !== tabId && !targetTab.classList.contains("active")) {
        this.openTab(targetTab, null, tabContainer, true);
      }
      this.routeMap.set(refPath, tabId);
    }
    requestAnimationFrame(() => {
      if (window.scrollY !== scrollPos) {
        window.scrollTo(0, scrollPos);
      }
      const finalHash = this.buildHashFromRouteMap();
      if (finalHash && location.hash !== `#${finalHash}`) {
        history.replaceState(null, "", `#${finalHash}`);
      }
    });
    this.dispatchLifecycle("eventHashchangeSwitched", { event, target });
  }
  /**
   * Build hash string from current routeMap state
   */
  buildHashFromRouteMap() {
    if (!this.routeMap || this.routeMap.size === 0) return "";
    const sortedEntries = this._sortRouteEntries(this.routeMap);
    if (sortedEntries) {
      this.routeMap = new Map(sortedEntries);
    }
    const params = [];
    for (const [refPath, tabId] of this.routeMap) {
      if (tabId) {
        params.push(`${refPath}=${tabId}`);
      }
    }
    return params.join("&");
  }
  /**
   * Main keydown handler for keyboard events. Attribute-based action
   * handlers are fun, but they have their limitations, for example here.
   */
  handleKeydown(event, target, container) {
    container = this.events.findClosest(target, this.config.rootSelector);
    if (!container) return;
    if (!["Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      const action = target.dataset[event.type] || null;
      const results = this.dispatchLifecycle("eventKeydown", { event, target, container, action, key: event.key });
      if (results == null ? void 0 : results.some((r) => r === false)) event.stopPropagation();
      return;
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      const parentTabContainer = container.closest("[data-tab]");
      if (parentTabContainer) {
        const parentContainer = parentTabContainer.closest(`${this.config.rootSelector}`);
        if (parentContainer) {
          const parentActiveButton = this.find(":scope > [data-controller] .active", parentContainer);
          if (parentActiveButton) {
            this.yaiFocus(parentActiveButton, false);
            return;
          }
        }
      }
      target.blur();
      return;
    }
    if (!target.dataset.open) return;
    event.stopPropagation();
    event.preventDefault();
    const buttons = Array.from(this.findAll(":scope > [data-controller] [data-open]", container));
    const currentIndex = buttons.indexOf(target);
    this._updateAriaOrientation(container);
    const nav = this.find(":scope > [data-controller]", container);
    const orientation = (nav == null ? void 0 : nav.getAttribute("aria-orientation")) || "horizontal";
    let nextIndex;
    switch (event.key) {
      case "ArrowLeft":
        if (orientation === "horizontal") nextIndex = currentIndex > 0 ? currentIndex - 1 : buttons.length - 1;
        break;
      case "ArrowRight":
        if (orientation === "horizontal") nextIndex = currentIndex < buttons.length - 1 ? currentIndex + 1 : 0;
        break;
      case "ArrowUp":
        if (orientation === "vertical") nextIndex = currentIndex > 0 ? currentIndex - 1 : buttons.length - 1;
        break;
      case "ArrowDown":
        if (orientation === "vertical") nextIndex = currentIndex < buttons.length - 1 ? currentIndex + 1 : 0;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = buttons.length - 1;
        break;
    }
    if (nextIndex !== void 0 && buttons[nextIndex]) {
      if (container.classList.contains("tab-active")) {
        this.openTab(buttons[nextIndex], event, container);
      }
      this.yaiFocus(buttons[nextIndex], false);
    }
  }
  /**
   * Check if an element is visible (not hidden by CSS or inactive panel)
   * @param {HTMLElement} element - Element to check
   * @returns {boolean} - True if element is visible
   */
  isElementVisible(element) {
    if (!element || element === document.body) return true;
    let current = element;
    while (current && current !== document.body) {
      if (current.hasAttribute("data-tab") && !current.classList.contains("active")) {
        return false;
      }
      if (current.hasAttribute("aria-hidden") && current.getAttribute("aria-hidden") === "true") {
        return false;
      }
      current = current.parentElement;
    }
    return true;
  }
  /** Return the first autofocus request in the currently visible panel branch. */
  _getVisibleAutofocusTarget(content2) {
    if (!(content2 == null ? void 0 : content2.querySelectorAll)) return null;
    return Array.from(content2.querySelectorAll("[autofocus]")).find((element) => this.isElementVisible(element)) || null;
  }
  /**
   * Check if a container is visible (either root level or parent is active)
   */
  isContainerVisible(container) {
    const parentTabPanel = container.closest("[data-tab]");
    if (!parentTabPanel) return true;
    return parentTabPanel.classList.contains("active");
  }
  /**
   * Safe focus management - removes focus from hidden elements
   */
  _manageFocusForHiddenElements(container) {
    if (!this._hasAccessibilityEnabled(container)) return;
    const hiddenElements = this.findAll('[aria-hidden="true"]', container);
    hiddenElements.forEach((hidden) => {
      var _a, _b;
      if (hidden.contains(document.activeElement)) {
        const visibleTabButton = this.find(
          ":scope > [data-controller] [data-open]:not([aria-hidden])",
          container.closest(`${this.config.rootSelector}`)
        );
        if (visibleTabButton) {
          this.yaiFocus(visibleTabButton);
        } else {
          (_b = (_a = document.activeElement) == null ? void 0 : _a.blur) == null ? void 0 : _b.call(_a);
        }
      }
    });
  }
  /**
   * Complete ARIA setup for TABS using pre-calculated data
   */
  _setupCompleteAccessibility(data) {
    const { navElement, buttons, panels, container } = data;
    const containerPrefix = container.id || YaiTabs.generateId("yai-tabs");
    if (navElement) {
      navElement.setAttribute("role", "tablist");
      if (!navElement.hasAttribute("aria-label") && !navElement.hasAttribute("aria-labelledby")) {
        navElement.setAttribute("aria-label", "Tab navigation");
      }
    }
    buttons.forEach((button, index) => {
      const tabId = button.dataset.open;
      if (button.id && !button.hasAttribute("data-original-id")) {
        button.setAttribute("data-original-id", button.id);
      }
      button.id = `${containerPrefix}-tab-${tabId}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", "false");
      button.setAttribute("aria-controls", `${containerPrefix}-panel-${tabId}`);
      button.setAttribute("tabindex", index === 0 ? "0" : "-1");
    });
    panels.forEach((panel) => {
      const tabId = panel.dataset.tab;
      if (panel.id && !panel.hasAttribute("data-original-id")) {
        panel.setAttribute("data-original-id", panel.id);
      }
      panel.id = `${containerPrefix}-panel-${tabId}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", `${containerPrefix}-tab-${tabId}`);
      panel.setAttribute("aria-hidden", "true");
      panel.setAttribute("tabindex", "-1");
    });
  }
  /**
   * Set class to targeted element
   */
  _markRootContainer(element, add = true, marker = null) {
    const fn = add ? "add" : "remove";
    element.classList[fn](marker || "tab-active");
  }
  /**
   * Check if tabs in a container are closable
   * @param {HTMLElement} container - Tabs container element
   * @returns {boolean} True if tabs are closable
   * @description Checks data-closable attribute on container, falls back to config.closable
   */
  getIsClosable(container) {
    const isClosable = container.dataset.closable;
    if (isClosable) return isClosable === "true";
    return this.config.closable;
  }
  /**
   * Short open- cloase tab handler
   */
  close(...args) {
    this.closeTab(...args);
  }
  open(...args) {
    this.openTab(...args);
  }
  /**
   * Attribute/Alias handlers, can be used with both.
   */
  closeTab(target, event, container) {
    if (!this.getIsClosable(container)) return;
    this.dispatchLifecycle("tabClosing", { target, event, container });
    this._removeActive(target, container);
    this._removeLastActiveTab(container);
    this._cleanupSiblingContainers(container);
    const refPath = container.dataset.refPath;
    if (refPath) {
      const stillActive = this.find(":scope > [data-controller] .active[data-open]", container);
      if (stillActive && stillActive !== target) {
        const originalId = stillActive.getAttribute(this.tabOpenAttribute) || stillActive.dataset.open;
        this.routeMap.set(refPath, originalId);
        this.updateHash(container);
      } else {
        this.routeMap.delete(refPath);
        this._cleanupNestedHashEntries(container);
        this.updateHash(container);
      }
    }
  }
  openTab(target, event, container, isDefaultInitialization = false) {
    var _a;
    if (this.isAnyProcessing()) {
      requestAnimationFrame(() => {
        var _a2;
        if (!((_a2 = this._loggedProcessing) == null ? void 0 : _a2.has(container))) {
          this._loggedProcessing = this._loggedProcessing || /* @__PURE__ */ new WeakSet();
          this._loggedProcessing.add(container);
          return;
        }
      });
    }
    (_a = this._loggedProcessing) == null ? void 0 : _a.delete(container);
    if (target.classList.contains("active")) {
      if (this.getIsClosable(container)) {
        this.closeTab(target, event, container);
      }
      return;
    }
    if (!isDefaultInitialization) this._updateAriaOrientation(container);
    this._setProcessingState(container, true);
    if (!isDefaultInitialization) this._preserveContentHeight(container);
    target.removeAttribute("data-default");
    target.removeAttribute("data-inview-default");
    const tabId = target.dataset.open;
    const content2 = this._getDirectPanel(container, tabId);
    this.dispatchLifecycle("tabOpening", { target, event, container, id: tabId });
    if (content2) {
      this._onDemandDetails.set(content2, { id: tabId, isDefaultInitialization });
      const url = this._getContentUrl(target);
      const autoAccessibility = this._hasAccessibilityEnabled(container);
      if (url) {
        this._contentLoadStates.set(content2, {
          button: this._getDirectActiveButton(container),
          content: this._getDirectActivePanel(container)
        });
      }
      this._removeActive(target, container);
      if (autoAccessibility) {
        this._getDirectButtons(container).forEach((btn) => {
          btn.setAttribute("aria-selected", "false");
          btn.setAttribute("tabindex", "-1");
        });
        target.setAttribute("aria-selected", "true");
        target.setAttribute("tabindex", "0");
      }
      target.classList.add("active");
      content2.classList.add("active");
      this._setLastActiveTab(container, target);
      if (autoAccessibility) {
        content2.removeAttribute("aria-hidden");
        content2.setAttribute("tabindex", "0");
        this._updateAriaStates(container);
      }
      const nestedContainers = content2.querySelectorAll(":scope [data-yai-tabs]");
      nestedContainers.forEach((nested) => {
        if (this.isContainerVisible(nested)) {
          this._updateAriaStates(nested);
        }
      });
      if (!url) {
        this._restoreNavigationState(content2);
      }
      this._initializeNestedDefaults(content2);
      this._markRootContainer(container, true);
      this._setProcessingState(container, false);
      if (url) {
        if (this._validateUrl(url)) {
          const append = target.dataset.append === "true";
          content2.classList.remove("active");
          const selector = `:scope > [data-content] > [data-tab="${tabId}"]`;
          if (isDefaultInitialization) {
            this._loadContent(url, selector, container, append, target, event, {
              resetContentHeight: false
            });
          } else {
            this._loadContent(url, selector, container, append, target, event);
          }
        } else {
          console.error("YaiTabs: Dynamic content loading blocked due to invalid URL:", url);
          if (!isDefaultInitialization) this._resetContentHeight(container);
          this.dispatchLifecycle("contentReady", { content: content2, target, container, event });
        }
      }
      if (!isDefaultInitialization) {
        this._cleanupSiblingContainers(container);
      }
      if (!url) {
        this.dispatchLifecycle("contentReady", { content: content2, target, container, event });
        if (!isDefaultInitialization) this._resetContentHeight(container);
      }
      if (target.classList.contains("active") && content2.classList.contains("active")) {
        this.dispatchLifecycle("tabReady", {
          container,
          target,
          content: content2,
          id: tabId,
          refPath: container.dataset.refPath,
          isVisible: this.isElementVisible(container),
          isDefaultInit: isDefaultInitialization
        });
      }
      const refPath = container.dataset.refPath;
      if (refPath && !isDefaultInitialization) {
        const originalTabId = target.dataset.originalId || tabId;
        this.routeMap.set(refPath, originalTabId);
      }
      if (!isDefaultInitialization) this.updateHash(container);
    }
  }
  updateHash(container = null, forceReplace = false) {
    YaiTabs.clearUrlReconstructionCache();
    if (this.routeMap && this.routeMap.size > 1) {
      const sortedEntries = this._sortRouteEntries(this.routeMap);
      if (sortedEntries) {
        this.routeMap = new Map(sortedEntries);
      }
    }
    return super.updateHash(container, forceReplace);
  }
  _sortRouteEntries(routeMap) {
    const entries = Array.from(routeMap.entries());
    if (!entries.length) return null;
    const withMeta = entries.map(([refPath, tabId]) => {
      const meta = this._getRouteMeta(refPath);
      return {
        refPath,
        tabId,
        depth: meta.depth,
        domOrder: meta.domOrder
      };
    });
    withMeta.sort((a, b) => {
      if (a.depth !== b.depth) return a.depth - b.depth;
      if (a.domOrder !== b.domOrder) return a.domOrder - b.domOrder;
      return a.refPath.localeCompare(b.refPath);
    });
    return withMeta.map(({ refPath, tabId }) => [refPath, tabId]);
  }
  _getRouteMeta(refPath) {
    const fallback = { depth: Number.MAX_SAFE_INTEGER, domOrder: Number.MAX_SAFE_INTEGER };
    if (!refPath) return fallback;
    const container = this.$(`${this.config.rootSelector}[data-ref-path="${refPath}"]`);
    if (!container) return fallback;
    const depthAttr = container.getAttribute("data-nesting");
    const depth = Number.isFinite(parseInt(depthAttr, 10)) ? parseInt(depthAttr, 10) : typeof this._calculateNestingLevel === "function" ? this._calculateNestingLevel(container) : fallback.depth;
    const domOrder = this._getDomOrder(container);
    return { depth, domOrder };
  }
  _getDomOrder(element) {
    if (!element || !element.parentNode) return Number.MAX_SAFE_INTEGER;
    const children = Array.from(element.parentNode.children);
    const index = children.indexOf(element);
    return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
  }
  /** Add one opt-in cancel control for the active request in this Tabs root. */
  _addAbortControl(container, content2, controller) {
    var _a;
    const abortConfig = container == null ? void 0 : container.closest("[data-abort-loading]");
    if (!abortConfig || !content2 || !controller) return;
    const existing = this._abortButtons.get(content2);
    (_a = existing == null ? void 0 : existing.button) == null ? void 0 : _a.remove();
    const button = document.createElement("button");
    button.setAttribute("data-yai-abort-control", "");
    button.type = "button";
    button.className = "yai-abort-loading yai-invisible";
    button.textContent = container.dataset.abortLoadingLabel || abortConfig.dataset.abortLoadingLabel || "Cancel loading";
    button.setAttribute("aria-label", button.textContent);
    container.classList.add("yai-has-abort-loading");
    container.append(button);
    this._abortButtons.set(content2, { controller, button });
    this.debounce(() => {
      if (!button.isConnected) return;
      button.classList.remove("yai-invisible");
      button.classList.add("yai-fade-in");
    }, 1e3, `abort-control-${container.id}`);
  }
  /** Remove a cancel control only when its request is the one that settled. */
  _removeAbortControl(container, content2, controller) {
    const record = this._abortButtons.get(content2);
    if (!record || record.controller !== controller) return;
    record.button.remove();
    this._abortButtons.delete(content2);
    if (!container.querySelector("[data-yai-abort-control]")) {
      container.classList.remove("yai-has-abort-loading");
    }
  }
  /** Restore the prior panel when the user cancels a remote tab request. */
  _restoreAbortedContent(container, content2, target) {
    var _a, _b;
    const previous = this._contentLoadStates.get(content2);
    this._contentLoadStates.delete(content2);
    target == null ? void 0 : target.classList.remove(this.config.selectors.active);
    content2 == null ? void 0 : content2.classList.remove(this.config.selectors.active);
    if (!((_a = previous == null ? void 0 : previous.button) == null ? void 0 : _a.isConnected) || !((_b = previous == null ? void 0 : previous.content) == null ? void 0 : _b.isConnected)) {
      this._markRootContainer(container, false);
      this._removeLastActiveTab(container);
      if (container.dataset.refPath) {
        this.routeMap.delete(container.dataset.refPath);
        this.updateHash(container);
      }
      return;
    }
    previous.button.classList.add(this.config.selectors.active);
    previous.content.classList.add(this.config.selectors.active);
    this._markRootContainer(container, true);
    this._setLastActiveTab(container);
    if (this._hasAccessibilityEnabled(container)) {
      this.findAll(":scope > [data-controller] [data-open]", container).forEach((button) => {
        const active = button === previous.button;
        button.setAttribute("aria-selected", String(active));
        button.setAttribute("tabindex", active ? "0" : "-1");
      });
      previous.content.removeAttribute("aria-hidden");
      previous.content.removeAttribute("inert");
      previous.content.setAttribute("tabindex", "0");
    }
    if (container.dataset.refPath) {
      this.routeMap.set(
        container.dataset.refPath,
        previous.button.dataset.originalId || previous.button.dataset.open
      );
      this.updateHash(container);
    }
  }
  /** Clear cache-disabled prior content only after its replacement loaded. */
  _finalizeDeferredRefresh(content2) {
    const state = this._contentLoadStates.get(content2);
    const deferredContent = state == null ? void 0 : state.deferredRefreshContent;
    this._contentLoadStates.delete(content2);
    if (deferredContent == null ? void 0 : deferredContent.isConnected) deferredContent.innerHTML = "";
  }
  /**
   * YaiTabs-specific loading state management
   * Adds tab-specific loading indicators to both content area and trigger opener
   * @param {Element} content - The loading tab panel
   * @param {boolean} isLoading - Whether to show loading state
   * @param {Element} target - The tab opener that triggered the loading
   */
  toggleLoading(content2, isLoading = true, target = null) {
    var _a, _b, _c, _d;
    if (!content2) return;
    const tabContainer = content2.closest(`${this.config.rootSelector}`);
    if (!tabContainer) return;
    const allNavButtons = this.findAll(":scope > [data-controller] [data-open]", tabContainer);
    if (isLoading) {
      if (YaiTabs.hasAccessibilityEnabled(content2, this.config)) {
        content2.setAttribute("aria-busy", "true");
      }
      (_a = content2.parentElement) == null ? void 0 : _a.classList.add(this.config.selectors.isLoading);
      (_b = target == null ? void 0 : target.classList) == null ? void 0 : _b.add(this.config.selectors.isLoading);
      allNavButtons.forEach((button) => {
        if (!button.hasAttribute("disabled")) {
          button.setAttribute("disabled", "true");
          button.setAttribute("data-loading-disabled", "");
        }
      });
    } else {
      if (YaiTabs.hasAccessibilityEnabled(content2, this.config)) {
        content2.removeAttribute("aria-busy");
      }
      (_c = content2.parentElement) == null ? void 0 : _c.classList.remove(this.config.selectors.isLoading);
      (_d = target == null ? void 0 : target.classList) == null ? void 0 : _d.remove(this.config.selectors.isLoading);
      allNavButtons.forEach((button) => {
        if (button.hasAttribute("data-loading-disabled")) {
          button.removeAttribute("disabled");
          button.removeAttribute("data-loading-disabled");
        }
        button.classList.remove(this.config.selectors.isLoading);
      });
    }
  }
  /**
   * ARIA cleanup
   */
  _cleanupSiblingContainers(container) {
    var _a;
    const panel = (_a = container.parentElement) == null ? void 0 : _a.closest("[data-tab]");
    const content2 = panel == null ? void 0 : panel.parentElement;
    const parent = content2 == null ? void 0 : content2.parentElement;
    if (!panel || !(content2 == null ? void 0 : content2.matches("[data-content]")) || !(parent == null ? void 0 : parent.matches(this.config.rootSelector))) return;
    for (const siblingPanel of content2.children) {
      if (!siblingPanel.matches("[data-tab]") || siblingPanel.classList.contains("active")) continue;
      for (const sibling of siblingPanel.children) {
        if (sibling !== container && sibling.matches(this.config.rootSelector)) {
          this._cleanupSiblingBranchParameters(sibling);
        }
      }
    }
  }
  /**
   * Clean up hash parameters from sibling branches when switching tabs at same level
   * This prevents hash pollution from hidden parallel branches
   *
   * IMPORTANT: Only called for siblings whose parent panel is INACTIVE.
   * Active siblings (in same parent panel as clicked container) are preserved.
   *
   * Example:
   *   STYLES=1 (active panel)
   *     ├─ S-RED=C (clicked, switch to A)
   *     ├─ N-PURPLE (sibling, same parent panel STYLES=1) → PRESERVED
   *     └─ S-MIXED=1 with nested routes → PRESERVED (same active parent panel)
   *
   * @param {Element} container - The container that's being switched to
   */
  _cleanupSiblingBranchParameters(container) {
    this._preserveNavigationState(container);
    const allPanels = container.querySelectorAll(":scope > [data-content] > [data-tab]");
    const activePanel = container.querySelector(":scope > [data-content] > [data-tab].active");
    const autoAccessibility = this._hasAccessibilityEnabled(container);
    allPanels.forEach((panel) => {
      if (panel !== activePanel) {
        if (panel.classList.contains("active")) {
          panel.classList.remove("active");
        }
        const relatedButton = container.querySelector(`:scope > [data-controller] [data-open="${panel.dataset.tab}"]`);
        if (relatedButton && relatedButton.classList.contains("active")) {
          relatedButton.classList.remove("active");
          if (autoAccessibility) {
            relatedButton.setAttribute("aria-selected", "false");
            relatedButton.setAttribute("tabindex", "-1");
          }
        }
        if (autoAccessibility) {
          if (panel.getAttribute("tabindex") !== "-1") {
            panel.setAttribute("tabindex", "-1");
          }
          if (panel.getAttribute("aria-hidden") !== "true") {
            panel.setAttribute("aria-hidden", "true");
          }
          if (panel.getAttribute("inert") !== "") {
            panel.setAttribute("inert", "");
          }
        }
      }
    });
    allPanels.forEach((panel) => {
      const nestedContainers = panel.querySelectorAll(`${this.config.rootSelector}[data-ref-path]`);
      nestedContainers.forEach((nestedContainer) => {
        const nestedRefPath = nestedContainer.dataset.refPath;
        if (nestedRefPath && this.routeMap.has(nestedRefPath)) {
          this.routeMap.delete(nestedRefPath);
          nestedContainer.classList.remove("tab-active");
          this._cleanupNestedHashEntries(nestedContainer);
        }
      });
    });
    if (activePanel && autoAccessibility) {
      activePanel.removeAttribute("aria-hidden");
      activePanel.setAttribute("tabindex", "0");
      activePanel.removeAttribute("inert");
    }
  }
  /**
   * Clean up hash entries for nested tab containers when parent closes
   * @param {Element} parentContainer - The parent container that's being closed
   * @param {number} depth - Current recursion depth (internal parameter)
   * @param {Set} visited - Set of visited containers to prevent circular references
   */
  _cleanupNestedHashEntries(parentContainer, depth = 0, visited = /* @__PURE__ */ new Set()) {
    if (depth > 50) {
      console.warn("YaiTabs: Maximum recursion depth reached in _cleanupNestedHashEntries");
      return;
    }
    if (visited.has(parentContainer)) {
      console.warn("YaiTabs: Circular reference detected in _cleanupNestedHashEntries");
      return;
    }
    visited.add(parentContainer);
    this._preserveNavigationState(parentContainer);
    const nestedContainers = this.findAll(`${this.config.rootSelector}[data-ref-path]`, parentContainer);
    nestedContainers.forEach((nestedContainer) => {
      const nestedRefPath = nestedContainer.dataset.refPath;
      const autoAccessibility = this._hasAccessibilityEnabled(nestedContainer);
      if (nestedRefPath && this.routeMap.has(nestedRefPath)) {
        this.routeMap.delete(nestedRefPath);
        nestedContainer.classList.remove("tab-active");
        const activeButtons = nestedContainer.querySelectorAll(":scope > [data-controller] [data-open].active");
        const activePanels = nestedContainer.querySelectorAll(":scope > [data-content] > [data-tab].active");
        activeButtons.forEach((btn) => {
          btn.classList.remove("active");
          if (autoAccessibility) {
            btn.setAttribute("aria-selected", "false");
            btn.setAttribute("tabindex", "-1");
          }
        });
        activePanels.forEach((panel) => {
          panel.classList.remove("active");
          if (autoAccessibility) {
            panel.setAttribute("aria-hidden", "true");
            panel.setAttribute("tabindex", "-1");
          }
        });
        this._cleanupNestedHashEntries(nestedContainer, depth + 1, visited);
      }
    });
  }
  /**
   * Process hash before initialization to override data-default attributes
   */
  processHashBeforeInit(rootElement = document) {
    const hashParams = this.parseHash();
    const findRouteContainer = (refPath) => {
      var _a, _b;
      const selector = `${this.config.rootSelector}[data-ref-path="${refPath}"]`;
      if ((_a = rootElement == null ? void 0 : rootElement.matches) == null ? void 0 : _a.call(rootElement, selector)) return rootElement;
      return ((_b = rootElement == null ? void 0 : rootElement.querySelector) == null ? void 0 : _b.call(rootElement, selector)) || null;
    };
    Object.keys(hashParams).forEach((refPath) => {
      const container = findRouteContainer(refPath);
      if (container) {
        const defaultElements = container.querySelectorAll("[data-default]");
        defaultElements.forEach((element) => {
          element.removeAttribute("data-default");
        });
      }
    });
    for (const [refPath, tabId] of Object.entries(hashParams)) {
      const container = findRouteContainer(refPath);
      if (!container) continue;
      const hashTarget = this.find(`:scope > [data-controller] [${this.tabOpenAttribute}="${tabId}"]`, container);
      if (hashTarget) {
        hashTarget.setAttribute("data-default", "");
        this.routeMap.set(refPath, tabId);
      }
    }
  }
  _setLastActiveTab(container, activeButton = null) {
    var _a;
    const getTabWrapper = container.matches(this.config.rootSelector) ? container : container.closest(`${this.config.rootSelector}`);
    activeButton = activeButton || ((_a = this._getDirectController(getTabWrapper)) == null ? void 0 : _a.querySelector(`[${this.tabOpenAttribute}].active`));
    if (activeButton) {
      getTabWrapper.dataset.lastActive = activeButton.getAttribute(this.tabOpenAttribute);
    }
  }
  /**
   * Preserve user's navigation state by marking active elements with data-temp-default
   * Each level can only have one data-temp-default element (one active tab per container)
   * @param {Element} container to preserve state within
   */
  _removeLastActiveTab(container) {
    if (!container.matches(this.config.rootSelector)) {
      container = container.closest(this.config.rootSelector);
    }
    if (container && typeof container.dataset.lastActive !== "undefined") {
      const getLastId = container.getAttribute("data-last-active");
      container.removeAttribute("data-last-active");
      this.dispatchLifecycle("lastActiveClosed", { id: getLastId, container });
    }
  }
  /**
   * Preserve user's navigation state by marking active elements with data-temp-default
   * Each level can only have one data-temp-default element (one active tab per container)
   * @param {Element} containerOrPanel - Container or panel to preserve state within
   */
  _preserveNavigationState(containerOrPanel) {
    this._setLastActiveTab(containerOrPanel);
  }
  /**
   * Restore user's navigation state by initializing containers in correct dependency order
   * @param {Element} content - The panel content that just became visible
   */
  _restoreNavigationState(content2) {
    const rootContainers = this._getRootContainers(content2);
    rootContainers.forEach((container) => {
      this._initializeNestedDefaults(container);
    });
    const nestedContainers = this._getNestedContainersInOrder(content2);
    nestedContainers.forEach((container) => {
      this._initializeNestedDefaults(container);
    });
  }
  /**
   * Get root containers within a specific scope
   * @param {Element} scope - The scope to search within
   * @returns {NodeList} Root containers with data-last-active attribute
   */
  _getRootContainers(scope) {
    return scope.querySelectorAll(`${this.config.rootSelector}[data-last-active]`);
  }
  /**
   * Check if a container is a root container
   * @param {Element} container - The container to check
   * @returns {boolean} True if it's a root container
   */
  _isRootContainer(container) {
    const hasRootAttr = container.hasAttribute("data-root");
    const nestingLevel = parseInt(container.dataset.nesting || "0", 10);
    return hasRootAttr && nestingLevel === 0;
  }
  /**
   * Get nested containers in proper dependency order (shallowest first)
   * @param {Element} scope - The scope to search within
   * @returns {Array} Nested containers sorted by DOM depth
   */
  _getNestedContainersInOrder(scope) {
    const nestedContainers = Array.from(scope.querySelectorAll(`${this.config.rootSelector}`)).filter((container) => !this._isRootContainer(container) && container.hasAttribute("data-last-active"));
    return nestedContainers.sort((a, b) => this._getDOMDepth(a) - this._getDOMDepth(b));
  }
  /**
   * Calculate DOM depth of an element
   * @param {Element} element - The element to calculate depth for
   * @returns {number} The depth level
   */
  _getDOMDepth(element) {
    let depth = 0;
    let current = element;
    while (current.parentElement && current.parentElement !== document.body) {
      depth++;
      current = current.parentElement;
    }
    return depth;
  }
  /**
   * Active tabs are marked with a configurable css class.
   * This method removes all relevant `.active` classes in a container.
   */
  _removeActive(target, container, selectors = ["[data-open]", "[data-tab]"]) {
    const selectorButton = [selectors[0] || "[data-open]", selectors[1] || "[data-tab]"];
    const controller = this._getDirectController(container);
    const contentArea = this._getDirectContent(container);
    const elements = [
      Array.from((controller == null ? void 0 : controller.querySelectorAll(selectorButton[0])) || []).find((element) => element.classList.contains("active")) || null,
      Array.from((contentArea == null ? void 0 : contentArea.children) || []).find((element) => {
        var _a;
        return ((_a = element.matches) == null ? void 0 : _a.call(element, selectorButton[1])) && element.classList.contains("active");
      }) || null
    ];
    const isClosing = target.classList.contains("active");
    const [button, content2] = elements;
    this.dispatchLifecycle("tabSwitching", { target, container, button, content: content2, action: isClosing ? "closing" : "switching" });
    elements.forEach((el, index) => {
      if (!el) return;
      if (typeof el.dataset.open !== "undefined") {
        this.dispatchLifecycle("removingActiveContent", { target, container, button, content: content2, action: isClosing ? "closing" : "switching" });
      }
      if (isClosing) {
        setTimeout(() => {
          el.classList.remove("active");
        }, 50);
      } else {
        el.classList.remove("active");
      }
      if (typeof el.dataset.default !== "undefined") {
        el.removeAttribute("data-default");
      }
      if (index === 0) {
        this._markRootContainer(container, false);
      }
      if (this.config.autoAccessibility) {
        YaiTabs._clearInteractiveState(el, isClosing, this.config);
      }
      if (elements.length === index + 1) {
        const id = el.dataset.tab || el.dataset.open;
        this.dispatchLifecycle("tabClosed", { id, container });
      }
    });
  }
  /**
   * Initialize nested default tabs when their parent becomes active
   * Priority: data-last-active (user state) > data-default > nothing
   * Processes only DIRECT children to avoid cascade issues
   */
  _initializeNestedDefaults(content2) {
    const nestedContainers = this.findAll(`${this.config.rootSelector}`, content2);
    nestedContainers.forEach((container) => {
      const lastActiveId = container.dataset.lastActive;
      let targetButton = null;
      if (lastActiveId) {
        targetButton = this.find(`[data-controller] [${this.tabOpenAttribute}="${lastActiveId}"]`, container);
      }
      if (!targetButton) {
        targetButton = this.find(`
                    [data-controller] [data-default],
                    [data-controller] [data-inview-default]
                `, container);
      }
      if (targetButton && targetButton.dataset.open && this.isElementVisible(targetButton) && !targetButton.classList.contains("active")) {
        targetButton.removeAttribute("data-default");
        targetButton.removeAttribute("data-inview-default");
        this.openTab(targetButton, null, container, true);
      }
    });
  }
  static _setupContainerAccessibility(container, config) {
    if (!this.hasAccessibilityEnabled(container, config)) {
      return;
    }
    if (!container.id) {
      container.id = YaiTabs.generateId("yai-tabs-static");
    }
    const containerPrefix = container.id;
    const nav = container.querySelector(":scope > [data-controller]");
    if (nav) {
      nav.setAttribute("role", "tablist");
      if (!nav.hasAttribute("aria-label") && !nav.hasAttribute("aria-labelledby")) {
        nav.setAttribute("aria-label", "Tab navigation");
      }
    }
    const buttons = container.querySelectorAll(":scope > [data-controller] [data-open]");
    buttons.forEach((button, index) => {
      const tabId = button.dataset.open;
      button.id = `${containerPrefix}-tab-${tabId}`;
      if (button.tagName === "BUTTON") button.setAttribute("type", "button");
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", "false");
      button.setAttribute("aria-controls", `${containerPrefix}-panel-${tabId}`);
      button.setAttribute("tabindex", index === 0 ? "0" : "-1");
    });
    const panels = container.querySelectorAll(":scope > [data-content] [data-tab]");
    panels.forEach((panel) => {
      const tabId = panel.dataset.tab;
      panel.id = `${containerPrefix}-panel-${tabId}`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", `${containerPrefix}-tab-${tabId}`);
      panel.setAttribute("aria-hidden", "true");
      panel.setAttribute("tabindex", "-1");
    });
  }
  static _clearInteractiveState(element, isClosing = false, config) {
    if (!YaiTabs.hasAccessibilityEnabled(element, config)) {
      return;
    }
    if (element.matches("[data-open]")) {
      element.setAttribute("aria-selected", "false");
      if (isClosing) {
        element.setAttribute("tabindex", "0");
        element.classList.remove("active");
      } else {
        element.setAttribute("tabindex", "-1");
      }
    }
    if (element.matches("[data-tab]")) {
      element.setAttribute("aria-hidden", "true");
      element.setAttribute("tabindex", "-1");
    }
  }
  /**
   * Async process while loading
   */
  async _processWhileLoading(content2, target, triggerElement) {
    await super._processWhileLoading(content2, target, triggerElement);
    this._markRootContainers(content2);
    if (this.config.lazyNestedComponents) {
      this._activateLazyComponents(content2);
    }
    if (this.config.autoDisambiguate) {
      this._autoDisambiguateIds(content2);
    }
    this.processHashBeforeInit(content2);
    this.initializeAllContainers(content2);
  }
  /**
   * Override YaiCore post-processing to initialize nested tab components
   * Uses unified initialization system for consistent setup
   */
  _postProcessContent(container) {
    super._postProcessContent(container);
    this._activateDefaultTabs(container);
  }
  /**
   * Activate data-default buttons in dynamically loaded content
   * @param {Element} container - The container element that holds the new tab content
   */
  _activateDefaultTabs(container) {
    const defaultButtons = container.querySelectorAll(`
            ${this.config.rootSelector} > [data-controller] [data-default]:not(.active),
            ${this.config.rootSelector} > [data-controller] [data-inview-default]:not(.active)
        `);
    setTimeout(() => {
      defaultButtons.forEach((button) => {
        if (!button.classList.contains("active") && this.isElementVisible(button)) {
          const tabContainer = button.closest(this.config.rootSelector);
          if (tabContainer) this.openTab(button, null, tabContainer, true);
        }
      });
    }, 20);
  }
  /**
   * Clear the URL reconstruction cache
   * Should be called whenever routeMap changes to prevent stale deep-link URLs
   */
  static clearUrlReconstructionCache() {
    if (YaiTabs._urlReconstructionCache) {
      YaiTabs._urlReconstructionCache.clear();
    }
  }
  /**
   * Reconstruct full URL hash from a target ref-path
   *
   * @param {string} targetRef - The ref-path to build URL for
   * @param {string|number} [targetValue] - The value for the target tab (if not provided, uses default/first button)
   * @param {Element} [containerElement=document] - Root element to search within
   * @returns {string} Complete URL hash (e.g., "#main-tabs=3&lvl-1-tabs=4&lvl-2-tabs-repeat=2")
   */
  static reconstructUrlFromRef(targetRef, targetValue, containerElement = document) {
    if (targetValue && typeof targetValue === "object" && targetValue.nodeType) {
      containerElement = targetValue;
      targetValue = void 0;
    }
    const cacheKey = `${targetRef}|${targetValue || "default"}|${containerElement === document ? "document" : "custom"}`;
    if (!YaiTabs._urlReconstructionCache) {
      YaiTabs._urlReconstructionCache = /* @__PURE__ */ new Map();
    }
    if (YaiTabs._urlReconstructionCache.has(cacheKey)) {
      return YaiTabs._urlReconstructionCache.get(cacheKey);
    }
    const pathData = YaiTabs.getRefPath(targetRef, containerElement);
    if (pathData.error) {
      console.warn(`YaiTabs.reconstructUrlFromRef: ${pathData.error}`);
      return "";
    }
    const urlParts = [];
    for (let i = pathData.fullPath.length - 1; i >= 0; i--) {
      const refPath = pathData.fullPath[i];
      let tabValue = void 0;
      if (i === pathData.fullPath.length - 1 && targetValue !== void 0) {
        tabValue = targetValue;
      } else {
        tabValue = pathData.opener[refPath];
      }
      if (tabValue !== void 0) {
        urlParts.unshift(`${refPath}=${tabValue}`);
      }
    }
    const result2 = urlParts.length > 0 ? "#" + urlParts.join("&") : "";
    YaiTabs._urlReconstructionCache.set(cacheKey, result2);
    return result2;
  }
  /**
   * Get route data for a given data-ref-path
   *
   * @param {string} targetRef - The ref-path to find (e.g., "lvl-2-tabs-repeat")
   * @param {Element} [containerElement=document] - Root element to search within
   * @returns {Object} Path data with parents, target, and reconstruction info
   */
  static getRefPath(targetRef, containerElement = document) {
    var _a;
    if (!targetRef) {
      return { parents: [], target: null, fullPath: [], error: "No target reference provided" };
    }
    const targetContainer = containerElement.querySelector(`[data-yai-tabs][data-ref-path="${targetRef}"]`);
    if (!targetContainer) {
      return { parents: [], target: null, fullPath: [], error: `Target ref-path "${targetRef}" not found` };
    }
    const pathChain = [];
    let openerChain = {};
    let currentElement = targetContainer;
    while (currentElement) {
      const parentTabPanel = currentElement.closest("[data-tab]");
      if (!parentTabPanel) break;
      const parentTabContainer = parentTabPanel.closest(`[data-yai-tabs]`);
      if (!parentTabContainer) break;
      const parentRefPath = parentTabContainer.dataset.refPath;
      if (parentRefPath) {
        pathChain.unshift(parentRefPath);
        openerChain[parentRefPath] = parentTabPanel.dataset.originalId || parentTabPanel.dataset.tab;
      }
      currentElement = (_a = parentTabPanel.parentElement) == null ? void 0 : _a.closest(`[data-yai-tabs]`);
    }
    return {
      opener: openerChain,
      parents: pathChain,
      target: targetRef,
      fullPath: [...pathChain, targetRef],
      container: targetContainer
    };
  }
  /**
   * Check if accessibility should be enabled for a container
   * Priority: container attribute > nesting safety limit > root attribute > instance config
   * @param {HTMLElement} container - The container to check
   * @param {Object} config - The YaiTabs config object (for fallback)
   * @returns {boolean} - Whether accessibility is enabled
   * @static
   */
  static hasAccessibilityEnabled(container, config = { autoAccessibility: true }) {
    const containerAccessibility = container.dataset.accessibility;
    if (containerAccessibility !== void 0) {
      return containerAccessibility === "true";
    }
    const disableFrom = config.disableAccessibilityFromLevel;
    const nestingLevel = Number.parseInt(container.dataset.nesting, 10);
    if (Number.isFinite(disableFrom) && Number.isFinite(nestingLevel) && nestingLevel >= disableFrom) {
      return false;
    }
    const rootContainer = container.closest("[data-yai-tabs][data-root][data-accessibility]");
    if (rootContainer) {
      return rootContainer.dataset.accessibility === "true";
    }
    return config.autoAccessibility;
  }
  /**
   * Instance wrapper for static hasAccessibilityEnabled
   * @param {HTMLElement} container - The container to check
   * @returns {boolean} - Whether accessibility is enabled
   */
  _hasAccessibilityEnabled(container) {
    return YaiTabs.hasAccessibilityEnabled(container, this.config);
  }
  /**
   * Updates ARIA attributes and tabindex for buttons and panels in a container.
   * @param {HTMLElement} container - The tab container to update
   */
  _updateAriaStates(container) {
    if (!this._hasAccessibilityEnabled(container)) return;
    const buttons = container.querySelectorAll(":scope > [data-controller] [data-open]");
    const panels = container.querySelectorAll(":scope > [data-content] > [data-tab]");
    let hasActive = false;
    buttons.forEach((btn) => {
      const isActive = btn.classList.contains("active");
      if (isActive) hasActive = true;
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
      btn.setAttribute("tabindex", isActive ? "0" : "-1");
    });
    if (!hasActive && buttons.length) {
      const firstVisibleButton = Array.from(buttons).find((btn) => this.isElementVisible(btn));
      if (firstVisibleButton) {
        firstVisibleButton.setAttribute("tabindex", "0");
      } else {
        buttons[0].setAttribute("tabindex", "0");
      }
    }
    panels.forEach((panel) => {
      const isActive = panel.classList.contains("active");
      const hasFocus = panel.contains(document.activeElement);
      if (!isActive && !hasFocus) {
        panel.setAttribute("aria-hidden", "true");
        if (!this.isContainerVisible(panel)) {
          panel.setAttribute("inert", "");
        } else {
          panel.removeAttribute("inert");
        }
      } else {
        panel.setAttribute("aria-hidden", "false");
        panel.removeAttribute("inert");
      }
    });
  }
  /**
   * Validates the state of all tabs, buttons, and nested components.
   * Resource-intensive, for debugging only. Checks active states, ARIA, focus, inert, hash routing, and nested consistency.
   * @returns {Object} Validation result with errors and summary
   */
  validateTabStates() {
    const errors = [];
    let checkedContainers = 0;
    let checkedButtons = 0;
    let checkedPanels = 0;
    const containers = document.querySelectorAll(this.config.rootSelector);
    checkedContainers = containers.length;
    containers.forEach((container, index) => {
      const refPath = container.dataset.refPath || container.id || `yai-tabs-${index + 1}`;
      const depth = this._getContainerDepth(container);
      const buttons = container.querySelectorAll(":scope > [data-controller] [data-open]");
      const activeButtons = Array.from(buttons).filter((btn) => btn.classList.contains("active"));
      checkedButtons += buttons.length;
      if (activeButtons.length > 1) {
        errors.push({
          type: "active_button",
          container: refPath,
          depth,
          message: `Multiple active buttons (${activeButtons.length}) found in container ${refPath}`
        });
      }
      if (activeButtons.length === 0 && !this.config.closable) {
        errors.push({
          type: "active_button",
          container: refPath,
          depth,
          message: `No active button found in container ${refPath} (closable: false)`
        });
      }
      const panels = container.querySelectorAll(":scope > [data-content] > [data-tab]");
      const activePanels = Array.from(panels).filter((panel) => panel.classList.contains("active"));
      checkedPanels += panels.length;
      if (activePanels.length > 1) {
        errors.push({
          type: "active_panel",
          container: refPath,
          depth,
          message: `Multiple active panels (${activePanels.length}) found in container ${refPath}`
        });
      }
      if (activePanels.length === 0 && !this.config.closable) {
        errors.push({
          type: "active_panel",
          container: refPath,
          depth,
          message: `No active panel found in container ${refPath} (closable: false)`
        });
      }
      if (activeButtons.length === 1 && activePanels.length === 1) {
        const activeButton2 = activeButtons[0];
        const activePanel = activePanels[0];
        const buttonOpen = activeButton2.dataset.open;
        const panelTab = activePanel.dataset.tab;
        if (buttonOpen !== panelTab) {
          errors.push({
            type: "mismatch",
            container: refPath,
            depth,
            message: `Active button (data-open="${buttonOpen}") does not match active panel (data-tab="${panelTab}") in ${refPath}`
          });
        }
      }
      if (YaiTabs.hasAccessibilityEnabled(container, this.config)) {
        const buttonsWithTabindex0 = Array.from(buttons).filter((btn) => btn.getAttribute("tabindex") === "0");
        buttons.forEach((btn) => {
          const isActive = btn.classList.contains("active");
          const ariaSelected = btn.getAttribute("aria-selected") === "true";
          const tabindex = btn.getAttribute("tabindex") || "0";
          if (isActive && !ariaSelected) {
            errors.push({
              type: "aria",
              container: refPath,
              depth,
              message: `Active button ${btn.dataset.open} in ${refPath} lacks aria-selected="true"`
            });
          }
          if (!isActive && ariaSelected) {
            errors.push({
              type: "aria",
              container: refPath,
              depth,
              message: `Inactive button ${btn.dataset.open} in ${refPath} has aria-selected="true"`
            });
          }
          if (isActive && tabindex !== "0") {
            errors.push({
              type: "focus",
              container: refPath,
              depth,
              message: `Active button ${btn.dataset.open} in ${refPath} has incorrect tabindex="${tabindex}" (expected 0)`
            });
          }
          if (!isActive && tabindex !== "-1" && buttonsWithTabindex0.length > 1) {
            errors.push({
              type: "focus",
              container: refPath,
              depth,
              message: `Inactive button ${btn.dataset.open} in ${refPath} has incorrect tabindex="${tabindex}" (expected -1, found ${buttonsWithTabindex0.length} buttons with tabindex="0")`
            });
          }
        });
        if (buttons.length > 0 && buttonsWithTabindex0.length === 0) {
          errors.push({
            type: "focus",
            container: refPath,
            depth,
            message: `No button has tabindex="0" in ${refPath} (roving tabindex requires exactly one)`
          });
        }
        if (buttonsWithTabindex0.length > 1) {
          errors.push({
            type: "focus",
            container: refPath,
            depth,
            message: `Multiple buttons (${buttonsWithTabindex0.length}) have tabindex="0" in ${refPath} (roving tabindex requires exactly one)`
          });
        }
        panels.forEach((panel) => {
          const isActive = panel.classList.contains("active");
          const ariaHidden = panel.getAttribute("aria-hidden") === "true";
          const isInert = panel.hasAttribute("inert");
          if (isActive && ariaHidden) {
            errors.push({
              type: "aria",
              container: refPath,
              depth,
              message: `Active panel ${panel.dataset.tab} in ${refPath} has aria-hidden="true"`
            });
          }
          if (!isActive && !ariaHidden) {
            errors.push({
              type: "aria",
              container: refPath,
              depth,
              message: `Inactive panel ${panel.dataset.tab} in ${refPath} lacks aria-hidden="true"`
            });
          }
          if (!isActive && !isInert && this.isContainerVisible(panel)) {
            errors.push({
              type: "inert",
              container: refPath,
              depth,
              message: `Inactive panel ${panel.dataset.tab} in ${refPath} lacks inert attribute but is in visible container`
            });
          }
        });
      }
      const activeButton = activeButtons[0];
      if (activeButton && this.isContainerVisible(container)) {
        const currentHash = window.location.hash || "#";
        const hashParams = new URLSearchParams(currentHash.replace("#", ""));
        if (hashParams.has(refPath)) {
          const expectedKeyValue = `${refPath}=${activeButton.getAttribute(this.tabOpenAttribute)}`;
          if (hashParams.get(refPath) !== activeButton.getAttribute(this.tabOpenAttribute)) {
            errors.push({
              type: "hash",
              container: refPath,
              depth,
              message: `Hash ${currentHash} does not reflect active button ${activeButton.getAttribute(this.tabOpenAttribute)} in ${refPath} (expected ${expectedKeyValue})`
            });
          }
        }
      }
    });
    console.group("YaiTabs State Validation");
    console.log(`Checked ${checkedContainers} containers, ${checkedButtons} buttons, ${checkedPanels} panels`);
    if (errors.length === 0) {
      console.log("%cAll states valid!", "color: green; font-weight: bold;");
    } else {
      console.warn(`Found ${errors.length} issues:`);
      errors.forEach((error, i) => {
        console.warn(`[${i + 1}] ${error.type.toUpperCase()} (Depth ${error.depth}, ${error.container}): ${error.message}`);
      });
    }
    console.groupEnd();
    return {
      valid: errors.length === 0,
      errors,
      stats: { containers: checkedContainers, buttons: checkedButtons, panels: checkedPanels }
    };
  }
  /**
   * Helper to get container depth
   * @param {HTMLElement} container
   * @returns {number} Depth level
   */
  _getContainerDepth(container) {
    let depth = 0;
    let current = container;
    while (current && current !== document.body) {
      if (current.matches(this.config.rootSelector)) {
        depth++;
      }
      current = current.parentElement.closest(this.config.rootSelector);
    }
    return depth - 1;
  }
}
/**
 * @fileoverview YaiTabsSwipe - Swipe/drag navigation utility for YaiTabs
 * @license MIT
 */
class YaiTabsSwipe {
  /**
   * Creates a new YaiTabsSwipe instance
   * @param {Partial<SwypeConfig>} [customConfig={}] - Custom configuration options
   */
  constructor(customConfig = {}) {
    const swipeConfig = {
      threshold: {
        mobile: 30,
        desktop: 40
      },
      // Used to configure YaiTabsSwipe using data attributes on [data-yai-tabs]
      // @example: data-swipe-axis="auto"
      dataConfigKey: "data-swipe",
      customAttributes: ["data-swipe"],
      // Allowed swipe directions (can be 'horizontal', 'vertical', or 'both', or 'auto' to detect from aria-orientation)
      axis: "auto",
      // Minimum movement to determine axis lock (prevents accidental diagonal swipes)
      axisLockThreshold: 100,
      // Reverse swipe direction (true: swipe left = prev, swipe right = next)
      reverseDirection: false,
      // Boundary behavior when reaching first/last tab
      boundaryBehavior: {
        circular: false,
        // Loop from last to first tab and vice versa
        descendIntoNested: false,
        // Auto-open first tab of nested component when reaching boundary
        ascendFromNested: false,
        // Auto-switch to parent's next tab when reaching nested boundary
        transitionDelay: 500
        // Delay (ms) before switching after showing parent chain (0 to disable)
      },
      orientationAware: true,
      // New: Show orientation hints
      hapticFeedback: "adaptive",
      // 'none' | 'light' | 'adaptive' | 'heavy'
      ignoreClosestSelector: null,
      // Lifecycle hooks for swipe/drag events
      callable: {
        swipeStart: null,
        swipeMove: null,
        swipeEnd: null,
        beforeSwitch: null,
        afterSwitch: null,
        dragCancelled: null,
        ...customConfig.callable
      },
      ...customConfig
    };
    this.swipeState = {
      isDragging: false,
      activePanel: null,
      startX: 0,
      currentX: 0,
      startY: 0,
      currentY: 0,
      startTime: 0,
      lockedAxis: null,
      isDraggingNested: null,
      attributesParsed: false
    };
    this._pendingTimeout = null;
    this.tabs = null;
    this.config = swipeConfig;
  }
  /**
   * Set the YaiTabs instance to attach swipe handlers to
   * @param {YaiTabs} tabsInstance - YaiTabs instance
   * @returns {YaiTabsSwipe} Returns this for chaining
   * @example
   * const swype = new YaiTabsSwipe().setInstance(tabs);
   */
  setInstance(tabsInstance) {
    this.tabs = tabsInstance;
    return this;
  }
  /**
   * Get the closest tabs container element
   * @param {EventTarget|null} target - Starting event target
   * @returns {HTMLElement|null} The [data-yai-tabs] container or null
   * @private
   */
  getTabsContainer(target) {
    const element = this._getElementTarget(target);
    const container = element == null ? void 0 : element.closest("[data-yai-tabs][data-swipe]");
    return container && container.querySelector("[data-open].active") ? container : null;
  }
  /**
   * Get the active tab panel or closest tab panel
   * @param {EventTarget|null} target - Starting event target
   * @returns {HTMLElement|null} The active [data-tab] panel or null
   * @private
   */
  getTabsPanel(target) {
    const element = this._getElementTarget(target);
    const container = element == null ? void 0 : element.closest("[data-yai-tabs][data-swipe]");
    if (!container) return null;
    const hasActiveNav = container.querySelector("[data-open].active") !== null;
    if (!hasActiveNav) return null;
    return container.querySelector(":scope > [data-content] > [data-tab].active") || container.querySelector(":scope > [data-content] > [data-tab]");
  }
  /**
   * Check if element should be ignored for swype gestures
   * @param {Event} event - The mouse/touch event
   * @returns {boolean} - True if swype should be ignored
   * @private
   */
  shouldIgnoreSwype(event) {
    const target = this._getElementTarget(event.target);
    if (!target) return true;
    if (target.matches("[data-open]")) return true;
    if (this.config.ignoreClosestSelector) {
      if (target.closest(this.config.ignoreClosestSelector)) return true;
    }
    if (target.matches("input, textarea, select, button:not([data-open])")) return true;
    const ignoredElement = target.closest(
      "[data-swipe-ignore], [data-tabs-header], [data-tabs-footer]"
    );
    if (ignoredElement && !ignoredElement.hasAttribute("data-swipe-allow")) {
      return true;
    }
    return false;
  }
  /** Normalize event targets such as Text nodes to their owning element. */
  _getElementTarget(target) {
    return typeof (target == null ? void 0 : target.closest) === "function" ? target : (target == null ? void 0 : target.parentElement) || null;
  }
  /**
   * Switch to a relative tab (next/previous)
   * @param {HTMLElement} container - Tabs container element
   * @param {number} offset - Offset from current tab (-1 for previous, 1 for next)
   * @returns {boolean} True if tab was switched, false otherwise
   * @private
   */
  switchToRelativeTab(container, offset) {
    const tabs = Array.from(container.querySelectorAll(":scope > nav[data-controller] [data-open]"));
    const currentIndex = tabs.findIndex((tab) => tab.classList.contains("active"));
    const targetIndex = currentIndex + offset;
    if (targetIndex >= 0 && targetIndex < tabs.length) {
      const targetTab = tabs[targetIndex];
      if (targetTab && !targetTab.classList.contains("active")) {
        targetTab.click();
        this.clearSelection();
        return true;
      }
    }
    return false;
  }
  /**
   * Reset container to first tab (for clean state after ascension)
   * @param {HTMLElement} container - Tabs container element
   * @private
   */
  resetToFirstTab(container) {
    const tabs = Array.from(container.querySelectorAll(":scope > nav[data-controller] [data-open]"));
    if (tabs.length > 0) {
      const firstTab = tabs[0];
      const lastTab = tabs[tabs.length - 1];
      const activeTab = tabs.find((tab) => tab.classList.contains("active"));
      if (activeTab && activeTab === lastTab) {
        firstTab.click();
      }
    }
  }
  /**
   * Ensure all parent containers are visible by activating the tab chain
   * @param {HTMLElement} container - Starting container
   * @returns {HTMLElement|null} Root container or null
   * @private
   */
  ensureParentChainVisible(container) {
    var _a;
    const parentContainers = [];
    let current = container;
    while (current) {
      const parent = (_a = current.parentElement) == null ? void 0 : _a.closest("[data-yai-tabs][data-swipe]");
      if (parent) {
        parentContainers.push(parent);
        current = parent;
      } else {
        break;
      }
    }
    for (let i = parentContainers.length - 1; i >= 0; i--) {
      const parentContainer = parentContainers[i];
      const parentContent = parentContainer.querySelector(":scope > [data-content]");
      if (parentContent) {
        const tabContainingNested = Array.from(parentContent.querySelectorAll(":scope > [data-tab]")).find((tab) => tab.contains(i === 0 ? container : parentContainers[i - 1]));
        if (tabContainingNested) {
          const tabId = tabContainingNested.getAttribute("data-tab");
          const tabButton = parentContainer.querySelector(`:scope > nav[data-controller] [data-open][data-open="${tabId}"]`);
          if (tabButton && !tabButton.classList.contains("active")) {
            tabButton.click();
            tabButton.focus({ preventScroll: true });
          }
        }
      }
    }
    return parentContainers.length > 0 ? parentContainers[parentContainers.length - 1] : null;
  }
  /**
   * Handle boundary behavior when reaching first/last tab
   * @param {HTMLElement} container - Tabs container element
   * @param {number} offset - Offset that was attempted (-1 or 1)
   * @param {'next'|'prev'} direction - Direction of movement
   * @param {HTMLElement} [originContainer] - Original container where ascension started (for visibility restoration)
   * @returns {boolean} True if boundary behavior succeeded, false otherwise
   * @private
   */
  handleBoundaryBehavior(container, offset, direction, originContainer = null) {
    var _a;
    const effectiveConfig = this.getEffectiveConfig();
    const behavior = effectiveConfig.boundaryBehavior;
    if (!originContainer) {
      originContainer = container;
    }
    const parentTabContainer = (_a = container.parentElement) == null ? void 0 : _a.closest("[data-yai-tabs][data-swipe]");
    const isNested = !!parentTabContainer;
    if (isNested && behavior.ascendFromNested) {
      this.resetToFirstTab(container);
      const switched = this.switchToRelativeTab(parentTabContainer, offset);
      if (switched) {
        this.clearSelection();
        return true;
      }
      const parentSwitched = this.handleBoundaryBehavior(parentTabContainer, offset, direction, originContainer);
      if (parentSwitched) {
        return true;
      }
    }
    if (behavior.circular) {
      const tabs = Array.from(container.querySelectorAll(":scope > nav[data-controller] [data-open]"));
      if (tabs.length > 0) {
        const targetTab = direction === "next" ? tabs[0] : tabs[tabs.length - 1];
        if (targetTab && !targetTab.classList.contains("active")) {
          const ascendedFromNested = originContainer !== container && behavior.ascendFromNested;
          if (ascendedFromNested) {
            this.ensureParentChainVisible(originContainer);
            const delay = typeof behavior.transitionDelay === "number" ? behavior.transitionDelay : 300;
            if (delay > 0) {
              if (this._pendingTimeout) {
                clearTimeout(this._pendingTimeout);
              }
              this._pendingTimeout = setTimeout(() => {
                if (targetTab && document.contains(targetTab)) {
                  targetTab.click();
                  this.clearSelection();
                }
                this._pendingTimeout = null;
              }, delay);
              return true;
            }
          }
          targetTab.click();
          this.clearSelection();
          return true;
        }
      }
    }
    if (direction === "next" && behavior.descendIntoNested) {
      const activeContent = container.querySelector(":scope > [data-content] > [data-tab].active");
      if (activeContent) {
        const nestedContainer = activeContent.querySelector("[data-yai-tabs]");
        if (nestedContainer) {
          const nestedTabs = Array.from(nestedContainer.querySelectorAll(":scope > nav[data-controller] [data-open]"));
          if (nestedTabs.length > 0) {
            const firstTab = nestedTabs[0];
            if (firstTab && !firstTab.classList.contains("active")) {
              firstTab.click();
              this.clearSelection();
              return true;
            }
          }
        }
      }
    }
    return false;
  }
  // Orientation hint system
  showOrientationHint(container, detectedAxis) {
    if (!this.config.orientationAware) return;
    const getRoot = container.closest("[data-yai-tabs][data-orientation-hint]");
    if (!getRoot) return;
    const contentContainer = getRoot.querySelector(":scope > [data-content]");
    if (!contentContainer) return;
    let hint = getRoot.querySelector(":scope > .yai-orientation-hint");
    if (!hint) {
      hint = document.createElement("div");
      hint.className = "yai-orientation-hint";
      hint.dataset.mousedownIgnore = true;
      contentContainer.insertAdjacentElement("afterend", hint);
    }
    const newHintText = detectedAxis === "horizontal" ? "← Swipe horizontally →" : "↑ Swipe vertically ↓";
    if (hint.textContent === newHintText && hint.classList.contains(`yai-orientation-${detectedAxis}`)) {
      return;
    }
    hint.textContent = newHintText;
    hint.className = `yai-orientation-hint yai-orientation-${detectedAxis}`;
  }
  /**
   * Extract X coordinate from mouse or touch event
   * @param {'mouse'|'touch'} moveType - Event type
   * @param {MouseEvent|TouchEvent} event - DOM event
   * @returns {number} X coordinate in pixels
   * @private
   */
  mouseGetXCoords(moveType, event) {
    if (moveType === "mouse") {
      return event.clientX;
    }
    if (!event.touches || event.touches.length === 0) {
      console.warn("[YaiTabsSwipe] Touch event has no touches");
      return 0;
    }
    return event.touches[0].clientX;
  }
  /**
   * Extract Y coordinate from mouse or touch event
   * @param {'mouse'|'touch'} moveType - Event type
   * @param {MouseEvent|TouchEvent} event - DOM event
   * @returns {number} Y coordinate in pixels
   * @private
   */
  mouseGetYCoords(moveType, event) {
    if (moveType === "mouse") {
      return event.clientY;
    }
    if (!event.touches || event.touches.length === 0) {
      console.warn("[YaiTabsSwipe] Touch event has no touches");
      return 0;
    }
    return event.touches[0].clientY;
  }
  /**
   * Determine semantic direction from deltas
   * @param {number} deltaX - Horizontal movement distance
   * @param {number} deltaY - Vertical movement distance
   * @returns {'left'|'right'|'up'|'down'|null} Semantic direction name
   * @private
   */
  getSemanticDirection(deltaX, deltaY) {
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    if (absX > absY) {
      return deltaX < 0 ? "left" : "right";
    } else if (absY > absX) {
      return deltaY < 0 ? "up" : "down";
    }
    return null;
  }
  /**
   * Get relative tab direction from semantic direction
   * @param {'left'|'right'|'up'|'down'} semanticDirection - Semantic direction
   * @returns {'next'|'prev'} Relative direction for tab switching
   * @private
   */
  getRelativeDirection(semanticDirection) {
    const isForward = semanticDirection === "left" || semanticDirection === "up";
    if (this.config.reverseDirection) {
      return isForward ? "prev" : "next";
    } else {
      return isForward ? "next" : "prev";
    }
  }
  /**
   * Auto-detect axis from explicit ARIA metadata or the Tabs navigation side.
   * @param {HTMLElement} container - Tabs container element
   * @returns {'horizontal'|'vertical'|'both'} Detected axis
   * @private
   */
  detectAxisFromContainer(container) {
    const effectiveConfig = this.getEffectiveConfig();
    if (effectiveConfig.axis !== "auto") {
      return effectiveConfig.axis;
    }
    const nav = container.querySelector(":scope > nav[data-controller]");
    const orientation = (nav == null ? void 0 : nav.getAttribute("aria-orientation")) || container.getAttribute("aria-orientation");
    if (orientation === "vertical") {
      return "vertical";
    } else if (orientation === "horizontal") {
      return "horizontal";
    }
    const navSide = container.dataset.nav;
    if (navSide === "left" || navSide === "right") {
      return "vertical";
    }
    if (navSide === "top" || navSide === "bottom") {
      return "horizontal";
    }
    return "both";
  }
  /**
   * Handle drag/swipe start event, ignore elements in "data-swipe-ignore"
   * @param {'mouse'|'touch'} moveType - Event type
   * @param {MouseEvent|TouchEvent} event - DOM event
   * @param {HTMLElement} target - Target element
   * @private
   */
  mouseIsDown(moveType, event, target) {
    var _a;
    if (this.shouldIgnoreSwype(event)) return;
    const panel = this.getTabsPanel(target);
    if (!panel) return;
    const container = panel.closest("[data-yai-tabs]");
    if (!container) return;
    if (this._pendingTimeout) {
      clearTimeout(this._pendingTimeout);
      this._pendingTimeout = null;
    }
    if (!this.swipeState.attributesParsed) {
      this.swipeState.attributesParsed = true;
      this.swipeState.currentConfig = this.getMergedConfig(container);
    }
    const startX = this.mouseGetXCoords(moveType, event);
    const startY = this.mouseGetYCoords(moveType, event);
    this.swipeState.isDragging = true;
    this.swipeState.activePanel = panel;
    this.swipeState.startX = startX;
    this.swipeState.currentX = startX;
    this.swipeState.startY = startY;
    this.swipeState.currentY = startY;
    this.swipeState.startTime = Date.now();
    this.swipeState.lockedAxis = null;
    const effectiveConfig = this.getEffectiveConfig();
    if (container && effectiveConfig.axis === "auto") {
      const detectedAxis = this.detectAxisFromContainer(container);
      this._currentAxis = detectedAxis;
    } else {
      this._currentAxis = effectiveConfig.axis;
    }
    if (container && container.dataset.inRoot && container.id) {
      if (this.swipeState.isDraggingNested === null) {
        this.swipeState.isDraggingNested = {};
      }
      if (!((_a = this.swipeState.isDraggingNested) == null ? void 0 : _a[container.id])) {
        this.swipeState.isDraggingNested[container.id] = true;
      }
    }
    panel.classList.add("dragging");
    this._executeHook("swipeStart", {
      panel,
      moveType,
      startX,
      startY,
      event,
      target
    });
  }
  /**
   * Handle drag/swipe move event with visual feedback
   * @param {'mouse'|'touch'} moveType - Event type
   * @param {MouseEvent|TouchEvent} event - DOM event
   * @param {HTMLElement} target - Target element
   * @private
   */
  mouseIsMoving(moveType, event, target) {
    const panel = this.swipeState.activePanel || this.getTabsPanel(target);
    if (!panel) return;
    if (this.swipeState.isDragging) {
      this.swipeState.currentX = this.mouseGetXCoords(moveType, event);
      this.swipeState.currentY = this.mouseGetYCoords(moveType, event);
      const deltaX = this.swipeState.currentX - this.swipeState.startX;
      const deltaY = this.swipeState.currentY - this.swipeState.startY;
      const effectiveConfig = this.getEffectiveConfig();
      if (!this.swipeState.lockedAxis) {
        const absX = Math.abs(deltaX);
        const absY = Math.abs(deltaY);
        const lockThreshold = effectiveConfig.axisLockThreshold || 10;
        if (absX > lockThreshold || absY > lockThreshold) {
          this.swipeState.lockedAxis = absX > absY ? "x" : "y";
        }
      }
      let transform = "";
      let semanticDirection = this.getSemanticDirection(deltaX, deltaY);
      if (this.swipeState.lockedAxis === "x" && (this._currentAxis === "horizontal" || ["horizontal", "both"].includes(effectiveConfig.axis))) {
        transform = `translateX(${deltaX * 0.4}px)`;
      } else if (this.swipeState.lockedAxis === "y" && (this._currentAxis === "vertical" || ["vertical", "both"].includes(effectiveConfig.axis))) {
        transform = `translateY(${deltaY * 0.4}px)`;
      } else {
        transform = `translateX(${deltaX * 0.4}px)`;
      }
      panel.style.transform = transform;
      this._executeHook("swipeMove", {
        panel,
        moveType,
        deltaX,
        deltaY,
        semanticDirection,
        lockedAxis: this.swipeState.lockedAxis,
        event,
        target
      });
    }
  }
  /**
   * Handle drag/swipe end event and trigger tab switch if threshold met
   * @param {'mouse'|'touch'} moveType - Event type
   * @param {MouseEvent|TouchEvent} event - DOM event
   * @param {HTMLElement} target - Target element
   * @private
   */
  mouseGoesUp(moveType, event, target) {
    const panel = this.swipeState.activePanel || this.getTabsPanel(target);
    if (!panel) return;
    if (this.swipeState.isDragging) {
      const deltaX = this.swipeState.currentX - this.swipeState.startX;
      const deltaY = this.swipeState.currentY - this.swipeState.startY;
      const semanticDirection = this.getSemanticDirection(deltaX, deltaY);
      const effectiveConfig = this.getEffectiveConfig();
      const primaryDelta = this.swipeState.lockedAxis === "y" ? deltaY : deltaX;
      const absDistance = Math.abs(primaryDelta);
      const threshold = moveType === "mouse" ? effectiveConfig.threshold.desktop : effectiveConfig.threshold.mobile;
      panel.classList.remove("dragging");
      panel.style.transform = "";
      let switched = false;
      const currentAxis = this._currentAxis || effectiveConfig.axis;
      const isHorizontalSwipe = this.swipeState.lockedAxis === "x" && (currentAxis === "horizontal" || currentAxis === "both");
      const isVerticalSwipe = this.swipeState.lockedAxis === "y" && (currentAxis === "vertical" || currentAxis === "both");
      if (absDistance > threshold && (isHorizontalSwipe || isVerticalSwipe)) {
        const container = this.getTabsContainer(panel);
        if (container && semanticDirection) {
          const direction = this.getRelativeDirection(semanticDirection);
          const offset = direction === "next" ? 1 : -1;
          const shouldSwitch = this._executeHook("beforeSwitch", {
            panel,
            container,
            deltaX,
            deltaY,
            semanticDirection,
            moveType,
            direction,
            event,
            target
          });
          if (shouldSwitch !== false) {
            switched = this.switchToRelativeTab(container, offset);
            if (!switched) {
              switched = this.handleBoundaryBehavior(container, offset, direction);
            }
            this._executeHook("afterSwitch", {
              panel,
              container,
              deltaX,
              deltaY,
              semanticDirection,
              moveType,
              direction,
              switched,
              event,
              target
            });
          }
        }
      }
      this.swipeState.isDragging = false;
      this.swipeState.activePanel = null;
      this.swipeState.lockedAxis = null;
      this.swipeState.isDraggingNested = null;
      this.swipeState.attributesParsed = false;
      this._executeHook("swipeEnd", {
        panel,
        moveType,
        deltaX,
        deltaY,
        semanticDirection,
        absDistance,
        threshold,
        switched,
        event,
        target
      });
    }
  }
  clearSelection() {
    if (window.getSelection) {
      if (window.getSelection().empty) {
        window.getSelection().empty();
      } else if (window.getSelection().removeAllRanges) {
        window.getSelection().removeAllRanges();
      }
    }
  }
  /**
   * Execute a lifecycle callback hook with context data
   * @param {string} hookName - Name of the callback hook
   * @param {Object} context - Context data to pass to the callback
   * @param {Object} [instance] - Optional instance to check for hooks (defaults to this)
   * @returns {*} Result from callback execution
   * @private
   */
  _executeHook(hookName, context = {}, instance = this) {
    var _a, _b;
    const hook = (_b = (_a = instance.config) == null ? void 0 : _a.callable) == null ? void 0 : _b[hookName];
    const callbacks2 = YaiTabsSwipe._normalizeCallable(hook);
    if (!callbacks2.length) return void 0;
    const results = callbacks2.map((callback) => callback(context, instance));
    return Array.isArray(hook) ? results : results[0];
  }
  static _normalizeCallable(hook) {
    if (hook == null) return [];
    if (typeof hook === "function") return [hook];
    if (Array.isArray(hook)) return hook.filter((callback) => typeof callback === "function");
    return [];
  }
  /**
   * Set a lifecycle callback hook
   * @param {string} hookName - Name of the callback hook
   * @param {Function} callback - Callback function to execute
   * @param {Object} [instance] - Optional instance to set hook on (defaults to this)
   * @returns {YaiTabsSwipe} Returns instance for chaining
   * @example
   * swype.hook('swipeStart', ({ panel, moveType }) => {
   *     console.log('Swipe started:', moveType);
   * });
   */
  hook(hookName, callback, instance = this) {
    if (!instance.config.callable) {
      instance.config.callable = {};
    }
    if (Object.prototype.hasOwnProperty.call(instance.config.callable, hookName)) {
      instance.config.callable[hookName] = callback;
    }
    return instance;
  }
  /**
   * Attach event hooks to the YaiTabs instance
   *
   * Registers handlers for mouse (desktop) and touch (mobile) events.
   * Must be called after setInstance() to activate swipe navigation.
   *
   * @returns {YaiTabsSwipe} Returns this for chaining
   * @throws {Error} If tabs instance is not set
   * @example
   * const swype = new YaiTabsSwipe()
   *     .setInstance(tabs)
   *     .hook('swipeStart', ({ panel }) => console.log('Started!'))
   *     .watchHooks();
   */
  watchHooks() {
    if (!this.tabs) {
      throw new Error("YaiTabsSwipe: tabs instance not set. Call setInstance() first.");
    }
    this.tabs.hook("eventMousedown", ({ event, target }) => {
      this.mouseIsDown("mouse", event, target);
    }).hook("eventMousemove", ({ event, target }) => {
      if (!this.swipeState.isDragging) return;
      this.mouseIsMoving("mouse", event, target);
    }).hook("eventMouseup", ({ event, target }) => {
      this.mouseGoesUp("mouse", event, target);
      if (this.isDragging()) this.resetDraggingState();
    });
    this.tabs.hook("globalMouseWatch", ({ event, target }) => {
      if (!this.isDragging()) return;
      if (event.type === "blur" || event.type === "touchcancel") {
        this.resetDraggingState();
        return;
      }
      const moveType = event.type.startsWith("touch") ? "touch" : "mouse";
      this.mouseGoesUp(moveType, event, target);
      if (this.isDragging()) this.resetDraggingState();
    });
    this.tabs.hook("eventTouchstart", ({ event, target }) => {
      this.mouseIsDown("touch", event, target);
    }).hook("eventTouchmove", ({ event, target }) => {
      if (!this.swipeState.isDragging) return;
      this.mouseIsMoving("touch", event, target);
    }).hook("eventTouchend", ({ event, target }) => {
      this.mouseGoesUp("touch", event, target);
      if (this.isDragging()) this.resetDraggingState();
    }).hook("eventTouchcancel", () => {
      if (this.isDragging()) this.resetDraggingState();
    });
    return this;
  }
  /**
   * Extract configuration from data attributes on the container
   * @param {HTMLElement} container - Tabs container element
   * @returns {Object} Configuration overrides
   * @private
   */
  getConfigFromAttributes(container) {
    if (!container) return {};
    const config = {};
    const dataKey = this.config.dataConfigKey;
    const axis = container.getAttribute(`${dataKey}-axis`);
    if (axis && ["horizontal", "vertical", "both", "auto"].includes(axis)) {
      config.axis = axis;
    }
    const mobileThreshold = container.getAttribute(`${dataKey}-threshold-mobile`);
    const desktopThreshold = container.getAttribute(`${dataKey}-threshold-desktop`);
    if (mobileThreshold || desktopThreshold) {
      config.threshold = {
        ...this.config.threshold,
        ...mobileThreshold && { mobile: parseInt(mobileThreshold) },
        ...desktopThreshold && { desktop: parseInt(desktopThreshold) }
      };
    }
    const circular = container.getAttribute(`${dataKey}-circular`);
    const descend = container.getAttribute(`${dataKey}-descend`);
    const ascend = container.getAttribute(`${dataKey}-ascend`);
    const delay = container.getAttribute(`${dataKey}-delay`);
    if (circular || descend || ascend || delay) {
      config.boundaryBehavior = {
        ...this.config.boundaryBehavior,
        ...circular !== null && { circular: circular === "true" },
        ...descend !== null && { descendIntoNested: descend === "true" },
        ...ascend !== null && { ascendFromNested: ascend === "true" },
        ...delay !== null && { transitionDelay: parseInt(delay) }
      };
    }
    const reverse = container.getAttribute(`${dataKey}-reverse`);
    if (reverse !== null) {
      config.reverseDirection = reverse === "true";
    }
    return config;
  }
  /**
   * Get the effective config for the current gesture (merged container config or default)
   * @returns {Object} Configuration object
   * @private
   */
  getEffectiveConfig() {
    return this.swipeState.currentConfig || this.config;
  }
  /**
   * Get merged configuration for a specific container
   * @param {HTMLElement} container - Tabs container element
   * @returns {Object} Merged configuration
   * @private
   */
  getMergedConfig(container) {
    const attributeConfig = this.getConfigFromAttributes(container);
    return {
      ...this.config,
      ...attributeConfig,
      threshold: {
        ...this.config.threshold,
        ...attributeConfig.threshold
      },
      boundaryBehavior: {
        ...this.config.boundaryBehavior,
        ...attributeConfig.boundaryBehavior
      }
    };
  }
  /**
   * Completely reset dragging state and clean up DOM
   * @returns {YaiTabsSwipe} Returns this for chaining
   */
  resetDraggingState() {
    var _a;
    if (this._pendingTimeout) {
      clearTimeout(this._pendingTimeout);
      this._pendingTimeout = null;
    }
    this.swipeState.isDragging = false;
    this.swipeState.activePanel = null;
    this.swipeState.startX = 0;
    this.swipeState.currentX = 0;
    this.swipeState.startY = 0;
    this.swipeState.currentY = 0;
    this.swipeState.startTime = 0;
    this.swipeState.lockedAxis = null;
    this.swipeState.attributesParsed = false;
    const allTabPanels = document.querySelectorAll("[data-swipe] [data-tab]");
    allTabPanels.forEach((element) => {
      element.classList.remove("dragging");
      if (element.style.transform) {
        element.style.transform = "";
      }
      if (element.style.transition) {
        element.style.transition = "";
      }
    });
    if (typeof ((_a = this.swipeState.isDraggingNested) == null ? void 0 : _a.yaiArray) !== "undefined") {
      this.swipeState.isDraggingNested.yaiArray.forEach((id) => {
        const element = document.getElementById(id);
        if (element) {
          const getTab = element.matches("[data-tab]") ? element : element.closest("[data-tab]");
          if (getTab) {
            getTab.classList.remove("dragging");
            getTab.style.transform = "";
            getTab.style.transition = "";
            delete this.swipeState.isDraggingNested[id];
          }
        }
      });
    }
    this.swipeState.isDraggingNested = null;
    this._currentAxis = null;
    this._executeHook("dragCancelled", {
      reason: "global_reset",
      draggedElements: Array.from(allTabPanels)
    });
    this.clearSelection();
    return this;
  }
  /**
   * Cancel delayed boundary transitions when swipe support is discarded.
   * @returns {YaiTabsSwipe}
   */
  destroy() {
    if (this._pendingTimeout) {
      clearTimeout(this._pendingTimeout);
      this._pendingTimeout = null;
    }
    return this;
  }
  /**
   * Check if any drag operation is currently active
   * @returns {boolean} True if dragging is in progress
   */
  isDragging() {
    if (this.swipeState.isDraggingNested !== null) {
      const draggedNested = Object.keys(this.swipeState.isDraggingNested);
      if (draggedNested.length) {
        this.swipeState.isDraggingNested.yaiArray = draggedNested || [];
        this.swipeState.isDragging = true;
      }
    }
    return this.swipeState.isDragging;
  }
}
const SEPARATORS = { list: ",", pair: ":" };
const tokens = (value, separator = SEPARATORS.list) => String(value ?? "").split(separator).map((token) => token.trim()).filter(Boolean);
const each = (value, callback, separator = SEPARATORS.list) => {
  const list = tokens(value, separator);
  list.forEach(callback);
  return list;
};
const pair = (token, separator = SEPARATORS.pair) => {
  const index = token.indexOf(separator);
  return index < 0 ? null : [token.slice(0, index).trim(), token.slice(index + separator.length).trim()];
};
const classes = (element, value, on, separators = SEPARATORS) => {
  if (!(element == null ? void 0 : element.classList)) return;
  each(value, (token) => {
    const swap = pair(token, separators.pair);
    if (swap) {
      if (swap[0]) element.classList.toggle(swap[0], !on);
      if (swap[1]) element.classList.toggle(swap[1], on);
      return;
    }
    const inverse = token.startsWith("!");
    const name = (inverse ? token.slice(1) : token).trim();
    if (name) element.classList.toggle(name, inverse ? !on : on);
  }, separators.list);
};
const attrs = (element, value, on, separators = SEPARATORS) => {
  if (!(element == null ? void 0 : element.setAttribute)) return;
  each(value, (token) => {
    const index = token.indexOf("=");
    if (index > 0) {
      const name2 = token.slice(0, index).trim();
      const valuePart = token.slice(index + 1).trim();
      const swap = pair(valuePart, separators.pair) || ["", valuePart];
      const next = on ? swap[1] : swap[0];
      return void (next ? element.setAttribute(name2, next) : element.removeAttribute(name2));
    }
    const inverse = token.startsWith("!");
    const name = (inverse ? token.slice(1) : token).trim();
    if (!name) return;
    if (name.startsWith("aria-")) element.setAttribute(name, String(inverse ? !on : on));
    else element.toggleAttribute(name, inverse ? !on : on);
  }, separators.list);
};
const POSITIONS = { replace: "replaceChildren", append: "append", prepend: "prepend", before: "before", after: "after" };
const CONTENT_STASH = /* @__PURE__ */ new WeakMap();
const nodes = (value) => {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (typeof Node !== "undefined" && value instanceof Node) return [value];
  return [document.createTextNode(String(value ?? ""))];
};
const content = (element, value, on, options = {}) => {
  if (!element || value == null || value === "") return;
  const { position = "replace", separators = SEPARATORS, stash = "data-toggle-content-off" } = options;
  const swap = pair(String(value), separators.pair);
  let next;
  if (swap) next = on ? swap[1] : swap[0];
  else {
    if (!CONTENT_STASH.has(element)) {
      CONTENT_STASH.set(element, Array.from(element.childNodes).map((node) => node.cloneNode(true)));
      element.toggleAttribute(stash, true);
    }
    next = on ? value : CONTENT_STASH.get(element).map((node) => node.cloneNode(true));
  }
  const method = POSITIONS[on ? position : "replace"] || POSITIONS.replace;
  element[method](...nodes(next));
};
const VOID_TAGS = /* @__PURE__ */ new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const escapeAttribute = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const createElement = (definition) => {
  if (definition == null || definition === false) return "";
  if (Array.isArray(definition)) return definition.map(createElement).join("");
  if (typeof definition !== "object") return String(definition);
  return Object.entries(definition).map(([tag, spec]) => {
    const { attributes = {}, content: children = "" } = spec && typeof spec === "object" ? spec : { content: spec };
    const attributesText = Object.entries(attributes).filter(([, value]) => value != null && value !== false).map(([name, value]) => ` ${name}="${escapeAttribute(value === true ? "" : value)}"`).join("");
    return VOID_TAGS.has(tag.toLowerCase()) ? `<${tag}${attributesText}>` : `<${tag}${attributesText}>${createElement(children)}</${tag}>`;
  }).join("");
};
const yaiUtil = { SEPARATORS, POSITIONS, tokens, each, pair, classes, attrs, content, nodes, createElement };
const yaiUtil$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  POSITIONS,
  SEPARATORS,
  attrs,
  classes,
  content,
  createElement,
  default: yaiUtil,
  each,
  nodes,
  pair,
  tokens
}, Symbol.toStringTag, { value: "Module" }));
const _YaiToggle = class _YaiToggle extends YaiCore {
  constructor(customConfig = {}) {
    const toggleConfig = {
      rootSelector: "document",
      listen: true,
      event: "click",
      action: "toggleTarget",
      scopeSelector: "[data-yai-toggle]",
      position: "replace",
      separators: { list: ",", pair: ":" },
      stashAttribute: "data-toggle-content-off",
      autoAccessibility: true,
      dispatchName: "yai.toggle",
      events: {
        autoTargetResolution: true,
        actionableAttributes: ["data-click"],
        actionableClasses: [],
        actionableTags: [],
        setListener: null
      }
    };
    super(YaiCore.deepMerge(toggleConfig, customConfig));
    const callable = { beforeToggle: null, toggled: null, ...this.config.callable };
    Object.keys(callable).forEach((name) => {
      callable[name] = YaiCore._normalizeCallable(callable[name]);
    });
    this.config.callable = callable;
    this.host = null;
    this._watchCallback = null;
    if (this.config.listen !== false) {
      this.createEventHandler(
        this.config.events.setListener || { [this.config.rootSelector]: [this.config.event] },
        this.config.events.setAliases,
        this.config.events
      );
    }
  }
  handleEventProxy(event, target, container) {
    var _a;
    const action = (_a = target == null ? void 0 : target.dataset) == null ? void 0 : _a[event.type];
    this.dispatchLifecycle(`event${this._capitalize(event.type)}`, { event, target, container, action });
    if (action !== this.config.action || _YaiToggle.handledNativeEvents.has(event)) return;
    _YaiToggle.handledNativeEvents.add(event);
    return this.toggle(target, event, container);
  }
  /** Share a host hub (for example YaiTabs) instead of competing with it. */
  setInstance(host) {
    if (!(host == null ? void 0 : host.events)) throw new Error("YaiToggle: host has no event hub. Create it after host.createEventHandler().");
    if (this.events && this.events !== host.events) this.events.destroy();
    this.host = host;
    this.events = host.events;
    return this;
  }
  watchHooks() {
    if (!this.host) throw new Error("YaiToggle: host instance not set. Call setInstance() first.");
    if (this._watchCallback) return this;
    this._watchCallback = ({ event, target, container, action }) => {
      if (action !== this.config.action || _YaiToggle.handledNativeEvents.has(event)) return;
      _YaiToggle.handledNativeEvents.add(event);
      this.toggle(target, event, container);
    };
    this.host.hook(`event${this._capitalize(this.config.event)}`, this._watchCallback);
    return this;
  }
  toggle(trigger, event = null, container = null, force = null) {
    if (!trigger || this._isDestroyed) return null;
    const spec = this.readSpec(trigger);
    const scope = this.resolveScope(trigger, container);
    const targets = this.resolveTargets(spec.query, scope);
    const wasOn = this.isOn(trigger, spec, targets);
    const on = force === null ? !wasOn : !!force;
    const detail = { trigger, targets, scope, container, event, on, context: this };
    const veto = this.dispatchLifecycle("beforeToggle", detail);
    if (veto === false || Array.isArray(veto) && veto.includes(false)) return null;
    if (on) this._releaseGroup(trigger, scope, event, container);
    const position = trigger.dataset.togglePosition || this.config.position;
    this.apply(trigger, spec.self, on, position);
    targets.forEach((target) => this.apply(target, spec.target, on, position));
    trigger.dataset.toggleState = on ? "on" : "off";
    if (this.config.autoAccessibility) this._aria(trigger, targets, on);
    this.dispatchLifecycle("toggled", detail);
    if (!on) targets.forEach((target) => YaiOnDemand.cancel(target));
    if (!wasOn && on && trigger.dataset.toggleState === "on") {
      targets.filter((target) => target.isConnected && target.hasAttribute("data-yai-on-demand")).forEach((target) => {
        void YaiOnDemand.run(target, { component: this, owner: this, trigger, event, action: "toggle-on", metadata: { scope, container } });
      });
    }
    return on;
  }
  readSpec(trigger) {
    const data = trigger.dataset;
    return {
      query: data.toggleTarget || "",
      group: data.toggleGroup || "",
      self: { class: data.toggleSelfClass, content: data.toggleSelfContent, attr: data.toggleSelfAttr },
      target: { class: data.toggleTargetClass, content: data.toggleTargetContent, attr: data.toggleTargetAttr }
    };
  }
  apply(element, spec, on, position = this.config.position) {
    var _a;
    if (!element || !spec) return;
    const separators = this.config.separators;
    classes(element, spec.class, on, separators);
    attrs(element, spec.attr, on, separators);
    content(element, spec.content, on, { position: ((_a = element.dataset) == null ? void 0 : _a.togglePosition) || position, separators, stash: this.config.stashAttribute });
  }
  isOn(trigger, spec = this.readSpec(trigger), targets = null) {
    const state = trigger.dataset.toggleState;
    if (state) return state === "on";
    if (trigger.hasAttribute("aria-expanded")) return trigger.getAttribute("aria-expanded") === "true";
    const first = targets == null ? void 0 : targets[0];
    const token = tokens(spec.target.class, this.config.separators.list)[0];
    if (!first || !token) return false;
    const swap = pair(token, this.config.separators.pair);
    if (swap) return first.classList.contains(swap[1]);
    const inverse = token.startsWith("!");
    const name = (inverse ? token.slice(1) : token).trim();
    return inverse ? !first.classList.contains(name) : first.classList.contains(name);
  }
  resolveScope(trigger, container = null) {
    const value = trigger.dataset.toggleScope;
    if (value === "document") return document;
    if (value === "parent") return trigger.parentElement || document;
    if (value) return this._closest(trigger, value) || document;
    return this._closest(trigger, this.config.scopeSelector) || container || document;
  }
  resolveTargets(query, scope = document) {
    if (!query) return [];
    try {
      return Array.from(this.findAll(query, scope, { refresh: true }));
    } catch (error) {
      console.warn("YaiToggle: invalid target selector", query, error);
      return [];
    }
  }
  _releaseGroup(trigger, scope, event, container) {
    const group = trigger.dataset.toggleGroup;
    if (!group) return;
    this.findAll("[data-toggle-group]", scope, { refresh: true }).forEach((other) => {
      if (other !== trigger && other.dataset.toggleGroup === group && other.dataset.toggleState === "on") {
        this.toggle(other, event, container, false);
      }
    });
  }
  _aria(trigger, targets, on) {
    trigger.setAttribute("aria-expanded", String(on));
    if (targets.length) trigger.setAttribute("aria-controls", targets.map((target) => target.id || (target.id = YaiCore.generateId("yai-toggle"))).join(" "));
  }
  _closest(element, selector) {
    try {
      return element.closest(selector);
    } catch (error) {
      console.warn("YaiToggle: invalid scope selector", selector, error);
      return null;
    }
  }
  destroy() {
    var _a, _b;
    if (this._isDestroyed) return this;
    const host = this.host;
    YaiOnDemand.cancelOwner(this);
    const ownEvents = this.events && this.events !== (host == null ? void 0 : host.events) ? this.events : null;
    if (host && this._watchCallback) (_b = (_a = host.events) == null ? void 0 : _a.unhook) == null ? void 0 : _b.call(_a, `event${this._capitalize(this.config.event)}`, this._watchCallback, host);
    this._watchCallback = null;
    this.host = null;
    this.events = ownEvents;
    return super.destroy();
  }
};
// A shared hub and a standalone instance may both observe the same native
// click. Claim it once so composition never turns one toggle into two.
__publicField(_YaiToggle, "handledNativeEvents", /* @__PURE__ */ new WeakSet());
let YaiToggle = _YaiToggle;
class YaiViewport extends YEH {
  constructor(setConfig = {}) {
    const { throttle, ...restConfig } = setConfig;
    super({
      window: [
        { type: "load", options: { once: true } },
        { type: "resize", throttle: (throttle == null ? void 0 : throttle.resize) || 500 },
        { type: "scroll", throttle: (throttle == null ? void 0 : throttle.scroll) || 250 },
        { type: "scrollend", throttle: (throttle == null ? void 0 : throttle.scrollend) || 250 }
      ]
    });
    const defaultConfig = {
      set: {
        // CSS classes and data attributes for automatic state management
        selector: {
          // Set null to disable specific marker
          pageTop: "yvp-is-page-top",
          // CSS class added to body when at page top
          pageEnd: "yvp-is-page-end",
          // CSS class added to body when at page bottom
          pageScrolled: "yvp-is-scrolled",
          // CSS class added to body when scrolled past threshold
          trackDistance: null,
          // 'data-yvp-position' Attribute for element's viewport position
          isVisibleAttr: null,
          // 'data-yvp-is-visible' Boolean attribute for visibility state
          isVisibleClass: "yvp-is-visible",
          // CSS class when element is visible
          hasBeenVisibleClass: "yvp-was-visible",
          // CSS class added once element has been visible
          isLeavingClass: null,
          // 'yvp-is-leaving' CSS class when element starts leaving viewport
          isLeavingTopClass: null,
          // 'yvp-is-leaving-top' CSS class when element starts leaving from top
          isLeavingBottomClass: null,
          // 'yvp-is-leaving-bottom' CSS class when element starts leaving from bottom
          hasLeftClass: null,
          // 'yvp-has-left' CSS class when element left viewport
          hasLeftTopClass: null,
          // 'yvp-has-left-top' CSS class when element left from top
          hasLeftBottomClass: null
          // 'yvp-has-left-bottom' CSS class when element left from bottom
        }
      },
      // Threshold configuration - pixel offsets for detection
      threshold: {
        pageTop: 0,
        // Trigger pageTop when scrollY <= this value
        pageEnd: 50,
        // Trigger pageEnd when near bottom (viewport height - this value)
        pageScrolled: 0,
        // Trigger pageScrolled when scrollY > this value
        // Global fallbacks
        elementVisible: 0,
        // Element considered visible when within viewport + this buffer
        elementHidden: 0,
        // Element considered hidden when outside viewport - this buffer
        elementLeaving: 0,
        // Element starts leaving when beyond viewport + this buffer
        elementLeft: 0,
        // Element completely left when beyond viewport + this buffer
        // Direction-specific thresholds
        elementVisibleTop: null,
        // Top visibility buffer
        elementVisibleBottom: null,
        // Bottom visibility buffer
        elementLeavingTop: null,
        // Top leaving threshold
        elementLeavingBottom: null,
        // Bottom leaving threshold
        elementLeftTop: null,
        // Top left threshold
        elementLeftBottom: null
        // Bottom left threshold
      }
    };
    const callable = {
      pageTop: null,
      // Called when page reaches top
      pageEnd: null,
      // Called when page reaches bottom
      pageScrolled: null,
      // Called when page is scrolled past threshold
      afterLoad: null,
      // Called once when page finishes loading
      afterResize: null,
      // Called after viewport resize
      afterScroll: null,
      // Called after scrolling
      elementVisible: null,
      // Called when tracked element becomes visible
      elementHidden: null,
      // Called when tracked element becomes hidden
      elementVisibleCheck: null,
      // Permanent call to check visibility
      elementLeaving: null,
      // Called when tracked element starts leaving viewport
      elementLeavingTop: null,
      // Called when tracked element starts leaving viewport from top
      elementLeavingBottom: null,
      // Called when tracked element starts leaving viewport from bottom
      elementLeft: null,
      // Called when tracked element completely leaves viewport
      elementLeftTop: null,
      // Called when tracked element completely leaves viewport from top
      elementLeftBottom: null
      // Called when tracked element completely leaves viewport from bottom
    };
    this.config = {
      ...this.config,
      ...this._objectMerge(defaultConfig, restConfig),
      callable
    };
    for (const [hookName, configured] of Object.entries(this.config.callable)) {
      const callbacks2 = YEH._normalizeHooks(configured);
      if (callbacks2.length) this.hooks.set(hookName, [...callbacks2]);
    }
    this._trackedElements = /* @__PURE__ */ new Map();
    this._positionGrid = /* @__PURE__ */ new Map();
    this._visibleRegions = /* @__PURE__ */ new Set();
    this._lastScrollY = 0;
    this._lastScrollEndY = 0;
    this._scrollDirection = "down";
  }
  get scrollDirection() {
    return this._scrollDirection;
  }
  get isScrollingDown() {
    return this.scrollDirection === "down";
  }
  get isScrollingUp() {
    return this.scrollDirection === "up";
  }
  // YEH Event Handlers
  handleLoad(event) {
    this._updateViewportState();
    this._executeHook("afterLoad", {
      event,
      trackedElementsSize: this._trackedElements.size,
      trackedElements: this._trackedElements,
      context: this
    });
  }
  handleResize(event) {
    this._refreshElementViewportPositions();
    this._updateViewportState();
    this._executeHook("afterResize", {
      event,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      context: this
    });
  }
  //
  handleScroll(event) {
    this._scrollDirection = window.scrollY >= this._lastScrollY ? "down" : "up";
    this._updateViewportState();
    this._executeHook("afterScroll", {
      event,
      scrollY: window.scrollY,
      direction: this._scrollDirection,
      context: this
    });
    if (!("scrollend" in window)) {
      clearTimeout(this._scrollEndTimer);
      this._scrollEndTimer = setTimeout(() => this.handleScrollend(), 150);
    }
  }
  handleScrollend() {
    this._lastScrollEndY = window.scrollY;
  }
  _objectMerge(...objects) {
    const m = (t, s) => {
      Object.entries(s).forEach(([k, v]) => {
        t[k] = v && typeof v === "object" ? m(t[k] || {}, v) : v;
      });
      return t;
    };
    return objects.reduce(m, {});
  }
  /**
   * Add elements to viewport tracking with spatial optimization
   */
  track(elements) {
    if (!elements || typeof elements === "string" && !elements.length) return this;
    const elementList = typeof elements === "string" ? document.querySelectorAll(elements) : Array.isArray(elements) ? elements : [elements];
    elementList.forEach((element) => {
      if (!element || !element.getBoundingClientRect) return;
      if (this._trackedElements.has(element)) return;
      const rect = element.getBoundingClientRect();
      const positionKey = this._generatePositionKey(rect);
      this._trackedElements.set(element, {
        key: positionKey,
        lastState: null,
        rect,
        // Store absolute position for consistent tracking
        absoluteTop: rect.top + window.scrollY
      });
      if (!this._positionGrid.has(positionKey)) {
        this._positionGrid.set(positionKey, /* @__PURE__ */ new Set());
      }
      this._positionGrid.get(positionKey).add(element);
      const isVisible = this._isElementInViewport(rect, window.innerHeight, window.innerWidth);
      this._updateElementVisualState(element, rect, isVisible);
      const data = this._trackedElements.get(element);
      if (data) {
        data.lastState = isVisible ? "visible" : "hidden";
      }
    });
    return this;
  }
  /**
   * Generate spatial position key using RELATIVE viewport coordinates
   */
  _generatePositionKey(rect, gridSize = 1) {
    const relativeTop = rect.top;
    const relativeLeft = rect.left;
    const x = Math.floor(relativeLeft / gridSize) * gridSize;
    const y = Math.floor(relativeTop / gridSize) * gridSize;
    return `${x},${y}`;
  }
  /**
   * Update body state classes
   */
  _updateBodyState(scrollY, pageHeight) {
    const body = document.body;
    const { pageTop, pageScrolled, pageEnd } = this.config.set.selector;
    const checkIfTop = scrollY <= this.config.threshold.pageTop;
    const checkIfEnd = scrollY + window.innerHeight >= pageHeight - this.config.threshold.pageEnd;
    const checkIfScrolled = scrollY > this.config.threshold.pageScrolled;
    if (checkIfTop) this._executeHook("pageTop", { scrollY, context: this });
    if (checkIfEnd) this._executeHook("pageEnd", { scrollY, context: this });
    if (checkIfScrolled) this._executeHook("pageScrolled", { scrollY, context: this });
    if (pageTop) body.classList.toggle(pageTop, checkIfTop);
    if (pageEnd) body.classList.toggle(pageEnd, checkIfEnd);
    if (pageScrolled) body.classList.toggle(pageScrolled, checkIfScrolled);
  }
  /**
   * Update all tracked elements efficiently using spatial optimization
   */
  _updateViewportState() {
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const scrollY = window.scrollY;
    this._updateBodyState(scrollY, document.documentElement.scrollHeight);
    this._updateVisibleRegions(viewportHeight);
    this._refreshElementViewportPositions();
    this._checkAllElements(viewportHeight, viewportWidth);
    this._lastScrollY = scrollY;
  }
  /**
   * Refresh element viewport-relative positions (called on every scroll)
   */
  _refreshElementViewportPositions() {
    this._positionGrid.clear();
    this._trackedElements.forEach((data, element) => {
      if (!document.contains(element)) {
        this._untrackElement(element);
        return;
      }
      const newRect = element.getBoundingClientRect();
      const newKey = this._generatePositionKey(newRect);
      data.rect = newRect;
      data.key = newKey;
      if (!this._positionGrid.has(newKey)) {
        this._positionGrid.set(newKey, /* @__PURE__ */ new Set());
      }
      this._positionGrid.get(newKey).add(element);
    });
  }
  /**
   * Update which spatial regions are currently visible
   */
  _updateVisibleRegions(viewportHeight) {
    this._visibleRegions.clear();
    const viewportTop = 0;
    const viewportBottom = viewportHeight;
    const startRegion = Math.floor(viewportTop / viewportHeight);
    const endRegion = Math.floor(viewportBottom / viewportHeight);
    for (let i = startRegion; i <= endRegion; i++) {
      this._visibleRegions.add(`region-${i}`);
    }
  }
  /**
   * Enhanced element state tracking with scroll direction awareness
   */
  _checkAllElements(viewportHeight, viewportWidth) {
    for (const [element, data] of Array.from(this._trackedElements)) {
      if (!document.contains(element)) {
        this._untrackElement(element);
        continue;
      }
      this._evaluateElement(element, data.rect, viewportHeight, viewportWidth);
    }
  }
  /**
   * Re-evaluate one tracked element against the current viewport without
   * rebuilding the spatial grid or re-checking unrelated elements. Use this
   * after layout changes (tab switch, dynamic content swap) so a single
   * element's visibility state stays current when no scroll or resize fires.
   *
   * Does not add listeners and does not observe anything; it is a synchronous
   * one-shot re-check using the existing threshold config.
   */
  check(element) {
    if (!element) return this;
    if (!this._trackedElements.has(element)) return this;
    if (!document.contains(element)) {
      this._untrackElement(element);
      return this;
    }
    const rect = element.getBoundingClientRect();
    this._evaluateElement(element, rect, window.innerHeight, window.innerWidth);
    return this;
  }
  /**
   * Evaluate one tracked element against the current viewport and run its
   * state transitions. Shared by the scroll path (_checkAllElements, which
   * passes the cached rect) and the one-shot path (check, which passes a
   * fresh rect after a layout change).
   * @private
   */
  _evaluateElement(element, rect, viewportHeight, viewportWidth) {
    const data = this._trackedElements.get(element);
    if (!data) return;
    if (!document.contains(element)) {
      this._untrackElement(element);
      return;
    }
    data.rect = rect;
    data.key = this._generatePositionKey(rect);
    const isVisible = this._isElementInViewport(rect, viewportHeight, viewportWidth);
    const isLeaving = this._isElementLeaving(rect, viewportHeight, viewportWidth);
    const hasLeft = this._hasElementLeft(rect, viewportHeight, viewportWidth);
    if (isVisible && !data.hasBeenVisible) {
      data.hasBeenVisible = true;
    }
    if (data.lastState === null) {
      data.lastState = isVisible ? "visible" : "hidden";
      if (isVisible) {
        this._updateElementVisualState(element, rect, true);
        this._executeHook("elementVisible", { element, rect, state: "visible", context: this });
      } else {
        this._executeHook("elementHidden", { element, rect, state: "hidden", context: this });
      }
      return;
    }
    if (data.lastState === "visible") {
      if (isLeaving.leaving && !data.leaving) {
        this._setElementLeaving(element, true, isLeaving.leavingTop ? "top" : "bottom");
        data.leaving = true;
        if (isLeaving.leavingTop) {
          this._executeHook("elementLeavingTop", { element, rect, state: "leaving-top", context: this });
        }
        if (isLeaving.leavingBottom) {
          this._executeHook("elementLeavingBottom", { element, rect, state: "leaving-bottom", context: this });
        }
        this._executeHook("elementLeaving", {
          element,
          rect,
          state: "leaving",
          direction: isLeaving.leavingTop ? "top" : "bottom",
          context: this
        });
      } else if (!isLeaving.leaving && data.leaving) {
        this._setElementLeaving(element, false);
        data.leaving = false;
      }
      if (hasLeft.left) {
        this._setElementLeft(element, true, hasLeft.leftTop ? "top" : "bottom");
        this._setElementLeaving(element, false);
        this._updateElementVisualState(element, rect, false);
        this._executeHook("elementHidden", {
          element,
          rect,
          state: "hidden",
          direction: hasLeft.leftTop ? "top" : "bottom",
          context: this
        });
        data.lastState = "hidden";
        data.leaving = false;
        if (data.hasBeenVisible) {
          element.classList.add(this.config.set.selector.hasBeenVisibleClass);
        }
        if (hasLeft.leftTop) {
          this._executeHook("elementLeftTop", { element, rect, state: "left-top", context: this });
        }
        if (hasLeft.leftBottom) {
          this._executeHook("elementLeftBottom", { element, rect, state: "left-bottom", context: this });
        }
        this._executeHook("elementLeft", {
          element,
          rect,
          state: "left",
          direction: hasLeft.leftTop ? "top" : "bottom",
          context: this
        });
      }
    }
    if (data.lastState === "hidden" && isVisible) {
      this._setElementLeaving(element, false);
      this._setElementLeft(element, false);
      this._updateElementVisualState(element, rect, true);
      data.lastState = "visible";
      data.leaving = false;
      this._executeHook("elementVisible", { element, rect, state: "visible", context: this });
    } else if (isVisible) {
      this._executeHook("elementVisibleCheck", {
        element,
        rect,
        state: "visible",
        isLeaving,
        context: this
      });
    }
  }
  /**
   * Check if element is leaving with direction-specific thresholds
   */
  _isElementLeaving(rect, viewportHeight) {
    const {
      elementLeaving = 0,
      elementLeavingTop = null,
      elementLeavingBottom = null
    } = this.config.threshold;
    const topThreshold = elementLeavingTop !== null ? elementLeavingTop : elementLeaving;
    const bottomThreshold = elementLeavingBottom !== null ? elementLeavingBottom : elementLeaving;
    const leavingTop = rect.bottom + topThreshold <= 0;
    const leavingBottom = rect.top - bottomThreshold >= viewportHeight;
    return {
      leaving: leavingTop || leavingBottom,
      leavingTop,
      leavingBottom,
      topThreshold,
      bottomThreshold
    };
  }
  /**
   * Check if element has completely left with direction-specific thresholds
   */
  _hasElementLeft(rect, viewportHeight) {
    const {
      elementLeft = 0,
      elementLeftTop = null,
      elementLeftBottom = null
    } = this.config.threshold;
    const topThreshold = elementLeftTop !== null ? elementLeftTop : elementLeft;
    const bottomThreshold = elementLeftBottom !== null ? elementLeftBottom : elementLeft;
    const leftTop = rect.bottom + topThreshold <= 0;
    const leftBottom = rect.top - bottomThreshold >= viewportHeight;
    return {
      left: leftTop || leftBottom,
      leftTop,
      leftBottom,
      topThreshold,
      bottomThreshold
    };
  }
  /**
   * Set element leaving state with direction classes
   */
  _setElementLeaving(element, isLeaving, direction = null) {
    const { isLeavingClass, isLeavingTopClass, isLeavingBottomClass } = this.config.set.selector;
    if (isLeavingClass) {
      element.classList.toggle(isLeavingClass, isLeaving);
    }
    if (isLeavingTopClass) {
      element.classList.remove(isLeavingTopClass);
    }
    if (isLeavingBottomClass) {
      element.classList.remove(isLeavingBottomClass);
    }
    if (isLeaving && direction) {
      if (direction === "top" && isLeavingTopClass) {
        element.classList.add(isLeavingTopClass);
      } else if (direction === "bottom" && isLeavingBottomClass) {
        element.classList.add(isLeavingBottomClass);
      }
    }
  }
  /**
   * Set element left state with direction classes
   */
  _setElementLeft(element, hasLeft, direction = null) {
    const { hasLeftClass, hasLeftTopClass, hasLeftBottomClass } = this.config.set.selector;
    if (hasLeftClass) {
      element.classList.toggle(hasLeftClass, hasLeft);
    }
    if (hasLeftTopClass) {
      element.classList.remove(hasLeftTopClass);
    }
    if (hasLeftBottomClass) {
      element.classList.remove(hasLeftBottomClass);
    }
    if (hasLeft && direction) {
      if (direction === "top" && hasLeftTopClass) {
        element.classList.add(hasLeftTopClass);
      } else if (direction === "bottom" && hasLeftBottomClass) {
        element.classList.add(hasLeftBottomClass);
      }
    }
  }
  /**
   * Update individual element's visual state
   */
  _updateElementVisualState(element, rect, isVisible) {
    const { trackDistance, isVisibleClass, isVisibleAttr } = this.config.set.selector;
    if (trackDistance) {
      const distanceTop = Math.max(0, rect.top);
      element.setAttribute(trackDistance, Math.round(distanceTop));
    }
    if (isVisibleClass) {
      element.classList.toggle(isVisibleClass, isVisible);
    }
    if (isVisibleAttr) {
      element.setAttribute(isVisibleAttr, isVisible ? "true" : "false");
    }
  }
  /**
   * Check if element is in viewport
   */
  _isElementInViewport(rect, viewportHeight, viewportWidth) {
    const {
      elementVisible = 0,
      elementVisibleTop = null,
      elementVisibleBottom = null
    } = this.config.threshold;
    const visibleTop = elementVisibleTop !== null ? elementVisibleTop : elementVisible;
    const visibleBottom = elementVisibleBottom !== null ? elementVisibleBottom : elementVisible;
    return rect.top < viewportHeight + visibleBottom && rect.bottom > 0 - visibleTop && rect.left < viewportWidth && rect.right > 0;
  }
  /**
   * Calculate visible percentage with threshold
   */
  _getVisiblePercentage(rect, viewportHeight) {
    const { elementVisible, elementHidden } = this.config.threshold;
    const visibleTop = Math.max(rect.top, 0 - elementHidden);
    const visibleBottom = Math.min(rect.bottom, viewportHeight + elementVisible);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    const percentage = visibleHeight / rect.height * 100;
    return Math.round(Math.max(0, Math.min(100, percentage)));
  }
  /**
   * Remove element from tracking
   */
  _untrackElement(element) {
    const data = this._trackedElements.get(element);
    if (data) {
      const gridSet = this._positionGrid.get(data.key);
      if (gridSet) {
        gridSet.delete(element);
        if (gridSet.size === 0) {
          this._positionGrid.delete(data.key);
        }
      }
      this._trackedElements.delete(element);
    }
  }
  /**
   * Track elements and automatically refresh when new matching elements are found
   */
  trackWithRefresh(selector) {
    if (!this._trackedSelectors) {
      this._trackedSelectors = /* @__PURE__ */ new Set();
    }
    this._trackedSelectors.add(selector);
    this.track(selector);
    return this;
  }
  /**
   * Refresh tracking for all stored selectors
   */
  refreshAll() {
    if (this._trackedSelectors) {
      this._trackedSelectors.forEach((selector) => {
        this.track(selector);
      });
    }
    this._refreshElementViewportPositions();
    this._updateViewportState();
    return this;
  }
  /**
   * Public API to refresh tracking (useful after dynamic content changes)
   */
  refresh() {
    this._refreshElementViewportPositions();
    this._updateViewportState();
    return this;
  }
  /**
   * Clean up
   */
  destroy() {
    clearTimeout(this._scrollEndTimer);
    this._scrollEndTimer = null;
    this._trackedElements.clear();
    this._positionGrid.clear();
    this._visibleRegions.clear();
    super.destroy();
  }
}
YaiTabs.registerSwipe(YaiTabsSwipe);
export {
  YEH,
  YaiCore,
  YaiOnDemand,
  YaiTabs,
  YaiTabsSwipe,
  YaiToggle,
  yaiUtil$1 as YaiUtil,
  YaiViewport
};
