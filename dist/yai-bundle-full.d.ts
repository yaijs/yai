/**
 * YaiJS Full Bundle
 *
 * Complete YaiJS bundle including all components and utilities.
 * The "batteries included" option - everything you need in one import.
 *
 * @example
 * ```javascript
 * import { YaiTabs, YaiTabsSwipe, YaiUtil, YEH } from 'https://cdn.jsdelivr.net/npm/@yaijs/bundle/dist/yai-bundle-full.js';
 *
 * const tabs = new YaiTabs();
 * const swype = new YaiTabsSwipe();
 *
 * tabs.init();
 * swype.init();
 * ```
 *
 * Includes:
 * - YEH: Yai Event Hub (event system)
 * - YaiCore: Foundation class with shared utilities
 * - YaiTabs: Tab component with animations and accessibility
 * - YaiTabsSwipe: Touch/swipe navigation for tabs
 * - YaiViewport: Advanced viewport tracking (observer-free)
 * - YaiToggle: Declarative toggle and accordion utility
 * - YaiUtil: Small DOM helpers shared by declarative utilities
 * - YaiOnDemand: Explicit activation-time content callbacks
 *
 * Bundle size: ~90 KB uncompressed, ~22-28 KB gzipped (via JSDelivr)
 * Tree-shakeable when used with modern bundlers
 */

export {YEH} from '@yaijs/yeh';
export {YaiTabs} from '../tabs/yai-tabs.js';
export {YaiOnDemand} from '../utils/yai-on-demand.js';
export {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
export {YaiToggle} from '../utils/yai-toggle.js';
export * as YaiUtil from '../utils/yai-util.js';
export {YaiViewport} from '../utils/yai-viewport.js';
export {YaiCore} from '../yai-core.js';

declare global {
    interface Window {
        YaiJS: {
            YEH: typeof YEH;
            YaiCore: typeof import('../yai-core.js').YaiCore;
            YaiTabs: typeof import('../tabs/yai-tabs.js').YaiTabs;
            YaiTabsSwipe: typeof import('../utils/yai-tabs-swipe.js').YaiTabsSwipe;
            YaiToggle: typeof import('../utils/yai-toggle.js').YaiToggle;
            YaiUtil: typeof import('../utils/yai-util.js');
            YaiOnDemand: typeof import('../utils/yai-on-demand.js').YaiOnDemand;
            YaiViewport: typeof import('../utils/yai-viewport.js').YaiViewport;
        };
    }
}
