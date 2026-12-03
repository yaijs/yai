import {describe, expect, it} from 'vitest';
import {YaiTabs as CoreTabs} from '../dist/browser/yai-bundle-core.js';
import {YaiTabs, YaiTabsSwipe, YaiToggle, YaiUtil, YaiOnDemand} from '../dist/browser/yai-bundle.min.js';

describe('browser bundle artifacts', () => {
  it('exports the intended Core and reusable Standard APIs', () => {
    expect(CoreTabs).toBeTypeOf('function');
    expect(YaiTabs).toBeTypeOf('function');
    expect(YaiTabsSwipe).toBeTypeOf('function');
    expect(YaiToggle).toBeTypeOf('function');
    expect(YaiUtil.createElement).toBeTypeOf('function');
    expect(YaiOnDemand.run).toBeTypeOf('function');
  });
});
