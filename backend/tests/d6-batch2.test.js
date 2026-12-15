const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const FRONTEND_HTML_PATH = path.join(REPO_ROOT, 'frontend', 'index.html');
const FRONTEND_JS_PATH = path.join(REPO_ROOT, 'frontend', 'js', 'app.js');
const FRONTEND_CSS_PATH = path.join(REPO_ROOT, 'frontend', 'css', 'styles.css');

function createMockElement(tagName = 'div', initialAttrs = {}) {
  const attrs = new Map(Object.entries(initialAttrs));
  const listeners = new Map();
  const children = [];
  let text = '';
  let classNameValue = attrs.get('class') || '';
  let hrefValue = attrs.get('href') || '';

  const el = {
    tagName: String(tagName).toUpperCase(),
    id: attrs.get('id') || '',
    style: {},
    value: attrs.get('value') || '',
    checked: attrs.has('checked'),
    children,
    setAttribute(name, value) {
      attrs.set(name, String(value));
      if (name === 'id') el.id = String(value);
      if (name === 'class') classNameValue = String(value);
      if (name === 'href') hrefValue = String(value);
    },
    getAttribute(name) {
      if (name === 'class') return classNameValue;
      if (name === 'href') return hrefValue;
      return attrs.has(name) ? attrs.get(name) : null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      const ev = {
        target: el,
        preventDefault() {
          ev.defaultPrevented = true;
        },
        defaultPrevented: false,
        ...event
      };
      const handlers = listeners.get(ev.type) || [];
      for (const fn of handlers) {
        fn(ev);
      }
      return ev;
    },
    click() {
      return el.dispatchEvent({ type: 'click' });
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const node of nodes) children.push(node);
    },
    remove() {},
    reset() {},
    focus() {
      el.focused = true;
    },
    getBoundingClientRect() {
      return { left: 100, top: 100, width: 800, height: 600 };
    },
    querySelectorAll(selector) {
      if (selector === 'td') return children.filter((c) => c.tagName === 'TD');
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
    get href() {
      return hrefValue;
    },
    set href(val) {
      hrefValue = String(val);
    },
    get textContent() {
      if (children.length > 0 && !text) {
        return children.map((c) => c.textContent).join(' ');
      }
      return text;
    },
    set textContent(val) {
      text = String(val);
      if (val === '') children.length = 0;
    },
    set innerHTML(val) {
      if (tagName === 'defs') return;
      throw new Error(`Unsafe innerHTML attempted on <${tagName}>: ${val}`);
    }
  };
  return el;
}

function createInteractiveHarness(initialHash = '', sharedStorageMap = new Map()) {
  const source = fs.readFileSync(FRONTEND_JS_PATH, 'utf8');
  const byId = new Map();
  const storageMap = sharedStorageMap;
  const downloads = [];
  const alerts = [];
  let printCount = 0;

  const reg = (id, tag = 'div', attrs = {}) => {
    const el = createMockElement(tag, { id, ...attrs });
    byId.set(id, el);
    return el;
  };

  // Navigation views & links
  const views = ['view-dashboard', 'view-proposals', 'view-gis', 'view-records', 'view-rr', 'view-reports'].map((id, i) =>
    reg(id, 'section', { class: i === 0 ? 'view-panel active' : 'view-panel' })
  );
  const navLinks = [
    ['nav-dashboard', 'view-dashboard', '#dashboard'],
    ['nav-proposals', 'view-proposals', '#proposals'],
    ['nav-gis', 'view-gis', '#gis'],
    ['nav-records', 'view-records', '#records'],
    ['nav-rr', 'view-rr', '#rr'],
    ['nav-reports', 'view-reports', '#reports']
  ].map(([id, target, href], i) =>
    reg(id, 'a', { class: i === 0 ? 'nav-link active' : 'nav-link', 'data-target': target, href })
  );

  const breadcrumbHome = reg('breadcrumb-home', 'a', { href: '#dashboard' });
  const footerReports = reg('footer-reports', 'a', { href: '#reports' });
  reg('breadcrumb-current-text', 'span');
  reg('page-main-title', 'h1');

  // Proposal wizard
  const stepPanels = [1, 2, 3, 4].map((n) => reg(`step-panel-${n}`, 'div', { class: n === 1 ? 'form-step-panel active' : 'form-step-panel' }));
  const stepNavItems = [1, 2, 3, 4].map((n) => reg(`step-nav-${n}`, 'button', { class: n === 1 ? 'step-item active' : 'step-item', 'aria-selected': n === 1 ? 'true' : 'false' }));
  const wizardForm = reg('proposal-master-form', 'form');
  reg('proposal-wizard-alert', 'div');
  reg('proposal-draft-status', 'div');
  reg('prop-project-name', 'input', { value: 'Test Project' });
  reg('prop-sponsoring-ministry', 'select', { value: 'morth' });
  reg('prop-state', 'select', { value: 'MH' });
  reg('prop-budget', 'input', { value: '120.5' });
  reg('prop-district', 'select', { value: 'Thane' });
  reg('prop-public-purpose', 'textarea', { value: 'Bypass corridor' });
  reg('prop-agri-area', 'input', { value: '10' });
  reg('prop-govt-area', 'input', { value: '2' });
  reg('prop-forest-area', 'input', { value: '0' });
  reg('prop-plots-count', 'input', { value: '6' });
  reg('prop-paf-total', 'input', { value: '25' });
  reg('prop-scst-paf', 'input', { value: '5' });
  reg('prop-rr-colony', 'select', { value: 'model-colony' });
  reg('btn-step1-next', 'button');
  reg('btn-step2-next', 'button');
  reg('btn-step3-next', 'button');
  reg('btn-step2-prev', 'button');
  reg('btn-step3-prev', 'button');
  reg('btn-step4-prev', 'button');
  reg('btn-proposal-cancel', 'button');
  reg('btn-proposal-draft', 'button');
  const radioAcq = createMockElement('input', { type: 'radio', name: 'acq-category', value: 'linear', checked: '' });
  const radioUrg = createMockElement('input', { type: 'radio', name: 'urgency-clause', value: 'no', checked: '' });

  // GIS
  reg('gis-parcel-popup', 'div');
  reg('popup-close-btn', 'button');
  reg('pop-parcel-id', 'span');
  reg('pop-status', 'span');
  reg('pop-area', 'span');
  reg('pop-khasra', 'span');
  reg('pop-village', 'span');
  reg('pop-owner', 'span');
  reg('pop-amount', 'span');
  reg('gis-village-layer', 'g');
  reg('gis-highway-layer', 'g');
  const toggleAcquired = reg('toggle-acquired', 'input', { type: 'checkbox', checked: '' });
  toggleAcquired.checked = true;
  const toggleVillages = reg('toggle-villages', 'input', { type: 'checkbox', checked: '' });
  toggleVillages.checked = true;
  const toggleHighway = reg('toggle-highway', 'input', { type: 'checkbox', checked: '' });
  toggleHighway.checked = true;
  const toggleLabels = reg('toggle-labels', 'input', { type: 'checkbox', checked: '' });
  toggleLabels.checked = true;

  const polygons = [
    ['409A', 'acquired'],
    ['409B', 'pending'],
    ['410', 'disputed'],
    ['411', 'acquired'],
    ['412', 'acquired'],
    ['413', 'pending']
  ].map(([id, status]) => createMockElement('polygon', { class: `parcel-polygon ${status}`, 'data-parcel-id': id }));

  const parcelTexts = [
    createMockElement('text', { class: 'parcel-text', 'data-parcel-id': '409A', 'data-parcel-status': 'acquired' }),
    createMockElement('text', { class: 'parcel-text', 'data-parcel-id': '413', 'data-parcel-status': 'pending' })
  ];

  // Land records
  reg('records-search-input', 'input');
  const villageFilter = reg('records-village-filter', 'select', { value: 'all' });
  villageFilter.value = 'all';
  reg('btn-export-records-csv', 'button');
  reg('records-filter-status', 'span');
  const emptyRow = reg('records-empty-row', 'tr');
  emptyRow.style.display = 'none';
  const recordsBody = reg('records-table-body', 'tbody');

  const sampleRows = [
    ['409A', '142/3', 'Navghar', 'Navghar, Vasai', 'Smt. Shakuntala Patil', '2.40 Ha', 'Compensation Paid', '₹ 1,48,20,000'],
    ['409B', '142/4', 'Navghar', 'Navghar, Vasai', 'Shri Ramchandra G. Mhatre', '1.80 Ha', 'Sec 19 Notice', '₹ 1,12,50,000'],
    ['410', '143/1', 'Chinchoti', 'Chinchoti, Vasai', 'Tribal Co-operative Society', '3.10 Ha', 'Court Stay / Disputed', '₹ 1,94,40,000'],
    ['411', '144/2', 'Chinchoti', 'Chinchoti, Vasai', 'Shri Ganesh Narayan Raut', '4.50 Ha', 'Compensation Disbursed', '₹ 2,85,60,000'],
    ['412', '145/1A', 'Navghar', 'Navghar, Vasai', 'Gram Panchayat Forest Land', '2.90 Ha', 'Possession Taken', 'Inter-Departmental Transfer'],
    ['413', '145/2', 'Chinchoti', 'Chinchoti, Vasai', 'Shri Prakash V. Bhoir (Demo)', '2.20 Ha', 'Pending Survey & Hearing', '₹ 1,36,40,000 (Est.)']
  ];

  const viewGisLinks = [];
  const dataRows = sampleRows.map(([id, khasra, village, villageFull, owner, area, status, amount]) => {
    const tr = createMockElement('tr', { 'data-parcel-id': id, 'data-village': village });
    [id, khasra, villageFull, owner, area, status, amount].forEach((val) => {
      const td = createMockElement('td');
      td.textContent = val;
      tr.appendChild(td);
    });
    const actionTd = createMockElement('td');
    const a = createMockElement('a', { class: 'btn-secondary view-gis-link', href: '#gis', 'data-parcel-id': id });
    a.textContent = 'View GIS';
    actionTd.appendChild(a);
    tr.appendChild(actionTd);
    recordsBody.appendChild(tr);
    viewGisLinks.push(a);
    return tr;
  });

  // Override querySelectorAll on recordsBody
  recordsBody.querySelectorAll = (sel) => (sel === 'tr[data-parcel-id]' ? dataRows : []);

  // Reports
  const reportBtn1 = createMockElement('button', { class: 'btn-secondary report-demo-btn', 'data-report-id': 'gazette-492' });
  const reportBtn2 = createMockElement('button', { class: 'btn-secondary report-demo-btn', 'data-report-id': 'sia-eval-demo' });
  const panelPreview = reg('report-preview-panel', 'div');
  panelPreview.style.display = 'none';
  reg('report-preview-title', 'h3');
  reg('report-preview-meta', 'div');
  reg('report-preview-body', 'p');
  reg('report-preview-disclaimer', 'p');
  reg('btn-report-print', 'button');
  reg('btn-report-download', 'button');
  reg('btn-report-close', 'button');

  const viewportWrapper = createMockElement('div');
  const windowListeners = new Map();

  const windowObj = {
    location: { hash: initialHash },
    history: {
      replaceState(_state, _title, url) {
        windowObj.location.hash = url;
      }
    },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchHashChange(newHash) {
      windowObj.location.hash = newHash;
      (windowListeners.get('hashchange') || []).forEach((fn) => fn());
    },
    scrollTo() {},
    print() {
      printCount += 1;
    }
  };

  class MockBlob {
    constructor(parts, opts) {
      this.parts = parts;
      this.type = opts && opts.type;
    }
  }

  const documentMock = {
    documentElement: { style: {} },
    body: {
      classList: createMockElement('body').classList,
      appendChild() {}
    },
    addEventListener() {},
    getElementById: (id) => byId.get(id) || null,
    querySelector(selector) {
      if (selector === '.gis-viewport-wrapper') return viewportWrapper;
      if (selector.startsWith('input[name="acq-category"]')) return radioAcq;
      if (selector.startsWith('input[name="urgency-clause"]')) return radioUrg;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.nav-link[data-target]') return navLinks;
      if (selector === '.view-panel') return views;
      if (selector === 'a[href^="#"]') return [breadcrumbHome, footerReports, ...navLinks, ...viewGisLinks];
      if (selector === '.step-item') return stepNavItems;
      if (selector === '.parcel-polygon') return polygons;
      if (selector === '.parcel-polygon.acquired') return polygons.filter((p) => p.classList.contains('acquired'));
      if (selector === '.parcel-text') return parcelTexts;
      if (selector === '.view-gis-link[data-parcel-id]') return viewGisLinks;
      if (selector === '.report-demo-btn[data-report-id]') return [reportBtn1, reportBtn2];
      return [];
    },
    createElement(tag) {
      const el = createMockElement(tag);
      if (tag === 'a') {
        el.click = () => {
          downloads.push({ filename: el.getAttribute('download'), href: el.href });
        };
      }
      return el;
    },
    createElementNS: (_ns, tag) => createMockElement(tag)
  };

  const blobPayloads = [];
  const context = {
    document: documentMock,
    window: windowObj,
    URLSearchParams,
    Blob: MockBlob,
    URL: {
      createObjectURL(blob) {
        blobPayloads.push(blob.parts.join(''));
        return `blob:mock-${blobPayloads.length}`;
      },
      revokeObjectURL() {}
    },
    alert: (m) => alerts.push(m),
    confirm: () => true,
    setTimeout: () => 1,
    console
  };

  vm.runInNewContext(source, context, { filename: 'app.js' });

  const activateView = context.initNavigation();
  const selectParcel = context.initGISMapViewer();
  context.initLandRecords(activateView, selectParcel);
  context.initReportsDemo();
  context.initHashRouting(activateView, selectParcel);
  context.initProposalWizard();

  return {
    context,
    byId,
    windowObj,
    breadcrumbHome,
    footerReports,
    navLinks,
    views,
    stepPanels,
    stepNavItems,
    wizardForm,
    polygons,
    parcelTexts,
    viewGisLinks,
    reportBtn1,
    reportBtn2,
    downloads,
    blobPayloads,
    alerts,
    storageMap,
    getPrintCount: () => printCount
  };
}

test('Unified navigation & hash routing handles initial hash, hashchange, breadcrumb, footer, and View GIS parcel jumps', () => {
  const h = createInteractiveHarness('#gis?parcel=412');

  // Initial hash #gis?parcel=412 opens GIS view and selects Parcel 412
  assert.equal(h.byId.get('view-gis').classList.contains('active'), true);
  assert.equal(h.byId.get('gis-parcel-popup').style.display, 'block');
  assert.equal(h.byId.get('pop-parcel-id').textContent, 'Parcel ID: 412');

  // Breadcrumb Home returns to Dashboard
  h.breadcrumbHome.click();
  assert.equal(h.byId.get('view-dashboard').classList.contains('active'), true);
  assert.equal(h.windowObj.location.hash, '#dashboard');

  // Footer link opens Reports
  h.footerReports.click();
  assert.equal(h.byId.get('view-reports').classList.contains('active'), true);
  assert.equal(h.windowObj.location.hash, '#reports');

  // hashchange event opens Land Records
  h.windowObj.dispatchHashChange('#records');
  assert.equal(h.byId.get('view-records').classList.contains('active'), true);

  // Land Records "View GIS" for Parcel 410 jumps to GIS view and opens Parcel 410 popup
  const link410 = h.viewGisLinks.find((l) => l.getAttribute('data-parcel-id') === '410');
  link410.click();
  assert.equal(h.byId.get('view-gis').classList.contains('active'), true);
  assert.equal(h.byId.get('pop-parcel-id').textContent, 'Parcel ID: 410');
  assert.equal(h.byId.get('pop-status').className, 'popup-status-badge badge-rejected');
});

test('Land Records search, village filtering, and CSV export with formula-injection protection', () => {
  const h = createInteractiveHarness();

  // Initial state shows all 6 rows
  assert.equal(h.byId.get('records-filter-status').textContent, 'Showing 6 of 6 demo records');

  // Filter by village Navghar (3 rows: 409A, 409B, 412)
  const villageFilter = h.byId.get('records-village-filter');
  villageFilter.value = 'Navghar';
  villageFilter.dispatchEvent({ type: 'change' });
  assert.equal(h.byId.get('records-filter-status').textContent, 'Showing 3 of 6 demo records');

  // Export filtered rows to CSV
  h.byId.get('btn-export-records-csv').click();
  assert.equal(h.downloads.length, 1);
  assert.equal(h.downloads[0].filename, 'nlams-demo-land-records.csv');
  const csvOut = h.blobPayloads[0];
  assert.match(csvOut, /"Parcel ID","Khasra \/ Plot No"/);
  assert.match(csvOut, /"409A"/);
  assert.doesNotMatch(csvOut, /"410"/);

  // Search query narrows to 1 row
  villageFilter.value = 'all';
  villageFilter.dispatchEvent({ type: 'change' });
  const searchInput = h.byId.get('records-search-input');
  searchInput.value = 'Ganesh';
  searchInput.dispatchEvent({ type: 'input' });
  assert.equal(h.byId.get('records-filter-status').textContent, 'Showing 1 of 6 demo records');

  // Empty search result displays empty state
  searchInput.value = 'no-match-999';
  searchInput.dispatchEvent({ type: 'input' });
  assert.equal(h.byId.get('records-filter-status').textContent, 'Showing 0 of 6 demo records');
  assert.equal(h.byId.get('records-empty-row').style.display, '');

  // Formula-injection neutralization check
  assert.equal(h.context.sanitizeCsvCell('=CMD|"/C calc"!A0'), `"'=CMD|""/C calc""!A0"`);
  assert.equal(h.context.sanitizeCsvCell('+SUM(1,2)'), `"'${'+SUM(1,2)'}"`);
  assert.equal(h.context.sanitizeCsvCell('-1+1'), `"'${'-1+1'}"`);
  assert.equal(h.context.sanitizeCsvCell('@alert'), `"'${'@alert'}"`);
  assert.equal(h.context.sanitizeCsvCell('  =1+1'), `"'=1+1"`);
});

test('Reports printable and downloadable prototype actions include mock disclaimers', () => {
  const h = createInteractiveHarness();
  const panel = h.byId.get('report-preview-panel');
  assert.equal(panel.style.display, 'none');

  h.reportBtn1.click();
  assert.equal(panel.style.display, 'block');
  assert.match(h.byId.get('report-preview-title').textContent, /DEMO-492\/2026/);
  assert.match(h.byId.get('report-preview-disclaimer').textContent, /NOT an official Government of India Gazette/i);

  h.byId.get('btn-report-print').click();
  assert.equal(h.getPrintCount(), 1);

  h.reportBtn2.click();
  assert.match(h.byId.get('report-preview-disclaimer').textContent, /NOT an actual institutional report from TISS/i);

  h.byId.get('btn-report-download').click();
  assert.equal(h.downloads[0].filename, 'nlams-demo-report-sia-eval-demo.txt');
  assert.match(h.blobPayloads[0], /STUDENT PROTOTYPE/i);

  h.byId.get('btn-report-close').click();
  assert.equal(panel.style.display, 'none');
});

test('GIS popup starts hidden, supports keyboard Enter/Space, and syncs acquired labels with toggles', () => {
  const h = createInteractiveHarness();

  // Popup starts hidden on initial load
  assert.equal(h.byId.get('gis-parcel-popup').style.display, 'none');

  // Keyboard Enter on Parcel 413 polygon opens popup
  const poly413 = h.polygons.find((p) => p.getAttribute('data-parcel-id') === '413');
  poly413.dispatchEvent({ type: 'keydown', key: 'Enter' });
  assert.equal(h.byId.get('gis-parcel-popup').style.display, 'block');
  assert.equal(h.byId.get('pop-parcel-id').textContent, 'Parcel ID: 413');

  // Close resets popup & strokeWidth
  h.byId.get('popup-close-btn').click();
  assert.equal(h.byId.get('gis-parcel-popup').style.display, 'none');
  assert.equal(poly413.style.strokeWidth, '1.5');

  // Toggle acquired off hides acquired polygons AND acquired parcel labels, keeping pending labels visible
  const toggleAcquired = h.byId.get('toggle-acquired');
  toggleAcquired.checked = false;
  toggleAcquired.dispatchEvent({ type: 'change' });
  assert.equal(h.parcelTexts[0].style.display, 'none'); // 409A acquired label
  assert.equal(h.parcelTexts[1].style.display, 'block'); // 413 pending label

  // Toggling labels off then back on keeps acquired label hidden while toggleAcquired is off
  const toggleLabels = h.byId.get('toggle-labels');
  toggleLabels.checked = false;
  toggleLabels.dispatchEvent({ type: 'change' });
  assert.equal(h.parcelTexts[1].style.display, 'none');
  toggleLabels.checked = true;
  toggleLabels.dispatchEvent({ type: 'change' });
  assert.equal(h.parcelTexts[0].style.display, 'none');
  assert.equal(h.parcelTexts[1].style.display, 'block');
});

test('Proposal wizard enforces Step 1 validation, Enter-key step advance, ARIA state, and local draft persistence', () => {
  const h = createInteractiveHarness();

  // Clear budget -> Stepper jump to Step 3 is blocked, alert shown, aria-selected stays on Step 1
  h.byId.get('prop-budget').value = '0';
  h.stepNavItems[2].click();
  assert.equal(h.stepPanels[0].classList.contains('active'), true);
  assert.equal(h.stepNavItems[0].getAttribute('aria-selected'), 'true');
  assert.equal(h.byId.get('proposal-wizard-alert').style.display, 'block');

  // Restore valid budget and press Enter on Step 1 input -> advances to Step 2
  h.byId.get('prop-budget').value = '250';
  const enterEv = h.wizardForm.dispatchEvent({
    type: 'keydown',
    key: 'Enter',
    target: h.byId.get('prop-project-name')
  });
  assert.equal(enterEv.defaultPrevented, true);
  assert.equal(h.stepPanels[1].classList.contains('active'), true);
  assert.equal(h.stepNavItems[1].getAttribute('aria-selected'), 'true');
  assert.equal(h.stepNavItems[0].getAttribute('aria-selected'), 'false');

  // Save Local Demo Draft persists to localStorage
  h.byId.get('prop-project-name').value = 'Saved Draft Corridor';
  h.byId.get('btn-proposal-draft').click();
  assert.equal(h.storageMap.has('nlams_demo_proposal_draft_v1'), true);
  assert.match(h.byId.get('proposal-draft-status').textContent, /Local Demo Draft saved/);

  // Fresh page-load harness sharing localStorage restores saved draft value
  const hReloaded = createInteractiveHarness('', h.storageMap);
  assert.equal(hReloaded.byId.get('prop-project-name').value, 'Saved Draft Corridor');
  assert.match(hReloaded.byId.get('proposal-draft-status').textContent, /Local Demo Draft restored/);

  // Step 3 validation rejects scst > total
  hReloaded.stepNavItems[2].click();
  hReloaded.byId.get('prop-scst-paf').value = '999';
  hReloaded.byId.get('btn-step3-next').click();
  assert.equal(hReloaded.stepPanels[2].classList.contains('active'), true);
  assert.match(hReloaded.byId.get('proposal-wizard-alert').textContent, /cannot exceed Total PAFs/);

  // Fix Step 3, advance to Step 4, and submit clears local draft
  hReloaded.byId.get('prop-scst-paf').value = '10';
  hReloaded.byId.get('btn-step3-next').click();
  assert.equal(hReloaded.stepPanels[3].classList.contains('active'), true);
  hReloaded.wizardForm.dispatchEvent({ type: 'submit' });
  assert.equal(hReloaded.alerts.length, 1);
  assert.equal(hReloaded.storageMap.has('nlams_demo_proposal_draft_v1'), false);
});

test('HTML and CSS structural checks for GIS keyboard, aspect ratio, mobile overlays, and form bindings', () => {
  const html = fs.readFileSync(FRONTEND_HTML_PATH, 'utf8');
  const css = fs.readFileSync(FRONTEND_CSS_PATH, 'utf8');

  assert.match(html, /preserveAspectRatio="xMidYMid meet"/);
  assert.equal((html.match(/class="parcel-polygon[^"]*"[^>]*tabindex="0"[^>]*role="button"/g) || []).length, 6);
  assert.match(html, /<option value="all" selected>All Villages<\/option>/);

  for (const fieldId of [
    'prop-agri-area',
    'prop-govt-area',
    'prop-forest-area',
    'prop-plots-count',
    'prop-paf-total',
    'prop-scst-paf',
    'prop-rr-colony',
    'prop-solatium-note',
    'prop-doc-dpr',
    'prop-doc-map',
    'prop-doc-sia',
    'prop-doc-approval'
  ]) {
    assert.match(html, new RegExp(`for="${fieldId}"`));
    assert.match(html, new RegExp(`id="${fieldId}"`));
  }

  assert.match(css, /\.gis-popup-card\s*\{[^}]*display:\s*none;/);
  assert.match(css, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.gis-control-panel/);
  assert.match(css, /@media\s+print/);
});
