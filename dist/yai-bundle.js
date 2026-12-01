/**
 * YaiJS Bundle - Recommended Mix
 *
 * The "healthy mix" of required and most commonly useful components.
 * Perfect for most production use cases without testing utilities.
 *
 * @example
 * ```javascript
 * import { YEH, YaiTabs, YaiTabsSwipe, YaiToggle, YaiUtil } from 'https://cdn.jsdelivr.net/npm/@yaijs/core@latest/dist/yai-bundle.js';
 *
 * const tabs = new YaiTabs();
 * ```
 *
 * Bundle Strategy:
 * - yai-bundle-core.js: Minimal (YEH, YaiCore, YaiTabs)
 * - yai-bundle.js: Recommended (adds YaiTabsSwipe, YaiViewport, YaiToggle, YaiUtil) ← You are here
 * - yai-bundle-full.js: Everything (adds YaiOnDemand)
 */
import {YaiTabs} from '../tabs/yai-tabs.js';
import {YaiTabsSwipe} from '../utils/yai-tabs-swipe.js';
import {YaiToggle} from '../utils/yai-toggle.js';
import * as YaiUtil from '../utils/yai-util.js';
import {YaiViewport} from '../utils/yai-viewport.js';
import {YaiCore} from '../yai-core.js';
import {YEH} from '../yeh/yeh.js';

YaiTabs.registerSwipe(YaiTabsSwipe);

export {YaiCore, YaiTabs, YaiTabsSwipe, YaiToggle, YaiUtil, YaiViewport, YEH};
