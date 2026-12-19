import { POSES, STAGES, POSE_BY_ID, getPosesByStage } from './data/poses.js';
import {
  isPoseMastered,
  isPoseNeedsReview,
  setMastered,
  markNeedsReview,
  escapeHtml,
  shuffleArray,
} from './state.js';

export function createFlashcardsController({ state, onProgressChange, onOpenPose }) {
  const ui = {
    stage: 'all',
    mastery: 'all', // 'all' | 'review' | 'mastered'
    promptMode: 'visual', // 'visual' | 'sanskrit' | 'next'
    shuffled: false,
    deck: [],
    idx: 0,
    flipped: false,
    hintShown: false,
  };

  const stageFiltersEl = document.getElementById('fc-stage-filters');
  const masteryFiltersEl = document.getElementById('fc-mastery-filters');
  const promptModesEl = document.getElementById('fc-prompt-modes');
  const orderSeqBtn = document.getElementById('fc-order-seq');
  const orderShuffleBtn = document.getElementById('fc-order-shuffle');
  const counterEl = document.getElementById('fc-counter');
  const fillEl = document.getElementById('fc-progress-fill');
  const emptyEl = document.getElementById('fc-empty');
  const cardEl = document.getElementById('fc-card');
  const frontEl = document.getElementById('fc-front');
  const backEl = document.getElementById('fc-back');
  const prevBtn = document.getElementById('fc-prev-btn');
  const nextBtn = document.getElementById('fc-next-btn');
  const openDetailBtn = document.getElementById('fc-open-detail-btn');

  function getBasePool() {
    let list = getPosesByStage(ui.stage);
    if (ui.promptMode === 'next') {
      list = list.filter((p) => Boolean(p.nextId));
    }
    if (ui.mastery === 'mastered') {
      list = list.filter((p) => isPoseMastered(state, p.id));
    } else if (ui.mastery === 'review') {
      list = list.filter((p) => !isPoseMastered(state, p.id));
    }
    return list;
  }

  function rebuildDeck(keepCurrentId = false) {
    const prevId = keepCurrentId && ui.deck[ui.idx] ? ui.deck[ui.idx].id : null;
    const pool = getBasePool();
    ui.deck = ui.shuffled ? shuffleArray(pool) : [...pool];
    if (prevId) {
      const found = ui.deck.findIndex((p) => p.id === prevId);
      ui.idx = found >= 0 ? found : 0;
    } else {
      ui.idx = 0;
    }
    ui.flipped = false;
    ui.hintShown = false;
    render();
  }

  function renderFilters() {
    const stages = [
      { id: 'all', label: 'כל הסדרה' },
      ...STAGES.map((s) => ({ id: s.id, label: s.shortName })),
    ];
    stageFiltersEl.innerHTML = stages
      .map(
        (s) =>
          `<button type="button" class="pill-btn ${ui.stage === s.id ? 'is-active' : ''}" data-fc-stage="${s.id}">${escapeHtml(s.label)}</button>`
      )
      .join('');

    const stagePool = getPosesByStage(ui.stage);
    const masteredN = stagePool.filter((p) => isPoseMastered(state, p.id)).length;
    const reviewN = stagePool.length - masteredN;
    const masteryOpts = [
      { id: 'all', label: `הכל (${stagePool.length})` },
      { id: 'review', label: `דורשות תרגול (${reviewN})` },
      { id: 'mastered', label: `נשלטות (${masteredN})` },
    ];
    masteryFiltersEl.innerHTML = masteryOpts
      .map(
        (m) =>
          `<button type="button" class="pill-btn ${ui.mastery === m.id ? 'is-active' : ''}" data-fc-mastery="${m.id}">${escapeHtml(m.label)}</button>`
      )
      .join('');

    orderSeqBtn.classList.toggle('is-active', !ui.shuffled);
    orderShuffleBtn.classList.toggle('is-active', ui.shuffled);
  }

  function renderCard() {
    if (ui.deck.length === 0) {
      emptyEl.hidden = false;
      cardEl.hidden = true;
      counterEl.textContent = '0 / 0';
      fillEl.style.width = '0%';
      prevBtn.disabled = true;
      nextBtn.disabled = true;
      openDetailBtn.disabled = true;
      return;
    }

    emptyEl.hidden = true;
    cardEl.hidden = false;
    prevBtn.disabled = false;
    nextBtn.disabled = false;
    openDetailBtn.disabled = false;

    const pose = ui.deck[ui.idx];
    const mastered = isPoseMastered(state, pose.id);
    const review = isPoseNeedsReview(state, pose.id);
    const statusLabel = mastered ? 'נשלטת ✓' : review ? 'לעוד חזרה' : 'חדשה';
    const statusClass = mastered ? 'btn-success' : review ? 'btn-warn' : 'btn-ghost';

    counterEl.textContent = `${ui.idx + 1} / ${ui.deck.length}`;
    fillEl.style.width = `${Math.round(((ui.idx + 1) / ui.deck.length) * 100)}%`;

    // FRONT FACE
    let frontStimulus = '';
    let frontQuestion = '';
    let hintText = '';

    if (ui.promptMode === 'visual') {
      frontStimulus = `
        <div class="fc-media-box">
          <img src="${escapeHtml(pose.media.src)}" alt="תנוחת יוגה לזיהוי" width="600" height="450">
          <span class="pose-num-badge">#${pose.orderLabel}</span>
          ${pose.variationLabel ? `<span class="pose-var-badge">וריאציה ${escapeHtml(pose.variationLabel)}</span>` : ''}
          <span class="pose-media-chip">${escapeHtml(pose.media.badgeText)}</span>
        </div>`;
      frontQuestion = 'איזו תנוחה זו? נסו לזכור שם בעברית, בסנסקריט, משמעות ומה בא אחריה.';
      hintText = `שלב: ${pose.stageInfo.name} • משמעות: ${pose.meaningShort}`;
    } else if (ui.promptMode === 'sanskrit') {
      frontStimulus = `
        <div class="fc-prompt-banner">
          <span class="stage-badge stage-${pose.stage}" style="margin-block-end:10px">#${pose.orderLabel} • ${escapeHtml(pose.stageInfo.shortName)}</span>
          <div class="fc-prompt-sanskrit">${escapeHtml(pose.sanskritHe)}</div>
          <div class="fc-prompt-lat">${escapeHtml(pose.sanskritLat)}</div>
          <div class="fc-prompt-dev" dir="ltr">${escapeHtml(pose.devanagari)}</div>
        </div>`;
      frontQuestion = 'דמיינו איך נראית התנוחה, מה משמעות השם ואיזו תנוחה מגיעה אחריה ברצף.';
      hintText = `שם בעברית: ${pose.hebrewName} • מבט (דרישטי): ${pose.drishti.hebrew}`;
    } else {
      frontStimulus = `
        <div class="fc-media-box">
          <img src="${escapeHtml(pose.media.src)}" alt="${escapeHtml(pose.imageAlt)}" width="600" height="450">
          <span class="pose-num-badge">#${pose.orderLabel}</span>
          <span class="pose-media-chip">${escapeHtml(pose.media.badgeText)}</span>
        </div>
        <div style="margin-block-end:12px">
          <div class="pose-he-name" style="font-size:1.3rem">${escapeHtml(pose.hebrewName)}</div>
          <div class="pose-sanskrit-row">
            <span class="pose-sanskrit-he">${escapeHtml(pose.sanskritHe)}</span>
            <span class="pose-sanskrit-lat">${escapeHtml(pose.sanskritLat)}</span>
          </div>
        </div>`;
      frontQuestion = 'איזו תנוחה מגיעה מיד אחרי תנוחה זו ברצף הסדרה הראשונה?';
      const nextPose = pose.nextId ? POSE_BY_ID[pose.nextId] : null;
      hintText = nextPose
        ? `שלב התנוחה הבאה: ${nextPose.stageInfo.name} • משמעות השם הבא: ${nextPose.meaningShort}`
        : 'זוהי התנוחה האחרונה בסדרה.';
    }

    frontEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-block-end:12px">
        <span class="stage-badge stage-${pose.stage}">${escapeHtml(pose.stageInfo.name)}</span>
        <span class="btn btn-sm ${statusClass}" style="pointer-events:none">${statusLabel}</span>
      </div>
      ${frontStimulus}
      <div class="fc-front-footer">
        <p style="color:var(--ink-secondary);font-size:0.93rem;max-width:46ch">${frontQuestion}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" id="fc-hint-btn">רמז</button>
          <button type="button" class="btn btn-primary" id="fc-flip-btn">חשוף תשובה</button>
        </div>
      </div>
      <div class="fc-hint-box" id="fc-hint-box" ${ui.hintShown ? '' : 'hidden'}>
        <strong>רמז:</strong> ${escapeHtml(hintText)}
      </div>
    `;

    // BACK FACE
    const nextPoseObj = pose.nextId ? POSE_BY_ID[pose.nextId] : null;
    const actionBar = (isBottom = false) => `
      <div class="fc-action-bar ${isBottom ? 'fc-action-bar-bottom' : ''}">
        <button type="button" class="btn btn-ghost btn-sm" data-fc-action="unflip">חזור לחזית</button>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-warn btn-sm" data-fc-action="review">לעוד חזרה</button>
          <button type="button" class="btn btn-success btn-sm" data-fc-action="master">שולט/ת בתנוחה ✓</button>
        </div>
      </div>`;

    const nextHighlight = nextPoseObj
      ? `
        <div class="detail-info-card" style="margin-block-start:12px;border-color:var(--accent);background:var(--accent-soft)">
          <div class="detail-info-label" style="color:var(--accent)">מה בא אחריה ברצף (#${nextPoseObj.orderLabel}):</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div>
              <strong style="font-size:1.05rem">${escapeHtml(nextPoseObj.hebrewName)}</strong>
              <span class="pose-sanskrit-he" style="margin-inline-start:6px">${escapeHtml(nextPoseObj.sanskritHe)}</span>
              <span class="pose-sanskrit-lat" style="margin-inline-start:4px">${escapeHtml(nextPoseObj.sanskritLat)}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-fc-open-pose="${nextPoseObj.id}">צפה בתנוחה הבאה</button>
          </div>
        </div>`
      : `<div class="detail-info-card" style="margin-block-start:12px">זוהי התנוחה החותמת את הסדרה הראשונה ✨</div>`;

    backEl.innerHTML = `
      ${actionBar(false)}
      ${ui.promptMode === 'sanskrit' ? `
        <div class="fc-media-box" style="max-height:260px">
          <img src="${escapeHtml(pose.media.src)}" alt="${escapeHtml(pose.imageAlt)}" width="520" height="390">
          <span class="pose-media-chip">${escapeHtml(pose.media.badgeText)}</span>
        </div>` : ''}
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-block-end:6px">
        <span class="stage-badge stage-${pose.stage}">#${pose.orderLabel} • ${escapeHtml(pose.stageInfo.shortName)}</span>
        ${pose.variationLabel ? `<span class="stage-badge" style="background:var(--accent-soft);color:var(--accent)">וריאציה ${escapeHtml(pose.variationLabel)}</span>` : ''}
      </div>
      <h2 class="pose-he-name" style="font-size:1.55rem;margin-block-end:4px">${escapeHtml(pose.hebrewName)}</h2>
      <div class="pose-sanskrit-row" style="margin-block-end:12px">
        <span class="pose-sanskrit-he">${escapeHtml(pose.sanskritHe)}</span>
        <span class="pose-sanskrit-lat">${escapeHtml(pose.sanskritLat)}</span>
        <span class="pose-sanskrit-lat" style="font-style:normal">${escapeHtml(pose.devanagari)}</span>
      </div>
      <div class="etymology-box" style="margin-block-end:12px">
        <div class="etymology-label">משמעות השם</div>
        <div class="etymology-meaning">${escapeHtml(pose.meaningShort)}</div>
        <div class="etymology-parts">${escapeHtml(pose.etymology)}</div>
      </div>
      ${pose.variationDiff ? `<div class="variation-box" style="margin-block-end:12px;font-size:0.88rem"><strong>הבחנת הווריאציה:</strong> ${escapeHtml(pose.variationDiff)}</div>` : ''}
      <ul class="detail-cues-list" style="margin-block-end:10px">
        ${pose.visualCues.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
      </ul>
      <div style="font-size:0.86rem;color:var(--ink-secondary)">
        <strong>דרישטי (מבט):</strong> ${escapeHtml(pose.drishti.hebrew)} (<span dir="ltr">${escapeHtml(pose.drishti.sanskrit)}</span>) • <strong>נשימות:</strong> ${escapeHtml(pose.breaths)}
      </div>
      ${nextHighlight}
      ${actionBar(true)}
    `;

    frontEl.hidden = ui.flipped;
    backEl.hidden = !ui.flipped;
  }

  function render() {
    renderFilters();
    renderCard();
  }

  function step(delta) {
    if (ui.deck.length === 0) return;
    ui.idx = (ui.idx + delta + ui.deck.length) % ui.deck.length;
    ui.flipped = false;
    ui.hintShown = false;
    renderCard();
  }

  function flip() {
    if (ui.deck.length === 0) return;
    ui.flipped = !ui.flipped;
    renderCard();
  }

  // Event listeners
  stageFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fc-stage]');
    if (!btn) return;
    ui.stage = btn.dataset.fcStage;
    rebuildDeck(false);
  });

  masteryFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fc-mastery]');
    if (!btn) return;
    ui.mastery = btn.dataset.fcMastery;
    rebuildDeck(false);
  });

  promptModesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fc-mode]');
    if (!btn) return;
    ui.promptMode = btn.dataset.fcMode;
    promptModesEl.querySelectorAll('.pill-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.fcMode === ui.promptMode);
    });
    rebuildDeck(true);
  });

  orderSeqBtn.addEventListener('click', () => {
    ui.shuffled = false;
    rebuildDeck(false);
  });

  orderShuffleBtn.addEventListener('click', () => {
    ui.shuffled = true;
    rebuildDeck(false);
  });

  cardEl.addEventListener('click', (e) => {
    if (e.target.closest('#fc-hint-btn')) {
      ui.hintShown = !ui.hintShown;
      const box = cardEl.querySelector('#fc-hint-box');
      if (box) box.hidden = !ui.hintShown;
      return;
    }
    if (e.target.closest('#fc-flip-btn')) {
      flip();
      return;
    }
    const openNext = e.target.closest('[data-fc-open-pose]');
    if (openNext) {
      onOpenPose(openNext.dataset.fcOpenPose);
      return;
    }
    const act = e.target.closest('[data-fc-action]');
    if (act) {
      const pose = ui.deck[ui.idx];
      if (!pose) return;
      const type = act.dataset.fcAction;
      if (type === 'unflip') {
        ui.flipped = false;
        renderCard();
      } else if (type === 'master') {
        setMastered(state, pose.id, true);
        onProgressChange();
        if (ui.mastery === 'review') {
          rebuildDeck(false);
        } else {
          step(1);
          renderFilters();
        }
      } else if (type === 'review') {
        markNeedsReview(state, pose.id);
        onProgressChange();
        if (ui.mastery === 'mastered') {
          rebuildDeck(false);
        } else {
          step(1);
          renderFilters();
        }
      }
      return;
    }
    // Clicking card surface on front flips it
    if (!ui.flipped && !e.target.closest('button')) {
      flip();
    }
  });

  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  openDetailBtn.addEventListener('click', () => {
    const pose = ui.deck[ui.idx];
    if (pose) onOpenPose(pose.id);
  });

  document.getElementById('fc-reset-filters').addEventListener('click', () => {
    ui.stage = 'all';
    ui.mastery = 'all';
    rebuildDeck(false);
  });

  function handleKeydown(e) {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      flip();
    } else if (e.key === 'ArrowLeft') {
      // In RTL, left arrow = next card
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(-1);
    }
  }

  rebuildDeck(false);

  return {
    render,
    refreshCounts: () => {
      renderFilters();
      renderCard();
    },
    handleKeydown,
  };
}
