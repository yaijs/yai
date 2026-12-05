import {afterEach, describe, expect, it, vi} from 'vitest';
import {YaiViewport} from '../utils/yai-viewport.js';

describe('YaiViewport scroll direction', () => {
  const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');

  afterEach(() => {
    if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
  });

  it('compares each scroll event with the previous scroll position', () => {
    let scrollY = 100;
    Object.defineProperty(window, 'scrollY', {configurable: true, get: () => scrollY});
    const viewport = new YaiViewport();

    viewport.handleScroll(new Event('scroll'));
    expect(viewport.scrollDirection).toBe('down');

    scrollY = 80;
    viewport.handleScroll(new Event('scroll'));
    expect(viewport.scrollDirection).toBe('up');

    clearTimeout(viewport._scrollEndTimer);
    viewport.destroy();
  });

  it('clears its pending scroll-end fallback during destroy', () => {
    const viewport = new YaiViewport();
    const timer = setTimeout(() => {}, 1000);
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    viewport._scrollEndTimer = timer;

    viewport.destroy();

    expect(clear).toHaveBeenCalledWith(timer);
    expect(viewport._scrollEndTimer).toBeNull();
  });
});
