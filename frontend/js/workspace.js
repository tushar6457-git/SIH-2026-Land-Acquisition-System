/**
 * NLAMS Live Database-Backed MVP Workspace (V1-V6)
 * Vanilla ES6, ZERO innerHTML, bilingual EN/HI.
 * Preserves mock preview when unauthenticated or offline.
 */
(function initNlamsWorkspace() {
  if (typeof document === 'undefined' || !window.NLAMS_API) return;

  const api = window.NLAMS_API;

  const I18N = {
    en: {
      liveBadge: 'DB Live (Fictitious Demo)',
      mockBadge: 'Mock Preview',
      sidebarLive: 'DB Live (Fictitious Data)',
      sidebarMock: 'Demo Mode (Mock Data)',
      signInHint: 'Sign in using your configured PostgreSQL account to load live database records across all 6 views.',
      signIn: 'Sign In',
      signOut: 'Sign Out',
      dbSummaryTitle: 'Live Database Executive Summary (8 Indicator Groups)',
      stateChartTitle: 'State-wise Acquired vs Pending Land (Live DB)',
      recentAlertsTitle: 'Recent Operational Alerts (Live DB)',
      areaNotified: '1. Area Notified',
      areaAcquired: '2. Area Acquired / Possessed',
      compAssessed: '3. Compensation Assessed / Paid',
      familiesRatio: '4. Affected vs Displaced Families',
      rrProgress: '5. R&R Delivery Progress',
      stageDist: '6. Proposal Stage Distribution',
      parcelStatus: '7. Parcel Possession Status',
      deadlineStats: '8. Operational Deadlines',
      illustrativeNote: 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION',
      nonLegalDeadline: 'CONFIGURED_OPERATIONAL / USER_RECORDED_EVENT — Not legal advice (D4 pending).',
      spatialFallbackNote: 'Spatial storage: GeoJSON in PostgreSQL JSONB (NOT PostGIS — D2 Windows fallback).',
      proposalsTitle: 'Live Proposals & Canonical Stage Lifecycle',
      newProposalHint: 'Authenticated Mode: Step 4 of the wizard below saves a new DRAFT proposal directly to PostgreSQL.',
      createProposalDb: 'Create DB Draft Proposal',
      refresh: 'Refresh',
      noData: 'No records found.',
      loading: 'Loading...',
      compTitle: 'Land Records, RoR Versions, Compensation & Payments',
      recordsTab: 'Land Records & RoR Versions',
      assessmentsTab: 'Compensation Assessments',
      paymentsTab: 'Payment Ledger',
      rrLiveTitle: 'Affected Families, R&R Entitlements & Milestones (Manual Entry — D4)',
      opsTitle: 'Field Verification, Documents, Operational Deadlines, Reports, Audit & Admin',
      tabField: 'Field Visits',
      tabDocs: 'Documents',
      tabDeadlines: 'Deadlines',
      tabReports: 'Reports & CSV',
      tabAudit: 'Audit Trail',
      tabAdmin: 'Users / Admin',
      verifyChain: 'Verify SHA-256 Hash Chain',
      downloadCsv: 'Export Safe CSV',
      printReport: 'Print / Save PDF',
      uploadDoc: 'Upload Document (PDF/JPG/PNG ≤ 10MB)',
      addVisit: 'Record Field Visit',
      otherParcelsTitle: 'Additional Georeferenced DB Parcels (Outside SVG Corridor)',
      allStates: 'All States',
      allCategories: 'All Categories',
      allStages: 'All Stages',
      allVillages: 'All Villages',
      linear: 'Linear',
      nonlinear: 'Non-linear',
      exportParcelsCsv: 'Export Parcels CSV'
    },
    hi: {
      liveBadge: 'डेटाबेस लाइव (काल्पनिक डेटा)',
      mockBadge: 'नमूना पूर्वावलोकन',
      sidebarLive: 'डेटाबेस लाइव (काल्पनिक डेटा)',
      sidebarMock: 'डेमो मोड (नमूना डेटा)',
      signInHint: 'सभी 6 दृश्यों में वास्तविक डेटाबेस रिकॉर्ड देखने के लिए लॉग इन करें।',
      signIn: 'लॉग इन करें',
      signOut: 'लॉग आउट',
      dbSummaryTitle: 'लाइव डेटाबेस कार्यकारी सारांश (8 संकेतक समूह)',
      stateChartTitle: 'राज्यवार अधिग्रहित बनाम लंबित भूमि (लाइव डेटाबेस)',
      recentAlertsTitle: 'हाल की परिचालन सूचनाएं (लाइव डेटाबेस)',
      areaNotified: '1. अधिसूचित क्षेत्र',
      areaAcquired: '2. अधिग्रहित / कब्जा क्षेत्र',
      compAssessed: '3. मुआवज़ा आकलन / भुगतान',
      familiesRatio: '4. प्रभावित बनाम विस्थापित परिवार',
      rrProgress: '5. पुनर्वास अधिकार वितरण',
      stageDist: '6. प्रस्ताव चरण वितरण',
      parcelStatus: '7. भूखंड कब्जा स्थिति',
      deadlineStats: '8. परिचालन समय-सीमा',
      illustrativeNote: 'सांकेतिक — कानूनी निर्धारण नहीं',
      nonLegalDeadline: 'CONFIGURED_OPERATIONAL / USER_RECORDED_EVENT — कानूनी सलाह नहीं (D4 लंबित)।',
      spatialFallbackNote: 'स्थानिक भंडारण: PostgreSQL JSONB में GeoJSON (PostGIS नहीं — D2 विंडोज़ फ़ॉलबैक)।',
      proposalsTitle: 'लाइव प्रस्ताव एवं चरण कार्यप्रवाह',
      newProposalHint: 'प्रमाणित मोड: नीचे फ़ॉर्म का चरण 4 सीधे PostgreSQL में नया DRAFT प्रस्ताव सहेजेगा।',
      createProposalDb: 'डेटाबेस ड्राफ्ट प्रस्ताव बनाएं',
      refresh: 'रिफ्रेश',
      noData: 'कोई रिकॉर्ड नहीं मिला।',
      loading: 'लोड हो रहा है...',
      compTitle: 'भू-अभिलेख, RoR संस्करण, मुआवज़ा एवं भुगतान',
      recordsTab: 'भू-अभिलेख एवं RoR संस्करण',
      assessmentsTab: 'मुआवज़ा आकलन',
      paymentsTab: 'भुगतान खाता',
      rrLiveTitle: 'प्रभावित परिवार, पुनर्वास अधिकार एवं मील के पत्थर (मैन्युअल — D4)',
      opsTitle: 'फ़ील्ड सत्यापन, दस्तावेज़, समय-सीमा, रिपोर्ट, ऑडिट एवं व्यवस्थापक',
      tabField: 'फ़ील्ड दौरे',
      tabDocs: 'दस्तावेज़',
      tabDeadlines: 'समय-सीमा',
      tabReports: 'रिपोर्ट एवं CSV',
      tabAudit: 'ऑडिट ट्रेल',
      tabAdmin: 'उपयोगकर्ता',
      verifyChain: 'SHA-256 हैश-चेन सत्यापित करें',
      downloadCsv: 'सुरक्षित CSV निर्यात करें',
      printReport: 'प्रिंट / PDF सहेजें',
      uploadDoc: 'दस्तावेज़ अपलोड करें (PDF/JPG/PNG ≤ 10MB)',
      addVisit: 'फ़ील्ड दौरा दर्ज करें',
      otherParcelsTitle: 'अतिरिक्त भू-संदर्भित डेटाबेस भूखंड (SVG के बाहर)',
      allStates: 'सभी राज्य',
      allCategories: 'सभी श्रेणियां',
      allStages: 'सभी चरण',
      allVillages: 'सभी गांव',
      linear: 'रैखिक (Linear)',
      nonlinear: 'गैर-रैखिक (Non-linear)',
      exportParcelsCsv: 'भूखंड CSV निर्यात करें'
    }
  };

  const state = {
    lang: window.NLAMS_CURRENT_LANG === 'hi' ? 'hi' : 'en',
    proposals: [],
    allStages: [],
    parcels: [],
    assessments: [],
    payments: [],
    families: [],
    milestones: [],
    opsActiveTab: 'field',
    compActiveTab: 'records',
    recordSearch: '',
    recordVillage: 'all',
    proposalSearch: '',
    dashboardFilters: { state: '', category: '', stage: '' },
    isRefreshing: false
  };

  const t = (key) => (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;

  /**
   * Safely appends nodes, text, or arbitrarily nested arrays to a DOM parent.
   * Prevents "Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'".
   */
  function appendSafe(parent, child) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) {
      for (let i = 0; i < child.length; i += 1) {
        appendSafe(parent, child[i]);
      }
      return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
      return;
    }
    if (typeof child === 'object' && typeof child.nodeType === 'number') {
      parent.appendChild(child);
      return;
    }
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[NLAMS UI] Skipped invalid DOM child:', typeof child);
    }
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (k === 'className') node.className = String(v);
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'onClick') node.addEventListener('click', v);
      else if (k === 'onChange') node.addEventListener('change', v);
      else if (k === 'onInput') node.addEventListener('input', v);
      else if (k === 'onSubmit') node.addEventListener('submit', v);
      else if (k === 'disabled') node.disabled = Boolean(v);
      else if (k === 'selected') node.selected = Boolean(v);
      else if (k === 'checked') node.checked = Boolean(v);
      else if (k === 'value') node.value = String(v);
      else if (k === 'colSpan' || k === 'colspan') node.setAttribute('colspan', String(v));
      else node.setAttribute(k, String(v));
    });
    appendSafe(node, children);
    return node;
  }

  function clearAndAppend(container, node) {
    if (!container) return;
    container.textContent = '';
    if (node !== null && node !== undefined) {
      appendSafe(container, node);
    }
  }

  function notify(msg) {
    if (window.NLAMS_APP && typeof window.NLAMS_APP.showToastNotification === 'function') {
      window.NLAMS_APP.showToastNotification(msg);
    }
  }

  function hasPerm(perm) {
    const u = api.getCurrentUser();
    return Boolean(u && Array.isArray(u.permissions) && u.permissions.includes(perm));
  }

  function makeCard(titleText, badgeText, badgeClass, bodyNodes) {
    return el('div', { className: 'gov-card live-card' }, [
      el('div', { className: 'gov-card-header' }, [
        el('h3', { className: 'card-title', text: titleText }),
        badgeText ? el('span', { className: `metric-badge ${badgeClass || 'badge-blue'}`, text: badgeText }) : null
      ]),
      el('div', { className: 'gov-card-body' }, bodyNodes)
    ]);
  }

  function makeTable(headers, rows, emptyText) {
    const thead = el('thead', {}, el('tr', {}, headers.map((h) => el('th', { text: h }))));
    const tbody = el('tbody');
    if (!rows || rows.length === 0) {
      tbody.appendChild(
        el('tr', {}, el('td', { colspan: headers.length, className: 'live-empty-cell', text: emptyText || t('noData') }))
      );
    } else {
      rows.forEach((cells) => {
        tbody.appendChild(el('tr', {}, cells.map((cell) => el('td', {}, cell))));
      });
    }
    return el('div', { className: 'table-scroll-wrap' }, el('table', { className: 'gov-table' }, [thead, tbody]));
  }

  function showErrorBox(err) {
    const detailText =
      err && Array.isArray(err.details) && err.details.length > 0
        ? ` — ${err.details.map((d) => d.message || d).join('; ')}`
        : '';
    return el('div', { className: 'wizard-alert', role: 'alert', text: `${(err && err.message) || 'Error'}${detailText}` });
  }

  function renderLiveStateBarChart(stateBreakdown) {
    const ns = 'http://www.w3.org/2000/svg';
    const items = Array.isArray(stateBreakdown) ? stateBreakdown : [];
    if (items.length === 0) {
      return el('p', { className: 'live-inline-note', text: t('noData') });
    }

    const svgWidth = 560;
    const svgHeight = 230;
    const margin = { top: 24, right: 20, bottom: 48, left: 52 };
    const innerW = svgWidth - margin.left - margin.right;
    const innerH = svgHeight - margin.top - margin.bottom;
    const maxVal = Math.max(10, ...items.flatMap((s) => [Number(s.acquiredHa || 0), Number(s.pendingHa || 0)])) * 1.15;

    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    svg.setAttribute('class', 'live-chart-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t('stateChartTitle'));

    [0, 0.25, 0.5, 0.75, 1].forEach((ratio) => {
      const y = margin.top + innerH - ratio * innerH;
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', String(margin.left));
      line.setAttribute('x2', String(margin.left + innerW));
      line.setAttribute('y1', String(y));
      line.setAttribute('y2', String(y));
      line.setAttribute('stroke', '#E2D9CB');
      line.setAttribute('stroke-dasharray', ratio === 0 ? 'none' : '4 4');
      svg.appendChild(line);

      const label = document.createElementNS(ns, 'text');
      label.setAttribute('x', String(margin.left - 8));
      label.setAttribute('y', String(y + 4));
      label.setAttribute('text-anchor', 'end');
      label.setAttribute('class', 'live-chart-label');
      label.setAttribute('font-size', '10.5');
      label.setAttribute('fill', '#6E7E8F');
      label.textContent = `${(maxVal * ratio).toFixed(1)}`;
      svg.appendChild(label);
    });

    const groupW = innerW / items.length;
    const barW = Math.min(34, Math.max(16, groupW * 0.28));
    const gap = 8;

    items.forEach((s, idx) => {
      const gx = margin.left + idx * groupW + (groupW - (barW * 2 + gap)) / 2;
      const acqVal = Number(s.acquiredHa || 0);
      const penVal = Number(s.pendingHa || 0);
      const acqH = acqVal > 0 ? Math.max(3, (acqVal / maxVal) * innerH) : 0;
      const penH = penVal > 0 ? Math.max(3, (penVal / maxVal) * innerH) : 0;

      const makeBar = (x, h, color, desc) => {
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(margin.top + innerH - h));
        rect.setAttribute('width', String(barW));
        rect.setAttribute('height', String(h));
        rect.setAttribute('rx', '4');
        rect.setAttribute('fill', color);
        const title = document.createElementNS(ns, 'title');
        title.textContent = desc;
        rect.appendChild(title);
        return rect;
      };

      svg.appendChild(makeBar(gx, acqH, '#244633', `${s.stateCode}: ${acqVal} Ha acquired`));
      svg.appendChild(makeBar(gx + barW + gap, penH, '#C45F43', `${s.stateCode}: ${penVal} Ha pending`));

      const stLabel = document.createElementNS(ns, 'text');
      stLabel.setAttribute('x', String(gx + barW + gap / 2));
      stLabel.setAttribute('y', String(margin.top + innerH + 18));
      stLabel.setAttribute('text-anchor', 'middle');
      stLabel.setAttribute('class', 'live-chart-label');
      stLabel.setAttribute('font-size', '12');
      stLabel.setAttribute('font-weight', '700');
      stLabel.setAttribute('fill', '#1C2B39');
      stLabel.textContent = s.stateCode;
      svg.appendChild(stLabel);

      const valLabel = document.createElementNS(ns, 'text');
      valLabel.setAttribute('x', String(gx + barW + gap / 2));
      valLabel.setAttribute('y', String(margin.top + innerH + 34));
      valLabel.setAttribute('text-anchor', 'middle');
      valLabel.setAttribute('class', 'live-chart-label');
      valLabel.setAttribute('font-size', '10');
      valLabel.setAttribute('fill', '#485664');
      valLabel.textContent = `${acqVal} / ${penVal} Ha`;
      svg.appendChild(valLabel);
    });

    const legend = el('div', { className: 'chart-header-legend', style: 'margin-bottom:8px;' }, [
      el('div', { className: 'legend-item' }, [el('span', { className: 'legend-color-box legend-acquired' }), el('span', { text: 'Acquired (Ha)' })]),
      el('div', { className: 'legend-item' }, [el('span', { className: 'legend-color-box legend-pending' }), el('span', { text: 'Pending (Ha)' })])
    ]);

    return el('div', { className: 'live-chart-wrap' }, [legend, svg]);
  }

  // ---------------------------------------------------------------------------
  // Auth Modal & Header Controls
  // ---------------------------------------------------------------------------
  function formatInrString(decimalStr) {
    const raw = String(decimalStr || '0.00').trim();
    const parts = raw.split('.');
    const intPart = parts[0].replace(/^-/, '');
    const sign = raw.startsWith('-') ? '-' : '';
    const frac = (parts[1] || '00').padEnd(2, '0').slice(0, 2);
    if (intPart.length <= 3) return `${sign}INR ${intPart}.${frac}`;
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    return `${sign}INR ${rest},${last3}.${frac}`;
  }

  function syncAuthHeader() {
    const user = api.getCurrentUser();
    const badge = document.getElementById('db-mode-badge');
    const sidebarMode = document.getElementById('sidebar-mode-label');
    const signInBtn = document.getElementById('btn-open-auth-modal');
    const signOutBtn = document.getElementById('btn-auth-logout');
    const nameEl = document.getElementById('user-profile-name');
    const roleEl = document.getElementById('user-profile-role');
    const avatarEl = document.getElementById('user-profile-avatar');
    const scopeEl = document.getElementById('role-scope-badge');
    const tickerBadge = document.getElementById('live-ticker-badge');
    const tickerText = document.getElementById('live-ticker-text');

    document.body.classList.toggle('db-live-mode', Boolean(user));

    if (user) {
      if (badge) {
        badge.textContent = t('liveBadge');
        badge.className = 'metric-badge badge-green';
      }
      if (sidebarMode) sidebarMode.textContent = t('sidebarLive');
      if (tickerBadge) tickerBadge.textContent = state.lang === 'hi' ? 'लाइव डेमो' : 'Live Demo';
      if (tickerText) {
        tickerText.textContent = state.lang === 'hi'
          ? 'PostgreSQL डेटाबेस लाइव (काल्पनिक नमूना डेटा): 3 प्रस्ताव और 10 भूखंड सक्रिय।'
          : 'PostgreSQL live (fictitious demo data): active authenticated workspace across proposals, parcels, compensation, R&R, and audit.';
      }
      if (signInBtn) signInBtn.style.display = 'none';
      if (signOutBtn) signOutBtn.style.display = 'inline-flex';
      if (nameEl) nameEl.textContent = user.fullName;
      if (roleEl) roleEl.textContent = `${user.roleCode} (Authenticated)`;
      if (avatarEl) {
        const parts = String(user.fullName || 'U').split(/\s+/).filter(Boolean);
        avatarEl.textContent = parts.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
      }
      if (scopeEl) {
        const scopeDesc =
          user.scopeLevel === 'NATIONAL'
            ? 'NATIONAL'
            : user.scopeLevel === 'STATE'
              ? `STATE: ${user.stateCode}`
              : user.scopeLevel === 'DISTRICT'
                ? `DISTRICT: ${user.districtName}, ${user.stateCode}`
                : `AGENCY: ${user.agencyName}`;
        scopeEl.textContent = `${scopeDesc} (DB Live)`;
      }
      window.NLAMS_PROPOSAL_DB_SUBMIT = submitWizardToDatabase;
    } else {
      if (badge) {
        badge.textContent = t('mockBadge');
        badge.className = 'metric-badge badge-saffron';
      }
      if (sidebarMode) sidebarMode.textContent = t('sidebarMock');
      if (tickerBadge) tickerBadge.textContent = state.lang === 'hi' ? 'नमूना सूचना' : 'Mock Notice';
      if (tickerText) {
        tickerText.textContent = 'Fictitious sample alert: Preliminary Notification under Section 11(1) of RFCTLARR Act 2013 previewed for Thane-Palghar Industrial Corridor demo parcels (P-409A to 413).';
      }
      if (signInBtn) signInBtn.style.display = 'inline-flex';
      if (signOutBtn) signOutBtn.style.display = 'none';
      if (nameEl) nameEl.textContent = 'Demo Central User';
      if (roleEl) roleEl.textContent = 'Central Role (Demo View)';
      if (avatarEl) avatarEl.textContent = 'DC';
      if (scopeEl) scopeEl.textContent = 'Demo Scope: All States (Mock Data)';
      window.NLAMS_PROPOSAL_DB_SUBMIT = null;
      if (window.NLAMS_APP && typeof window.NLAMS_APP.resetParcelData === 'function') {
        window.NLAMS_APP.resetParcelData();
      }
    }
  }

  function renderSignedOutPlaceholders() {
    const dashMount = document.getElementById('live-dashboard-mount');
    const propMount = document.getElementById('live-proposals-mount');
    const recMount = document.getElementById('live-records-compensation-mount');
    const rrMount = document.getElementById('live-rr-mount');
    const opsMount = document.getElementById('live-operations-mount');
    const gisStatus = document.getElementById('live-gis-status-bar');
    const gisExtra = document.getElementById('live-gis-extra-parcels');

    const banner = () =>
      el('div', { className: 'wizard-draft-banner live-signin-banner' }, [
        el('span', { text: `${t('signInHint')} (${t('mockBadge')})` }),
        el('button', {
          type: 'button',
          className: 'btn-primary live-btn-sm',
          text: t('signIn'),
          onClick: openAuthModal
        })
      ]);

    clearAndAppend(dashMount, banner());
    clearAndAppend(propMount, banner());
    clearAndAppend(recMount, banner());
    clearAndAppend(rrMount, banner());
    clearAndAppend(opsMount, banner());
    clearAndAppend(gisExtra, null);
    if (gisStatus) {
      gisStatus.textContent = `${t('spatialFallbackNote')} • Offline mock SVG fallback active.`;
    }
    if (window.NLAMS_PUBLIC_REF && typeof window.NLAMS_PUBLIC_REF.clear === 'function') {
      window.NLAMS_PUBLIC_REF.clear();
    }
  }

  function openAuthModal() {
    const modal = document.getElementById('auth-login-modal');
    const errEl = document.getElementById('auth-modal-error');
    if (errEl) {
      errEl.style.display = 'none';
      errEl.textContent = '';
    }
    if (modal) modal.classList.add('active');
    const userInput = document.getElementById('auth-username');
    if (userInput) userInput.focus();
  }

  function closeAuthModal() {
    const modal = document.getElementById('auth-login-modal');
    if (modal) modal.classList.remove('active');
  }

  function wireAuthModal() {
    const openBtn = document.getElementById('btn-open-auth-modal');
    const closeBtn = document.getElementById('auth-modal-close-btn');
    const cancelBtn = document.getElementById('auth-cancel-btn');
    const signOutBtn = document.getElementById('btn-auth-logout');
    const form = document.getElementById('auth-login-form');
    const modal = document.getElementById('auth-login-modal');

    if (openBtn) openBtn.addEventListener('click', openAuthModal);
    if (closeBtn) closeBtn.addEventListener('click', closeAuthModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeAuthModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeAuthModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && modal.classList.contains('active')) {
        closeAuthModal();
      }
    });

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = document.getElementById('auth-modal-error');
        const submitBtn = document.getElementById('auth-submit-btn');
        const username = document.getElementById('auth-username').value.trim();
        const password = document.getElementById('auth-password').value;
        if (errEl) errEl.style.display = 'none';
        if (submitBtn) submitBtn.disabled = true;
        try {
          const res = await api.request('/auth/login', {
            method: 'POST',
            body: { username, password }
          });
          api.setSessionState(res.data.user, res.data.csrfToken);
          document.getElementById('auth-password').value = '';
          closeAuthModal();
          if (res.data.user.preferredLanguage && window.NLAMS_APP) {
            state.lang = res.data.user.preferredLanguage;
            window.NLAMS_APP.toggleLanguage(state.lang);
          }
          syncAuthHeader();
          notify(`Signed in as ${res.data.user.username} (${res.data.user.roleCode})`);
          await refreshAllLiveViews();
        } catch (err) {
          if (errEl) {
            errEl.textContent = err.message || 'Sign-in failed';
            errEl.style.display = 'block';
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    if (signOutBtn) {
      signOutBtn.addEventListener('click', async () => {
        signOutBtn.disabled = true;
        try {
          await api.request('/auth/logout', { method: 'POST' });
        } catch {
          // clear local state even if session expired
        } finally {
          signOutBtn.disabled = false;
          api.setSessionState(null, null);
          syncAuthHeader();
          renderSignedOutPlaceholders();
          notify('Signed out.');
        }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // V1: Live Dashboard (All 8 DB KPI Groups + Live SVG Chart + Live Alerts)
  // ---------------------------------------------------------------------------
  async function loadDashboard() {
    const mount = document.getElementById('live-dashboard-mount');
    if (!mount || !api.getCurrentUser()) return;
    try {
      const qs = new URLSearchParams();
      Object.entries(state.dashboardFilters).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
      const [res, alertsRes] = await Promise.all([
        api.request(`/dashboard/summary${qs.toString() ? `?${qs}` : ''}`),
        api.request('/alerts').catch(() => ({ data: [] }))
      ]);
      const d = res.data;
      const alerts = alertsRes.data || [];

      const stateOptions = [
        el('option', { value: '', text: t('allStates') }),
        ...['MH', 'UP', 'OD', 'GJ', 'MP', 'KA'].map((s) =>
          el('option', { value: s, text: s })
        )
      ];
      const stateFilter = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Filter State' }, stateOptions);
      stateFilter.value = state.dashboardFilters.state;
      stateFilter.addEventListener('change', () => {
        state.dashboardFilters.state = stateFilter.value;
        loadDashboard();
      });

      const catFilter = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Filter Category' }, [
        el('option', { value: '', text: t('allCategories') }),
        el('option', { value: 'linear', text: t('linear') }),
        el('option', { value: 'nonlinear', text: t('nonlinear') })
      ]);
      catFilter.value = state.dashboardFilters.category;
      catFilter.addEventListener('change', () => {
        state.dashboardFilters.category = catFilter.value;
        loadDashboard();
      });

      const kpiTile = (label, valueNode, sub) =>
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: label }),
          typeof valueNode === 'string'
            ? el('div', { className: 'live-kpi-value', text: valueNode })
            : valueNode,
          el('div', { className: 'live-kpi-sub', text: sub })
        ]);

      const stagePills = el(
        'div',
        { className: 'live-pill-list' },
        d.stageDistribution.length > 0
          ? d.stageDistribution.map((s) => el('span', { className: 'metric-badge badge-blue', text: `${s.stage}: ${s.count}` }))
          : el('span', { className: 'live-kpi-value', text: '0' })
      );

      const possessionPills = el(
        'div',
        { className: 'live-pill-list' },
        d.parcelPossessionStatus.length > 0
          ? d.parcelPossessionStatus.map((s) =>
              el('span', {
                className: `metric-badge ${s.possession_status === 'POSSESSION_TAKEN' ? 'badge-green' : s.possession_status === 'STAYED' ? 'badge-rejected' : 'badge-saffron'}`,
                text: `${s.possession_status}: ${s.count}`
              })
            )
          : el('span', { className: 'live-kpi-value', text: '0' })
      );

      const dlCounts = d.deadlineAdherence.counts || {};
      const deadlinePills = el('div', { className: 'live-pill-list' }, [
        el('span', { className: 'metric-badge badge-green', text: `MET: ${dlCounts.MET || 0}` }),
        el('span', { className: 'metric-badge badge-blue', text: `ON_TRACK: ${dlCounts.ON_TRACK || 0}` }),
        el('span', { className: 'metric-badge badge-saffron', text: `APPROACHING: ${dlCounts.APPROACHING || 0}` }),
        el('span', { className: 'metric-badge badge-saffron', text: `DUE_SOON: ${dlCounts.DUE_SOON || 0}` }),
        el('span', { className: 'metric-badge badge-rejected', text: `OVERDUE: ${dlCounts.OVERDUE || 0}` }),
        el('span', { className: 'metric-badge badge-rejected', text: `STAYED: ${dlCounts.STAYED || 0}` })
      ]);

      const grid = el('div', { className: 'live-kpi-grid' }, [
        kpiTile(t('areaNotified'), `${d.areaNotified.hectares} Ha`, `${d.areaNotified.parcelCount} parcels (${d.areaNotified.sqm} sqm)`),
        kpiTile(t('areaAcquired'), `${d.areaAcquired.hectares} Ha`, `${d.areaAcquired.possessionPct}% possession taken`),
        kpiTile(t('compAssessed'), formatInrString(d.compensation.assessedTotalInr), `Paid: ${formatInrString(d.compensation.paidTotalInr)} • ${t('illustrativeNote')}`),
        kpiTile(t('familiesRatio'), `${d.families.affected_families} / ${d.families.displaced_families}`, `Resettled: ${d.families.resettled_families}`),
        kpiTile(t('rrProgress'), `${d.rrProgress.delivered_entitlements} / ${d.rrProgress.total_entitlements}`, `In progress: ${d.rrProgress.in_progress_entitlements} • ${formatInrString(d.rrProgress.rr_amount_inr)}`),
        kpiTile(t('stageDist'), stagePills, 'Live from acquisition_proposals'),
        kpiTile(t('parcelStatus'), possessionPills, 'GeoJSON/JSONB fallback (NOT PostGIS)'),
        kpiTile(t('deadlineStats'), deadlinePills, `Total: ${d.deadlineAdherence.total} • As of ${d.deadlineAdherence.asOfDateKolkata}`)
      ]);

      const alertsList = alerts.length > 0
        ? alerts.slice(0, 6).map((a) =>
            el('div', { className: 'live-alert-item' }, [
              el('div', { className: 'live-alert-title', text: a.title }),
              el('div', { className: 'live-alert-msg', text: a.message })
            ])
          )
        : el('p', { className: 'live-inline-note', text: t('noData') });

      clearAndAppend(
        mount,
        el('div', {}, [
          makeCard(t('dbSummaryTitle'), 'POSTGRESQL LIVE • FICTITIOUS DATA', 'badge-green', [
            el('div', { className: 'live-toolbar' }, [
              el('div', { className: 'live-action-row' }, [stateFilter, catFilter]),
              el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: t('refresh'), onClick: loadDashboard })
            ]),
            grid,
            el('div', { className: 'live-inline-note', text: `${d.disclaimer} • ${d.deadlineDisclaimer}` })
          ]),
          el('div', { className: 'live-dash-grid' }, [
            makeCard(t('stateChartTitle'), 'LIVE QUERY', 'badge-blue', [renderLiveStateBarChart(d.stateBreakdown)]),
            makeCard(t('recentAlertsTitle'), `${alerts.length}`, 'badge-saffron', alertsList)
          ]),
          el('div', { className: 'wizard-draft-banner live-signin-banner', style: 'margin-top:14px;' }, [
            el('span', {
              text: state.lang === 'hi'
                ? 'सार्वजनिक संदर्भ डेटा (REFERENCE_PUBLIC) इस डेमो डैशबोर्ड के KPI से पूर्णतः पृथक है।'
                : 'Researched Public Reference Projects (REFERENCE_PUBLIC) are stored separately and NEVER combined with DEMO_FICTITIOUS KPIs above.'
            }),
            el('button', {
              type: 'button',
              className: 'btn-secondary live-btn-sm',
              text: state.lang === 'hi' ? 'सार्वजनिक संदर्भ खोलें' : 'Open Public Reference',
              onClick: () => {
                if (window.NLAMS_APP && typeof window.NLAMS_APP.activateView === 'function') {
                  window.NLAMS_APP.activateView('view-public-ref', { updateHash: true });
                }
              }
            })
          ])
        ])
      );
    } catch (err) {
      clearAndAppend(mount, makeCard(t('dbSummaryTitle'), 'ERROR', 'badge-rejected', [showErrorBox(err)]));
    }
  }

  // ---------------------------------------------------------------------------
  // V2: Live Proposals, Stage Transitions & History
  // ---------------------------------------------------------------------------
  async function loadProposals() {
    const mount = document.getElementById('live-proposals-mount');
    if (!mount || !api.getCurrentUser()) return;
    try {
      const qs = new URLSearchParams({ pageSize: '50' });
      if (state.proposalSearch) qs.set('search', state.proposalSearch);
      const res = await api.request(`/proposals?${qs}`);
      state.proposals = res.data || [];
      if (res.meta && Array.isArray(res.meta.stages)) {
        state.allStages = res.meta.stages;
      }

      const historyBox = el('div', { className: 'live-detail-box', style: 'display:none;' });
      const searchIn = el('input', {
        type: 'text',
        className: 'gov-input live-input-sm',
        placeholder: 'Search proposals...',
        value: state.proposalSearch,
        onInput: (e) => {
          state.proposalSearch = e.target.value;
        }
      });
      searchIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') loadProposals();
      });

      const rows = state.proposals.map((p) => [
        el('strong', { text: p.proposalCode }),
        p.projectName,
        `${p.stateCode} / ${p.districtName}`,
        el('span', { className: 'metric-badge badge-blue', text: p.stage }),
        `INR ${p.estimatedBudgetInr}`,
        `v${p.version}`,
        el('button', {
          type: 'button',
          className: 'btn-secondary live-btn-sm',
          text: 'History / Stage',
          onClick: () => openProposalDetail(p.id, historyBox)
        })
      ]);

      const createDbBtn = hasPerm('proposals:create')
        ? el('button', {
            type: 'button',
            className: 'btn-primary live-btn-sm',
            text: t('createProposalDb'),
            onClick: submitWizardToDatabase
          })
        : null;

      clearAndAppend(
        mount,
        makeCard(t('proposalsTitle'), `${state.proposals.length} DB Record(s)`, 'badge-green', [
          el('div', { className: 'live-toolbar' }, [
            el('span', { className: 'live-inline-note', text: t('newProposalHint') }),
            el('div', { className: 'live-action-row' }, [
              searchIn,
              el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: 'Search', onClick: loadProposals }),
              createDbBtn,
              el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: t('refresh'), onClick: loadProposals })
            ])
          ]),
          makeTable(['Code', 'Project Name', 'Jurisdiction', 'Stage', 'Budget', 'Version', 'Actions'], rows),
          historyBox
        ])
      );
    } catch (err) {
      clearAndAppend(mount, makeCard(t('proposalsTitle'), 'ERROR', 'badge-rejected', [showErrorBox(err)]));
    }
  }

  async function submitWizardToDatabase() {
    const val = (id) => (document.getElementById(id) ? document.getElementById(id).value.trim() : '');
    const budgetCr = val('prop-budget') || '1';
    let estimatedBudgetInr;
    try {
      const clean = budgetCr.replace(/,/g, '');
      const numParts = clean.split('.');
      const whole = BigInt(numParts[0] || '0');
      const frac = BigInt((numParts[1] || '').slice(0, 2).padEnd(2, '0'));
      estimatedBudgetInr = `${(whole * 10000000n + frac * 100000n).toString()}.00`;
    } catch {
      notify('Enter a valid positive budget in Crores.');
      return false;
    }
    const acq = document.querySelector('input[name="acq-category"]:checked');
    const urg = document.querySelector('input[name="urgency-clause"]:checked');
    try {
      const res = await api.request('/proposals', {
        method: 'POST',
        body: {
          projectName: val('prop-project-name'),
          sponsoringMinistry: val('prop-sponsoring-ministry'),
          stateCode: val('prop-state'),
          districtName: val('prop-district'),
          estimatedBudgetInr,
          acquisitionCategory: acq ? acq.value : 'linear',
          urgencyFlag: urg ? urg.value === 'yes' : false,
          publicPurpose: val('prop-public-purpose'),
          agriAreaHa: val('prop-agri-area') || '0',
          govtAreaHa: val('prop-govt-area') || '0',
          forestAreaHa: val('prop-forest-area') || '0',
          affectedPlotsCount: Number(val('prop-plots-count') || 0),
          estimatedPafTotal: Number(val('prop-paf-total') || 0),
          estimatedScstPaf: Number(val('prop-scst-paf') || 0),
          rrColonyProvision: val('prop-rr-colony') || 'model-colony'
        }
      });
      notify(`Created persisted draft proposal: ${res.data.proposalCode}`);
      await refreshAllLiveViews();
      return true;
    } catch (err) {
      notify(`Proposal save failed: ${err.message}`);
      return false;
    }
  }

  async function openProposalDetail(proposalId, box) {
    box.style.display = 'block';
    clearAndAppend(box, el('p', { text: t('loading') }));
    try {
      const res = await api.request(`/proposals/${proposalId}`);
      const { proposal, history } = res.data;
      const nextStages = Array.isArray(proposal.allowedNextStages) ? proposal.allowedNextStages : [];
      const stageSelect = el(
        'select',
        { className: 'gov-select live-input-sm', 'aria-label': 'Next workflow stage' },
        nextStages.map((st) => el('option', { value: st, text: st }))
      );
      const reasonInput = el('input', {
        type: 'text',
        className: 'gov-input live-input-sm',
        'aria-label': 'Transition reason',
        placeholder: 'Written reason (required for return/reject/stay/lapse/withdraw)'
      });
      const orderRefInput = el('input', {
        type: 'text',
        className: 'gov-input live-input-sm',
        'aria-label': 'Order or gazette reference',
        placeholder: 'Order / Gazette Ref (required for STAYED_BY_COURT)'
      });
      const errSlot = el('div');

      const canTransition =
        hasPerm('proposals:transition') || hasPerm('proposals:submit') || hasPerm('proposals:withdraw');
      const applyTransition = async () => {
        const toStage = stageSelect.value;
        if (!toStage) return;
        errSlot.textContent = '';
        try {
          let endpoint = `/proposals/${proposal.id}/transitions`;
          if (toStage === 'SUBMITTED' && !hasPerm('proposals:transition') && hasPerm('proposals:submit')) {
            endpoint = `/proposals/${proposal.id}/submit`;
          } else if (toStage === 'WITHDRAWN' && !hasPerm('proposals:transition') && hasPerm('proposals:withdraw')) {
            endpoint = `/proposals/${proposal.id}/withdraw`;
          }
          await api.request(endpoint, {
            method: 'POST',
            body: {
              toStage,
              version: proposal.version,
              reason: reasonInput.value.trim() || null,
              orderReference: orderRefInput.value.trim() || null
            }
          });
          notify(`Proposal ${proposal.proposalCode} moved to ${toStage}`);
          await loadProposals();
          await loadDashboard();
        } catch (err) {
          clearAndAppend(errSlot, showErrorBox(err));
        }
      };

      const histRows = history.map((h) => [
        `${h.fromStage || '(start)'} → ${h.toStage}`,
        h.actorUsername || h.actorRole || 'system',
        h.reason || '—',
        h.orderReference || '—',
        new Date(h.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      ]);

      clearAndAppend(
        box,
        el('div', {}, [
          el('div', { className: 'live-toolbar' }, [
            el('strong', { text: `${proposal.proposalCode} — Current: ${proposal.stage} (v${proposal.version})` }),
            el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: 'Close', onClick: () => { box.style.display = 'none'; } })
          ]),
          canTransition && nextStages.length > 0
            ? el('div', { className: 'live-toolbar' }, [
                stageSelect,
                reasonInput,
                orderRefInput,
                el('button', { type: 'button', className: 'btn-primary live-btn-sm', text: 'Apply Transition', onClick: applyTransition })
              ])
            : el('p', { className: 'live-inline-note', text: 'No transitions available for your role or current terminal stage.' }),
          errSlot,
          makeTable(['Transition', 'Actor', 'Reason', 'Order Ref', 'Timestamp (IST)'], histRows)
        ])
      );
    } catch (err) {
      clearAndAppend(box, showErrorBox(err));
    }
  }

  // ---------------------------------------------------------------------------
  // V3: Parcels GeoJSON Binding + Existing SVG Map + Extra Non-SVG Parcels
  // ---------------------------------------------------------------------------
  async function loadParcelsAndSyncMap() {
    const gisStatus = document.getElementById('live-gis-status-bar');
    const gisExtra = document.getElementById('live-gis-extra-parcels');
    if (!api.getCurrentUser()) return;
    try {
      const [parcelsRes, geoRes] = await Promise.all([
        api.request('/parcels?pageSize=200'),
        api.request('/parcels/geojson')
      ]);
      state.parcels = parcelsRes.data || [];
      const fc = geoRes.data;
      if (gisStatus) {
        gisStatus.textContent = `PostgreSQL GeoJSON live: ${fc.features.length} feature(s) loaded • ${t('spatialFallbackNote')}`;
      }

      const livePopupMap = {};
      const extraParcels = [];

      state.parcels.forEach((p) => {
        if (p.svgPathId) {
          livePopupMap[p.svgPathId] = {
            status: `${p.acquisitionStatus} (DB Live)`,
            badgeClass: p.badgeClass || 'badge-blue',
            area: `${p.recordedAreaHa} Hectares (${p.recordedAreaSqm} sqm)`,
            khasra: p.khasraNumber,
            village: `${p.villageName} (Taluka: ${p.talukaName})`,
            owner: p.ownerSummary || '—',
            amount: p.displayAmountNote || (p.illustrativeAmountInr ? `INR ${p.illustrativeAmountInr}` : '—')
          };
          const poly = document.querySelector(`.parcel-polygon[data-parcel-id="${p.svgPathId}"]`);
          if (poly) {
            poly.setAttribute(
              'aria-label',
              `Parcel ${p.parcelCode}: ${p.acquisitionStatus}, ${p.recordedAreaHa} Ha (DB Live)`
            );
            poly.setAttribute('data-db-parcel-id', p.id);
          }
        } else {
          extraParcels.push(p);
        }
      });

      if (window.NLAMS_APP && typeof window.NLAMS_APP.updateParcelData === 'function') {
        window.NLAMS_APP.updateParcelData(livePopupMap);
      }

      if (gisExtra) {
        if (extraParcels.length > 0) {
          clearAndAppend(
            gisExtra,
            makeCard(t('otherParcelsTitle'), `${extraParcels.length} GeoJSON Feature(s)`, 'badge-blue', [
              el(
                'div',
                { className: 'live-extra-parcels-grid' },
                extraParcels.map((p) =>
                  el('div', { className: 'live-parcel-chip' }, [
                    el('div', {}, [el('strong', { text: `${p.parcelCode} (${p.stateCode})` }), ' — ', p.khasraNumber]),
                    el('div', { text: `${p.villageName}, ${p.talukaName}` }),
                    el('div', { text: `Recorded: ${p.recordedAreaSqm} sqm | Approx GeoJSON: ${p.calculatedGeomAreaSqm || '—'} sqm` }),
                    el('span', { className: `metric-badge ${p.badgeClass || 'badge-blue'}`, text: p.acquisitionStatus })
                  ])
                )
              )
            ])
          );
        } else {
          clearAndAppend(gisExtra, null);
        }
      }

      renderRecordsAndCompensationMount();
    } catch (err) {
      if (gisStatus) gisStatus.textContent = `GeoJSON unavailable (${err.message}). Keeping mock SVG fallback.`;
    }
  }

  // ---------------------------------------------------------------------------
  // V4: Single Live Land Records, RoR Versions, Compensation & Payments Panel
  // ---------------------------------------------------------------------------
  async function renderRecordsAndCompensationMount() {
    const mount = document.getElementById('live-records-compensation-mount');
    if (!mount || !api.getCurrentUser()) return;

    const tabs = el(
      'div',
      { className: 'live-tab-bar' },
      [
        ['records', t('recordsTab')],
        ['assessments', t('assessmentsTab')],
        ['payments', t('paymentsTab')]
      ].map(([id, label]) =>
        el('button', {
          type: 'button',
          className: state.compActiveTab === id ? 'btn-primary live-btn-sm' : 'btn-secondary live-btn-sm',
          text: label,
          onClick: () => {
            state.compActiveTab = id;
            renderRecordsAndCompensationMount();
          }
        })
      )
    );

    const content = el('div', { text: t('loading') });
    clearAndAppend(
      mount,
      makeCard(t('compTitle'), t('illustrativeNote'), 'badge-saffron', [tabs, content])
    );

    try {
      if (state.compActiveTab === 'records') {
        const villages = Array.from(new Set(state.parcels.map((p) => p.villageName))).sort();
        const searchIn = el('input', {
          type: 'text',
          className: 'gov-input live-input-sm',
          placeholder: 'Search parcel, khasra, owner...',
          value: state.recordSearch
        });
        const villageSel = el(
          'select',
          { className: 'gov-select live-input-sm', 'aria-label': 'Filter Village' },
          [
            el('option', { value: 'all', text: t('allVillages') }),
            ...villages.map((v) => el('option', { value: v, text: v }))
          ]
        );
        villageSel.value = state.recordVillage;

        const detailBox = el('div', { className: 'live-detail-box', style: 'display:none;' });
        const tableSlot = el('div');

        const drawFiltered = () => {
          const q = state.recordSearch.trim().toLowerCase();
          const filtered = state.parcels.filter((p) => {
            const mv = state.recordVillage === 'all' || p.villageName === state.recordVillage;
            const mq =
              !q ||
              `${p.parcelCode} ${p.khasraNumber} ${p.villageName} ${p.ownerSummary || ''}`.toLowerCase().includes(q);
            return mv && mq;
          });
          const rows = filtered.map((p) => [
            el('strong', { text: p.parcelCode }),
            p.khasraNumber,
            `${p.villageName}, ${p.talukaName}`,
            p.ownerSummary || '—',
            `${p.recordedAreaSqm} sqm`,
            p.calculatedGeomAreaSqm ? `${p.calculatedGeomAreaSqm} sqm (approx)` : '—',
            el('span', {
              className: `metric-badge ${p.recordVerificationStatus === 'VERIFIED' ? 'badge-green' : 'badge-saffron'}`,
              text: `${p.recordVerificationStatus} (v${p.recordVersionNo || 0})`
            }),
            el('div', { className: 'live-action-row' }, [
              p.svgPathId
                ? el('button', {
                    type: 'button',
                    className: 'btn-secondary live-btn-sm',
                    text: 'Map',
                    onClick: () => {
                      if (window.NLAMS_APP) {
                        window.NLAMS_APP.activateView('view-gis', { updateHash: true, parcelId: p.svgPathId });
                        window.NLAMS_APP.selectParcel(p.svgPathId);
                      }
                    }
                  })
                : null,
              el('button', {
                type: 'button',
                className: 'btn-secondary live-btn-sm',
                text: 'Versions',
                onClick: () => openParcelRecordVersions(p.id, detailBox)
              })
            ])
          ]);
          clearAndAppend(
            tableSlot,
            makeTable(['Parcel', 'Khasra', 'Village', 'Owners', 'Recorded Area', 'GeoJSON Approx', 'RoR Status', 'Actions'], rows)
          );
        };

        searchIn.addEventListener('input', () => {
          state.recordSearch = searchIn.value;
          drawFiltered();
        });
        villageSel.addEventListener('change', () => {
          state.recordVillage = villageSel.value;
          drawFiltered();
        });

        drawFiltered();
        clearAndAppend(
          content,
          el('div', {}, [
            el('div', { className: 'live-toolbar' }, [
              el('div', { className: 'live-action-row' }, [searchIn, villageSel]),
              hasPerm('reports:read')
                ? el('button', {
                    type: 'button',
                    className: 'btn-primary live-btn-sm',
                    text: t('exportParcelsCsv'),
                    onClick: async () => {
                      try {
                        const fn = await api.downloadWithAuth('/reports/parcels?format=csv', 'nlams-report-parcels.csv');
                        notify(`Exported safe CSV: ${fn}`);
                      } catch (err) {
                        notify(err.message);
                      }
                    }
                  })
                : null
            ]),
            tableSlot,
            detailBox
          ])
        );
      } else if (state.compActiveTab === 'assessments') {
        const res = await api.request('/compensation/assessments?includeHistory=true');
        state.assessments = res.data || [];
        const msgSlot = el('div');
        const rows = state.assessments.map((a) => {
          const btns = [];
          if (a.isCurrent && a.status === 'DRAFT' && hasPerm('compensation:verify')) {
            btns.push(el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: 'Finance Verify',
              onClick: async () => {
                try {
                  await api.request(`/compensation/assessments/${a.id}/verify`, { method: 'POST', body: { decision: 'VERIFY' } });
                  notify(`Verified ${a.assessmentCode}`);
                  renderRecordsAndCompensationMount();
                } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
              }
            }));
          }
          if (a.isCurrent && a.status === 'FINANCE_VERIFIED' && hasPerm('compensation:approve')) {
            btns.push(el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: 'Approve',
              onClick: async () => {
                try {
                  await api.request(`/compensation/assessments/${a.id}/approve`, { method: 'POST', body: { decision: 'APPROVE' } });
                  notify(`Approved ${a.assessmentCode}`);
                  renderRecordsAndCompensationMount();
                } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
              }
            }));
          }
          return [
            `${a.assessmentCode} (v${a.versionNo})`,
            a.parcelCode,
            el('span', { className: 'metric-badge badge-blue', text: a.status }),
            `INR ${a.totalAmountInr}`,
            `INR ${a.paidTotalInr || '0.00'}`,
            el('div', { className: 'live-action-row' }, btns.length > 0 ? btns : ['—'])
          ];
        });
        clearAndAppend(content, el('div', {}, [msgSlot, makeTable(['Code', 'Parcel', 'Status', 'Total (Illustrative)', 'Committed Paid', 'Actions'], rows)]));
      } else {
        const res = await api.request('/payments');
        state.payments = res.data || [];
        const msgSlot = el('div');
        const rows = state.payments.map((pay) => {
          const btns = [];
          if (pay.status === 'PENDING' && hasPerm('payments:approve')) {
            btns.push(el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: 'Approve Pay',
              onClick: async () => {
                try {
                  await api.request(`/payments/${pay.id}/approve`, { method: 'POST' });
                  notify(`Approved ${pay.paymentRef}`);
                  renderRecordsAndCompensationMount();
                } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
              }
            }));
          }
          if (pay.status === 'APPROVED_FOR_PAYMENT' && hasPerm('payments:disburse')) {
            btns.push(el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: 'Mark Disbursed',
              onClick: async () => {
                try {
                  await api.request(`/payments/${pay.id}/disbursement`, { method: 'POST', body: { status: 'DISBURSED' } });
                  notify(`Disbursed ${pay.paymentRef}`);
                  renderRecordsAndCompensationMount();
                } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
              }
            }));
          }
          return [
            pay.paymentRef,
            pay.parcelCode,
            pay.payeeName,
            `INR ${pay.amountInr}`,
            el('span', { className: `metric-badge ${pay.status === 'DISBURSED' ? 'badge-green' : pay.status === 'FAILED' ? 'badge-rejected' : 'badge-saffron'}`, text: pay.status }),
            pay.utrReference || '—',
            el('div', { className: 'live-action-row' }, btns.length > 0 ? btns : ['—'])
          ];
        });
        clearAndAppend(content, el('div', {}, [msgSlot, makeTable(['Ref', 'Parcel', 'Payee', 'Amount', 'Status', 'UTR / Ref', 'Actions'], rows)]));
      }
    } catch (err) {
      clearAndAppend(content, showErrorBox(err));
    }
  }

  async function openParcelRecordVersions(parcelId, box) {
    box.style.display = 'block';
    clearAndAppend(box, el('p', { text: t('loading') }));
    try {
      const res = await api.request(`/parcels/${parcelId}`);
      const { parcel, landRecords } = res.data;
      const errSlot = el('div');
      const rows = landRecords.map((lr) => [
        `v${lr.versionNo}${lr.isCurrent ? ' (Current)' : ''}`,
        lr.rorReference,
        `${lr.recordedAreaSqm} sqm`,
        lr.ownershipShares.map((s) => `${s.fullName}: ${s.sharePercent}%`).join('; '),
        el('span', { className: `metric-badge ${lr.verificationStatus === 'VERIFIED' ? 'badge-green' : 'badge-saffron'}`, text: lr.verificationStatus }),
        lr.isCurrent && lr.verificationStatus !== 'VERIFIED' && hasPerm('records:verify')
          ? el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: 'Verify RoR',
              onClick: async () => {
                try {
                  await api.request(`/land-records/${lr.id}/verify`, { method: 'POST', body: { verificationStatus: 'VERIFIED' } });
                  notify(`Verified ${lr.rorReference}`);
                  await loadParcelsAndSyncMap();
                } catch (err) { clearAndAppend(errSlot, showErrorBox(err)); }
              }
            })
          : '—'
      ]);
      clearAndAppend(
        box,
        el('div', {}, [
          el('div', { className: 'live-toolbar' }, [
            el('strong', { text: `Parcel ${parcel.parcelCode} — Land Record Version History` }),
            el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: 'Close', onClick: () => { box.style.display = 'none'; } })
          ]),
          errSlot,
          makeTable(['Version', 'RoR Ref', 'Recorded Area', 'Ownership Shares (Sum=100%)', 'Status', 'Action'], rows)
        ])
      );
    } catch (err) {
      clearAndAppend(box, showErrorBox(err));
    }
  }

  // ---------------------------------------------------------------------------
  // V5: Affected Families, R&R Entitlements & Milestones
  // ---------------------------------------------------------------------------
  async function loadRrLive() {
    const mount = document.getElementById('live-rr-mount');
    if (!mount || !api.getCurrentUser()) return;
    try {
      const [famRes, msRes] = await Promise.all([
        api.request('/rr/families'),
        api.request('/rr/milestones')
      ]);
      state.families = famRes.data || [];
      state.milestones = msRes.data || [];

      const famRows = state.families.map((f) => [
        el('strong', { text: f.familyRef }),
        f.headOfFamily,
        f.parcelCode || '—',
        String(f.memberCount),
        el('span', { className: `metric-badge ${f.displacementStatus === 'RESETTLED' ? 'badge-green' : f.displacementStatus === 'DISPLACED' ? 'badge-rejected' : 'badge-saffron'}`, text: f.displacementStatus }),
        f.entitlements.length > 0
          ? f.entitlements.map((e) => `${e.entitlementCode} (${e.deliveryStatus}: INR ${e.assessedAmountInr})`).join('; ')
          : 'None assigned'
      ]);

      const msRows = state.milestones.map((m) => [
        m.colonyName,
        m.milestoneName,
        `${m.completedUnits} / ${m.targetUnits}`,
        el('span', { className: 'metric-badge badge-blue', text: m.status }),
        m.targetDate || '—'
      ]);

      clearAndAppend(
        mount,
        makeCard(t('rrLiveTitle'), t('illustrativeNote'), 'badge-saffron', [
          el('div', { className: 'live-toolbar' }, [
            el('span', { className: 'live-inline-note', text: `${state.families.length} families • ${state.milestones.length} infrastructure milestones (PostgreSQL live, fictitious demo data)` }),
            el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: t('refresh'), onClick: loadRrLive })
          ]),
          makeTable(['Family Ref', 'Head of Family', 'Parcel', 'Members', 'Displacement', 'Manual Entitlements (No Auto-Calc)'], famRows),
          el('h4', { className: 'live-subhead', text: 'Infrastructure / Resettlement Milestones' }),
          makeTable(['Colony', 'Milestone', 'Progress', 'Status', 'Target Date'], msRows)
        ])
      );
    } catch (err) {
      clearAndAppend(mount, makeCard(t('rrLiveTitle'), 'ERROR', 'badge-rejected', [showErrorBox(err)]));
    }
  }

  // ---------------------------------------------------------------------------
  // V6: Field Verification, Documents, Deadlines, Reports/CSV, Audit, Admin
  // ---------------------------------------------------------------------------
  async function loadOperationsPanel() {
    const mount = document.getElementById('live-operations-mount');
    if (!mount || !api.getCurrentUser()) return;

    const tabsDef = [
      ['field', t('tabField')],
      ['docs', t('tabDocs')],
      ['deadlines', t('tabDeadlines')],
      ['reports', t('tabReports')],
      hasPerm('audit:read') ? ['audit', t('tabAudit')] : null,
      hasPerm('users:read') ? ['admin', t('tabAdmin')] : null
    ].filter(Boolean);

    if (!tabsDef.some(([id]) => id === state.opsActiveTab)) {
      state.opsActiveTab = tabsDef[0][0];
    }

    const tabBar = el(
      'div',
      { className: 'live-tab-bar' },
      tabsDef.map(([id, label]) =>
        el('button', {
          type: 'button',
          className: state.opsActiveTab === id ? 'btn-primary live-btn-sm' : 'btn-secondary live-btn-sm',
          text: label,
          onClick: () => {
            state.opsActiveTab = id;
            loadOperationsPanel();
          }
        })
      )
    );

    const content = el('div', { text: t('loading') });
    clearAndAppend(mount, makeCard(t('opsTitle'), 'DB LIVE • AUDITABLE', 'badge-green', [tabBar, content]));

    try {
      if (state.opsActiveTab === 'field') await renderFieldTab(content);
      else if (state.opsActiveTab === 'docs') await renderDocsTab(content);
      else if (state.opsActiveTab === 'deadlines') await renderDeadlinesTab(content);
      else if (state.opsActiveTab === 'reports') renderReportsTab(content);
      else if (state.opsActiveTab === 'audit') await renderAuditTab(content);
      else if (state.opsActiveTab === 'admin') await renderAdminTab(content);
    } catch (err) {
      clearAndAppend(content, showErrorBox(err));
    }
  }

  async function renderFieldTab(container) {
    const res = await api.request('/field-verifications');
    const items = res.data || [];
    const msgSlot = el('div');
    const rows = items.map((fv) => [
      fv.proposalCode,
      fv.parcelCode || '—',
      `${fv.locationSource}${fv.gpsLat ? ` (${fv.gpsLat}, ${fv.gpsLon})` : ''}`,
      fv.outcome,
      fv.reviewStatus,
      fv.officerUsername || 'demo',
      fv.reviewStatus === 'PENDING_REVIEW' && hasPerm('verifications:review')
        ? el('button', {
            type: 'button', className: 'btn-primary live-btn-sm', text: 'Accept Review',
            onClick: async () => {
              try {
                await api.request(`/field-verifications/${fv.id}/review`, { method: 'POST', body: { reviewStatus: 'REVIEWED_ACCEPTED' } });
                notify('Field visit reviewed.');
                renderFieldTab(container);
              } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
            }
          })
        : '—'
    ]);
    const nodes = [msgSlot, makeTable(['Proposal', 'Parcel', 'Location', 'Outcome', 'Review Status', 'Officer', 'Action'], rows)];
    if (hasPerm('verifications:create') && state.proposals.length > 0) {
      const propSel = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Proposal' }, state.proposals.map((p) => el('option', { value: p.id, text: p.proposalCode })));
      const outSel = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Verification outcome' }, ['VERIFIED', 'DISCREPANCY_FOUND', 'REQUIRES_RESURVEY'].map((o) => el('option', { value: o, text: o })));
      const notesIn = el('input', { type: 'text', className: 'gov-input live-input-sm', 'aria-label': 'Visit notes', placeholder: 'Visit notes (manual GPS fallback)' });
      nodes.unshift(
        el('div', { className: 'live-toolbar' }, [
          propSel, outSel, notesIn,
          el('button', {
            type: 'button', className: 'btn-primary live-btn-sm', text: t('addVisit'),
            onClick: async () => {
              try {
                await api.request('/field-verifications', {
                  method: 'POST',
                  body: { proposalId: propSel.value, outcome: outSel.value, locationSource: 'MANUAL_FALLBACK', notes: notesIn.value.trim() }
                });
                notify('Immutable field visit recorded.');
                renderFieldTab(container);
              } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
            }
          })
        ])
      );
    }
    clearAndAppend(container, el('div', {}, nodes));
  }

  async function renderDocsTab(container) {
    const res = await api.request('/documents');
    const docs = res.data || [];
    const msgSlot = el('div');
    const rows = docs.map((d) => [
      d.title,
      d.category,
      d.originalFilename,
      `${d.mimeType} (${d.sizeBytes} B)`,
      `v${d.versionNo}`,
      `${d.sha256Hash.slice(0, 12)}…`,
      el('button', {
        type: 'button', className: 'btn-secondary live-btn-sm', text: 'Download',
        onClick: async () => {
          try {
            await api.downloadWithAuth(`/documents/${d.id}/download`, d.originalFilename);
          } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
        }
      })
    ]);
    const nodes = [msgSlot, makeTable(['Title', 'Category', 'Filename', 'Type / Size', 'Version', 'SHA-256', 'Action'], rows)];
    if (hasPerm('documents:upload')) {
      const titleIn = el('input', { type: 'text', className: 'gov-input live-input-sm', 'aria-label': 'Document title', placeholder: 'Document title' });
      const catIn = el('input', { type: 'text', className: 'gov-input live-input-sm', 'aria-label': 'Document category', value: 'FIELD_EVIDENCE' });
      const fileIn = el('input', { type: 'file', className: 'gov-input live-input-sm', 'aria-label': 'Upload file', accept: '.pdf,.jpg,.jpeg,.png' });
      nodes.unshift(
        el('div', { className: 'live-toolbar' }, [
          titleIn, catIn, fileIn,
          el('button', {
            type: 'button', className: 'btn-primary live-btn-sm', text: t('uploadDoc'),
            onClick: async () => {
              if (!fileIn.files || !fileIn.files[0]) {
                clearAndAppend(msgSlot, showErrorBox(new Error('Select a PDF, JPG, or PNG file first.')));
                return;
              }
              const fd = new FormData();
              fd.append('title', titleIn.value.trim() || 'Prototype Evidence');
              fd.append('category', catIn.value.trim() || 'FIELD_EVIDENCE');
              if (state.proposals[0]) fd.append('proposalId', state.proposals[0].id);
              fd.append('file', fileIn.files[0]);
              try {
                await api.request('/documents', { method: 'POST', body: fd });
                notify('Document uploaded & validated (magic bytes + SHA-256).');
                renderDocsTab(container);
              } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
            }
          })
        ])
      );
    }
    clearAndAppend(container, el('div', {}, nodes));
  }

  async function renderDeadlinesTab(container) {
    const res = await api.request('/deadlines');
    const items = res.data || [];
    const disclaimer = res.meta && res.meta.disclaimer ? res.meta.disclaimer : t('nonLegalDeadline');
    const rows = items.map((d) => [
      d.proposalCode,
      d.label,
      d.deadlineType,
      d.dueDate,
      el('span', { className: `metric-badge ${d.status === 'OVERDUE' ? 'badge-rejected' : d.status === 'MET' ? 'badge-green' : 'badge-saffron'}`, text: d.status }),
      d.status === 'MET' ? 'Met' : `${d.daysRemaining} d`,
      d.sourceOrderRef || '—'
    ]);
    clearAndAppend(container, el('div', {}, [
      el('div', { className: 'wizard-draft-banner', text: disclaimer }),
      makeTable(['Proposal', 'Label', 'Type', 'Due Date (IST)', 'Status', 'Days Left', 'Source Ref'], rows)
    ]));
  }

  function renderReportsTab(container) {
    const msgSlot = el('div');
    const previewSlot = el('div');
    const reportTypes = ['portfolio', 'parcels', 'compensation', 'rr', 'deadlines'];
    if (['SYSTEM_ADMIN', 'AUDITOR', 'REVIEWER_APPROVER'].includes(api.getCurrentUser().roleCode)) {
      reportTypes.push('audit');
    }

    const cards = reportTypes.map((type) =>
      el('div', { className: 'live-report-row' }, [
        el('strong', { text: `Report: ${type.toUpperCase()}` }),
        el('div', { className: 'live-action-row' }, [
          el('button', {
            type: 'button', className: 'btn-secondary live-btn-sm', text: 'Preview',
            onClick: async () => {
              try {
                const res = await api.request(`/reports/${type}`);
                clearAndAppend(previewSlot, el('div', { className: 'live-detail-box' }, [
                  el('div', { className: 'live-toolbar' }, [
                    el('span', { className: 'live-inline-note', text: res.data.disclaimer }),
                    el('button', {
                      type: 'button', className: 'btn-secondary live-btn-sm', text: t('printReport'),
                      onClick: () => { if (typeof window.print === 'function') window.print(); }
                    })
                  ]),
                  makeTable(res.data.headers, res.data.rows.slice(0, 50))
                ]));
              } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
            }
          }),
          el('button', {
            type: 'button', className: 'btn-primary live-btn-sm', text: t('downloadCsv'),
            onClick: async () => {
              try {
                const fn = await api.downloadWithAuth(`/reports/${type}?format=csv`, `nlams-report-${type}.csv`);
                notify(`Exported safe CSV: ${fn}`);
              } catch (err) { clearAndAppend(msgSlot, showErrorBox(err)); }
            }
          })
        ])
      ])
    );

    clearAndAppend(container, el('div', {}, [msgSlot, el('div', { className: 'live-report-list' }, cards), previewSlot]));
  }

  async function renderAuditTab(container) {
    const res = await api.request('/audit-events?pageSize=25');
    const rows = (res.data || []).map((a) => [
      String(a.seq_no),
      a.event_ts_iso,
      a.actor_username || 'system',
      a.action,
      `${a.entity_type}:${(a.entity_id || '').slice(0, 8)}`,
      a.outcome,
      `${a.event_hash.slice(0, 14)}…`
    ]);
    const verifySlot = el('div');
    clearAndAppend(container, el('div', {}, [
      hasPerm('audit:verify')
        ? el('div', { className: 'live-toolbar' }, [
            el('button', {
              type: 'button', className: 'btn-primary live-btn-sm', text: t('verifyChain'),
              onClick: async () => {
                try {
                  const v = await api.request('/audit-events/verify');
                  const d = v.data;
                  clearAndAppend(verifySlot, el('div', {
                    className: d.valid ? 'wizard-draft-banner' : 'wizard-alert',
                    text: d.valid
                      ? `Hash chain VALID across ${d.checkedCount} event(s). Head: ${d.headHash.slice(0, 16)}…`
                      : `TAMPER DETECTED at seq_no=${d.brokenAtSeqNo}: ${d.reason}`
                  }));
                } catch (err) { clearAndAppend(verifySlot, showErrorBox(err)); }
              }
            })
          ])
        : null,
      verifySlot,
      makeTable(['Seq', 'Timestamp (UTC)', 'Actor', 'Action', 'Entity', 'Outcome', 'Hash'], rows)
    ]));
  }

  async function renderAdminTab(container) {
    const res = await api.request('/users');
    const rows = (res.data || []).map((u) => [
      u.username,
      u.fullName,
      u.roleCode,
      u.scopeLevel,
      u.stateCode || u.agencyName || 'ALL',
      u.isActive ? 'ACTIVE' : 'DISABLED'
    ]);
    clearAndAppend(container, makeTable(['Username', 'Full Name', 'Role', 'Scope', 'Jurisdiction', 'Status'], rows));
  }

  async function refreshAllLiveViews() {
    if (!api.getCurrentUser() || state.isRefreshing) return;
    state.isRefreshing = true;
    try {
      await Promise.all([
        loadDashboard(),
        loadProposals(),
        loadParcelsAndSyncMap(),
        loadRrLive(),
        loadOperationsPanel(),
        window.NLAMS_PUBLIC_REF && typeof window.NLAMS_PUBLIC_REF.refresh === 'function'
          ? window.NLAMS_PUBLIC_REF.refresh()
          : Promise.resolve()
      ]);
    } finally {
      state.isRefreshing = false;
    }
  }

  function wireLanguagePersistence() {
    window.addEventListener('nlams:langchange', async (e) => {
      const nextLang = e.detail && e.detail.lang === 'hi' ? 'hi' : 'en';
      state.lang = nextLang;
      syncAuthHeader();
      if (api.getCurrentUser()) {
        try {
          await api.request('/auth/preferences', { method: 'PATCH', body: { preferredLanguage: nextLang } });
        } catch {
          // Non-fatal UI preference sync error
        }
        await refreshAllLiveViews();
      } else {
        renderSignedOutPlaceholders();
      }
    });
  }

  // Expose safe helper hooks for automated regression testing
  window.NLAMS_WORKSPACE_INTERNALS = { el, appendSafe, makeTable };

  document.addEventListener('DOMContentLoaded', async () => {
    wireAuthModal();
    wireLanguagePersistence();
    renderSignedOutPlaceholders();

    // Restore active HTTP-only session if already signed in
    try {
      const res = await api.request('/auth/me');
      if (res && res.data && res.data.user) {
        api.setSessionState(res.data.user, res.data.csrfToken);
        if (res.data.user.preferredLanguage && window.NLAMS_APP) {
          state.lang = res.data.user.preferredLanguage;
          window.NLAMS_APP.toggleLanguage(state.lang);
        }
        syncAuthHeader();
        await refreshAllLiveViews();
      }
    } catch {
      api.setSessionState(null, null);
      syncAuthHeader();
    }
  });
})();
