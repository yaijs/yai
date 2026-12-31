"use strict";

const callbacks = new Map();
const states = new WeakMap();
const owners = new WeakMap();
const warnings = new WeakMap();
const loadedStyles = new Set();
const NAME = /^[A-Za-z][A-Za-z0-9_.-]*$/;

const diagnostic = (element, name, message) => {
    let names = warnings.get(element);
    if (!names) warnings.set(element, names = new Set());
    if (!names.has(`${name}:${message}`)) {names.add(`${name}:${message}`); console.warn(`YaiOnDemand: ${message} (${name})`);}
};
const result = (status, element, name, mode, reused = false, extra = {}) => ({status, element, name, mode, reused, ...extra});
const reason = error => ({name: error?.name || 'Error', message: String(error?.message || error || 'Callback failed')});
const isThenable = value => value && typeof value.then === 'function';

const normalizeStyles = styles => {
    if (!styles) return [];
    const list = Array.isArray(styles) ? styles : [styles];
    return list.filter(href => typeof href === 'string' && href.trim().length > 0).map(href => href.trim());
};

const loadStylesheet = (href, signal) => {
    if (typeof document === 'undefined') return Promise.resolve();
    if (signal?.aborted) return Promise.resolve();
    const resolved = new URL(href, document.baseURI || location.href).href;
    if (loadedStyles.has(resolved)) return Promise.resolve();
    const existing = [...document.querySelectorAll('link[rel="stylesheet"]')].find(el => el.href === resolved);
    if (existing) {loadedStyles.add(resolved); return Promise.resolve();}
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = resolved;
        link.dataset.yaiOnDemandStyles = '';
        const onAbort = () => {cleanup(); resolve();};
        const cleanup = () => {
            link.onload = null;
            link.onerror = null;
            signal?.removeEventListener?.('abort', onAbort);
        };
        link.onload = () => {cleanup(); loadedStyles.add(resolved); resolve();};
        link.onerror = () => {cleanup(); reject(new Error(`Failed to load stylesheet: ${href}`));};
        signal?.addEventListener?.('abort', onAbort, {once: true});
        document.head.appendChild(link);
    });
};

const applyStyles = async (styles, signal) => {
    const hrefs = normalizeStyles(styles);
    for (const href of hrefs) {
        if (signal?.aborted) return;
        await loadStylesheet(href, signal);
    }
};

const resolveKey = entry => {
    if (!entry || typeof entry !== 'object') throw new TypeError('YaiOnDemand: manifest entry must be an object');
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const namespace = typeof entry.namespace === 'string' ? entry.namespace.trim() : '';
    const key = namespace ? `${namespace}.${name}` : name;
    if (!key || !NAME.test(key)) throw new TypeError(`YaiOnDemand: invalid manifest key (${key || 'empty'})`);
    return key;
};

const createManifestCallback = (entry, loaders, options = {}) => {
    const key = resolveKey(entry);
    const exportName = entry.exportName || entry.export || 'default';
    const strictExports = options.strictExports ?? true;
    const loader = typeof entry.loader === 'function'
        ? entry.loader
        : (loaders && typeof loaders[key] === 'function' ? loaders[key] : null);

    if (typeof loader !== 'function') {
        throw new TypeError(`YaiOnDemand: missing loader for manifest entry (${key})`);
    }

    return async context => {
        if (context?.signal?.aborted) return;
        await applyStyles(entry.styles, context?.signal);
        if (context?.signal?.aborted) return;

        const mod = await loader(context);
        if (context?.signal?.aborted) return;

        let handler = null;
        if (typeof mod === 'function') {
            handler = mod;
        } else if (mod && typeof mod === 'object') {
            handler = mod[exportName] ?? (exportName === 'default' ? mod.mount : null);
        }

        if (typeof handler !== 'function') {
            const msg = `export "${exportName}" is not a function`;
            if (strictExports) throw new TypeError(`YaiOnDemand: ${msg} (${key})`);
            diagnostic(context.element, key, msg);
            return;
        }

        const mergedContext = entry.options
            ? {...context, metadata: {...entry.options, ...context.metadata}}
            : context;
        return handler(mergedContext);
    };
};

class YaiOnDemand {
    static register(name, callback, options = {}) {
        if (typeof name !== 'string' || !NAME.test(name)) throw new TypeError('YaiOnDemand: invalid callback name');
        if (typeof callback !== 'function') throw new TypeError('YaiOnDemand: callback must be a function');
        const existing = callbacks.get(name);
        if (existing && existing !== callback && !options.replace) throw new Error(`YaiOnDemand: callback already registered (${name})`);
        callbacks.set(name, callback);
        return callback;
    }
    static registerManifest(entries, options = {}) {
        if (!Array.isArray(entries)) throw new TypeError('YaiOnDemand: manifest must be an array');
        const loaders = options.loaders && typeof options.loaders === 'object' ? options.loaders : null;
        const registered = [];
        for (const entry of entries) {
            const key = resolveKey(entry);
            const callback = createManifestCallback(entry, loaders, options);
            const entryOptions = {...options, ...(entry.replace !== undefined ? {replace: entry.replace} : {})};
            this.register(key, callback, entryOptions);
            registered.push(key);
        }
        return registered;
    }
    static unregister(name, callback) {return callbacks.get(name) === callback ? (callbacks.delete(name), true) : false;}
    static has(name) {return callbacks.has(name);}
    static getState(element) {return element instanceof Element ? (states.get(element)?.status || 'idle') : 'idle';}
    static cancel(element) {
        const record = element instanceof Element && states.get(element);
        if (!record || record.status !== 'pending') return false;
        record.status = 'aborted'; record.controller.abort(); record.finish(result('aborted', element, record.name, record.mode));
        return true;
    }
    static cancelOwner(owner) {
        if (!owner || (typeof owner !== 'object' && typeof owner !== 'function')) return 0;
        const records = owners.get(owner); if (!records) return 0;
        return [...records].reduce((count, record) => count + (this.cancel(record.element) ? 1 : 0), 0);
    }
    static run(element, context = {}) {
        try {
            if (!(element instanceof Element)) return Promise.resolve(result('ignored', null, null, null));
            const name = element.dataset.yaiOnDemand?.trim();
            if (!name) return Promise.resolve(result('ignored', element, null, null));
            const mode = element.dataset.yaiOnDemandMode === 'always' ? 'always' : 'once';
            const current = states.get(element);
            if (current?.status === 'pending') return current.promise.then(value => ({...value, reused: true}));
            if (mode === 'once' && current?.status === 'completed') return Promise.resolve(result('completed', element, name, mode, true));
            const callback = callbacks.get(name);
            if (!callback) {diagnostic(element, name, 'callback is not registered; register before activation or run manually'); return Promise.resolve(result('missing', element, name, mode));}
            const controller = new AbortController();
            const owner = context.owner && (typeof context.owner === 'object' || typeof context.owner === 'function') ? context.owner : null;
            let resolve;
            const record = {element, name, mode, controller, status: 'pending', promise: new Promise(done => resolve = done), finish: null};
            record.finish = value => {
                if (record.finished) return; record.finished = true;
                owners.get(owner)?.delete(record);
                if (states.get(element) === record) states.set(element, {...record, status: value.status});
                resolve(value);
            };
            states.set(element, record);
            if (owner) {let set = owners.get(owner); if (!set) owners.set(owner, set = new Set()); set.add(record);}
            const callbackContext = {...context, element, component: context.component || null, owner, trigger: context.trigger || null, event: context.event || null, action: context.action || 'manual', signal: controller.signal, mode, metadata: {...context.metadata}};
            let value;
            try {value = callback(callbackContext);} catch (error) {record.status = 'failed'; record.finish(result('failed', element, name, mode, false, {reason: reason(error)})); return record.promise;}
            if (!isThenable(value)) {
                if (controller.signal.aborted) record.finish(result('aborted', element, name, mode));
                else {record.status = 'completed'; record.finish(result('completed', element, name, mode, false, {value}));}
                return record.promise;
            }
            Promise.resolve(value).then(value => record.finish(controller.signal.aborted ? result('aborted', element, name, mode) : result('completed', element, name, mode, false, {value})), error => record.finish(controller.signal.aborted ? result('aborted', element, name, mode) : result('failed', element, name, mode, false, {reason: reason(error)})));
            return record.promise;
        } catch (error) {return Promise.resolve(result('failed', element instanceof Element ? element : null, null, null, false, {reason: reason(error)}));}
    }
}
export {YaiOnDemand};
export default YaiOnDemand;
