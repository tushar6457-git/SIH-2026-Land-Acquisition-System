/**
 * NLAMS Phase 3 — Read-Only Public Reference Data View (REFERENCE_PUBLIC)
 * Vanilla ES6, ZERO innerHTML, bilingual EN/HI.
 * Strictly isolated from DEMO_FICTITIOUS operational KPIs and workflows.
 */
(function initPublicRefView() {
  if (typeof document === 'undefined' || !window.NLAMS_API) return;

  const api = window.NLAMS_API;
  const NOT_PUBLISHED = 'Not Published in Public Sources';

  const I18N = {
    en: {
      title: 'Public Reference Projects (Research Layer)',
      badge: 'REFERENCE_PUBLIC • READ-ONLY',
      signInPrompt: 'Sign in with your PostgreSQL account to inspect the 3 verified public reference projects (strictly separate from DEMO_FICTITIOUS operations).',
      signInBtn: 'Sign In',
      refresh: 'Refresh',
      loading: 'Loading public reference records…',
      disclaimerHeading: 'Non-Operational Research Layer — Strictly Isolated from Demo KPIs',
      summaryTitle: 'Origin Breakdown & Import Manifest',
      projectsTitle: 'Public Reference Projects (3)',
      allStates: 'All States',
      allStatuses: 'All Verification Statuses',
      searchPlaceholder: 'Search ref key, project, district…',
      applyFilters: 'Apply',
      inspectBtn: 'Inspect Project & Provenance',
      backToList: 'Show Selected Details',
      notPublished: NOT_PUBLISHED,
      officialSectionTitle: 'Official Primary Source Records (PUBLIC_OFFICIAL_SOURCE)',
      secondarySectionTitle: 'Secondary Context Records (Isolated — NOT Official Primary Facts)',
      discrepanciesTitle: 'Discrepancy Flags & Ambiguities Preserved',
      provenanceTitle: 'Provenance Detail Inspector (All 8 Mandatory Fields)',
      noOfficialEvents: 'No official events recorded.',
      noSecondaryEvents: 'No secondary press events for this project.',
      noOfficialRr: 'No official primary R&R summary published in retrieved sources.',
      noSecondaryRr: 'No secondary press R&R summary for this project.',
      eventsHeading: 'Historical & Public Notice Events (4 Distinct Dates — No Lapse Timers)',
      parcelsHeading: 'Village / Mauza / Station Aggregates (Keyed by parcel_group_key)',
      rrHeading: 'R&R Aggregate Summaries (Plot Owners ≠ Confirmed PAFs)',
      financialsHeading: 'Statutory Awards, Compensation & Possession',
      geoHeading: 'Geographic Reference Status',
      unmappedMsg: 'Unmapped — Coordinates Not Published in Public Sources (no synthetic coordinates generated).',
      provBtn: 'Provenance',
      manifestLabel: 'Canonical JSON Import Manifest',
      rcdWarningLabel: 'Engineering Cost Reference — NOT LA Compensation'
    },
    hi: {
      title: 'सार्वजनिक संदर्भ परियोजनाएं (शोध परत)',
      badge: 'REFERENCE_PUBLIC • केवल पठन',
      signInPrompt: '3 सत्यापित सार्वजनिक संदर्भ परियोजनाओं को देखने के लिए अपने PostgreSQL खाते से साइन इन करें (काल्पनिक डेमो से पूर्णतः पृथक)।',
      signInBtn: 'लॉग इन करें',
      refresh: 'रिफ्रेश',
      loading: 'सार्वजनिक संदर्भ रिकॉर्ड लोड हो रहे हैं…',
      disclaimerHeading: 'गैर-परिचालन शोध परत — डेमो KPI से पूर्णतः पृथक',
      summaryTitle: 'स्रोत श्रेणी विवरण एवं इम्पोर्ट मैनिफ़ेस्ट',
      projectsTitle: 'सार्वजनिक संदर्भ परियोजनाएं (3)',
      allStates: 'सभी राज्य',
      allStatuses: 'सभी सत्यापन स्थितियां',
      searchPlaceholder: 'संदर्भ कुंजी, परियोजना या ज़िला खोजें…',
      applyFilters: 'लागू करें',
      inspectBtn: 'परियोजना एवं स्रोत विवरण देखें',
      backToList: 'चयनित विवरण दिखाएं',
      notPublished: NOT_PUBLISHED,
      officialSectionTitle: 'आधिकारिक प्राथमिक स्रोत रिकॉर्ड (PUBLIC_OFFICIAL_SOURCE)',
      secondarySectionTitle: 'द्वितीयक संदर्भ रिकॉर्ड (पृथक — आधिकारिक प्राथमिक तथ्य नहीं)',
      discrepanciesTitle: 'संरक्षित विसंगतियां एवं अस्पष्टताएं',
      provenanceTitle: 'स्रोत/उद्गम निरीक्षक (सभी 8 अनिवार्य फ़ील्ड)',
      noOfficialEvents: 'कोई आधिकारिक घटना दर्ज नहीं।',
      noSecondaryEvents: 'इस परियोजना के लिए कोई द्वितीयक प्रेस घटना नहीं।',
      noOfficialRr: 'प्राप्त स्रोतों में कोई आधिकारिक प्राथमिक R&R सारांश प्रकाशित नहीं।',
      noSecondaryRr: 'इस परियोजना के लिए कोई द्वितीयक प्रेस R&R सारांश नहीं।',
      eventsHeading: 'ऐतिहासिक एवं सार्वजनिक सूचना घटनाएं (4 पृथक तिथियां — कोई लैप्स टाइमर नहीं)',
      parcelsHeading: 'ग्राम / मौजा / स्टेशन समेकित विवरण (parcel_group_key आधारित)',
      rrHeading: 'पुनर्वास एवं पुनर्स्थापन (R&R) सारांश (भूखंड स्वामी ≠ पुष्ट PAF)',
      financialsHeading: 'सांविधिक अवार्ड, मुआवज़ा एवं कब्ज़ा स्थिति',
      geoHeading: 'भौगोलिक संदर्भ स्थिति',
      unmappedMsg: 'अमानचित्रित — निर्देशांक सार्वजनिक स्रोतों में प्रकाशित नहीं (कोई काल्पनिक निर्देशांक नहीं बनाए गए)।',
      provBtn: 'स्रोत',
      manifestLabel: 'कैनोनिकल JSON इम्पोर्ट मैनिफ़ेस्ट',
      rcdWarningLabel: 'इंजीनियरिंग लागत संदर्भ — भूमि अधिग्रहण मुआवज़ा नहीं'
    }
  };

  const state = {
    lang: window.NLAMS_CURRENT_LANG === 'hi' ? 'hi' : 'en',
    summary: null,
    projects: [],
    selectedRefKey: null,
    selectedDetail: null,
    inspectedProvenance: null,
    inspectedLabel: '',
    filters: { state: '', verificationStatus: '', search: '' },
    isLoading: false
  };

  const t = (k) => (I18N[state.lang] && I18N[state.lang][k]) || I18N.en[k] || k;

  function appendSafe(parent, child) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) {
      for (let i = 0; i < child.length; i += 1) appendSafe(parent, child[i]);
      return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      parent.appendChild(document.createTextNode(String(child)));
      return;
    }
    if (typeof child === 'object' && typeof child.nodeType === 'number') {
      parent.appendChild(child);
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
      else if (k === 'selected') node.selected = Boolean(v);
      else if (k === 'value') node.value = String(v);
      else if (k === 'disabled') node.disabled = Boolean(v);
      else if (k === 'colSpan' || k === 'colspan') node.setAttribute('colspan', String(v));
      else node.setAttribute(k, String(v));
    });
    appendSafe(node, children);
    return node;
  }

  function clearAndAppend(container, node) {
    if (!container) return;
    container.textContent = '';
    if (node !== null && node !== undefined) appendSafe(container, node);
  }

  function safeHttpsUrl(raw) {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
      return null;
    }
  }

  function valOrNotPublished(val, suffix = '') {
    if (val === null || val === undefined || val === '' || val === 'NOT_PUBLISHED') {
      return t('notPublished');
    }
    return suffix ? `${val} ${suffix}` : String(val);
  }

  function originBadgeClass(origin) {
    if (origin === 'PUBLIC_OFFICIAL_SOURCE') return 'badge-green';
    if (origin === 'SECONDARY_PRESS_SOURCE') return 'badge-saffron';
    return 'badge-blue';
  }

  function verificationBadgeClass(status) {
    if (status === 'VERIFIED') return 'badge-green';
    if (status === 'PARTIALLY_VERIFIED') return 'badge-saffron';
    if (status === 'CONFLICTING') return 'badge-rejected';
    return 'badge-blue';
  }

  function makeCard(titleText, badgeText, badgeClass, bodyNodes, extraClass = '') {
    return el('div', { className: `gov-card live-card ${extraClass}`.trim() }, [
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
        el('tr', {}, el('td', { colspan: headers.length, className: 'live-empty-cell', text: emptyText || 'No records.' }))
      );
    } else {
      rows.forEach((cells) => {
        tbody.appendChild(el('tr', {}, cells.map((cell) => el('td', {}, cell))));
      });
    }
    return el('div', { className: 'table-scroll-wrap' }, el('table', { className: 'gov-table' }, [thead, tbody]));
  }

  function makeExternalLink(url, label) {
    const safe = safeHttpsUrl(url);
    if (!safe) return el('span', { className: 'live-inline-note', text: valOrNotPublished(null) });
    return el('a', {
      href: safe,
      target: '_blank',
      rel: 'noopener noreferrer',
      className: 'pubref-source-link',
      text: label || safe
    });
  }

  function inspectProvenance(label, provenance) {
    state.inspectedLabel = label;
    state.inspectedProvenance = provenance;
    renderCurrentMount();
    const box = document.getElementById('pubref-provenance-box');
    if (box && typeof box.scrollIntoView === 'function') {
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function renderProvenanceBox() {
    if (!state.inspectedProvenance) return null;
    const pr = state.inspectedProvenance;
    const fields = [
      ['data_origin', el('span', { className: `metric-badge ${originBadgeClass(pr.dataOrigin)}`, text: pr.dataOrigin })],
      ['verification_status', el('span', { className: `metric-badge ${verificationBadgeClass(pr.verificationStatus)}`, text: pr.verificationStatus })],
      ['issuing_authority', pr.issuingAuthority || t('notPublished')],
      ['source_document', pr.sourceDocument || t('notPublished')],
      ['source_page_or_reference', pr.sourcePageOrReference || t('notPublished')],
      ['published_at', pr.publishedAt || t('notPublished')],
      ['retrieved_at', pr.retrievedAt || t('notPublished')],
      ['source_url', makeExternalLink(pr.sourceUrl, pr.sourceUrl)]
    ];

    return el('div', { id: 'pubref-provenance-box', className: 'live-detail-box pubref-provenance-box' }, [
      el('div', { className: 'live-toolbar' }, [
        el('strong', { className: 'pubref-subheading', text: `${t('provenanceTitle')} — ${state.inspectedLabel}` }),
        el('button', {
          type: 'button',
          className: 'btn-secondary live-btn-sm',
          text: 'Close',
          onClick: () => {
            state.inspectedProvenance = null;
            state.inspectedLabel = '';
            renderCurrentMount();
          }
        })
      ]),
      el(
        'div',
        { className: 'pubref-prov-grid' },
        fields.map(([k, v]) =>
          el('div', { className: 'pubref-prov-item' }, [
            el('div', { className: 'pubref-prov-key', text: k }),
            el('div', { className: 'pubref-prov-val' }, v)
          ])
        )
      )
    ]);
  }

  function formatOriginChips(rows) {
    if (!Array.isArray(rows) || rows.length === 0) {
      return el('span', { className: 'live-inline-note', text: '0' });
    }
    return el(
      'div',
      { className: 'live-pill-list' },
      rows.map((r) =>
        el('span', {
          className: `metric-badge ${originBadgeClass(r.data_origin)}`,
          text: `${r.data_origin}: ${r.count}`
        })
      )
    );
  }

  function renderSummaryCard() {
    if (!state.summary) return null;
    const s = state.summary;
    const m = s.manifest;
    const b = s.originBreakdown || {};

    return makeCard(t('summaryTitle'), t('badge'), 'badge-blue', [
      el('div', { className: 'wizard-draft-banner pubref-isolation-banner' }, [
        el('strong', { text: `${t('disclaimerHeading')}: ` }),
        el('span', { text: (s.disclaimers || []).join(' • ') })
      ]),
      el('div', { className: 'live-kpi-grid' }, [
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Projects by Origin' }),
          formatOriginChips(b.projects)
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Historical Events by Origin' }),
          formatOriginChips(b.events)
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Parcel / Station Aggregates' }),
          formatOriginChips(b.parcelGroups)
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'R&R Summaries by Origin' }),
          formatOriginChips(b.rrSummaries)
        ])
      ]),
      m
        ? el('div', { className: 'pubref-manifest-bar' }, [
            el('strong', { text: `${t('manifestLabel')}: ` }),
            el('span', {
              text: `${m.packageName} v${m.schemaVersion} • Retrieved: ${m.retrievedAt || '—'} • Counts: ${m.projectsCount} projects / ${m.eventsCount} events / ${m.parcelGroupsCount} parcel groups / ${m.rrSummariesCount} R&R summaries • Discrepancies tracked: ${s.totalDiscrepancies} • SHA-256: ${String(m.sourceSha256 || '').slice(0, 12)}…`
            })
          ])
        : el('p', { className: 'live-inline-note', text: 'No public reference import manifest found.' })
    ]);
  }

  function formatExtentHeadline(p) {
    const ext = p.landExtent || {};
    if (ext.originalValue === null || ext.originalValue === undefined) return t('notPublished');
    const unitLabel = ext.originalUnit === 'hectare_forest_only'
      ? `${ext.originalValue} ha (FOREST LAND ONLY)`
      : ext.scopeFlag === 'PARTIAL_THREE_STATION_SUBSET'
        ? `${ext.originalValue} ${ext.originalUnit} (PARTIAL 3-STATION SUBSET)`
        : `${ext.originalValue} ${ext.originalUnit}`;
    const conv = ext.originalUnit && ext.originalUnit.includes('hectare')
      ? `≈ ${ext.acres} acres`
      : `≈ ${ext.hectares} ha`;
    return `${unitLabel} (${conv})`;
  }

  function renderProjectCards() {
    const stateFilter = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Filter State' }, [
      el('option', { value: '', text: t('allStates') }),
      el('option', { value: 'Jharkhand', text: 'Jharkhand', selected: state.filters.state === 'Jharkhand' }),
      el('option', { value: 'Bihar', text: 'Bihar', selected: state.filters.state === 'Bihar' })
    ]);
    stateFilter.value = state.filters.state;
    stateFilter.addEventListener('change', () => {
      state.filters.state = stateFilter.value;
      loadProjectsList();
    });

    const verFilter = el('select', { className: 'gov-select live-input-sm', 'aria-label': 'Filter Verification Status' }, [
      el('option', { value: '', text: t('allStatuses') }),
      ...['VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED'].map((st) =>
        el('option', { value: st, text: st, selected: state.filters.verificationStatus === st })
      )
    ]);
    verFilter.value = state.filters.verificationStatus;
    verFilter.addEventListener('change', () => {
      state.filters.verificationStatus = verFilter.value;
      loadProjectsList();
    });

    const searchIn = el('input', {
      type: 'text',
      className: 'gov-input live-input-sm',
      placeholder: t('searchPlaceholder'),
      'aria-label': t('searchPlaceholder'),
      value: state.filters.search,
      onInput: (e) => {
        state.filters.search = e.target.value;
      }
    });
    searchIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') loadProjectsList();
    });

    const toolbar = el('div', { className: 'live-toolbar' }, [
      el('div', { className: 'live-action-row' }, [
        stateFilter,
        verFilter,
        searchIn,
        el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: t('applyFilters'), onClick: loadProjectsList })
      ]),
      el('button', { type: 'button', className: 'btn-secondary live-btn-sm', text: t('refresh'), onClick: refresh })
    ]);

    const cards = state.projects.length > 0
      ? el(
          'div',
          { className: 'pubref-projects-grid' },
          state.projects.map((p) => {
            const isSelected = state.selectedRefKey === p.externalRefKey;
            const c = p.counts || {};
            const hasCoords = p.indicativeLocation && p.indicativeLocation.lat !== null && p.indicativeLocation.lon !== null;
            return el('div', { className: `pubref-project-card${isSelected ? ' is-selected' : ''}` }, [
              el('div', { className: 'pubref-card-badges' }, [
                el('span', { className: `metric-badge ${originBadgeClass(p.provenance.dataOrigin)}`, text: p.provenance.dataOrigin }),
                el('span', { className: `metric-badge ${verificationBadgeClass(p.provenance.verificationStatus)}`, text: p.provenance.verificationStatus })
              ]),
              el('div', { className: 'pubref-ref-key', text: p.externalRefKey }),
              el('h4', { className: 'pubref-project-name', text: p.officialProjectName }),
              el('div', { className: 'pubref-meta-line', text: `${p.district}, ${p.state} • ${p.sector || '—'}` }),
              el('div', { className: 'pubref-stat-rows' }, [
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Extent:' }),
                  el('strong', { text: formatExtentHeadline(p) })
                ]),
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Plots Acquired:' }),
                  el('strong', { text: valOrNotPublished(c.totalPlotsAcquired) })
                ]),
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Direct Plot Owners:' }),
                  el('strong', { text: valOrNotPublished(c.directPlotOwnerCount) })
                ]),
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Confirmed PAFs:' }),
                  el('strong', { text: valOrNotPublished(c.confirmedPafCount) })
                ]),
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Award / Disbursed:' }),
                  el('strong', { text: valOrNotPublished(p.statutoryFinancials.compensationDisbursedInr) })
                ]),
                el('div', { className: 'pubref-stat-row' }, [
                  el('span', { className: 'pubref-stat-label', text: 'Map Coordinates:' }),
                  el('strong', {
                    text: hasCoords
                      ? `${p.indicativeLocation.lat}, ${p.indicativeLocation.lon} (Indicative Block HQ — Wikipedia)`
                      : t('notPublished')
                  })
                ])
              ]),
              el('div', { className: 'live-action-row', style: 'margin-top:10px;' }, [
                el('button', {
                  type: 'button',
                  className: isSelected ? 'btn-primary live-btn-sm' : 'btn-secondary live-btn-sm',
                  text: t('inspectBtn'),
                  onClick: () => loadProjectDetail(p.externalRefKey)
                }),
                el('button', {
                  type: 'button',
                  className: 'btn-secondary live-btn-sm',
                  text: t('provBtn'),
                  onClick: () => inspectProvenance(p.externalRefKey, p.provenance)
                })
              ])
            ]);
          })
        )
      : el('p', { className: 'live-inline-note', text: 'No public reference projects match the current filters.' });

    return makeCard(t('projectsTitle'), `${state.projects.length} Record(s)`, 'badge-green', [toolbar, cards]);
  }

  function renderProjectDetail() {
    if (!state.selectedDetail) return null;
    const d = state.selectedDetail;
    const p = d.project;
    const off = d.officialRecords;
    const sec = d.secondaryRecords;
    const checks = d.aggregateChecks;
    const fin = p.statutoryFinancials || {};
    const loc = p.indicativeLocation || {};
    const c = p.counts || {};

    const overviewRows = [
      ['External Ref Key', p.externalRefKey],
      ['Official Project Name', p.officialProjectName],
      ['Alternate Official Names', (p.alternateOfficialNames || []).join(' | ') || t('notPublished')],
      ['State / District / Block', `${p.state} / ${p.district} / ${p.tehsilCircleBlock || t('notPublished')}`],
      ['Rural / Urban', valOrNotPublished(p.ruralUrban)],
      ['Requiring Body', valOrNotPublished(p.requiringBody)],
      ['Acquiring Authority', valOrNotPublished(p.acquiringAuthority)],
      ['Legislation Cited', valOrNotPublished(p.legislationApplicable)],
      ['Current Verified Stage', valOrNotPublished(p.currentVerifiedStage)],
      ['Extent Scope & Original Value', `${formatExtentHeadline(p)} • Scope: ${p.landExtent.scopeFlag}`],
      ['Corridor / Scope Notes', valOrNotPublished(p.landExtent.corridorLengthNotes)],
      ['Total Plots Acquired', valOrNotPublished(c.totalPlotsAcquired)],
      ['Direct Plot Owners (≠ PAFs)', `${valOrNotPublished(c.directPlotOwnerCount)}${c.directPlotOwnerCount !== null ? ' (direct plot owners, NOT confirmed PAF families)' : ''}`],
      ['Confirmed PAFs / Families', valOrNotPublished(c.confirmedPafCount)],
      ['PAF / PDF Source Notes', `${valOrNotPublished(c.pafCountNote)}${c.pdfCountRangeNote ? ` | PDF range: ${c.pdfCountRangeNote}` : ''}`]
    ];

    const financialsBlock = el('div', { className: 'live-detail-box' }, [
      el('h4', { className: 'pubref-subheading', text: t('financialsHeading') }),
      el('div', { className: 'live-kpi-grid' }, [
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Award Declared Flag' }),
          el('div', { className: 'live-kpi-value', text: valOrNotPublished(fin.awardDeclaredFlag) })
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Compensation Assessed (INR)' }),
          el('div', { className: 'live-kpi-value', text: valOrNotPublished(fin.compensationAssessedInr) })
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Compensation Disbursed (INR)' }),
          el('div', { className: 'live-kpi-value', text: valOrNotPublished(fin.compensationDisbursedInr) })
        ]),
        el('div', { className: 'live-kpi-tile' }, [
          el('div', { className: 'live-kpi-label', text: 'Physical Possession Status' }),
          el('div', { className: 'live-kpi-value', text: valOrNotPublished(fin.possessionStatus) })
        ])
      ]),
      p.rcdEngineeringRefNote
        ? el('div', { className: 'wizard-draft-banner pubref-warn-box', text: `${t('rcdWarningLabel')}: ${p.rcdEngineeringRefNote}` })
        : null
    ]);

    const formatEventsTable = (evList, emptyMsg) =>
      makeTable(
        ['Event Key', 'Stage / Scope', 'Letter Ref', 'Notification Date', 'Published At', 'Event Date', 'Notice End Date', 'Summary', 'Origin / Status', 'Source'],
        evList.map((e) => [
          el('strong', { text: e.eventKey }),
          `${e.stageCode}${e.subScope ? ` — ${e.subScope}` : ''}`,
          e.letterRefNo || '—',
          e.notificationDate || '—',
          e.publishedAt || '—',
          e.eventDate || '—',
          e.noticeEndDate || '—',
          e.summary || '—',
          el('div', { className: 'live-pill-list' }, [
            el('span', { className: `metric-badge ${originBadgeClass(e.provenance.dataOrigin)}`, text: e.provenance.dataOrigin }),
            el('span', { className: `metric-badge ${verificationBadgeClass(e.provenance.verificationStatus)}`, text: e.provenance.verificationStatus })
          ]),
          el('button', {
            type: 'button',
            className: 'btn-secondary live-btn-sm',
            text: t('provBtn'),
            onClick: () => inspectProvenance(e.eventKey, e.provenance)
          })
        ]),
        emptyMsg
      );

    const parcelTable = makeTable(
      ['parcel_group_key', 'Unit / Parent', 'Portal Name', 'Rev ID (non-unique)', 'Category', 'Plots', 'Original Extent', 'Acres', 'Hectares', 'Notes', 'Source'],
      off.parcelGroups.map((g) => [
        el('strong', { text: g.parcelGroupKey }),
        `${g.unitType}: ${g.unitName}${g.parentBody ? ` (${g.parentBody})` : ''}`,
        g.portalUnitName || '—',
        g.revenueIdentifier || '—',
        g.landCategory || '—',
        valOrNotPublished(g.plotCount),
        g.extentOriginalValue !== null ? `${g.extentOriginalValue} ${g.extentOriginalUnit || ''}` : t('notPublished'),
        valOrNotPublished(g.extentAcres),
        valOrNotPublished(g.extentHectares),
        g.notes || (g.isPartialSubsetMember ? 'Partial verified subset member' : '—'),
        el('button', {
          type: 'button',
          className: 'btn-secondary live-btn-sm',
          text: t('provBtn'),
          onClick: () => inspectProvenance(g.parcelGroupKey, g.provenance)
        })
      ])
    );

    const renderRrTable = (rrList, emptyMsg) =>
      makeTable(
        ['R&R Key', 'Direct Plot Owners', 'Confirmed PAFs', 'Indirect Households (~)', 'Displaced Families (Est.)', 'Houses / Mitigations', 'Origin / Status', 'Source'],
        rrList.map((r) => [
          el('strong', { text: r.rrSummaryKey }),
          valOrNotPublished(r.directPlotOwnerCount),
          valOrNotPublished(r.confirmedPafCount),
          valOrNotPublished(r.indirectAffectedHouseholdsApprox),
          valOrNotPublished(r.displacedFamiliesEstimated),
          el('div', {}, [
            r.affectedHousesDescription ? el('div', { text: r.affectedHousesDescription }) : null,
            Array.isArray(r.keyMitigations) && r.keyMitigations.length > 0
              ? el('ul', { className: 'pubref-compact-list' }, r.keyMitigations.map((m) => el('li', { text: m })))
              : null
          ]),
          el('div', { className: 'live-pill-list' }, [
            el('span', { className: `metric-badge ${originBadgeClass(r.provenance.dataOrigin)}`, text: r.provenance.dataOrigin }),
            el('span', { className: `metric-badge ${verificationBadgeClass(r.provenance.verificationStatus)}`, text: r.provenance.verificationStatus })
          ]),
          el('button', {
            type: 'button',
            className: 'btn-secondary live-btn-sm',
            text: t('provBtn'),
            onClick: () => inspectProvenance(r.rrSummaryKey, r.provenance)
          })
        ]),
        emptyMsg
      );

    const geoCard = sec.indicativeLocation
      ? el('div', { className: 'wizard-draft-banner pubref-warn-box' }, [
          el('strong', { text: `${t('geoHeading')}: ` }),
          el('span', {
            text: `${loc.lat}, ${loc.lon} (${loc.originalCoordinatesText || ''}) • Precision: ${loc.spatialPrecision} • Authoritative Cadastral: FALSE • ${loc.warning} `
          }),
          el('span', { className: `metric-badge ${originBadgeClass(loc.coordinateOrigin)}`, text: loc.coordinateOrigin }),
          ' ',
          el('span', { className: `metric-badge ${verificationBadgeClass(loc.coordinateVerificationStatus)}`, text: loc.coordinateVerificationStatus }),
          ' ',
          makeExternalLink(loc.coordinateSourceUrl, 'Wikipedia Reference')
        ])
      : el('div', { className: 'live-detail-box' }, [
          el('strong', { text: `${t('geoHeading')}: ` }),
          el('span', { text: t('unmappedMsg') })
        ]);

    const officialCard = makeCard(
      `${t('officialSectionTitle')} — ${p.officialProjectName}`,
      p.externalRefKey,
      'badge-green',
      [
        el('div', { className: 'live-toolbar' }, [
          el('div', { className: 'live-pill-list' }, [
            el('span', { className: `metric-badge ${originBadgeClass(p.provenance.dataOrigin)}`, text: p.provenance.dataOrigin }),
            el('span', { className: `metric-badge ${verificationBadgeClass(p.provenance.verificationStatus)}`, text: p.provenance.verificationStatus }),
            el('span', { className: 'metric-badge badge-blue', text: p.landExtent.scopeFlag })
          ]),
          el('button', {
            type: 'button',
            className: 'btn-secondary live-btn-sm',
            text: 'Inspect Project Provenance',
            onClick: () => inspectProvenance(p.externalRefKey, p.provenance)
          })
        ]),
        makeTable(['Attribute', 'Verified Official Value'], overviewRows),
        financialsBlock,
        el('h4', { className: 'live-subhead', text: t('eventsHeading') }),
        formatEventsTable(off.events, t('noOfficialEvents')),
        el('h4', { className: 'live-subhead', text: t('parcelsHeading') }),
        el('div', { className: 'wizard-draft-banner', text: `Aggregate Verification: ${checks.quantifiedRowCount}/${checks.parcelGroupRowCount} quantified rows sum to ${valOrNotPublished(checks.quantifiedAcresSum, 'acres')} | Plots Sum: ${valOrNotPublished(checks.totalPlotsSum)} — ${checks.note}` }),
        parcelTable,
        el('h4', { className: 'live-subhead', text: t('rrHeading') }),
        renderRrTable(off.rrSummaries, t('noOfficialRr'))
      ],
      'pubref-official-card'
    );

    const secondaryCard = makeCard(
      t('secondarySectionTitle'),
      'SECONDARY — ISOLATED',
      'badge-saffron',
      [
        p.secondaryContextNote
          ? el('div', { className: 'wizard-draft-banner pubref-warn-box', text: p.secondaryContextNote })
          : null,
        geoCard,
        el('h4', { className: 'live-subhead', text: 'Secondary Press / Context Events' }),
        formatEventsTable(sec.events, t('noSecondaryEvents')),
        el('h4', { className: 'live-subhead', text: 'Secondary Press R&R Summaries' }),
        renderRrTable(sec.rrSummaries, t('noSecondaryRr'))
      ],
      'pubref-secondary-card'
    );

    const discrepanciesCard = makeCard(
      t('discrepanciesTitle'),
      `${(p.discrepancyFlags || []).length}`,
      'badge-rejected',
      (p.discrepancyFlags || []).length > 0
        ? el('ul', { className: 'pubref-discrepancy-list' }, p.discrepancyFlags.map((flag) => el('li', { text: flag })))
        : el('p', { className: 'live-inline-note', text: 'No discrepancy flags logged.' })
    );

    return el('div', {}, [officialCard, secondaryCard, discrepanciesCard]);
  }

  function renderCurrentMount() {
    const mount = document.getElementById('public-ref-mount');
    if (!mount) return;
    if (!api.getCurrentUser()) {
      clearAndAppend(
        mount,
        el('div', { className: 'wizard-draft-banner live-signin-banner' }, [
          el('span', { text: t('signInPrompt') }),
          el('button', {
            type: 'button',
            className: 'btn-primary live-btn-sm',
            text: t('signInBtn'),
            onClick: () => {
              const btn = document.getElementById('btn-open-auth-modal');
              if (btn) btn.click();
            }
          })
        ])
      );
      return;
    }

    if (state.isLoading && !state.summary) {
      clearAndAppend(mount, el('div', { className: 'wizard-draft-banner', text: t('loading') }));
      return;
    }

    clearAndAppend(
      mount,
      el('div', {}, [
        renderSummaryCard(),
        renderProjectCards(),
        renderProvenanceBox(),
        renderProjectDetail()
      ])
    );
  }

  async function loadProjectsList() {
    if (!api.getCurrentUser()) return;
    try {
      const qs = new URLSearchParams();
      if (state.filters.state) qs.set('state', state.filters.state);
      if (state.filters.verificationStatus) qs.set('verificationStatus', state.filters.verificationStatus);
      if (state.filters.search.trim()) qs.set('search', state.filters.search.trim());
      const res = await api.request(`/public-reference/projects${qs.toString() ? `?${qs}` : ''}`);
      state.projects = res.data || [];
      renderCurrentMount();
    } catch (err) {
      const mount = document.getElementById('public-ref-mount');
      if (mount) {
        appendSafe(mount, el('div', { className: 'wizard-alert', role: 'alert', text: err.message || 'Failed to filter public reference projects.' }));
      }
    }
  }

  async function loadProjectDetail(refKey) {
    if (!api.getCurrentUser() || !refKey) return;
    try {
      const res = await api.request(`/public-reference/projects/${encodeURIComponent(refKey)}`);
      state.selectedRefKey = refKey;
      state.selectedDetail = res.data;
      state.inspectedProvenance = res.data.project.provenance;
      state.inspectedLabel = res.data.project.externalRefKey;
      renderCurrentMount();
    } catch (err) {
      const mount = document.getElementById('public-ref-mount');
      if (mount) {
        appendSafe(mount, el('div', { className: 'wizard-alert', role: 'alert', text: err.message || 'Failed to load public reference project.' }));
      }
    }
  }

  async function refresh() {
    if (!api.getCurrentUser()) {
      clear();
      return;
    }
    state.isLoading = true;
    renderCurrentMount();
    try {
      const [sumRes, projRes] = await Promise.all([
        api.request('/public-reference/summary'),
        api.request('/public-reference/projects')
      ]);
      state.summary = sumRes.data;
      state.projects = projRes.data || [];
      if (state.projects.length > 0 && !state.selectedRefKey) {
        const detailRes = await api.request(`/public-reference/projects/${encodeURIComponent(state.projects[0].externalRefKey)}`);
        state.selectedRefKey = state.projects[0].externalRefKey;
        state.selectedDetail = detailRes.data;
      } else if (state.selectedRefKey) {
        const detailRes = await api.request(`/public-reference/projects/${encodeURIComponent(state.selectedRefKey)}`);
        state.selectedDetail = detailRes.data;
      }
    } catch (err) {
      const mount = document.getElementById('public-ref-mount');
      if (mount) {
        clearAndAppend(mount, makeCard(t('title'), 'ERROR', 'badge-rejected', [
          el('div', { className: 'wizard-alert', role: 'alert', text: err.message || 'Unable to load public reference data.' })
        ]));
      }
      state.isLoading = false;
      return;
    }
    state.isLoading = false;
    renderCurrentMount();
  }

  function clear() {
    state.summary = null;
    state.projects = [];
    state.selectedRefKey = null;
    state.selectedDetail = null;
    state.inspectedProvenance = null;
    state.inspectedLabel = '';
    renderCurrentMount();
  }

  window.NLAMS_PUBLIC_REF = {
    refresh,
    clear,
    loadProjectDetail,
    internals: { safeHttpsUrl, valOrNotPublished, el, appendSafe }
  };

  window.addEventListener('nlams:langchange', (e) => {
    state.lang = e.detail && e.detail.lang === 'hi' ? 'hi' : 'en';
    renderCurrentMount();
  });

  document.addEventListener('DOMContentLoaded', () => {
    renderCurrentMount();
  });
})();
