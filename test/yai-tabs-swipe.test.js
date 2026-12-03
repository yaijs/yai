import {afterEach, describe, expect, it, vi} from 'vitest';
import {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
import {YaiToggle} from '../utils/yai-toggle.js';
import {YaiTabs} from '../dist/yai-bundle.js';

describe('YaiTabsSwipe lifecycle hooks', () => {
  afterEach(() => {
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

  it('keeps the default delegated listener footprint stable as markup is injected', () => {
    document.body.innerHTML = '<div id="injected"></div>';
    const tabs = new YaiTabs({autoFocus: false});
    const toggle = new YaiToggle();
    const countListeners = () => [...tabs.events.eventListeners.values()].reduce((counts, listener) => {
      const location = listener.element === window ? 'window' : 'body';
      counts[location] ??= {};
      counts[location][listener.eventType] = (counts[location][listener.eventType] || 0) + 1;
      return counts;
    }, {});

    expect(countListeners()).toEqual({window: {hashchange: 1}, body: {click: 1, keydown: 1}});
    document.querySelector('#injected').innerHTML = `${Array.from({length: 10}, (_, index) => `
      <div data-yai-toggle><button data-click="toggleTarget" data-toggle-target=".details-${index}" data-toggle-target-class="!hidden">Toggle</button><div class="details-${index} hidden"></div></div>`).join('')}
      ${Array.from({length: 5}, (_, index) => `<div data-yai-tabs><nav data-controller><button data-tab-action="open" data-open="one">Tab ${index}</button></nav><div data-content><section data-tab="one"></section></div></div>`).join('')}`;

    document.querySelector('[data-yai-toggle] button').click();
    expect(document.querySelector('.details-0').classList.contains('hidden')).toBe(false);
    expect(countListeners()).toEqual({window: {hashchange: 1}, body: {click: 1, keydown: 1}});
    toggle.destroy();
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

  it('restores a hash route through successive URL-loaded tab components', async () => {
    window.history.replaceState(null, '', '#examples=examples&examples-sandbox=hooks&hooks-hub=markup');
    document.body.innerHTML = `<main data-yai-tabs data-ref-path="examples"><nav data-controller><button data-open="examples" data-url="/examples.html" data-default>Examples</button></nav><div data-content><section data-tab="examples"></section></div></main>`;
    vi.stubGlobal('fetch', vi.fn(url => Promise.resolve({
      ok: true,
      text: async () => url === '/examples.html'
        ? `<div data-yai-tabs data-ref-path="examples-sandbox"><nav data-controller><button data-open="overview" data-default>Hub</button><button data-open="hooks" data-url="/hooks.html">Hooks</button></nav><div data-content><section data-tab="overview"></section><section data-tab="hooks"></section></div></div>`
        : `<div data-yai-tabs data-ref-path="hooks-hub"><nav data-controller><button data-open="result" data-default>Result</button><button data-open="markup">Markup</button></nav><div data-content><section data-tab="result"></section><section data-tab="markup"></section></div></div>`,
    })));
    const tabs = new YaiTabs({autoFocus: false});

    try {
      await new Promise(resolve => setTimeout(resolve, 80));

      expect(document.querySelector('[data-ref-path="examples-sandbox"] [data-open="hooks"]').classList.contains('active')).toBe(true);
      expect(document.querySelector('[data-ref-path="hooks-hub"] [data-open="markup"]').classList.contains('active')).toBe(true);
      expect(window.location.hash).toBe('#examples=examples&examples-sandbox=hooks&hooks-hub=markup');
    } finally {
      tabs.destroy();
      window.history.replaceState(null, '', window.location.pathname);
    }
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

  it('focuses the active default tab when automatic focus is enabled', () => {
    const schedule = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => 0);
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: true});
    const button = document.querySelector('[data-open="one"]');

    schedule.mock.calls.find(([, delay]) => delay === 150)?.[0]();

    expect(document.activeElement).toBe(button);
    tabs.destroy();
  });

  it('focuses a visible autofocus field after a user opens its tab', () => {
    const schedule = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => 0);
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button><button data-open="two">Two</button></nav><div data-content><section data-tab="one"></section><section data-tab="two"><input id="autofocus-field" autofocus></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const secondButton = document.querySelector('[data-open="two"]');
    const field = document.querySelector('#autofocus-field');
    const callsBeforeClick = schedule.mock.calls.length;

    secondButton.click();
    schedule.mock.calls.slice(callsBeforeClick).find(([, delay]) => delay === undefined)?.[0]();

    expect(document.activeElement).toBe(field);
    tabs.destroy();
  });

  it('restores the trigger after a user opens a tab without an autofocus field', () => {
    const schedule = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => 0);
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button><button data-open="two">Two</button></nav><div data-content><section data-tab="one"></section><section data-tab="two">Loaded content</section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const secondButton = document.querySelector('[data-open="two"]');
    const callsBeforeClick = schedule.mock.calls.length;

    secondButton.click();
    schedule.mock.calls.slice(callsBeforeClick).find(([, delay]) => delay === 150)?.[0]();

    expect(document.activeElement).toBe(secondButton);
    tabs.destroy();
  });

  it('does not focus an autofocus field during default initialization', () => {
    const schedule = vi.spyOn(globalThis, 'setTimeout').mockImplementation(() => 0);
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"><input id="autofocus-field" autofocus></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: true});
    const button = document.querySelector('[data-open="one"]');

    schedule.mock.calls.find(([, delay]) => delay === 150)?.[0]();

    expect(document.activeElement).toBe(button);
    tabs.destroy();
  });

  it('uses data-open as the default open trigger without data-tab-action', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button><button data-open="two">Two</button></nav><div data-content><section data-tab="one"></section><section data-tab="two"></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const secondButton = document.querySelector('[data-open="two"]');

    secondButton.click();

    expect(secondButton.classList.contains('active')).toBe(true);
    expect(document.querySelector('[data-tab="two"]').classList.contains('active')).toBe(true);
    tabs.destroy();
  });

  it('routes opted-in event hooks and the tabClicked lifecycle hook', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button><button data-open="two">Two</button></nav><div data-content><section data-tab="one"><button id="action" data-click="save">Save</button><input id="input" data-input="filter"></section><section data-tab="two"></section></div></div>`;
    const tabs = new YaiTabs({
      autoFocus: false,
      events: {
        setListener: {
          window: [{type: 'hashchange', debounce: 500}],
          body: ['click', 'keydown', 'input']
        }
      }
    });
    const clickHook = vi.fn();
    const inputHook = vi.fn();
    const tabHook = vi.fn();
    tabs.hook('eventClick', clickHook);
    tabs.hook('eventInput', inputHook);
    tabs.hook('tabClicked', tabHook);

    document.querySelector('#action').click();
    document.querySelector('#input').dispatchEvent(new Event('input', {bubbles: true}));
    document.querySelector('[data-open="two"]').click();

    expect(clickHook).toHaveBeenCalledWith(expect.objectContaining({action: 'save'}), tabs);
    expect(inputHook).toHaveBeenCalledWith(expect.objectContaining({action: 'filter'}), tabs);
    expect(inputHook.mock.calls[0][0].container).toBe(document.querySelector('[data-yai-tabs]'));
    expect(tabHook).toHaveBeenCalledWith(expect.objectContaining({target: expect.objectContaining({dataset: expect.objectContaining({open: 'two'})})}), tabs);
    tabs.destroy();
  });

  it('warns when an explicit tab action has no matching method', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button id="invalid" data-tab-action="notAMethod">Invalid</button></nav><div data-content></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const target = document.querySelector('#invalid');
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

    tabs.handleEventProxy(new MouseEvent('click', {bubbles: true}), target, target.closest('[data-yai-tabs]'));

    expect(warning).toHaveBeenCalledWith('YaiTabs: data-tab-action="notAMethod" has no matching method');
    tabs.destroy();
  });

  it('leaves data-open metadata for an external data-handler router', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"><button id="remote" data-open="one" data-handler="remoteClick">Load more</button></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const remote = document.querySelector('#remote');
    const event = new MouseEvent('click', {bubbles: true});
    const stopPropagation = vi.spyOn(event, 'stopPropagation');
    const openTab = vi.spyOn(tabs, 'openTab');

    tabs.handleEventProxy(event, remote, remote.closest('[data-yai-tabs]'));

    expect(stopPropagation).not.toHaveBeenCalled();
    expect(openTab).not.toHaveBeenCalled();
    tabs.destroy();
  });

  it('lets plain content clicks bubble but claims actionable tab clicks', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button id="tab" data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"><span id="plain">Plain content</span></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const plain = document.querySelector('#plain');
    const tab = document.querySelector('[data-open="one"]');
    const plainEvent = new MouseEvent('click', {bubbles: true});
    const tabEvent = new MouseEvent('click', {bubbles: true});
    const plainStop = vi.spyOn(plainEvent, 'stopPropagation');
    const tabStop = vi.spyOn(tabEvent, 'stopPropagation');

    tabs.handleEventProxy(plainEvent, plain, plain.closest('[data-yai-tabs]'));
    tabs.handleEventProxy(tabEvent, tab, tab.closest('[data-yai-tabs]'));

    expect(plainStop).not.toHaveBeenCalled();
    expect(tabStop).toHaveBeenCalledOnce();
    tabs.destroy();
  });

  it('lets unrelated and non-tab navigation keys bubble', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"><input id="field"></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const field = document.querySelector('#field');
    const letter = new KeyboardEvent('keydown', {key: 'a', bubbles: true});
    const arrow = new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true});
    const letterStop = vi.spyOn(letter, 'stopPropagation');
    const arrowStop = vi.spyOn(arrow, 'stopPropagation');

    tabs.handleKeydown(letter, field, field.closest('[data-yai-tabs]'));
    tabs.handleKeydown(arrow, field, field.closest('[data-yai-tabs]'));

    expect(letterStop).not.toHaveBeenCalled();
    expect(arrowStop).not.toHaveBeenCalled();
    tabs.destroy();
  });

  it('includes the pressed key when an eventKeydown hook claims it', () => {
    document.body.innerHTML = `<div data-yai-tabs><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section data-tab="one"><input id="field"></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false});
    const field = document.querySelector('#field');
    const hook = vi.fn();
    tabs.hook('eventKeydown', hook);

    tabs.handleKeydown(new KeyboardEvent('keydown', {key: 'x', bubbles: true}), field, field.closest('[data-yai-tabs]'));

    expect(hook).toHaveBeenCalledWith(expect.objectContaining({key: 'x', event: expect.objectContaining({key: 'x'})}), tabs);
    tabs.destroy();
  });

  it('finishes a drag on the panel where it started after the pointer leaves its component', () => {
    document.body.innerHTML = `<div id="start-tabs" data-yai-tabs data-swipe><nav data-controller><button data-open="one" class="active">One</button></nav><div data-content><section id="start-panel" data-tab="one" class="active"><div id="start-target"></div></section></div></div><div id="outside-tabs" data-yai-tabs data-swipe><nav data-controller><button data-open="two" class="active">Two</button></nav><div data-content><section id="outside-panel" data-tab="two" class="active"><div id="outside-target"></div></section></div></div>`;
    const swipe = new YaiTabsSwipe({axis: 'horizontal', threshold: {desktop: 10, mobile: 10}});
    const startTarget = document.querySelector('#start-target');
    const outsideTarget = document.querySelector('#outside-target');
    const switchTab = vi.spyOn(swipe, 'switchToRelativeTab').mockReturnValue(true);

    swipe.mouseIsDown('mouse', {target: startTarget, clientX: 0, clientY: 0}, startTarget);
    swipe.mouseIsMoving('mouse', {target: outsideTarget, clientX: 30, clientY: 0}, outsideTarget);
    swipe.mouseGoesUp('mouse', {target: outsideTarget, clientX: 30, clientY: 0}, outsideTarget);

    expect(switchTab).toHaveBeenCalledWith(document.querySelector('#start-tabs'), -1);
    expect(swipe.swipeState.activePanel).toBeNull();
  });

  it('resolves Text-node gesture targets through their parent element', () => {
    document.body.innerHTML = `<div data-yai-tabs data-swipe><nav data-controller><button data-open="one" class="active">One</button></nav><div data-content><section data-tab="one" class="active">Panel text</section></div></div>`;
    const swipe = new YaiTabsSwipe();
    const text = document.querySelector('[data-tab]').firstChild;

    expect(text.nodeType).toBe(Node.TEXT_NODE);
    expect(swipe.getTabsContainer(text)).toBe(document.querySelector('[data-yai-tabs]'));
    expect(swipe.getTabsPanel(text)).toBe(document.querySelector('[data-tab]'));
    expect(swipe.shouldIgnoreSwype({target: text})).toBe(false);
  });

  it('uses the window recovery watcher when mouseup lands outside body', () => {
    document.body.innerHTML = `<div data-yai-tabs data-swipe><nav data-controller><button data-open="one" class="active">One</button></nav><div data-content><section id="panel" data-tab="one" class="active"><div id="target"></div></section></div></div>`;
    const tabs = new YaiTabs({
      autoFocus: false,
      events: {enableSwipe: {config: {axis: 'horizontal', threshold: {desktop: 10, mobile: 10}}}},
    });
    const target = document.querySelector('#target');
    const panel = target.closest('[data-tab]');
    const switchTab = vi.spyOn(tabs.swipe, 'switchToRelativeTab').mockReturnValue(true);

    target.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, clientX: 10, clientY: 10}));
    target.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, clientX: 50, clientY: 10}));
    document.documentElement.dispatchEvent(new MouseEvent('mouseup', {bubbles: true, clientX: 50, clientY: 10}));

    expect(switchTab).toHaveBeenCalledOnce();
    expect(panel.classList.contains('dragging')).toBe(false);
    expect(panel.style.transform).toBe('');
    expect(tabs.swipe.isDragging()).toBe(false);
    expect([...tabs.events.eventListeners.values()]).toEqual(expect.arrayContaining([
      expect.objectContaining({element: window, eventType: 'mouseup'}),
      expect.objectContaining({element: window, eventType: 'blur'}),
    ]));
    tabs.destroy();
  });

  it('cancels a drag when the browser window loses focus', () => {
    document.body.innerHTML = `<div data-yai-tabs data-swipe><nav data-controller><button data-open="one" data-default>One</button></nav><div data-content><section id="panel" data-tab="one"><div id="target"></div></section></div></div>`;
    const tabs = new YaiTabs({autoFocus: false, events: {enableSwipe: true}});
    const target = document.querySelector('#target');
    const panel = target.closest('[data-tab]');

    target.dispatchEvent(new MouseEvent('mousedown', {bubbles: true, clientX: 10, clientY: 10}));
    target.dispatchEvent(new MouseEvent('mousemove', {bubbles: true, clientX: 50, clientY: 10}));
    // happy-dom does not assign window as the target of this synthetic blur,
    // while browsers do. Model the browser event received by the global watcher.
    const blur = new Event('blur');
    Object.defineProperty(blur, 'target', {value: window});
    window.dispatchEvent(blur);

    expect(panel.classList.contains('dragging')).toBe(false);
    expect(panel.style.transform).toBe('');
    expect(tabs.swipe.isDragging()).toBe(false);
    tabs.destroy();
  });
});
