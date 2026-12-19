import {afterEach, describe, expect, it, vi} from 'vitest';
import {YaiTabs} from '../tabs/yai-tabs.js';

describe('YaiTabs initial activation', () => {
  let tabs;

  afterEach(() => {
    tabs?.destroy();
    tabs = null;
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('skips transition-only height, orientation, and processing work for defaults', () => {
    document.body.innerHTML = `
      <div data-yai-tabs>
        <nav data-controller>
          <button data-open="one" data-default>One</button>
          <button data-open="two">Two</button>
        </nav>
        <div data-content>
          <section data-tab="one">One</section>
          <section data-tab="two">Two</section>
        </div>
      </div>
    `;

    const preserveHeight = vi.spyOn(YaiTabs.prototype, '_preserveContentHeight');
    const resetHeight = vi.spyOn(YaiTabs.prototype, '_resetContentHeight');
    const updateOrientation = vi.spyOn(YaiTabs.prototype, '_updateAriaOrientation');
    const processingState = vi.spyOn(YaiTabs.prototype, '_setProcessingState');

    tabs = new YaiTabs({autoFocus: false, lazyNestedComponents: false});

    expect(preserveHeight).not.toHaveBeenCalled();
    expect(resetHeight).not.toHaveBeenCalled();
    expect(updateOrientation).not.toHaveBeenCalled();
    expect(processingState).not.toHaveBeenCalled();

    const container = document.querySelector('[data-yai-tabs]');
    const second = document.querySelector('[data-open="two"]');
    tabs.openTab(second, null, container);

    expect(preserveHeight).toHaveBeenCalledOnce();
    expect(resetHeight).toHaveBeenCalledOnce();
    expect(updateOrientation).toHaveBeenCalledOnce();
    expect(processingState).toHaveBeenCalledTimes(2);
  });

  it('disables inherited ARIA work at the configured nesting limit', () => {
    document.body.innerHTML = `
      <div data-yai-tabs data-root data-accessibility="true" data-nesting="0">
        <div id="before-limit" data-yai-tabs data-nesting="99"></div>
        <div id="at-limit" data-yai-tabs data-nesting="100"></div>
        <div id="explicit-opt-in" data-yai-tabs data-nesting="100" data-accessibility="true"></div>
      </div>
    `;

    const config = {autoAccessibility: true, disableAccessibilityFromLevel: 100};
    expect(YaiTabs.hasAccessibilityEnabled(document.querySelector('#before-limit'), config)).toBe(true);
    expect(YaiTabs.hasAccessibilityEnabled(document.querySelector('#at-limit'), config)).toBe(false);
    expect(YaiTabs.hasAccessibilityEnabled(document.querySelector('#explicit-opt-in'), config)).toBe(true);
    expect(YaiTabs.hasAccessibilityEnabled(document.querySelector('#at-limit'), {
      autoAccessibility: true,
      disableAccessibilityFromLevel: false,
    })).toBe(true);
  });

  it('does not reset content height after an initial data-url load', async () => {
    document.body.innerHTML = `
      <div data-yai-tabs>
        <nav data-controller><button data-open="remote" data-url="/remote.html" data-default>Remote</button></nav>
        <div data-content><section data-tab="remote"></section></div>
      </div>
    `;
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      text: async () => '<p>Loaded</p>',
    })));
    const resetHeight = vi.spyOn(YaiTabs.prototype, '_resetContentHeight');
    let settled;
    const settledPromise = new Promise(resolve => { settled = resolve; });

    tabs = new YaiTabs({
      autoFocus: false,
      lazyNestedComponents: false,
      callable: {contentSettled: settled},
    });
    await settledPromise;

    expect(document.querySelector('[data-tab="remote"]').textContent).toBe('Loaded');
    expect(resetHeight).not.toHaveBeenCalled();
  });
});
