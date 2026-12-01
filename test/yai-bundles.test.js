import {describe, expect, it} from 'vitest';
import {YaiUtil as standardUtil} from '../dist/yai-bundle.js';
import {YaiUtil as fullUtil} from '../dist/yai-bundle-full.js';

describe('public bundle utilities', () => {
  it('exports YaiUtil from the Standard and Full bundles', () => {
    expect(standardUtil.classes).toBeTypeOf('function');
    expect(standardUtil.createElement).toBeTypeOf('function');
    expect(fullUtil).toBe(standardUtil);
  });
});
