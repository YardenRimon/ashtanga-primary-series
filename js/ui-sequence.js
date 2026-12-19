import { POSES, STAGES, POSE_BY_ID, getPosesByStage } from './data/poses.js';
import { saveProgress, escapeHtml, shuffleArray } from './state.js';

export function createSequenceController({ state, onOpenPose }) {
  const ui = {
    stage: 'all',
    hideImages: false,
    targetRun: [],   // 5 consecutive poses in canonical order
    pool: [],        // scrambled 5 poses
    slots: [],       // chosen pose IDs in user's order
    checked: false,
  };

  const stageFiltersEl = document.getElementById('seq-stage-filters');
  const hideImgToggle = document.getElementById('seq-hide-images-toggle');
  const scorePill = document.getElementById('seq-score-pill');
  const newBtn = document.getElementById('seq-new-challenge-btn');
  const workspaceEl = document.getElementById('seq-workspace');

  function renderFilters() {
    const stages = [
      { id: 'all', label: 'כל הסדרה' },
      ...STAGES.filter((s) => getPosesByStage(s.id).length >= 5).map((s) => ({
        id: s.id,
        label: s.shortName,
      })),
    ];
    stageFiltersEl.innerHTML = stages
      .map(
        (s) =>
          `<button type="button" class="pill-btn ${ui.stage === s.id ? 'is-active' : ''}" data-seq-stage="${s.id}">${escapeHtml(s.label)}</button>`
      )
      .join('');

    hideImgToggle.classList.toggle('is-active', ui.hideImages);
    hideImgToggle.setAttribute('aria-pressed', String(ui.hideImages));
    scorePill.textContent = `רצפים נכונים: ${state.sequenceSolved || 0}`;
  }

  function newChallenge() {
    const source = getPosesByStage(ui.stage);
    const runLen = Math.min(5, source.length);
    const maxStart = Math.max(0, source.length - runLen);
    const startIdx = Math.floor(Math.random() * (maxStart + 1));
    ui.targetRun = source.slice(startIdx, startIdx + runLen);

    // Ensure scrambled order differs from canonical order
    let scrambled = shuffleArray(ui.targetRun);
    if (runLen > 2 && scrambled.every((p, i) => p.id === ui.targetRun[i].id)) {
      [scrambled[0], scrambled[1]] = [scrambled[1], scrambled[0]];
    }
    ui.pool = scrambled;
    ui.slots = [];
    ui.checked = false;
    renderFilters();
    renderWorkspace();
  }

  function renderWorkspace() {
    if (ui.targetRun.length === 0) return;
    const first = ui.targetRun[0];
    const last = ui.targetRun[ui.targetRun.length - 1];
    const anchorBefore = first.prevId ? POSE_BY_ID[first.prevId] : null;
    const allFilled = ui.slots.length === ui.targetRun.length;
    const allCorrect =
      ui.checked && ui.targetRun.every((p, i) => ui.slots[i] === p.id);

    const anchorText = anchorBefore
      ? `המקטע מתחיל מיד אחרי: <strong>#${anchorBefore.orderLabel} ${escapeHtml(anchorBefore.hebrewName)}</strong>`
      : `המקטע פותח את הסדרה הראשונה מהתנוחה הראשונה (#01)`;

    const slotsHtml = ui.targetRun
      .map((targetPose, i) => {
        const chosenId = ui.slots[i];
        const chosenPose = chosenId ? POSE_BY_ID[chosenId] : null;
        let stateClass = '';
        if (chosenPose) stateClass = 'is-filled';
        if (ui.checked && chosenPose) {
          stateClass = chosenPose.id === targetPose.id ? 'is-correct' : 'is-wrong';
        }
        return `
          <button type="button" class="seq-slot ${stateClass}" data-slot-idx="${i}" ${!chosenPose || ui.checked ? 'disabled' : ''} title="${chosenPose && !ui.checked ? 'לחצו להסרה מהמקום' : ''}">
            <span class="seq-slot-num">מיקום ${i + 1} (#${targetPose.orderLabel})</span>
            ${
              chosenPose
                ? `
                  ${!ui.hideImages ? `<img class="seq-card-thumb" src="${escapeHtml(chosenPose.media.src)}" alt="${escapeHtml(chosenPose.imageAlt)}" width="140" height="105">` : ''}
                  <strong style="font-size:0.86rem;line-height:1.25">${escapeHtml(chosenPose.hebrewName)}</strong>
                  <span style="font-size:0.75rem;color:var(--ink-muted)">${escapeHtml(chosenPose.sanskritHe)}</span>
                `
                : `<span style="font-size:0.82rem;color:var(--ink-muted)">בחרו תנוחה</span>`
            }
          </button>`;
      })
      .join('');

    const poolHtml = ui.pool
      .map((p) => {
        const used = ui.slots.includes(p.id);
        return `
          <button type="button" class="seq-card" data-pool-id="${p.id}" ${used || ui.checked ? 'disabled' : ''}>
            ${!ui.hideImages ? `<img class="seq-card-thumb" src="${escapeHtml(p.media.src)}" alt="${escapeHtml(p.imageAlt)}" width="180" height="135">` : ''}
            <strong style="font-size:0.9rem">${escapeHtml(p.hebrewName)}</strong>
            <span style="font-size:0.78rem;color:var(--indigo);font-weight:600">${escapeHtml(p.sanskritHe)}</span>
            <span style="font-size:0.74rem;color:var(--ink-muted);font-style:italic" dir="ltr">${escapeHtml(p.sanskritLat)}</span>
          </button>`;
      })
      .join('');

    let resultBanner = '';
    if (ui.checked) {
      if (allCorrect) {
        resultBanner = `
          <div class="quiz-feedback is-correct" style="margin-block-start:0">
            <div class="quiz-feedback-head" style="margin-block-end:6px">
              <span class="quiz-feedback-verdict">מושלם! הרצף מסודר בדיוק לפי הסדרה הראשונה ✨</span>
              <button type="button" class="btn btn-primary btn-sm" id="seq-next-btn">לאתגר הבא ←</button>
            </div>
            <p style="font-size:0.88rem;color:var(--ink-secondary)">
              ${ui.targetRun.map((p) => `#${p.orderLabel} ${escapeHtml(p.hebrewName)}`).join(' ← ')}
            </p>
          </div>`;
      } else {
        resultBanner = `
          <div class="quiz-feedback is-wrong" style="margin-block-start:0">
            <div class="quiz-feedback-head" style="margin-block-end:8px">
              <span class="quiz-feedback-verdict">כמעט! הנה הסדר המדויק של חמישיית התנוחות:</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-secondary btn-sm" id="seq-retry-same-btn">נסה שוב אותו מקטע</button>
                <button type="button" class="btn btn-primary btn-sm" id="seq-next-btn">אתגר חדש ←</button>
              </div>
            </div>
            <div class="missed-list" style="justify-content:flex-start;margin:0">
              ${ui.targetRun
                .map(
                  (p) =>
                    `<button type="button" class="pill-btn" data-seq-open-pose="${p.id}">#${p.orderLabel} ${escapeHtml(p.hebrewName)}</button>`
                )
                .join('')}
            </div>
          </div>`;
      }
    }

    workspaceEl.innerHTML = `
      <div class="seq-context-banner">
        <div>
          <span class="stage-badge stage-${first.stage}" style="margin-inline-end:8px">מקטע ${first.order} עד ${last.order}</span>
          <span style="font-size:0.9rem;color:var(--ink-secondary)">${anchorText}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" id="seq-clear-btn" ${ui.slots.length === 0 || ui.checked ? 'disabled' : ''}>נקה בחירה</button>
          <button type="button" class="btn btn-primary btn-sm" id="seq-check-btn" ${!allFilled || ui.checked ? 'disabled' : ''}>בדוק סדר</button>
        </div>
      </div>

      ${resultBanner}

      <div>
        <h2 style="font-size:0.96rem;color:var(--ink-secondary);margin-block-end:8px">הסדר שבחרתם (לחצו על משבצת מלאה כדי להסיר):</h2>
        <div class="seq-slots-grid">${slotsHtml}</div>
      </div>

      <div>
        <h2 style="font-size:0.96rem;color:var(--ink-secondary);margin-block-end:8px">לחצו על התנוחות לפי סדר הופעתן ברצף:</h2>
        <div class="seq-pool-grid">${poolHtml}</div>
      </div>
    `;
  }

  // Event delegation
  stageFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-seq-stage]');
    if (!btn) return;
    ui.stage = btn.dataset.seqStage;
    newChallenge();
  });

  hideImgToggle.addEventListener('click', () => {
    ui.hideImages = !ui.hideImages;
    renderFilters();
    renderWorkspace();
  });

  newBtn.addEventListener('click', () => newChallenge());

  workspaceEl.addEventListener('click', (e) => {
    const poolBtn = e.target.closest('[data-pool-id]');
    if (poolBtn && !ui.checked) {
      const id = poolBtn.dataset.poolId;
      if (!ui.slots.includes(id) && ui.slots.length < ui.targetRun.length) {
        ui.slots.push(id);
        renderWorkspace();
      }
      return;
    }

    const slotBtn = e.target.closest('[data-slot-idx]');
    if (slotBtn && !ui.checked) {
      const idx = Number(slotBtn.dataset.slotIdx);
      if (idx >= 0 && idx < ui.slots.length) {
        ui.slots.splice(idx, 1);
        renderWorkspace();
      }
      return;
    }

    if (e.target.closest('#seq-clear-btn')) {
      ui.slots = [];
      renderWorkspace();
      return;
    }

    if (e.target.closest('#seq-check-btn')) {
      if (ui.slots.length !== ui.targetRun.length) return;
      ui.checked = true;
      const ok = ui.targetRun.every((p, i) => ui.slots[i] === p.id);
      if (ok) {
        state.sequenceSolved = (state.sequenceSolved || 0) + 1;
        saveProgress(state);
        renderFilters();
      }
      renderWorkspace();
      return;
    }

    if (e.target.closest('#seq-retry-same-btn')) {
      ui.slots = [];
      ui.checked = false;
      renderWorkspace();
      return;
    }

    if (e.target.closest('#seq-next-btn')) {
      newChallenge();
      return;
    }

    const openPose = e.target.closest('[data-seq-open-pose]');
    if (openPose) {
      onOpenPose(openPose.dataset.seqOpenPose);
    }
  });

  renderFilters();

  return {
    ensureStarted: () => {
      if (ui.targetRun.length === 0) newChallenge();
    },
    refresh: () => {
      renderFilters();
    },
  };
}
