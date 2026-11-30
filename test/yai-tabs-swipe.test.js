import {afterEach, describe, expect, it, vi} from 'vitest';
import {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
import {YaiToggle} from '../utils/yai-toggle.js';
import {YaiTabs} from '../dist/yai-bundle.js';

describe('YaiTabsSwipe lifecycle hooks', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('normalizes single and array callable hooks', () => {
    const swipe = new YaiTabsSwipe();
    const first = vi.fn(() => 'first');
    const second = vi.fn(() => 'second');
    swipe.config.callable = {swipeStart: [first, null, second]};

    expect(swipe._executeHook('swipeStart', {})).toEqual(['first', 'second']);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('supports null-prototype callable configs and clears pending timeouts', () => {
    const swipe = new YaiTabsSwipe();
    swipe.config.callable = Object.assign(Object.create(null), {swipeStart: null});
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    swipe._pendingTimeout = 1;

    expect(() => swipe.hook('swipeStart', vi.fn())).not.toThrow();
    swipe.destroy();

    expect(clearTimeoutSpy).toHaveBeenCalledWith(1);
    expect(swipe._pendingTimeout).toBeNull();
  });

  it('enables delegated Swipe once from the standard-bundle Tabs configuration', () => {
    document.body.innerHTML = `<div data-yai-tabs data-swipe><nav data-controller><button data-tab-action="open" data-open="one" data-default>One</button><button data-tab-action="open" data-open="two">Two</button></nav><div data-content><section data-tab="one"></section><section data-tab="two"></section></div></div>`;
    const tabs = new YaiTabs({
      autoFocus: false,
      events: {enableSwipe: {config: {boundaryBehavior: {circular: true}}}},
    });

    expect(tabs.swipe).toBeInstanceOf(YaiTabsSwipe);
    expect(tabs.enableSwipe()).toBe(tabs.swipe);
    const listeners = [...tabs.events.eventListeners.values()];
    expect(listeners.some(listener => listener.element === document.body && listener.eventType === 'mousedown')).toBe(true);
    expect(listeners.some(listener => listener.element.matches?.('[data-yai-tabs]'))).toBe(false);

    const secondButton = document.querySelector('[data-open="two"]');
    secondButton.click();
    expect(secondButton.classList.contains('active')).toBe(true);
    tabs.destroy();
  });

  it('initializes injected containers only within the supplied scope', () => {
    document.body.innerHTML = `<div id="host"></div><div id="outside" data-yai-tabs></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const host = document.querySelector('#host');
    const outside = document.querySelector('#outside');

    outside.removeAttribute('data-root');
    host.innerHTML = `<div data-yai-tabs><nav data-controller><button data-tab-action="open" data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"></section></div></div>`;
    const injected = host.firstElementChild;

    tabs._markRootContainers(injected);
    tabs.initializeAllContainers(injected);

    expect(injected.hasAttribute('data-root')).toBe(true);
    expect(injected.id).toMatch(/^yai-tabs-container-/);
    expect(outside.hasAttribute('data-root')).toBe(false);
    tabs.destroy();
  });

  it('does not block a standalone utility outside the delegated Tabs scope', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-tab-action="open" data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"></section></div></div><div data-yai-toggle><button data-click="toggleTarget" data-toggle-target=".details" data-toggle-target-class="!hidden">Toggle</button><div class="details hidden">Details</div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const toggle = new YaiToggle();
    const button = document.querySelector('[data-yai-toggle] button');
    const details = document.querySelector('.details');

    button.click();

    expect(details.classList.contains('hidden')).toBe(false);
    toggle.destroy();
    tabs.destroy();
  });

  it('does not move focus for a tab that opts out of automatic focus', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-tab-action="open" data-open="one" data-default data-auto-focus="false">One</button></nav><div data-content><section data-tab="one"></section></div></div>`;
    const button = document.querySelector('[data-open="one"]');
    const content = document.querySelector('[data-tab="one"]');
    const tabs = new YaiTabs({autoFocus: false});
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout');
    tabs.config.autoFocus = true;
    button.classList.add('active');
    content.classList.add('active');

    tabs._executeHook('contentReady', {target: button, content, container: button.closest('[data-yai-tabs]')});

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    tabs.destroy();
  });
});
