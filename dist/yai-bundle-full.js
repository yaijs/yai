/**
 * YaiJS Full Bundle
 *
 * Complete YaiJS bundle including all components and utilities.
 * The "batteries included" option - everything you need in one import.
 *
 * @example
 * ```javascript
 * import { YEH, YaiTabs, YaiTabsSwipe, YaiViewport, YaiToggle, YaiUtil } from 'https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/yai-bundle-full.js';
 *
 * const tabs = new YaiTabs();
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
import {YaiTabs} from '../tabs/yai-tabs.js';
import {YaiOnDemand} from '../utils/yai-on-demand.js';
import {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
import {YaiToggle} from '../utils/yai-toggle.js';
import * as YaiUtil from '../utils/yai-util.js';
import {YaiViewport} from '../utils/yai-viewport.js';
import {YaiCore} from '../yai-core.js';
import {YEH} from '../yeh/yeh.js';

YaiTabs.registerSwipe(YaiTabsSwipe);

export {YaiCore, YaiOnDemand, YaiTabs, YaiTabsSwipe, YaiToggle, YaiUtil, YaiViewport, YEH};
