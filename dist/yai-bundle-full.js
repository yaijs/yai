/**
 * YaiJS Full Bundle
 *
 * Complete YaiJS bundle including all components and utilities.
 * The "batteries included" option - everything you need in one import.
 *
 * @example
 * ```javascript
 * import { YEH, YaiTabs, YaiTabsSwipe, YaiAutoSwitch, YaiToggle } from 'https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/yai-bundle-full.js';
 *
 * const tabs = new YaiTabs();
 * ```
 *
 * Includes:
 * - YEH: Yai Event Hub (event system)
 * - YaiCore: Foundation class with shared utilities
 * - YaiTabs: Tab component with animations and accessibility
 * - YaiTabsSwipe: Touch/swipe navigation for tabs
 * - YaiAutoSwitch: Automated tab cycling for demos/testing
 * - YaiViewport: Advanced viewport tracking (observer-free)
 * - YaiSearchAndClick: Deep navigation testing utility
 * - YaiToggle: Declarative toggle and accordion utility
 * - YaiOnDemand: Explicit activation-time content callbacks
 *
 * Bundle size: ~90 KB uncompressed, ~22-28 KB gzipped (via JSDelivr)
 * Tree-shakeable when used with modern bundlers
 */
// import {YEH} from 'https://cdn.jsdelivr.net/npm/@yaijs/yeh@1.0.4/+esm';
import {YaiTabs} from '../tabs/yai-tabs.js';
import {YaiAutoSwitch} from '../utils/yai-auto-switch.js';
import {YaiSearchAndClick} from '../utils/yai-search-and-click.js';
import {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
import {YaiToggle} from '../utils/yai-toggle.js';
import {YaiOnDemand} from '../utils/yai-on-demand.js';
import {YaiViewport} from '../utils/yai-viewport.js';
import {YaiCore} from '../yai-core.js';
import {YEH} from '../yeh/yeh.js';

YaiTabs.registerSwipe(YaiTabsSwipe);

export {YaiAutoSwitch, YaiCore, YaiOnDemand, YaiSearchAndClick, YaiTabs, YaiTabsSwipe, YaiToggle, YaiViewport, YEH};
