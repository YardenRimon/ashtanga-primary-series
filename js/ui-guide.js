import { POSES, STAGES, AUTHORITATIVE_SOURCES, getPosesByStage } from './data/poses.js';
import { isPoseMastered, countMastered, escapeHtml } from './state.js';

export function createGuideController({ state, onOpenPose, onJumpTab }) {
  const ui = {
    stage: 'all',
    mastery: 'all',
    query: '',
    layout: 'grid', // 'grid' | 'timeline'
  };

  const journeyEl = document.getElementById('stage-journey');
  const stageFiltersEl = document.getElementById('guide-stage-filters');
  const searchInput = document.getElementById('guide-search');
  const searchClear = document.getElementById('guide-search-clear');
  const masterySelect = document.getElementById('guide-mastery-filter');
  const resultsMeta = document.getElementById('guide-results-meta');
  const contentEl = document.getElementById('guide-content');
  const sourcesGrid = document.getElementById('sources-grid');

  function renderSources() {
    sourcesGrid.innerHTML = AUTHORITATIVE_SOURCES.map(
      (s) => `
      <div class="source-item">
        <div class="source-title">${escapeHtml(s.title)}</div>
        <div class="source-author">${escapeHtml(s.author)}</div>
        <div class="source-note">${escapeHtml(s.note)}</div>
      </div>`
    ).join('');
  }

  function renderJourney() {
    journeyEl.innerHTML = STAGES.map((stage) => {
      const stagePoses = getPosesByStage(stage.id);
      const done = countMastered(state, stagePoses);
      const pct = Math.round((done / stagePoses.length) * 100);
      const selected = ui.stage === stage.id ? 'is-selected' : '';
      return `
        <button type="button" class="stage-tile ${selected}" data-journey-stage="${stage.id}">
          <div class="stage-tile-top">
            <span class="stage-badge stage-${stage.id}">שלב ${stage.order}</span>
            <span class="stage-tile-count">${done}/${stagePoses.length}</span>
          </div>
          <div class="stage-tile-name">${escapeHtml(stage.shortName)}</div>
          <div class="stage-tile-bar" aria-hidden="true">
            <div class="stage-tile-bar-fill" style="width:${pct}%"></div>
          </div>
        </button>`;
    }).join('');
  }

  function renderStageFilters() {
    const items = [
      { id: 'all', label: `הכל (${POSES.length})` },
      ...STAGES.map((s) => ({
        id: s.id,
        label: `${s.shortName} (${getPosesByStage(s.id).length})`,
      })),
    ];
    stageFiltersEl.innerHTML = items
      .map(
        (item) => `
        <button type="button" class="pill-btn ${ui.stage === item.id ? 'is-active' : ''}" data-guide-stage="${item.id}">
          ${escapeHtml(item.label)}
        </button>`
      )
      .join('');
  }

  function getFilteredPoses() {
    const q = ui.query.trim().toLowerCase();
    return POSES.filter((p) => {
      if (ui.stage !== 'all' && p.stage !== ui.stage) return false;
      const mastered = isPoseMastered(state, p.id);
      if (ui.mastery === 'mastered' && !mastered) return false;
      if (ui.mastery === 'unmastered' && mastered) return false;
      if (!q) return true;
      const haystack = [
        p.hebrewName,
        p.sanskritHe,
        p.sanskritLat,
        p.devanagari,
        p.meaningShort,
        p.etymology,
        p.variationLabel || '',
        p.orderLabel,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  function renderPoseCard(pose) {
    const mastered = isPoseMastered(state, pose.id);
    const varChip = pose.variationLabel
      ? `<span class="pose-var-badge">וריאציה ${escapeHtml(pose.variationLabel)}</span>`
      : '';
    const masteredChip = mastered
      ? `<span class="pose-mastered-chip">נשלטת ✓</span>`
      : '';
    const nextFooter = pose.nextId
      ? `<button type="button" class="next-pose-btn" data-open-pose="${pose.nextId}" title="מעבר לתנוחה הבאה ברצף: ${escapeHtml(pose.nextName)}">
           <span>הבאה ברצף: ${escapeHtml(pose.nextName)} ←</span>
         </button>`
      : `<span class="end-of-series-tag">סיום הסדרה הראשונה ✨</span>`;

    return `
      <article class="pose-card ${mastered ? 'is-mastered' : ''}">
        <button type="button" class="pose-card-media-btn" data-open-pose="${pose.id}" aria-label="פתח פרטים על ${escapeHtml(pose.hebrewName)}">
          <img class="pose-card-img" src="${escapeHtml(pose.media.src)}" alt="${escapeHtml(pose.imageAlt)}" loading="lazy" decoding="async" width="400" height="300">
          <span class="pose-num-badge">#${pose.orderLabel}</span>
          ${varChip}
          ${masteredChip}
          <span class="pose-media-chip">${escapeHtml(pose.media.badgeText)}</span>
        </button>
        <div class="pose-card-body">
          <button type="button" class="pose-card-title-btn" data-open-pose="${pose.id}">
            <h3 class="pose-he-name">${escapeHtml(pose.hebrewName)}</h3>
          </button>
          <div class="pose-sanskrit-row">
            <span class="pose-sanskrit-he">${escapeHtml(pose.sanskritHe)}</span>
            <span class="pose-sanskrit-lat">${escapeHtml(pose.sanskritLat)}</span>
          </div>
          <p class="pose-meaning">${escapeHtml(pose.meaningShort)}</p>
        </div>
        <div class="pose-card-footer">
          ${nextFooter}
        </div>
      </article>`;
  }

  function renderTimelineRow(pose) {
    const mastered = isPoseMastered(state, pose.id);
    const nextText = pose.nextId
      ? `הבאה: <strong>${escapeHtml(pose.nextName)}</strong>`
      : `סיום הסדרה`;
    return `
      <div class="timeline-item ${mastered ? 'is-mastered' : ''}">
        <div class="timeline-num">#${pose.orderLabel}</div>
        <img class="timeline-thumb" src="${escapeHtml(pose.media.src)}" alt="${escapeHtml(pose.imageAlt)}" loading="lazy" decoding="async" width="72" height="54">
        <button type="button" class="timeline-main" data-open-pose="${pose.id}">
          <span class="pose-he-name" style="font-size:1.03rem">${escapeHtml(pose.hebrewName)} ${mastered ? '✓' : ''}</span>
          <span class="pose-sanskrit-row">
            <span class="pose-sanskrit-he">${escapeHtml(pose.sanskritHe)}</span>
            <span class="pose-sanskrit-lat">${escapeHtml(pose.sanskritLat)}</span>
          </span>
        </button>
        <div class="timeline-next">${nextText}</div>
        <div class="timeline-stage-col">
          <button type="button" class="btn btn-ghost btn-sm" data-open-pose="${pose.id}">פרטים</button>
        </div>
      </div>`;
  }

  function renderContent() {
    const filtered = getFilteredPoses();
    resultsMeta.textContent =
      filtered.length === POSES.length
        ? `מציג את כל ${POSES.length} התנוחות והווריאציות בסדרה הראשונה לפי הסדר המסורתי.`
        : `נמצאו ${filtered.length} תנוחות מתוך ${POSES.length}.`;

    if (filtered.length === 0) {
      contentEl.innerHTML = `
        <div class="empty-state">
          <p>לא נמצאו תנוחות התואמות לסינון או לחיפוש.</p>
          <button type="button" class="btn btn-primary" id="guide-clear-all-btn">נקה סינון והצג הכל</button>
        </div>`;
      contentEl.querySelector('#guide-clear-all-btn')?.addEventListener('click', () => {
        ui.stage = 'all';
        ui.mastery = 'all';
        ui.query = '';
        searchInput.value = '';
        searchClear.hidden = true;
        masterySelect.value = 'all';
        render();
      });
      return;
    }

    const stagesToShow = STAGES.filter((s) => filtered.some((p) => p.stage === s.id));
    contentEl.innerHTML = stagesToShow
      .map((stage) => {
        const items = filtered.filter((p) => p.stage === stage.id);
        const body =
          ui.layout === 'grid'
            ? `<div class="pose-grid">${items.map(renderPoseCard).join('')}</div>`
            : `<div class="timeline-list">${items.map(renderTimelineRow).join('')}</div>`;
        return `
          <section class="stage-section" aria-label="${escapeHtml(stage.name)}">
            <header class="stage-section-header">
              <div class="stage-section-title-group">
                <span class="stage-badge stage-${stage.id}">שלב ${stage.order}</span>
                <h2 class="stage-section-title">${escapeHtml(stage.name)}</h2>
                <span class="stage-section-sanskrit" dir="ltr">${escapeHtml(stage.sanskrit)}</span>
              </div>
              <span class="stage-tile-count">${items.length} תנוחות</span>
              <p class="stage-section-desc">${escapeHtml(stage.description)}</p>
            </header>
            ${body}
          </section>`;
      })
      .join('');
  }

  function render() {
    renderJourney();
    renderStageFilters();
    renderContent();
  }

  // Event wiring
  journeyEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-journey-stage]');
    if (!btn) return;
    const chosen = btn.dataset.journeyStage;
    ui.stage = ui.stage === chosen ? 'all' : chosen;
    render();
  });

  stageFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-guide-stage]');
    if (!btn) return;
    ui.stage = btn.dataset.guideStage;
    render();
  });

  searchInput.addEventListener('input', () => {
    ui.query = searchInput.value;
    searchClear.hidden = !ui.query;
    renderContent();
  });

  searchClear.addEventListener('click', () => {
    ui.query = '';
    searchInput.value = '';
    searchClear.hidden = true;
    searchInput.focus();
    renderContent();
  });

  masterySelect.addEventListener('change', () => {
    ui.mastery = masterySelect.value;
    renderContent();
  });

  document.querySelectorAll('[data-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.layout = btn.dataset.layout;
      document.querySelectorAll('[data-layout]').forEach((b) => {
        const active = b.dataset.layout === ui.layout;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderContent();
    });
  });

  contentEl.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-pose]');
    if (!trigger) return;
    onOpenPose(trigger.dataset.openPose);
  });

  document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
    btn.addEventListener('click', () => onJumpTab(btn.dataset.jumpTab));
  });

  renderSources();
  render();

  return { render };
}
