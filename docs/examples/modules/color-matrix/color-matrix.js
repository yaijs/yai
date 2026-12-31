const YAI_TABS_MAP = {
  'data-theme': ['default'],
  'data-color-scheme': ['light', 'dark'],
  'data-color-accent': ['primary', 'secondary', 'success', 'warning', 'danger', 'dark', 'light', 'funky'],
  'data-nav': ['bottom'],
  'data-behavior': ['zoom', 'flip', 'blur', 'fade', 'slide-up', 'slide-down'],
  'data-grow': ['true', 'false'],
  'data-align': ['start', 'center', 'end'],
  'data-nested-nav': ['nested-tabs', null, null]
};

const pickRandom = (key) => {
  const list = YAI_TABS_MAP[key];
  if (!list?.length) return '';
  return list[Math.floor(Math.random() * list.length)];
};

const renderYaiTabsCard = ({theme, scheme, accent}) => {
  const nav = pickRandom('data-nav');
  const nestedNav = pickRandom('data-nested-nav');
  const behavior = pickRandom('data-behavior');
  const align = pickRandom('data-align');
  const grow = pickRandom('data-grow') === 'true';
  const summary = `${accent} ${grow ? ' | grow' : ''} | ${nav}-${align}`;

  return `
    <div class="matrix-card">
      <div
        data-yai-tabs
        data-swipe
        data-behavior="${behavior}"
        data-nav="${nav}"
        data-theme="${theme}"
        data-color-scheme="${scheme}"
        data-color-accent="${accent}"
        data-border-style="subtle"
        ${nestedNav ? `class="${nestedNav}"` : ''}
      >
        <nav data-controller data-align="${align}" ${grow && !nestedNav ? 'data-grow' : ''}>
          <button data-open="a" data-default data-auto-focus="false">${accent}</button>
          <button data-open="b">Tab 2</button>
          <button data-open="c">Tab 3</button>
        </nav>
        <div data-content>
          <section data-tab="a">${summary}</section>
          <section data-tab="b">Content 2</section>
          <section data-tab="c">Content 3</section>
        </div>
        <footer data-tabs-footer>
          <h3 class="ymb-0 yp-1 yai-flex yai-align-center yai-justify-between">
            <span data-uppercase>${behavior}</span>
            <i data-yai-muted>YaiJS</i>
          </h3>
        </footer>
      </div>
    </div>
  `;
};

const renderButtonsRow = (accents, scheme) => `
  <div class="btn-matrix" aria-label="Color accent buttons" data-yai-tabs data-theme="default" data-color-scheme="${scheme}">
    ${accents.map((accent) => `<button type="button" class="btn yai-btn-${accent}">${accent}</button>`).join('')}
  </div>
`;

const renderNavVariantsRow = (variants, scheme) => {
  return `
    <div class="variants-grid" data-scheme="${scheme}">
      ${variants.map((variant) => {
        const nav = pickRandom('data-nav');
        const behavior = pickRandom('data-behavior');
        const align = pickRandom('data-align');
        const summary = `${variant} | ${behavior} | ${nav}-${align}`;

        return `
          <div
            data-yai-tabs
            data-swipe
            data-behavior="${behavior}"
            data-nav="${nav}"
            data-theme="default"
            data-color-scheme="${scheme}"
            data-color-accent="${variant}"
            data-border-style="subtle"
            class="variant-tile nested-tabs"
          >
            <nav data-controller data-variant="${variant}" data-align="${align}">
              <button type="button" data-open="1" data-default data-auto-focus="false">${variant}</button>
              <button type="button" data-open="2">Tab 2</button>
              <button type="button" data-open="3">Tab 3</button>
            </nav>
            <div data-content>
              <div data-tab="1">${summary}</div>
              <div data-tab="2">Content 2…</div>
              <div data-tab="3">Content 3…</div>
            </div>
          </div>
        `
      }).join('')}
    </div>
  `
};

const buildMatrix = (map) => map['data-theme'].map((theme) => `
  <section class="theme-section" data-matrix-theme="${theme}">
    <h2 class="theme-title">Theme: <code>${theme}</code></h2>
    ${map['data-color-scheme'].map((scheme) => `
      <div class="scheme-group" data-matrix-scheme="${scheme}">
        <h3 class="scheme-title">Scheme: ${scheme}</h3>
        <div class="tabs-grid">
          ${map['data-color-accent'].map((accent) => renderYaiTabsCard({theme, scheme, accent})).join('')}
        </div>
        ${renderButtonsRow(map['data-color-accent'], scheme)}
        <h3 class="scheme-title">Variants, ${scheme}</h3>
        ${renderNavVariantsRow(map['data-color-accent'], scheme)}
      </div>
    `).join('')}
  </section>
`).join('');

export const mountColorMatrix = ({element, component}) => {
  const host = element?.querySelector?.('[data-color-matrix-root]') ?? element;
  if (!host || host.dataset.matrixMounted) return;
  host.dataset.matrixMounted = 'true';
  host.innerHTML = buildMatrix(YAI_TABS_MAP);
  component.initializeAllContainers(host);
  const getConfigDisplay = element?.querySelector?.('pre');
  if (getConfigDisplay) {
    getConfigDisplay.textContent = JSON.stringify(YAI_TABS_MAP, null, 2);
  }
};
