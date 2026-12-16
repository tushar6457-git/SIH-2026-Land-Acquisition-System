const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const FRONTEND_HTML_PATH = path.join(REPO_ROOT, 'frontend', 'index.html');
const FRONTEND_JS_PATH = path.join(REPO_ROOT, 'frontend', 'js', 'app.js');
const FRONTEND_CSS_PATH = path.join(REPO_ROOT, 'frontend', 'css', 'styles.css');

function runMiddleware(middleware, reqOverrides = {}) {
  return new Promise((resolve, reject) => {
    const headers = new Map();
    const req = {
      method: 'GET',
      originalUrl: '/',
      url: '/',
      headers: {},
      ...reqOverrides
    };
    const res = {
      headersSent: false,
      statusCode: 200,
      setHeader(name, value) {
        headers.set(String(name).toLowerCase(), value);
      },
      getHeader(name) {
        return headers.get(String(name).toLowerCase());
      },
      removeHeader(name) {
        headers.delete(String(name).toLowerCase());
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        resolve({ req, res, headers });
        return this;
      }
    };

    middleware(req, res, (err) => {
      if (err) reject(err);
      else resolve({ req, res, headers });
    });
  });
}

function createMockElement(tagName = 'div') {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  let text = '';
  let classNameValue = '';

  const el = {
    tagName: String(tagName).toUpperCase(),
    style: {},
    value: '',
    children,
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const handlers = listeners.get(event.type) || [];
      for (const fn of handlers) {
        fn(event);
      }
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const node of nodes) {
        children.push(node);
      }
    },
    remove() {},
    reset() {},
    focus() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 800, height: 600 };
    },
    querySelectorAll(selector) {
      if (selector === '.chart-bar') {
        return children.filter((c) => (c.getAttribute('class') || '').includes('chart-bar'));
      }
      return [];
    },
    classList: {
      add(...cls) {
        const set = new Set(classNameValue.split(/\s+/).filter(Boolean));
        cls.forEach((c) => set.add(c));
        classNameValue = Array.from(set).join(' ');
      },
      remove(...cls) {
        const set = new Set(classNameValue.split(/\s+/).filter(Boolean));
        cls.forEach((c) => set.delete(c));
        classNameValue = Array.from(set).join(' ');
      },
      toggle(cls, force) {
        const set = new Set(classNameValue.split(/\s+/).filter(Boolean));
        const shouldAdd = force !== undefined ? Boolean(force) : !set.has(cls);
        if (shouldAdd) set.add(cls);
        else set.delete(cls);
        classNameValue = Array.from(set).join(' ');
      },
      contains(cls) {
        return classNameValue.split(/\s+/).filter(Boolean).includes(cls);
      }
    },
    get className() {
      return classNameValue;
    },
    set className(val) {
      classNameValue = String(val);
    },
    get textContent() {
      return text;
    },
    set textContent(val) {
      text = String(val);
      if (val === '') {
        children.length = 0;
      }
    },
    get innerHTML() {
      throw new Error('Reading innerHTML is disallowed in this test harness');
    },
    set innerHTML(val) {
      if (tagName === 'defs') {
        return;
      }
      throw new Error(`Unsafe innerHTML assignment attempted on <${tagName}>: ${val}`);
    }
  };

  return el;
}

function loadFrontendRuntime() {
  const source = fs.readFileSync(FRONTEND_JS_PATH, 'utf8');
  const elementsById = new Map();
  const bodyChildren = [];
  const alerts = [];

  const ids = [
    'kpi-total-notified',
    'kpi-total-acquired',
    'kpi-possession-pct',
    'story-total-acquired',
    'svg-state-chart',
    'chart-tooltip',
    'proposal-master-form',
    'btn-proposal-draft',
    'gis-parcel-popup',
    'popup-close-btn',
    'pop-parcel-id',
    'pop-status',
    'pop-area',
    'pop-khasra',
    'pop-village',
    'pop-owner',
    'pop-amount'
  ];

  for (const id of ids) {
    elementsById.set(id, createMockElement(id === 'svg-state-chart' ? 'svg' : 'div'));
  }

  const viewportWrapper = createMockElement('div');
  const polygon410 = createMockElement('polygon');
  polygon410.setAttribute('data-parcel-id', '410');
  const polygon413 = createMockElement('polygon');
  polygon413.setAttribute('data-parcel-id', '413');
  const polygons = [polygon410, polygon413];

  const stepPanels = [1, 2, 3, 4].map((n) => {
    const p = createMockElement('div');
    elementsById.set(`step-panel-${n}`, p);
    return p;
  });
  const stepNavItems = [1, 2, 3, 4].map(() => createMockElement('button'));

  const documentMock = {
    documentElement: { style: {} },
    body: {
      classList: createMockElement('body').classList,
      appendChild(node) {
        bodyChildren.push(node);
        return node;
      }
    },
    addEventListener() {},
    getElementById(id) {
      return elementsById.get(id) || null;
    },
    querySelector(selector) {
      if (selector === '.gis-viewport-wrapper') return viewportWrapper;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.parcel-polygon') return polygons;
      if (selector === '.step-item') return stepNavItems;
      return [];
    },
    createElement(tag) {
      return createMockElement(tag);
    },
    createElementNS(_ns, tag) {
      return createMockElement(tag);
    }
  };

  const context = {
    document: documentMock,
    window: { scrollTo() {} },
    alert(msg) {
      alerts.push(msg);
    },
    confirm() {
      return true;
    },
    setTimeout() {
      return 1;
    },
    console
  };

  vm.runInNewContext(source, context, { filename: 'app.js' });

  return {
    context,
    elementsById,
    bodyChildren,
    polygons,
    stepNavItems,
    stepPanels,
    alerts
  };
}

test('Backend CSP sets script-src-attr none and errorHandler respects config.nodeEnv', async () => {
  const { helmetMiddleware } = require('../src/middleware/security');
  const { headers } = await runMiddleware(helmetMiddleware);
  const csp = headers.get('content-security-policy') || '';
  assert.match(csp, /script-src-attr 'none'/);
  assert.doesNotMatch(csp, /script-src-attr 'unsafe-inline'/);

  // Test errorHandler using config.nodeEnv === 'production' even if process.env changes later
  const originalNodeEnv = process.env.NODE_ENV;
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    process.env.NODE_ENV = 'production';
    delete require.cache[require.resolve('../src/config/env')];
    delete require.cache[require.resolve('../src/middleware/errorHandler')];
    const { errorHandler } = require('../src/middleware/errorHandler');

    // Mutate process.env after config is frozen to prove errorHandler reads config.nodeEnv
    process.env.NODE_ENV = 'development';

    let capturedStatus = null;
    let capturedBody = null;
    const mockRes = {
      headersSent: false,
      status(code) {
        capturedStatus = code;
        return this;
      },
      json(payload) {
        capturedBody = payload;
        return this;
      }
    };

    errorHandler(
      new Error('Sensitive DB detail should be masked'),
      { method: 'GET', originalUrl: '/api/v1/test' },
      mockRes,
      () => {}
    );

    assert.equal(capturedStatus, 500);
    assert.equal(capturedBody.error.message, 'Internal server error');
  } finally {
    console.error = originalConsoleError;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    delete require.cache[require.resolve('../src/config/env')];
    delete require.cache[require.resolve('../src/middleware/errorHandler')];
  }
});

test('Frontend toast and chart tooltip avoid innerHTML and safely render untrusted text', () => {
  const { context, elementsById, bodyChildren } = loadFrontendRuntime();

  const xssPayload = '<img src=x onerror="alert(1)">';
  context.showToastNotification(xssPayload);
  assert.equal(bodyChildren.length, 1);
  const toast = bodyChildren[0];
  assert.equal(toast.children.length, 2);
  assert.equal(toast.children[1].textContent, xssPayload);

  context.initDashboardChart();
  const svg = elementsById.get('svg-state-chart');
  const tooltip = elementsById.get('chart-tooltip');
  const bars = svg.querySelectorAll('.chart-bar');
  assert.equal(bars.length, 8);

  const firstBar = bars[0];
  firstBar.setAttribute('data-note', xssPayload);
  firstBar.dispatchEvent({ type: 'mousemove', clientX: 100, clientY: 100 });

  assert.equal(tooltip.style.display, 'block');
  assert.equal(tooltip.children.length, 4);
  assert.equal(tooltip.children[3].textContent, xssPayload);
});

test('Dashboard KPIs and chart share one consistent data source (1,42,820 Ha / 98,420 Ha)', () => {
  const { context, elementsById } = loadFrontendRuntime();
  context.initDashboardChart();

  assert.equal(elementsById.get('kpi-total-notified').textContent, '1,42,820 Ha');
  assert.equal(elementsById.get('kpi-total-acquired').textContent, '98,420 Ha');
  assert.equal(elementsById.get('kpi-possession-pct').textContent, '🌳 68.9% Possession Handover');
  assert.equal(elementsById.get('story-total-acquired').textContent, '98,420 Hectares');
});

test('GIS map supports Parcel 413, updates badgeClass, and corrects Parcel 412 village', () => {
  const { context, elementsById, polygons } = loadFrontendRuntime();
  context.initGISMapViewer();

  const [poly410, poly413] = polygons;
  poly413.dispatchEvent({ type: 'click' });

  assert.equal(elementsById.get('pop-parcel-id').textContent, 'Parcel ID: 413');
  assert.equal(elementsById.get('pop-status').textContent, 'Pending Survey & Hearing');
  assert.equal(elementsById.get('pop-status').className, 'popup-status-badge badge-saffron');
  assert.equal(elementsById.get('pop-khasra').textContent, '145/2');

  poly410.dispatchEvent({ type: 'click' });
  assert.equal(elementsById.get('pop-status').className, 'popup-status-badge badge-rejected');

  const appSource = fs.readFileSync(FRONTEND_JS_PATH, 'utf8');
  assert.match(appSource, /'412':\s*\{[\s\S]*?village:\s*'Navghar \(Taluka: Vasai\)'/);
});

test('Proposal wizard uses consistent demo identifier without MHA', () => {
  const { context, elementsById, stepNavItems, alerts } = loadFrontendRuntime();
  context.initProposalWizard();

  // Navigate to step 4 and submit
  stepNavItems[3].dispatchEvent({ type: 'click' });
  const form = elementsById.get('proposal-master-form');
  form.dispatchEvent({
    type: 'submit',
    preventDefault() {}
  });

  assert.equal(alerts.length, 1);
  assert.match(alerts[0], /NLAMS-DEMO-PROP-2026-001/);
  assert.doesNotMatch(alerts[0], /MHA/);
});

test('Frontend HTML and CSS preserve parcel consistency, mock TISS label, and neutralised legal text', () => {
  const html = fs.readFileSync(FRONTEND_HTML_PATH, 'utf8');
  const css = fs.readFileSync(FRONTEND_CSS_PATH, 'utf8');

  // No inline event handlers in HTML
  assert.doesNotMatch(html, /\bon(click|submit|change|load|error|mouseover|mouseout|focus|blur|keydown|keyup|keypress|input)\s*=/i);

  // Parcel 413 mapping fixed & 409B appears only once on polygon data-parcel-id
  const parcel409BMatches = html.match(/<polygon[^>]*data-parcel-id="409B"/g) || [];
  assert.equal(parcel409BMatches.length, 1);
  assert.match(html, /<polygon[^>]*data-parcel-id="413"/);

  // KPI 30 Ha mismatch resolved in static HTML
  assert.doesNotMatch(html, /142,850/);
  assert.match(html, /1,42,820 Ha/);

  // Land Records table includes all 6 parcels and consistent 411 status
  for (const id of ['409A', '409B', '410', '411', '412', '413']) {
    assert.match(html, new RegExp(`<td><strong>${id}</strong></td>`));
  }
  assert.match(html, /<td><strong>411<\/strong><\/td>[\s\S]*?Compensation Disbursed/);

  // Hardcoded MHA removed, TISS clearly marked fictitious, unverified legal labels removed
  const js = fs.readFileSync(FRONTEND_JS_PATH, 'utf8');
  assert.doesNotMatch(js, /MHA/);
  assert.match(html, /Not an actual TISS report/i);
  assert.doesNotMatch(html, /Court Stay \(Sec 15\)/);
  assert.doesNotMatch(html, /100% of Market Value \(Sec 30\)/);
  assert.doesNotMatch(html, /100% Solatium Disbursed/);

  // .popup-status-badge does not override .badge-* colors
  const popupBadgeRule = css.match(/\.popup-status-badge\s*\{([^}]*)\}/);
  assert.ok(popupBadgeRule);
  assert.doesNotMatch(popupBadgeRule[1], /background\s*:/);
  assert.doesNotMatch(popupBadgeRule[1], /color\s*:/);
});
