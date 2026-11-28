import {afterEach, describe, expect, it, vi} from 'vitest';
import {YaiOnDemand} from '../utils/yai-on-demand.js';

const registered = [];
const register = (name, callback) => { YaiOnDemand.register(name, callback, {replace: true}); registered.push([name, callback]); return callback; };
afterEach(() => { registered.splice(0).forEach(([name, callback]) => YaiOnDemand.unregister(name, callback)); document.body.replaceChildren(); vi.restoreAllMocks(); });

describe('YaiOnDemand', () => {
    it('runs marked roots once without scanning descendants', async () => {
        document.body.innerHTML = '<section data-yai-on-demand="root"><div data-yai-on-demand="child"></div></section>';
        const root = document.querySelector('section'); const child = root.firstElementChild;
        const callback = vi.fn(); register('root', callback); register('child', vi.fn());
        await YaiOnDemand.run(root);
        expect(callback).toHaveBeenCalledOnce();
        expect(YaiOnDemand.getState(root)).toBe('completed');
        expect(YaiOnDemand.getState(child)).toBe('idle');
        expect((await YaiOnDemand.run(root)).reused).toBe(true);
    });
    it('settles synchronous work before same-task cancellation', async () => {
        const element = document.createElement('div'); element.dataset.yaiOnDemand = 'sync';
        register('sync', () => 'done');
        const pending = YaiOnDemand.run(element);
        expect(YaiOnDemand.getState(element)).toBe('completed');
        expect(YaiOnDemand.cancel(element)).toBe(false);
        expect((await pending).value).toBe('done');
    });
    it('aborts pending work and permits a retry', async () => {
        const element = document.createElement('div'); element.dataset.yaiOnDemand = 'async';
        const callback = vi.fn(() => new Promise(() => {})); register('async', callback);
        const first = YaiOnDemand.run(element);
        expect(YaiOnDemand.cancel(element)).toBe(true);
        expect((await first).status).toBe('aborted');
        const second = YaiOnDemand.run(element);
        expect(callback).toHaveBeenCalledTimes(2);
        YaiOnDemand.cancel(element); await second;
    });
    it('cancels all pending work owned by one component', async () => {
        const owner = {}; const element = document.createElement('div'); element.dataset.yaiOnDemand = 'owned';
        register('owned', () => new Promise(() => {})); const run = YaiOnDemand.run(element, {owner});
        expect(YaiOnDemand.cancelOwner(owner)).toBe(1);
        expect((await run).status).toBe('aborted');
        expect(YaiOnDemand.cancelOwner(owner)).toBe(0);
    });
});
