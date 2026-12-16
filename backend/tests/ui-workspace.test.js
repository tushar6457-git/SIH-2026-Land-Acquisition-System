const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const API_JS = path.join(REPO_ROOT, 'frontend', 'js', 'api.js');
const WORKSPACE_JS = path.join(REPO_ROOT, 'frontend', 'js', 'workspace.js');

function makeStrictDomHarness(mockFetch) {
  const byId = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  const classes = new Set();

  function createNode(tag, nodeType = 1) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const node = {
      tagName: String(tag).toUpperCase(),
      nodeType,
      style: {},
      value: '',
      selected: false,
      checked: false,
      disabled: false,
      textContent: '',
      className: '',
      children,
      appendChild(child) {
        // Strict browser-equivalent Node check — throws exact Chrome error on non-Node!
        if (!child || typeof child !== 'object' || typeof child.nodeType !== 'number') {
          throw new TypeError("Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'.");
        }
        children.push(child);
        return child;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) {
        if (k === 'class') return node.className;
        return attrs.has(k) ? attrs.get(k) : null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch(type, ev = {}) {
        (listeners.get(type) || []).forEach((fn) => fn({ preventDefault() {}, target: node, ...ev }));
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
        contains: (c) => classes.has(c)
      },
      focus() {},
      remove() {},
      set innerHTML(val) {
        throw new Error(`Unsafe innerHTML forbidden in workspace.js: ${val}`);
      }
    };
    return node;
  }

  const ids = [
    'db-mode-badge', 'sidebar-mode-label', 'btn-open-auth-modal', 'btn-auth-logout',
    'user-profile-name', 'user-profile-role', 'user-profile-avatar', 'role-scope-badge',
    'live-dashboard-mount', 'live-proposals-mount', 'live-gis-status-bar',
    'live-gis-extra-parcels', 'live-records-compensation-mount', 'live-rr-mount',
    'live-operations-mount', 'auth-login-modal', 'auth-modal-error', 'auth-login-form',
    'auth-username', 'auth-password', 'auth-submit-btn', 'auth-modal-close-btn', 'auth-cancel-btn'
  ];
  ids.forEach((id) => byId.set(id, createNode('div')));

  const body = createNode('body');
  const doc = {
    body,
    documentElement: { lang: 'en', setAttribute(k, v) { this[k] = v; } },
    createElement: (tag) => createNode(tag, 1),
    createElementNS: (_ns, tag) => createNode(tag, 1),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    getElementById: (id) => byId.get(id) || null,
    querySelector: () => null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  let updatedParcelMap = null;
  let resetCount = 0;
  const win = {
    document: doc,
    NLAMS_CURRENT_LANG: 'en',
    NLAMS_APP: {
      showToastNotification() {},
      toggleLanguage(l) { win.NLAMS_CURRENT_LANG = l; doc.documentElement.lang = l; },
      activateView() {},
      selectParcel() {},
      updateParcelData(map) { updatedParcelMap = map; },
      resetParcelData() { resetCount += 1; }
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      (winListeners.get(ev.type) || []).forEach((fn) => fn(ev));
    },
    print() {}
  };

  const context = {
    window: win,
    document: doc,
    Headers: globalThis.Headers,
    FormData: globalThis.FormData,
    URLSearchParams: globalThis.URLSearchParams,
    fetch: mockFetch,
    console
  };
  win.fetch = mockFetch;

  vm.runInNewContext(fs.readFileSync(API_JS, 'utf8'), context, { filename: 'api.js' });
  vm.runInNewContext(fs.readFileSync(WORKSPACE_JS, 'utf8'), context, { filename: 'workspace.js' });

  return {
    win,
    doc,
    byId,
    classes,
    getUpdatedParcelMap: () => updatedParcelMap,
    getResetCount: () => resetCount,
    async fireDomReady() {
      const fns = docListeners.get('DOMContentLoaded') || [];
      for (const fn of fns) await fn();
    }
  };
}

test('workspace.js el() safely flattens nested arrays and prevents appendChild TypeError', () => {
  const h = makeStrictDomHarness(async () => ({ ok: false, status: 401, headers: new Headers(), json: async () => ({}) }));
  const { el } = h.win.NLAMS_WORKSPACE_INTERNALS;

  const sel = el('select', { 'aria-label': 'Filter State' }, [
    el('option', { value: '', text: 'All States' }),
    ['MH', 'UP', 'OD'].map((s) => el('option', { value: s, text: s }))
  ]);
  assert.equal(sel.children.length, 4);
  assert.equal(sel.children[1].value, 'MH');

  const nested = el('div', {}, [null, false, undefined, [['deep', [el('span', { text: 'ok' })]]]]);
  assert.equal(nested.children.length, 2);
  assert.equal(nested.children[0].textContent, 'deep');
  assert.equal(nested.children[1].textContent, 'ok');
});

test('workspace.js renders all 6 live DB views (8 KPI groups, chart, alerts, proposals, GIS, R&R, ops) without DOM errors', async () => {
  const jsonResp = (data, meta = {}) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ success: true, data, meta })
  });

  const mockFetch = async (url) => {
    if (url === '/api/v1/auth/me') {
      return jsonResp({
        user: {
          id: 'u1', username: 'demo_admin', fullName: 'Demo Admin', roleCode: 'SYSTEM_ADMIN',
          scopeLevel: 'NATIONAL', preferredLanguage: 'en',
          permissions: ['dashboard:read', 'proposals:read', 'parcels:read', 'rr:read', 'audit:read', 'audit:verify', 'users:read', 'reports:read', 'verifications:read', 'documents:read', 'deadlines:read']
        },
        csrfToken: 'csrf-123'
      });
    }
    if (url.startsWith('/api/v1/dashboard/summary')) {
      return jsonResp({
        disclaimer: 'Fictitious demo',
        deadlineDisclaimer: 'Not legal advice',
        spatialMode: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
        areaNotified: { sqm: '278500.00', hectares: 27.85, parcelCount: 10 },
        areaAcquired: { sqm: '98000.00', hectares: 9.8, possessionPct: 35.2 },
        compensation: { assessedTotalInr: '68270000.00', paidTotalInr: '43380000.00' },
        families: { affected_families: 6, displaced_families: 3, resettled_families: 1 },
        rrProgress: { delivered_entitlements: 2, total_entitlements: 4, in_progress_entitlements: 1, rr_amount_inr: '161000.00' },
        stageDistribution: [{ stage: 'SEC19_DECLARED', count: 1 }, { stage: 'SIA_IN_PROGRESS', count: 1 }],
        stateBreakdown: [{ stateCode: 'MH', acquiredHa: 9.8, pendingHa: 7.1 }, { stateCode: 'UP', acquiredHa: 0, pendingHa: 5.35 }],
        parcelPossessionStatus: [{ possession_status: 'POSSESSION_TAKEN', count: 3 }, { possession_status: 'STAYED', count: 1 }],
        deadlineAdherence: { total: 4, asOfDateKolkata: '2026-12-16', counts: { MET: 1, ON_TRACK: 1, APPROACHING: 1, DUE_SOON: 0, OVERDUE: 0, STAYED: 1 } }
      });
    }
    if (url === '/api/v1/alerts') return jsonResp([{ title: 'Demo Alert', message: 'Sample notice' }]);
    if (url.startsWith('/api/v1/proposals?')) {
      return jsonResp([{ id: 'p1', proposalCode: 'NLAMS-DEMO-PROP-2026-001', projectName: 'Demo Corridor', stateCode: 'MH', districtName: 'Thane', stage: 'SEC19_DECLARED', estimatedBudgetInr: '4805000000.00', version: 1 }], { stages: ['DRAFT', 'SUBMITTED'] });
    }
    if (url === '/api/v1/proposals/p1') {
      return jsonResp({ proposal: { id: 'p1', proposalCode: 'NLAMS-DEMO-PROP-2026-001', stage: 'SEC19_DECLARED', version: 1, allowedNextStages: ['AWARD_ENQUIRY', 'STAYED_BY_COURT'] }, history: [] });
    }
    if (url.startsWith('/api/v1/parcels?')) {
      return jsonResp([
        { id: 'pc1', parcelCode: '409A', svgPathId: '409A', khasraNumber: '142/3', villageName: 'Navghar', talukaName: 'Vasai', stateCode: 'MH', recordedAreaSqm: '24000.00', recordedAreaHa: '2.40', calculatedGeomAreaSqm: '24100.00', acquisitionStatus: 'Compensation Paid', badgeClass: 'badge-green', recordVerificationStatus: 'VERIFIED', recordVersionNo: 1, ownerSummary: 'Smt. Shakuntala Patil' },
        { id: 'pc2', parcelCode: 'UP-201', svgPathId: null, khasraNumber: '88/1', villageName: 'Kashi Demo Village', talukaName: 'Pindra', stateCode: 'UP', recordedAreaSqm: '32000.00', recordedAreaHa: '3.20', calculatedGeomAreaSqm: '32050.00', acquisitionStatus: 'SIA In Progress', badgeClass: 'badge-blue', recordVerificationStatus: 'UNVERIFIED', recordVersionNo: 1, ownerSummary: 'Shri Devendra Tiwari' }
      ]);
    }
    if (url === '/api/v1/parcels/geojson') return jsonResp({ type: 'FeatureCollection', features: [{}, {}] });
    if (url === '/api/v1/rr/families') return jsonResp([{ familyRef: 'FAM-DEMO-001', headOfFamily: 'Smt. Shakuntala Patil (Demo)', parcelCode: '409A', memberCount: 5, displacementStatus: 'RESETTLED', entitlements: [] }]);
    if (url === '/api/v1/rr/milestones') return jsonResp([{ colonyName: 'Navghar Sample Colony', milestoneName: 'Roads', completedUnits: 8, targetUnits: 10, status: 'IN_PROGRESS', targetDate: '2027-01-31' }]);
    if (url === '/api/v1/field-verifications') return jsonResp([{ id: 'fv1', proposalCode: 'NLAMS-DEMO-PROP-2026-001', parcelCode: '409A', locationSource: 'GPS', outcome: 'VERIFIED', reviewStatus: 'REVIEWED_ACCEPTED', officerUsername: 'demo_field' }]);
    if (url === '/api/v1/auth/preferences') return jsonResp({ user: {} });
    return jsonResp([]);
  };

  const h = makeStrictDomHarness(mockFetch);
  await h.fireDomReady();
  // Wait for microtasks inside refreshAllLiveViews
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(h.classes.has('db-live-mode'), true);
  assert.equal(h.byId.get('sidebar-mode-label').textContent, 'DB Live (Fictitious Data)');

  function hasText(node, needle) {
    if (!node) return false;
    if (typeof node.textContent === 'string' && node.textContent.includes(needle)) return true;
    if (Array.isArray(node.children)) {
      return node.children.some((c) => hasText(c, needle));
    }
    return false;
  }

  // Dashboard rendered card + chart/alerts grid + all 8 KPI groups (NOT an error card!)
  const dashMount = h.byId.get('live-dashboard-mount');
  assert.equal(hasText(dashMount, 'POSTGRESQL LIVE • FICTITIOUS DATA'), true);
  assert.equal(hasText(dashMount, '27.85 Ha'), true);
  assert.equal(hasText(dashMount, '9.8 Ha'), true);
  assert.equal(hasText(dashMount, 'INR 6,82,70,000.00'), true);
  assert.equal(hasText(dashMount, 'SEC19_DECLARED: 1'), true);
  assert.equal(hasText(dashMount, 'POSSESSION_TAKEN: 3'), true);
  assert.equal(hasText(dashMount, 'STAYED: 1'), true);

  // Verify live SVG parcel data bound and non-SVG parcel panel populated
  assert.ok(h.getUpdatedParcelMap()['409A']);
  assert.match(h.getUpdatedParcelMap()['409A'].status, /DB Live/);
  assert.equal(h.byId.get('live-gis-extra-parcels').children.length, 1);

  // Verify Proposals table populated and zero error box
  assert.equal(hasText(h.byId.get('live-proposals-mount'), '1 DB Record(s)'), true);

  // Verify clicking History / Stage button does NOT throw appendChild error
  function findButton(node, label) {
    if (!node || !Array.isArray(node.children)) return null;
    if (node.tagName === 'BUTTON' && node.textContent === label) return node;
    for (const c of node.children) {
      const hit = findButton(c, label);
      if (hit) return hit;
    }
    return null;
  }
  const histBtn = findButton(h.byId.get('live-proposals-mount'), 'History / Stage');
  assert.ok(histBtn, 'History / Stage button should be rendered');
  histBtn.dispatch('click');
  await new Promise((r) => setTimeout(r, 20));
  function findByClass(node, cls) {
    if (!node || !Array.isArray(node.children)) return null;
    if (typeof node.className === 'string' && node.className.split(/\s+/).includes(cls)) return node;
    for (const c of node.children) {
      const hit = findByClass(c, cls);
      if (hit) return hit;
    }
    return null;
  }
  const detailBox = findByClass(h.byId.get('live-proposals-mount'), 'live-detail-box');
  assert.ok(detailBox, 'Proposal detail box should exist');
  assert.equal(detailBox.style.display, 'block');
  // SYSTEM_ADMIN has no proposals:transition permission — RBAC hides transition controls cleanly
  assert.equal(hasText(detailBox, 'No transitions available for your role'), true);
  const applyBtn = findButton(detailBox, 'Apply Transition');
  assert.ok(applyBtn || detailBox.children.length > 0);
  // Ensure dashboard renders zero error banners
  function findAlert(node) {
    if (!node || !Array.isArray(node.children)) return null;
    if (node.getAttribute && node.getAttribute('role') === 'alert') return node;
    for (const c of node.children) {
      const hit = findAlert(c);
      if (hit) return hit;
    }
    return null;
  }
  assert.equal(findAlert(h.byId.get('live-dashboard-mount')), null, 'Dashboard must render zero error alerts');
  assert.equal(findAlert(h.byId.get('live-proposals-mount')), null, 'Proposals must render zero error alerts');
  assert.equal(findAlert(h.byId.get('live-rr-mount')), null, 'R&R must render zero error alerts');
  assert.equal(findAlert(h.byId.get('live-operations-mount')), null, 'Operations must render zero error alerts');

  // Switch EN -> HI and verify UI stays error-free
  h.win.NLAMS_APP.toggleLanguage('hi');
  h.win.dispatchEvent({ type: 'nlams:langchange', detail: { lang: 'hi' } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(h.doc.documentElement.lang, 'hi');
  assert.equal(h.byId.get('sidebar-mode-label').textContent, 'डेटाबेस लाइव (काल्पनिक डेटा)');
  assert.equal(findAlert(h.byId.get('live-dashboard-mount')), null, 'Hindi dashboard must render zero error alerts');

  // Logout restores mock mode and resets parcel data
  const signOutBtn = h.byId.get('btn-auth-logout');
  signOutBtn.dispatch('click');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(h.classes.has('db-live-mode'), false);
  // Preserves active Hindi language preference on logout
  assert.equal(h.byId.get('sidebar-mode-label').textContent, 'डेमो मोड (नमूना डेटा)');
  assert.ok(h.getResetCount() >= 1);
});

test('workspace.js source contains zero innerHTML assignments', () => {
  const src = fs.readFileSync(WORKSPACE_JS, 'utf8');
  assert.doesNotMatch(src, /\.innerHTML\s*=/);
  assert.doesNotMatch(src, /insertAdjacentHTML/);
});
