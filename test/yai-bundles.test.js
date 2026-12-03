import {describe, expect, it} from 'vitest';
import {YaiOnDemand as standardOnDemand, YaiUtil as standardUtil} from '../dist/yai-bundle.js';
import {YaiUtil as fullUtil} from '../dist/yai-bundle-full.js';

describe('public bundle utilities', () => {
  it('exports reusable utilities from the Standard bundle and its Full compatibility alias', () => {
    expect(standardUtil.classes).toBeTypeOf('function');
    expect(standardUtil.createElement).toBeTypeOf('function');
    expect(fullUtil).toBe(standardUtil);
    expect(standardOnDemand.run).toBeTypeOf('function');
  });
});
