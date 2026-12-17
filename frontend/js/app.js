/**
 * National Land Acquisition & Management System (NLAMS)
 * Student Prototype — SIH26016 (Team SingularityX)
 * Frontend Application Logic (Mock Data Only)
 */

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  const activateView = initNavigation();
  const applyDemoRole = initRoleSimulation();
  initDashboardChart();
  initProposalWizard();
  const selectParcel = initGISMapViewer();
  initLandRecords(activateView, selectParcel);
  initReportsDemo();
  initHashRouting(activateView, selectParcel);
  initRolePickerModal(applyDemoRole);
  updateCurrentTimestamp();
  if (typeof setInterval === 'function') {
    setInterval(updateCurrentTimestamp, 1000);
  }
  if (typeof window !== 'undefined') {
    window.NLAMS_APP = {
      activateView,
      selectParcel,
      updateParcelData: selectParcel && selectParcel.updateParcelData,
      resetParcelData: selectParcel && selectParcel.resetParcelData,
      showToastNotification,
      toggleLanguage
    };
  }
});

/* ==========================================================================
   1. Accessibility & Language Toggles
   ========================================================================== */
function initAccessibility() {
  let baseSize = 14;

  const btnDecrease = document.getElementById('btn-font-decrease');
  const btnReset = document.getElementById('btn-font-reset');
  const btnIncrease = document.getElementById('btn-font-increase');
  const btnContrast = document.getElementById('btn-contrast-toggle');
  const langEn = document.getElementById('lang-en');
  const langHi = document.getElementById('lang-hi');

  if (btnDecrease) {
    btnDecrease.addEventListener('click', () => {
      if (baseSize > 12) {
        baseSize -= 1;
        document.documentElement.style.fontSize = baseSize + 'px';
      }
    });
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => {
      baseSize = 14;
      document.documentElement.style.fontSize = '14px';
    });
  }

  if (btnIncrease) {
    btnIncrease.addEventListener('click', () => {
      if (baseSize < 18) {
        baseSize += 1;
        document.documentElement.style.fontSize = baseSize + 'px';
      }
    });
  }

  if (btnContrast) {
    btnContrast.addEventListener('click', () => {
      document.body.classList.toggle('high-contrast');
      const isHigh = document.body.classList.contains('high-contrast');
      btnContrast.setAttribute('aria-pressed', isHigh);
      btnContrast.title = isHigh ? "Switch to Normal Mode" : "Switch to High Contrast Mode";
    });
  }

  if (langEn && langHi) {
    langEn.addEventListener('click', () => {
      langEn.classList.add('active');
      langHi.classList.remove('active');
      toggleLanguage('en');
    });
    langHi.addEventListener('click', () => {
      langHi.classList.add('active');
      langEn.classList.remove('active');
      toggleLanguage('hi');
    });
  }
}

function toggleLanguage(lang) {
  const safeLang = lang === 'hi' ? 'hi' : 'en';
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = safeLang;
    if (typeof document.documentElement.setAttribute === 'function') {
      document.documentElement.setAttribute('lang', safeLang);
    }
  }
  const elements = document.querySelectorAll('[data-en][data-hi]');
  elements.forEach(el => {
    el.textContent = safeLang === 'hi' ? el.getAttribute('data-hi') : el.getAttribute('data-en');
  });
  // Preserve active view title & breadcrumb instead of reverting to Dashboard's static data-en/data-hi
  if (typeof document !== 'undefined' && typeof document.querySelector === 'function') {
    const activePanel = document.querySelector('.view-panel.active');
    if (activePanel && activePanel.id && VIEW_TITLES[activePanel.id]) {
      const localized = VIEW_TITLES[activePanel.id][safeLang];
      const titleEl = document.getElementById('page-main-title');
      const crumbEl = document.getElementById('breadcrumb-current-text');
      if (titleEl) titleEl.textContent = localized.title;
      if (crumbEl) crumbEl.textContent = localized.crumb;
    }
  }
  if (typeof window !== 'undefined') {
    window.NLAMS_CURRENT_LANG = safeLang;
    if (typeof window.CustomEvent === 'function' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new window.CustomEvent('nlams:langchange', { detail: { lang: safeLang } }));
    }
  }
}

function updateCurrentTimestamp() {
  const tsElement = document.getElementById('live-timestamp');
  if (tsElement) {
    const now = new Date();
    const options = { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric', 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit', 
      hour12: false,
      timeZone: 'Asia/Kolkata'
    };
    tsElement.textContent = now.toLocaleString('en-IN', options) + ' IST';
  }
}

/* ==========================================================================
   2. Navigation & View Routing
   ========================================================================== */
const HASH_TO_VIEW = {
  '#dashboard': 'view-dashboard',
  '#proposals': 'view-proposals',
  '#gis': 'view-gis',
  '#records': 'view-records',
  '#rr': 'view-rr',
  '#reports': 'view-reports',
  '#public-ref': 'view-public-ref'
};

const VIEW_TO_HASH = {
  'view-dashboard': '#dashboard',
  'view-proposals': '#proposals',
  'view-gis': '#gis',
  'view-records': '#records',
  'view-rr': '#rr',
  'view-reports': '#reports',
  'view-public-ref': '#public-ref'
};

const VIEW_TITLES = {
  'view-dashboard': { en: { title: 'Executive Overview Dashboard', crumb: 'Dashboard' }, hi: { title: 'कार्यकारी डैशबोर्ड', crumb: 'डैशबोर्ड' } },
  'view-proposals': { en: { title: 'Land Acquisition Proposals (RFCTLARR 2013)', crumb: 'Proposals' }, hi: { title: 'भूमि अधिग्रहण प्रस्ताव (RFCTLARR 2013)', crumb: 'प्रस्ताव' } },
  'view-gis': { en: { title: 'GIS Spatial Tracking & Cadastral Cadastre', crumb: 'GIS Map' }, hi: { title: 'जीआईएस स्थानिक मानचित्र', crumb: 'जीआईएस मानचित्र' } },
  'view-records': { en: { title: 'Digital Land Records (RoR & Khasra Registry)', crumb: 'Land Records' }, hi: { title: 'डिजिटल भू-अभिलेख एवं मुआवज़ा', crumb: 'भू-अभिलेख' } },
  'view-rr': { en: { title: 'Rehabilitation & Resettlement (R&R) Monitoring', crumb: 'R&R Tracking' }, hi: { title: 'पुनर्वास एवं पुनर्स्थापन (R&R) ट्रैकिंग', crumb: 'पुनर्वास ट्रैकिंग' } },
  'view-reports': { en: { title: 'Statutory Reports & Gazette Notifications', crumb: 'Reports' }, hi: { title: 'रिपोर्ट्स, सत्यापन एवं ऑडिट', crumb: 'रिपोर्ट्स एवं गजट' } },
  'view-public-ref': { en: { title: 'Public Reference Projects (Research Layer)', crumb: 'Public Reference' }, hi: { title: 'सार्वजनिक संदर्भ परियोजनाएं (शोध परत)', crumb: 'सार्वजनिक संदर्भ' } }
};

function initNavigation() {
  const navLinks = document.querySelectorAll('.nav-link[data-target]');
  const views = document.querySelectorAll('.view-panel');
  const breadcrumbCurrent = document.getElementById('breadcrumb-current-text');
  const pageMainTitle = document.getElementById('page-main-title');

  function activateView(targetId, options = {}) {
    if (!VIEW_TITLES[targetId]) return false;

    navLinks.forEach(l => {
      l.classList.toggle('active', l.getAttribute('data-target') === targetId);
    });

    views.forEach(v => {
      v.classList.toggle('active', v.id === targetId);
    });

    const activeLang = (typeof window !== 'undefined' && window.NLAMS_CURRENT_LANG === 'hi') ? 'hi' : 'en';
    const localized = VIEW_TITLES[targetId][activeLang];
    if (pageMainTitle) pageMainTitle.textContent = localized.title;
    if (breadcrumbCurrent) breadcrumbCurrent.textContent = localized.crumb;

    if (options.updateHash !== false && VIEW_TO_HASH[targetId] && typeof window !== 'undefined' && window.history && typeof window.history.replaceState === 'function') {
      const nextHash = options.parcelId && targetId === 'view-gis'
        ? `${VIEW_TO_HASH[targetId]}?parcel=${encodeURIComponent(options.parcelId)}`
        : VIEW_TO_HASH[targetId];
      window.history.replaceState(null, '', nextHash);
    }

    if (options.scroll !== false && typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return true;
  }

  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('data-target');
      activateView(targetId, { updateHash: true });
    });
  });

  return activateView;
}

function resolveHashTarget(rawHash) {
  if (!rawHash) return null;
  const [baseHash, query] = String(rawHash).split('?');
  const targetId = HASH_TO_VIEW[baseHash];
  if (!targetId) return null;
  let parcelId = null;
  if (query) {
    const params = new URLSearchParams(query);
    parcelId = params.get('parcel');
  }
  return { targetId, parcelId };
}

function initHashRouting(activateView, selectParcel) {
  if (typeof activateView !== 'function') return;

  // Bind non-sidebar hash links (breadcrumbs, footer links, excluding .nav-link and .view-gis-link)
  const hashLinks = document.querySelectorAll('a[href^="#"]');
  hashLinks.forEach(anchor => {
    if (anchor.classList.contains('nav-link') || anchor.classList.contains('view-gis-link')) {
      return;
    }
    const href = anchor.getAttribute('href');
    if (!HASH_TO_VIEW[href]) return;

    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      activateView(HASH_TO_VIEW[href], { updateHash: true });
    });
  });

  function applyCurrentHash() {
    const currentHash = (typeof window !== 'undefined' && window.location) ? window.location.hash : '';
    const resolved = resolveHashTarget(currentHash);
    if (!resolved) return;
    activateView(resolved.targetId, { updateHash: false, scroll: false });
    if (resolved.targetId === 'view-gis' && resolved.parcelId && typeof selectParcel === 'function') {
      selectParcel(resolved.parcelId);
    }
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('hashchange', applyCurrentHash);
  }
  applyCurrentHash();
}

/* ==========================================================================
   3. Demo Role Simulator (UI Labels Only — No Auth or RBAC)
   ========================================================================== */
function initRoleSimulation() {
  const roleSelect = document.getElementById('role-simulator-select');
  const userName = document.getElementById('user-profile-name');
  const userRole = document.getElementById('user-profile-role');
  const userAvatar = document.getElementById('user-profile-avatar');
  const roleScopeBadge = document.getElementById('role-scope-badge');

  const roleProfiles = {
    'central': {
      name: 'Demo Central User',
      initials: 'DC',
      role: 'Central Role (Demo View)',
      scope: 'Demo Scope: All States (Mock Data)'
    },
    'state': {
      name: 'Demo State User',
      initials: 'DS',
      role: 'State Role (Demo — Maharashtra)',
      scope: 'Demo Scope: Maharashtra (Mock Data)'
    },
    'district': {
      name: 'Demo District User',
      initials: 'DD',
      role: 'District Role (Demo — Thane)',
      scope: 'Demo Scope: Thane & Palghar (Mock Data)'
    }
  };

  function applyRole(roleKey) {
    const validKey = roleProfiles[roleKey] ? roleKey : 'central';
    const selected = roleProfiles[validKey];

    if (roleSelect) roleSelect.value = validKey;
    if (userName) userName.textContent = selected.name;
    if (userRole) userRole.textContent = selected.role;
    if (userAvatar) userAvatar.textContent = selected.initials;
    if (roleScopeBadge) roleScopeBadge.textContent = selected.scope;

    showToastNotification(`Switched demo view to: ${selected.name}`);
  }

  if (roleSelect) {
    roleSelect.addEventListener('change', () => {
      applyRole(roleSelect.value);
    });
  }

  return applyRole;
}

function showToastNotification(message) {
  const toast = document.createElement('div');
  toast.style.position = 'fixed';
  toast.style.bottom = '24px';
  toast.style.right = '24px';
  toast.style.backgroundColor = '#FFFFFF';
  toast.style.color = '#1C252E';
  toast.style.borderLeft = '4px solid #C45F43';
  toast.style.border = '1px solid rgba(182, 166, 146, 0.35)';
  toast.style.borderLeftWidth = '4px';
  toast.style.borderLeftColor = '#C45F43';
  toast.style.padding = '14px 20px';
  toast.style.borderRadius = '12px';
  toast.style.fontSize = '13px';
  toast.style.fontFamily = 'Plus Jakarta Sans, sans-serif';
  toast.style.fontWeight = '600';
  toast.style.boxShadow = '0 8px 24px -4px rgba(45, 35, 25, 0.12), 0 20px 40px -8px rgba(45, 35, 25, 0.08)';
  toast.style.zIndex = '99999';
  toast.style.display = 'flex';
  toast.style.alignItems = 'center';
  toast.style.gap = '8px';
  const iconSpan = document.createElement('span');
  iconSpan.style.color = '#C45F43';
  iconSpan.style.fontSize = '16px';
  iconSpan.textContent = '📜';

  const messageSpan = document.createElement('span');
  messageSpan.textContent = String(message ?? '');

  toast.append(iconSpan, messageSpan);

  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.35s ease';
    setTimeout(() => toast.remove(), 350);
  }, 3200);
}

/* ==========================================================================
   4. State-wise Acquisition Progress Chart (Artisan Watercolor & Storytelling)
   ========================================================================== */
const STATE_ACQUISITION_DATA = [
  { state: 'Maharashtra', acquired: 34200, pending: 12800, narrative: 'Western Freight Corridor • Vasai-Palghar' },
  { state: 'Uttar Pradesh', acquired: 28900, pending: 15400, narrative: 'Ganga Expressway • Purvanchal Links' },
  { state: 'Gujarat', acquired: 22600, pending: 7900, narrative: 'Coastal Economic Zone • Bharuch-Surat' },
  { state: 'Odisha', acquired: 12720, pending: 8300, narrative: 'Greenfield Mineral Corridor • Sambalpur' }
];

function computeDashboardSummary(data) {
  const totalAcquired = data.reduce((sum, item) => sum + item.acquired, 0);
  const totalPending = data.reduce((sum, item) => sum + item.pending, 0);
  const totalNotified = totalAcquired + totalPending;
  const possessionPct = totalNotified > 0
    ? ((totalAcquired / totalNotified) * 100).toFixed(1)
    : '0.0';

  return {
    totalAcquired,
    totalPending,
    totalNotified,
    possessionPct
  };
}

function syncDashboardKpis(summary) {
  const notifiedEl = document.getElementById('kpi-total-notified');
  const acquiredEl = document.getElementById('kpi-total-acquired');
  const pctEl = document.getElementById('kpi-possession-pct');
  const storyAcquiredEl = document.getElementById('story-total-acquired');

  if (notifiedEl) {
    notifiedEl.textContent = `${summary.totalNotified.toLocaleString('en-IN')} Ha`;
  }
  if (acquiredEl) {
    acquiredEl.textContent = `${summary.totalAcquired.toLocaleString('en-IN')} Ha`;
  }
  if (pctEl) {
    pctEl.textContent = `🌳 ${summary.possessionPct}% Possession Handover`;
  }
  if (storyAcquiredEl) {
    storyAcquiredEl.textContent = `${summary.totalAcquired.toLocaleString('en-IN')} Hectares`;
  }
}

function initDashboardChart() {
  const chartData = STATE_ACQUISITION_DATA;
  syncDashboardKpis(computeDashboardSummary(chartData));

  const svg = document.getElementById('svg-state-chart');
  const tooltip = document.getElementById('chart-tooltip');
  if (!svg) return;

  const maxVal = 50000;
  const svgWidth = 620;
  const svgHeight = 275;
  const margin = { top: 38, right: 25, bottom: 55, left: 65 };
  const innerWidth = svgWidth - margin.left - margin.right;
  const innerHeight = svgHeight - margin.top - margin.bottom;

  // Clear existing
  svg.textContent = '';

  // SVG Namespace
  const ns = "http://www.w3.org/2000/svg";

  // Create Defs for Watercolor Gradients & Filters
  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    <!-- Watercolor Turbulence Filter for Organic Edges -->
    <filter id="artisan-watercolor" x="-8%" y="-8%" width="116%" height="116%">
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G"/>
    </filter>

    <!-- Acquired Land: Deep Indigo into Forest Green Watercolor Wash -->
    <linearGradient id="grad-acquired-wash" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1C2B39" stop-opacity="0.95"/>
      <stop offset="60%" stop-color="#244633" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#38634B" stop-opacity="0.82"/>
    </linearGradient>

    <!-- Pending Land: Terracotta into Warm Ochre Watercolor Wash -->
    <linearGradient id="grad-pending-wash" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#C45F43" stop-opacity="0.92"/>
      <stop offset="55%" stop-color="#DE7D63" stop-opacity="0.85"/>
      <stop offset="100%" stop-color="#D2832C" stop-opacity="0.80"/>
    </linearGradient>

    <!-- Subtle Deckle Shadow -->
    <filter id="bar-shadow" x="-10%" y="-5%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#2D2214" flood-opacity="0.08"/>
    </filter>
  `;
  svg.appendChild(defs);

  // Y-axis grid lines with warm paper ink color
  const yTicks = [0, 10000, 20000, 30000, 40000, 50000];
  yTicks.forEach(tick => {
    const y = margin.top + innerHeight - (tick / maxVal) * innerHeight;

    // Gridline
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', margin.left);
    line.setAttribute('x2', margin.left + innerWidth);
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    line.setAttribute('stroke', '#E8E1D5');
    line.setAttribute('stroke-dasharray', tick === 0 ? 'none' : '4 4');
    line.setAttribute('stroke-width', '1');
    svg.appendChild(line);

    // Y-axis Label
    const text = document.createElementNS(ns, 'text');
    text.setAttribute('x', margin.left - 12);
    text.setAttribute('y', y + 4);
    text.setAttribute('text-anchor', 'end');
    text.setAttribute('font-family', 'Plus Jakarta Sans, sans-serif');
    text.setAttribute('font-size', '11');
    text.setAttribute('font-weight', '500');
    text.setAttribute('fill', '#6E7E8F');
    text.textContent = tick === 0 ? '0' : (tick / 1000) + 'k Ha';
    svg.appendChild(text);
  });

  // Groups for Bars
  const groupWidth = innerWidth / chartData.length;
  const barWidth = 30;
  const barGap = 8;

  chartData.forEach((d, i) => {
    const groupX = margin.left + i * groupWidth + (groupWidth - (barWidth * 2 + barGap)) / 2;

    // 1. Acquired Bar (Watercolor Indigo-Forest)
    const acqHeight = Math.max(8, (d.acquired / maxVal) * innerHeight);
    const acqY = margin.top + innerHeight - acqHeight;

    const rectAcq = document.createElementNS(ns, 'rect');
    rectAcq.setAttribute('x', groupX);
    rectAcq.setAttribute('y', acqY);
    rectAcq.setAttribute('width', barWidth);
    rectAcq.setAttribute('height', acqHeight);
    rectAcq.setAttribute('fill', 'url(#grad-acquired-wash)');
    rectAcq.setAttribute('filter', 'url(#artisan-watercolor)');
    rectAcq.setAttribute('rx', '7');
    rectAcq.setAttribute('class', 'chart-bar');
    rectAcq.setAttribute('data-state', d.state);
    rectAcq.setAttribute('data-type', 'Acquired & Possessed');
    rectAcq.setAttribute('data-value', d.acquired.toLocaleString('en-IN') + ' Ha');
    rectAcq.setAttribute('data-note', d.narrative);

    // Hand-drawn Seedling Motif above Acquired Bar
    const seedling = document.createElementNS(ns, 'path');
    seedling.setAttribute('d', `M ${groupX + 10} ${acqY - 4} c 0 -5 5 -8 7 -8 c 0 3 -2 7 -5 8 m -2 0 c 0 -4 -4 -6 -6 -6 c 0 3 2 5 4 6`);
    seedling.setAttribute('stroke', '#244633');
    seedling.setAttribute('stroke-width', '1.3');
    seedling.setAttribute('fill', '#DCE7DF');
    seedling.setAttribute('stroke-linecap', 'round');

    // 2. Pending Bar (Watercolor Terracotta-Ochre)
    const penHeight = Math.max(8, (d.pending / maxVal) * innerHeight);
    const penY = margin.top + innerHeight - penHeight;

    const rectPen = document.createElementNS(ns, 'rect');
    rectPen.setAttribute('x', groupX + barWidth + barGap);
    rectPen.setAttribute('y', penY);
    rectPen.setAttribute('width', barWidth);
    rectPen.setAttribute('height', penHeight);
    rectPen.setAttribute('fill', 'url(#grad-pending-wash)');
    rectPen.setAttribute('filter', 'url(#artisan-watercolor)');
    rectPen.setAttribute('rx', '7');
    rectPen.setAttribute('class', 'chart-bar');
    rectPen.setAttribute('data-state', d.state);
    rectPen.setAttribute('data-type', 'Statutory Clearance / Hearings');
    rectPen.setAttribute('data-value', d.pending.toLocaleString('en-IN') + ' Ha');
    rectPen.setAttribute('data-note', d.narrative);

    // Hand-drawn Compass/Marker Motif above Pending Bar
    const marker = document.createElementNS(ns, 'circle');
    marker.setAttribute('cx', groupX + barWidth + barGap + barWidth / 2);
    marker.setAttribute('cy', penY - 7);
    marker.setAttribute('r', '3');
    marker.setAttribute('stroke', '#C45F43');
    marker.setAttribute('stroke-width', '1.3');
    marker.setAttribute('fill', '#F8E3DD');

    // State Name (Serif font)
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', groupX + barWidth + barGap / 2);
    label.setAttribute('y', margin.top + innerHeight + 20);
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('font-family', 'Lora, Georgia, serif');
    label.setAttribute('font-size', '12.5');
    label.setAttribute('font-weight', '700');
    label.setAttribute('fill', '#1C252E');
    label.textContent = d.state;

    // Narrative percentage badge
    const pct = Math.round((d.acquired / (d.acquired + d.pending)) * 100);
    const subLabel = document.createElementNS(ns, 'text');
    subLabel.setAttribute('x', groupX + barWidth + barGap / 2);
    subLabel.setAttribute('y', margin.top + innerHeight + 36);
    subLabel.setAttribute('text-anchor', 'middle');
    subLabel.setAttribute('font-family', 'Plus Jakarta Sans, sans-serif');
    subLabel.setAttribute('font-size', '10.5');
    subLabel.setAttribute('font-weight', '700');
    subLabel.setAttribute('fill', '#244633');
    subLabel.textContent = `🌱 ${pct}% Settled`;

    svg.appendChild(rectAcq);
    svg.appendChild(seedling);
    svg.appendChild(rectPen);
    svg.appendChild(marker);
    svg.appendChild(label);
    svg.appendChild(subLabel);
  });

  // Attach hover tooltips with tactile paper styling
  const bars = svg.querySelectorAll('.chart-bar');
  bars.forEach(bar => {
    bar.addEventListener('mousemove', (e) => {
      const state = bar.getAttribute('data-state');
      const type = bar.getAttribute('data-type');
      const val = bar.getAttribute('data-value');
      const note = bar.getAttribute('data-note');

      if (tooltip) {
        tooltip.style.display = 'block';
        tooltip.textContent = '';

        const headerDiv = document.createElement('div');
        headerDiv.style.fontFamily = 'Lora, serif';
        headerDiv.style.fontSize = '13.5px';
        headerDiv.style.fontWeight = '700';
        headerDiv.style.color = '#1C2B39';
        headerDiv.style.marginBottom = '3px';
        headerDiv.style.display = 'flex';
        headerDiv.style.alignItems = 'center';
        headerDiv.style.gap = '6px';

        const stateSpan = document.createElement('span');
        stateSpan.textContent = `📍 ${state || ''}`;
        headerDiv.appendChild(stateSpan);

        const typeDiv = document.createElement('div');
        typeDiv.style.fontSize = '11px';
        typeDiv.style.color = '#6E7E8F';
        typeDiv.style.marginBottom = '2px';
        typeDiv.textContent = `${type || ''}:`;

        const valDiv = document.createElement('div');
        valDiv.style.fontSize = '15px';
        valDiv.style.fontWeight = '800';
        valDiv.style.color = '#C45F43';
        valDiv.style.marginBottom = '4px';
        valDiv.textContent = val || '';

        const noteDiv = document.createElement('div');
        noteDiv.style.fontSize = '10.5px';
        noteDiv.style.color = '#485664';
        noteDiv.style.borderTop = '1px dashed #D2C6B6';
        noteDiv.style.paddingTop = '4px';
        noteDiv.textContent = note || '';

        tooltip.append(headerDiv, typeDiv, valDiv, noteDiv);

        const rect = svg.getBoundingClientRect();
        tooltip.style.left = (e.clientX - rect.left + 16) + 'px';
        tooltip.style.top = (e.clientY - rect.top - 24) + 'px';
      }
    });

    bar.addEventListener('mouseleave', () => {
      if (tooltip) tooltip.style.display = 'none';
    });
  });
}

/* ==========================================================================
   5. Prompt 3: Proposal Submission Multi-Step Form
   ========================================================================== */
const PROPOSAL_DRAFT_STORAGE_KEY = 'nlams_demo_proposal_draft_v1';
const PROPOSAL_DRAFT_ID = 'NLAMS-DEMO-DRAFT-2026-001';

function getSafeLocalStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function initProposalWizard() {
  const steps = [
    document.getElementById('step-panel-1'),
    document.getElementById('step-panel-2'),
    document.getElementById('step-panel-3'),
    document.getElementById('step-panel-4')
  ];

  const stepNavItems = document.querySelectorAll('.step-item');
  const wizardAlert = document.getElementById('proposal-wizard-alert');
  const draftBanner = document.getElementById('proposal-draft-status');
  let currentStep = 1;

  function showWizardAlert(message) {
    if (!wizardAlert) return;
    wizardAlert.textContent = message;
    wizardAlert.style.display = 'block';
  }

  function clearWizardAlert() {
    if (!wizardAlert) return;
    wizardAlert.textContent = '';
    wizardAlert.style.display = 'none';
  }

  function showDraftBanner(message) {
    if (!draftBanner) return;
    draftBanner.textContent = message;
    draftBanner.style.display = 'block';
  }

  function clearDraftBanner() {
    if (!draftBanner) return;
    draftBanner.textContent = '';
    draftBanner.style.display = 'none';
  }

  function showStep(stepNum) {
    if (stepNum < 1 || stepNum > 4) return;
    currentStep = stepNum;
    clearWizardAlert();

    // Update panels
    steps.forEach((panel, idx) => {
      if (panel) {
        panel.classList.toggle('active', idx + 1 === currentStep);
      }
    });

    // Update stepper header & ARIA state
    stepNavItems.forEach((btn, idx) => {
      const btnStep = idx + 1;
      btn.classList.remove('active', 'completed');
      const isActive = btnStep === currentStep;
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) {
        btn.classList.add('active');
      } else if (btnStep < currentStep) {
        btn.classList.add('completed');
      }
    });
  }

  function validateStep(stepNum) {
    if (stepNum === 1) {
      const projName = document.getElementById('prop-project-name');
      const ministry = document.getElementById('prop-sponsoring-ministry');
      const state = document.getElementById('prop-state');
      const budget = document.getElementById('prop-budget');
      const district = document.getElementById('prop-district');

      if (projName && !projName.value.trim()) {
        showWizardAlert('Step 1: Please enter the Project Name before proceeding.');
        projName.focus();
        return false;
      }
      if (ministry && !ministry.value) {
        showWizardAlert('Step 1: Please select a Sponsoring Ministry before proceeding.');
        ministry.focus();
        return false;
      }
      if (state && !state.value) {
        showWizardAlert('Step 1: Please select a State before proceeding.');
        state.focus();
        return false;
      }
      if (budget) {
        const budgetVal = Number.parseFloat(budget.value);
        if (!budget.value.trim() || Number.isNaN(budgetVal) || budgetVal <= 0) {
          showWizardAlert('Step 1: Please enter a valid Estimated Budget greater than 0.');
          budget.focus();
          return false;
        }
      }
      if (district && !district.value) {
        showWizardAlert('Step 1: Please select a District (CALA Jurisdiction).');
        district.focus();
        return false;
      }
      return true;
    }

    if (stepNum === 2) {
      const numericFields = [
        { id: 'prop-agri-area', label: 'Agricultural Private Land' },
        { id: 'prop-govt-area', label: 'Government / Revenue Land' },
        { id: 'prop-forest-area', label: 'Forest Land' },
        { id: 'prop-plots-count', label: 'Total Khasra / Survey Plots Affected' }
      ];
      for (const field of numericFields) {
        const el = document.getElementById(field.id);
        if (!el) continue;
        const val = Number(el.value);
        if (el.value.trim() === '' || Number.isNaN(val) || val < 0) {
          showWizardAlert(`Step 2: ${field.label} must be 0 or greater.`);
          el.focus();
          return false;
        }
      }
      return true;
    }

    if (stepNum === 3) {
      const totalPafEl = document.getElementById('prop-paf-total');
      const scstPafEl = document.getElementById('prop-scst-paf');
      const totalPaf = totalPafEl ? Number(totalPafEl.value) : 0;
      const scstPaf = scstPafEl ? Number(scstPafEl.value) : 0;

      if (totalPafEl && (totalPafEl.value.trim() === '' || Number.isNaN(totalPaf) || totalPaf < 0)) {
        showWizardAlert('Step 3: Total Project Affected Families (PAFs) must be 0 or greater.');
        totalPafEl.focus();
        return false;
      }
      if (scstPafEl && (scstPafEl.value.trim() === '' || Number.isNaN(scstPaf) || scstPaf < 0)) {
        showWizardAlert('Step 3: SC / ST Affected Families must be 0 or greater.');
        scstPafEl.focus();
        return false;
      }
      if (totalPafEl && scstPafEl && scstPaf > totalPaf) {
        showWizardAlert('Step 3: SC / ST Affected Families cannot exceed Total PAFs.');
        scstPafEl.focus();
        return false;
      }
      return true;
    }

    return true;
  }

  function handleStepNext(fromStep) {
    if (!validateStep(fromStep)) return false;
    showStep(fromStep + 1);
    return true;
  }

  // Stepper Header click navigation (prevent skipping forward past invalid steps)
  stepNavItems.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const targetStep = idx + 1;
      if (targetStep <= currentStep) {
        showStep(targetStep);
        return;
      }
      for (let s = currentStep; s < targetStep; s += 1) {
        if (!validateStep(s)) return;
      }
      showStep(targetStep);
    });
  });

  // Next and Prev Buttons
  const form = document.getElementById('proposal-master-form');
  const btnNext1 = document.getElementById('btn-step1-next');
  const btnNext2 = document.getElementById('btn-step2-next');
  const btnNext3 = document.getElementById('btn-step3-next');

  const btnPrev2 = document.getElementById('btn-step2-prev');
  const btnPrev3 = document.getElementById('btn-step3-prev');
  const btnPrev4 = document.getElementById('btn-step4-prev');
  const btnCancel = document.getElementById('btn-proposal-cancel');

  if (btnNext1) btnNext1.addEventListener('click', () => handleStepNext(1));
  if (btnNext2) btnNext2.addEventListener('click', () => handleStepNext(2));
  if (btnNext3) btnNext3.addEventListener('click', () => handleStepNext(3));

  if (btnPrev2) btnPrev2.addEventListener('click', () => showStep(1));
  if (btnPrev3) btnPrev3.addEventListener('click', () => showStep(2));
  if (btnPrev4) btnPrev4.addEventListener('click', () => showStep(3));

  function serializeDraftFields() {
    const fieldIds = [
      'prop-project-name',
      'prop-sponsoring-ministry',
      'prop-state',
      'prop-budget',
      'prop-district',
      'prop-public-purpose',
      'prop-agri-area',
      'prop-govt-area',
      'prop-forest-area',
      'prop-plots-count',
      'prop-paf-total',
      'prop-scst-paf',
      'prop-rr-colony'
    ];
    const fields = {};
    fieldIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) fields[id] = el.value;
    });
    const acqChecked = document.querySelector('input[name="acq-category"]:checked');
    const urgencyChecked = document.querySelector('input[name="urgency-clause"]:checked');
    if (acqChecked) fields.acqCategory = acqChecked.value;
    if (urgencyChecked) fields.urgencyClause = urgencyChecked.value;

    return {
      draftId: PROPOSAL_DRAFT_ID,
      isDemoMock: true,
      savedAt: new Date().toISOString(),
      currentStep,
      fields
    };
  }

  function restoreDraftFromStorage() {
    const storage = getSafeLocalStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(PROPOSAL_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.fields) return;
      Object.entries(parsed.fields).forEach(([key, val]) => {
        if (key === 'acqCategory') {
          const radio = document.querySelector(`input[name="acq-category"][value="${val}"]`);
          if (radio) radio.checked = true;
        } else if (key === 'urgencyClause') {
          const radio = document.querySelector(`input[name="urgency-clause"][value="${val}"]`);
          if (radio) radio.checked = true;
        } else {
          const el = document.getElementById(key);
          if (el) el.value = String(val);
        }
      });
      showDraftBanner(`Local Demo Draft restored (${parsed.draftId || PROPOSAL_DRAFT_ID}) — browser mock storage only, file uploads not stored.`);
    } catch {
      storage.removeItem(PROPOSAL_DRAFT_STORAGE_KEY);
    }
  }

  function clearStoredDraft() {
    const storage = getSafeLocalStorage();
    if (storage) {
      storage.removeItem(PROPOSAL_DRAFT_STORAGE_KEY);
    }
    clearDraftBanner();
  }

  if (btnCancel) {
    btnCancel.addEventListener('click', () => {
      if (confirm('Are you sure you want to cancel? Any unsaved proposal data and local demo draft will be reset.')) {
        if (form) form.reset();
        clearStoredDraft();
        showStep(1);
      }
    });
  }

  let demoProposalSequence = 1;

  if (form) {
    form.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (currentStep < 4) {
        e.preventDefault();
        handleStepNext(currentStep);
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (currentStep < 4) {
        handleStepNext(currentStep);
        return;
      }
      for (let s = 1; s <= 3; s += 1) {
        if (!validateStep(s)) {
          showStep(s);
          validateStep(s);
          return;
        }
      }
      if (typeof window !== 'undefined' && typeof window.NLAMS_PROPOSAL_DB_SUBMIT === 'function') {
        window.NLAMS_PROPOSAL_DB_SUBMIT().then((saved) => {
          if (saved) {
            clearStoredDraft();
            showStep(1);
            form.reset();
          }
        });
        return;
      }
      const refNo = `NLAMS-DEMO-PROP-2026-${String(demoProposalSequence).padStart(3, '0')}`;
      demoProposalSequence += 1;
      clearStoredDraft();
      alert(`Demo Proposal Recorded Locally (Mock Only)\n\nDemo Reference ID: ${refNo}\nPrototype Notice: Simulated submission only — not forwarded to any government authority.`);
      showToastNotification(`Demo Proposal ${refNo} Recorded (Mock).`);
      showStep(1);
      form.reset();
    });
  }

  // Save Local Demo Draft button
  const btnSaveDraft = document.getElementById('btn-proposal-draft');
  if (btnSaveDraft) {
    btnSaveDraft.addEventListener('click', () => {
      const payload = serializeDraftFields();
      const storage = getSafeLocalStorage();
      if (storage) {
        storage.setItem(PROPOSAL_DRAFT_STORAGE_KEY, JSON.stringify(payload));
      }
      showDraftBanner(`Local Demo Draft saved (${PROPOSAL_DRAFT_ID}) — stored in browser only, not submitted to any server.`);
      showToastNotification(`Demo draft saved locally: ${PROPOSAL_DRAFT_ID}`);
    });
  }

  restoreDraftFromStorage();
}

/* ==========================================================================
   6. Prompt 4: GIS Spatial Tracking Viewer & Interactive Cadastral Parcels
   ========================================================================== */
function initGISMapViewer() {
  const popupCard = document.getElementById('gis-parcel-popup');
  const popupClose = document.getElementById('popup-close-btn');
  const polygons = document.querySelectorAll('.parcel-polygon');

  if (popupCard) {
    popupCard.style.display = 'none';
  }

  // Popup fields
  const pId = document.getElementById('pop-parcel-id');
  const pStatus = document.getElementById('pop-status');
  const pArea = document.getElementById('pop-area');
  const pKhasra = document.getElementById('pop-khasra');
  const pVillage = document.getElementById('pop-village');
  const pOwner = document.getElementById('pop-owner');
  const pAmount = document.getElementById('pop-amount');

  // Parcel default mock database (overridden dynamically when authenticated DB mode loads)
  const defaultParcelDatabase = {
    '409A': {
      status: 'Compensation Paid',
      badgeClass: 'badge-green',
      area: '2.4 Hectares',
      khasra: '142/3',
      village: 'Navghar (Taluka: Vasai)',
      owner: 'Smt. Shakuntala Patil & 2 Others',
      amount: '₹ 1,48,20,000'
    },
    '409B': {
      status: 'Sec 19 Notice Issued',
      badgeClass: 'badge-saffron',
      area: '1.8 Hectares',
      khasra: '142/4',
      village: 'Navghar (Taluka: Vasai)',
      owner: 'Shri Ramchandra G. Mhatre',
      amount: '₹ 1,12,50,000 (Award Drafted)'
    },
    '410': {
      status: 'Court Stay / Disputed',
      badgeClass: 'badge-rejected',
      area: '3.1 Hectares',
      khasra: '143/1',
      village: 'Chinchoti (Taluka: Vasai)',
      owner: 'Tribal Co-operative Society',
      amount: '₹ 1,94,40,000 (Escrow Frozen)'
    },
    '411': {
      status: 'Compensation Disbursed',
      badgeClass: 'badge-green',
      area: '4.5 Hectares',
      khasra: '144/2',
      village: 'Chinchoti (Taluka: Vasai)',
      owner: 'Shri Ganesh Narayan Raut',
      amount: '₹ 2,85,60,000 (PFMS Credited)'
    },
    '412': {
      status: 'Possession Taken',
      badgeClass: 'badge-green',
      area: '2.9 Hectares',
      khasra: '145/1A',
      village: 'Navghar (Taluka: Vasai)',
      owner: 'Gram Panchayat Forest Land',
      amount: 'Inter-Departmental Transfer'
    },
    '413': {
      status: 'Pending Survey & Hearing',
      badgeClass: 'badge-saffron',
      area: '2.2 Hectares',
      khasra: '145/2',
      village: 'Chinchoti (Taluka: Vasai)',
      owner: 'Shri Prakash V. Bhoir (Demo)',
      amount: '₹ 1,36,40,000 (Illustrative Estimate)'
    }
  };
  let parcelDatabase = { ...defaultParcelDatabase };

  function updateParcelData(liveMap) {
    if (!liveMap || typeof liveMap !== 'object') return;
    parcelDatabase = { ...defaultParcelDatabase, ...liveMap };
  }

  function resetParcelData() {
    parcelDatabase = { ...defaultParcelDatabase };
  }

  function selectParcel(parcelId) {
    const data = parcelDatabase[parcelId];
    if (!data || !popupCard) return false;

    let targetPoly = null;
    polygons.forEach(p => {
      if (p.getAttribute('data-parcel-id') === parcelId) {
        targetPoly = p;
      }
      p.style.strokeWidth = '1.5';
    });

    if (pId) pId.textContent = `Parcel ID: ${parcelId}`;
    if (pStatus) {
      pStatus.textContent = data.status;
      pStatus.className = `popup-status-badge ${data.badgeClass || 'badge-green'}`;
    }
    if (pArea) pArea.textContent = data.area;
    if (pKhasra) pKhasra.textContent = data.khasra;
    if (pVillage) pVillage.textContent = data.village;
    if (pOwner) pOwner.textContent = data.owner;
    if (pAmount) pAmount.textContent = data.amount;

    const wrapper = document.querySelector('.gis-viewport-wrapper');
    if (targetPoly && wrapper) {
      const rect = targetPoly.getBoundingClientRect();
      const parentRect = wrapper.getBoundingClientRect();
      if (parentRect.width > 0 && rect.width > 0) {
        // Dock popup cleanly along the empty left edge on desktop so parcels stay clickable
        const leftPos = 14;
        const topPos = parentRect.width >= 900 ? 14 : Math.max(12, Math.min(20, parentRect.height - 260));
        popupCard.style.left = leftPos + 'px';
        popupCard.style.top = topPos + 'px';
      } else {
        popupCard.style.left = '24px';
        popupCard.style.top = '24px';
      }
      targetPoly.style.strokeWidth = '3.5';
    }

    popupCard.style.display = 'block';
    return true;
  }

  polygons.forEach(poly => {
    poly.addEventListener('click', () => {
      const parcelId = poly.getAttribute('data-parcel-id');
      selectParcel(parcelId);
    });
    poly.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const parcelId = poly.getAttribute('data-parcel-id');
        selectParcel(parcelId);
      }
    });
  });

  if (popupClose) {
    popupClose.addEventListener('click', () => {
      if (popupCard) popupCard.style.display = 'none';
      polygons.forEach(p => p.style.strokeWidth = '1.5');
    });
  }

  // Layer Toggles
  const toggleAcquired = document.getElementById('toggle-acquired');
  const toggleVillages = document.getElementById('toggle-villages');
  const toggleHighway = document.getElementById('toggle-highway');
  const toggleLabels = document.getElementById('toggle-labels');

  function syncParcelVisibility() {
    const showAcquired = toggleAcquired ? toggleAcquired.checked : true;
    const showLabels = toggleLabels ? toggleLabels.checked : true;

    document.querySelectorAll('.parcel-polygon.acquired').forEach(p => {
      p.style.display = showAcquired ? 'block' : 'none';
    });

    document.querySelectorAll('.parcel-text').forEach(t => {
      const status = t.getAttribute('data-parcel-status');
      const hiddenByAcquired = status === 'acquired' && !showAcquired;
      t.style.display = (showLabels && !hiddenByAcquired) ? 'block' : 'none';
    });
  }

  if (toggleAcquired) {
    toggleAcquired.addEventListener('change', syncParcelVisibility);
  }

  if (toggleVillages) {
    toggleVillages.addEventListener('change', (e) => {
      const villageLayer = document.getElementById('gis-village-layer');
      if (villageLayer) villageLayer.style.display = e.target.checked ? 'block' : 'none';
    });
  }

  if (toggleHighway) {
    toggleHighway.addEventListener('change', (e) => {
      const highwayLayer = document.getElementById('gis-highway-layer');
      if (highwayLayer) highwayLayer.style.display = e.target.checked ? 'block' : 'none';
    });
  }

  if (toggleLabels) {
    toggleLabels.addEventListener('change', syncParcelVisibility);
  }

  selectParcel.updateParcelData = updateParcelData;
  selectParcel.resetParcelData = resetParcelData;
  return selectParcel;
}

/* ==========================================================================
   6B. Land Records Search, Village Filter, CSV Export & View GIS Jumps
   ========================================================================== */
function sanitizeCsvCell(value) {
  const str = String(value ?? '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[\s]*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildRecordsCsv(rows) {
  const headers = [
    'Parcel ID',
    'Khasra / Plot No',
    'Village & Taluka',
    'Landowner (RoR - Fictitious)',
    'Total Area',
    'Statutory Status (Demo)',
    'Compensation / Status (Mock)'
  ];
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  rows.forEach((cells) => {
    lines.push(cells.slice(0, 7).map(sanitizeCsvCell).join(','));
  });
  return lines.join('\r\n');
}

function triggerFileDownload(filename, content, mimeType) {
  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    if (typeof link.click === 'function') link.click();
    link.remove();
    if (typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}

function initLandRecords(activateView, selectParcel) {
  const searchInput = document.getElementById('records-search-input');
  const villageSelect = document.getElementById('records-village-filter');
  const exportBtn = document.getElementById('btn-export-records-csv');
  const tbody = document.getElementById('records-table-body');
  const statusEl = document.getElementById('records-filter-status');
  const emptyRow = document.getElementById('records-empty-row');

  if (!tbody) return;

  const dataRows = Array.from(tbody.querySelectorAll('tr[data-parcel-id]'));

  function filterRecords() {
    const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
    const selectedVillage = villageSelect ? villageSelect.value : 'all';
    let visibleCount = 0;

    dataRows.forEach((row) => {
      const rowVillage = row.getAttribute('data-village') || '';
      const rowText = (row.textContent || '').toLowerCase();
      const matchesVillage = selectedVillage === 'all' || rowVillage === selectedVillage;
      const matchesQuery = !query || rowText.includes(query);
      const isVisible = matchesVillage && matchesQuery;
      row.style.display = isVisible ? '' : 'none';
      if (isVisible) visibleCount += 1;
    });

    if (emptyRow) {
      emptyRow.style.display = visibleCount === 0 ? '' : 'none';
    }
    if (statusEl) {
      statusEl.textContent = `Showing ${visibleCount} of ${dataRows.length} demo records`;
    }
    return visibleCount;
  }

  if (searchInput) {
    searchInput.addEventListener('input', filterRecords);
  }
  if (villageSelect) {
    villageSelect.addEventListener('change', filterRecords);
  }

  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const visibleRows = dataRows
        .filter((row) => row.style.display !== 'none')
        .map((row) => Array.from(row.querySelectorAll('td')).map((td) => td.textContent || ''));

      if (visibleRows.length === 0) {
        showToastNotification('No matching demo records to export.');
        return;
      }

      const csv = buildRecordsCsv(visibleRows);
      triggerFileDownload('nlams-demo-land-records.csv', csv, 'text/csv;charset=utf-8;');
      showToastNotification(`Exported ${visibleRows.length} demo land record(s) to CSV (Mock Data).`);
    });
  }

  const viewGisLinks = document.querySelectorAll('.view-gis-link[data-parcel-id]');
  viewGisLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const parcelId = link.getAttribute('data-parcel-id');
      if (typeof activateView === 'function') {
        activateView('view-gis', { updateHash: true, parcelId });
      }
      if (typeof selectParcel === 'function' && parcelId) {
        selectParcel(parcelId);
      }
    });
  });

  filterRecords();
}

/* ==========================================================================
   6C. Reports Printable / Downloadable Prototype Demo Actions
   ========================================================================== */
const DEMO_REPORTS = {
  'gazette-492': {
    id: 'gazette-492',
    title: 'Sample E-Gazette Notification No. DEMO-492/2026 (Mock)',
    meta: 'Fictitious Prototype Sample • 26 Sep 2026 • Western Dedicated Freight Corridor (Demo)',
    body: 'Illustrative placeholder summary for a Section 23 award notice covering demo parcels P-409A through P-413 in Navghar and Chinchoti (Taluka Vasai). Figures and dates are synthetic mock values for workflow demonstration only.',
    disclaimer: 'STUDENT PROTOTYPE NOTICE: Fictitious sample report only — NOT an official Government of India Gazette notification or legal document.'
  },
  'sia-eval-demo': {
    id: 'sia-eval-demo',
    title: 'Sample SIA Evaluation Report (Fictitious Mock Entry)',
    meta: 'Fictitious Demo Attribution (Not an actual TISS report) • 18 Sep 2026 • NH-48 Demo Corridor',
    body: 'Illustrative placeholder for an Independent Expert Group Social Impact Assessment summary on simulated NH-48 widening parcels. Included solely to demonstrate document preview and print/download actions.',
    disclaimer: 'STUDENT PROTOTYPE NOTICE: Fictitious mock placeholder only — NOT an actual institutional report from TISS or any government agency.'
  }
};

function initReportsDemo() {
  const buttons = document.querySelectorAll('.report-demo-btn[data-report-id]');
  const panel = document.getElementById('report-preview-panel');
  const titleEl = document.getElementById('report-preview-title');
  const metaEl = document.getElementById('report-preview-meta');
  const bodyEl = document.getElementById('report-preview-body');
  const disclaimerEl = document.getElementById('report-preview-disclaimer');
  const printBtn = document.getElementById('btn-report-print');
  const downloadBtn = document.getElementById('btn-report-download');
  const closeBtn = document.getElementById('btn-report-close');

  let activeReport = null;

  function openReportPreview(reportId) {
    const report = DEMO_REPORTS[reportId];
    if (!report || !panel) return;
    activeReport = report;
    if (titleEl) titleEl.textContent = report.title;
    if (metaEl) metaEl.textContent = report.meta;
    if (bodyEl) bodyEl.textContent = report.body;
    if (disclaimerEl) disclaimerEl.textContent = report.disclaimer;
    panel.style.display = 'block';
    showToastNotification(`Opened prototype report preview: ${report.title}`);
  }

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      openReportPreview(btn.getAttribute('data-report-id'));
    });
  });

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      if (!activeReport) return;
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
      showToastNotification('Prepared prototype report for printing / Save as PDF.');
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      if (!activeReport) return;
      const textContent = [
        'NLAMS STUDENT PROTOTYPE (SIH26016 — Team SingularityX)',
        '====================================================',
        activeReport.title,
        activeReport.meta,
        '',
        activeReport.body,
        '',
        activeReport.disclaimer
      ].join('\r\n');
      triggerFileDownload(`nlams-demo-report-${activeReport.id}.txt`, textContent, 'text/plain;charset=utf-8;');
      showToastNotification(`Downloaded prototype report summary: nlams-demo-report-${activeReport.id}.txt`);
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      if (panel) panel.style.display = 'none';
      activeReport = null;
    });
  }
}

/* ==========================================================================
   7. Demo Role Picker Modal (No Password, Captcha, or Authentication)
   ========================================================================== */
function initRolePickerModal(applyDemoRole) {
  const modal = document.getElementById('role-picker-modal');
  const openBtn = document.getElementById('btn-open-role-modal');
  const closeBtn = document.getElementById('modal-close-btn');
  const roleButtons = document.querySelectorAll('.role-picker-option[data-role]');

  if (!modal) return;

  function closeModal() {
    modal.classList.remove('active');
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      modal.classList.add('active');
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeModal();
      if (openBtn && typeof openBtn.focus === 'function') openBtn.focus();
    }
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  roleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const roleKey = btn.getAttribute('data-role');
      if (typeof applyDemoRole === 'function') {
        applyDemoRole(roleKey);
      }
      closeModal();
    });
  });
}
