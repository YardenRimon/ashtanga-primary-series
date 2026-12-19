import { POSES, STAGES, POSE_BY_ID, getPosesByStage } from './data/poses.js';
import {
  loadProgress,
  saveProgress,
  setMastered,
  isPoseMastered,
  countMastered,
  resetAllProgress,
  escapeHtml,
} from './state.js';
import { createGuideController } from './ui-guide.js';
import { createFlashcardsController } from './ui-flashcards.js';
import { createQuizController } from './ui-quiz.js';
import { createSequenceController } from './ui-sequence.js';

const state = loadProgress();
let activeTab = 'guide';
let currentModalPoseId = null;

const modeTabs = document.querySelectorAll('.mode-tab');
const viewPanels = {
  guide: document.getElementById('view-guide'),
  flashcards: document.getElementById('view-flashcards'),
  quiz: document.getElementById('view-quiz'),
  sequence: document.getElementById('view-sequence'),
};
const headerMasteryText = document.getElementById('header-mastery-text');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const copyLinkBtn = document.getElementById('copy-link-btn');
const openProgressBtn = document.getElementById('open-progress-btn');

const poseDialog = document.getElementById('pose-dialog');
const poseDialogBody = document.getElementById('pose-dialog-body');
const progressDialog = document.getElementById('progress-dialog');
const progressDialogBody = document.getElementById('progress-dialog-body');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function applyTheme(theme) {
  const safe = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', safe);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', safe === 'dark' ? '#11161F' : '#FAF7F1');
  state.theme = safe;
  saveProgress(state);
}

themeToggleBtn.addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
});

function syncUrl(tab, poseId = null) {
  const url = new URL(window.location.href);
  url.searchParams.set('tab', tab);
  if (poseId) {
    url.searchParams.set('pose', poseId);
  } else {
    url.searchParams.delete('pose');
  }
  window.history.replaceState({}, '', url);
}

function updateHeaderMastery() {
  const n = countMastered(state, POSES);
  headerMasteryText.textContent = `${n}/${POSES.length} נשלטות`;
}

let guideCtrl;
let flashcardsCtrl;
let quizCtrl;
let sequenceCtrl;

function onProgressChange() {
  updateHeaderMastery();
  guideCtrl.render();
  flashcardsCtrl.refreshCounts();
}

function switchTab(tab, updateHistory = true) {
  if (!viewPanels[tab]) tab = 'guide';
  activeTab = tab;

  if (tab !== 'quiz') {
    quizCtrl.pauseTimer();
  }

  Object.entries(viewPanels).forEach(([key, panel]) => {
    const active = key === tab;
    panel.hidden = !active;
    panel.classList.toggle('is-active', active);
  });

  modeTabs.forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    if (active) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  if (tab === 'quiz') quizCtrl.ensureStarted();
  if (tab === 'sequence') sequenceCtrl.ensureStarted();
  if (tab === 'flashcards') flashcardsCtrl.refreshCounts();

  if (updateHistory) syncUrl(tab, poseDialog.open ? currentModalPoseId : null);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderPoseModal(poseId) {
  const pose = POSE_BY_ID[poseId];
  if (!pose) return;
  currentModalPoseId = poseId;

  const mastered = isPoseMastered(state, pose.id);

  const siblingsHtml =
    pose.siblings && pose.siblings.length > 1
      ? `
        <div class="variation-box">
          <div style="font-weight:700;font-size:0.88rem;color:var(--indigo)">הבחנה בין וריאציות בסדרה:</div>
          ${pose.variationDiff ? `<p style="font-size:0.88rem;margin-block-start:4px">${escapeHtml(pose.variationDiff)}</p>` : ''}
          <div class="variation-pills">
            ${pose.siblings
              .map((sid) => {
                const sp = POSE_BY_ID[sid];
                const isCur = sid === pose.id;
                return `<button type="button" class="pill-btn ${isCur ? 'is-active' : ''}" data-modal-pose="${sid}" dir="ltr">#${sp.orderLabel} ${escapeHtml(sp.variationLabel || sp.name)}</button>`;
              })
              .join('')}
          </div>
        </div>`
      : pose.variationDiff
      ? `<div class="variation-box"><p style="font-size:0.88rem">${escapeHtml(pose.variationDiff)}</p></div>`
      : '';

  const vinyasaHtml = pose.vinyasaRole
    ? `<div class="variation-box"><div style="font-weight:700;font-size:0.85rem;color:var(--indigo);margin-block-end:3px">מקום בברכות השמש (Surya Namaskara)</div><p style="font-size:0.88rem">${escapeHtml(pose.vinyasaRole)}</p></div>`
    : '';

  const prevPose = pose.prevId ? POSE_BY_ID[pose.prevId] : null;
  const nextPose = pose.nextId ? POSE_BY_ID[pose.nextId] : null;

  poseDialogBody.innerHTML = `
    <div class="dialog-header">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-block-end:4px">
          <span class="stage-badge stage-${pose.stage}">#${pose.orderLabel} / ${POSES.length} • ${escapeHtml(pose.stageInfo.name)}</span>
          ${pose.variationLabel ? `<span class="stage-badge" style="background:var(--accent-soft);color:var(--accent)" dir="ltr">${escapeHtml(pose.variationLabel)}</span>` : ''}
        </div>
        <h2 class="dialog-title" id="pose-dialog-title" dir="ltr">${escapeHtml(pose.name)}</h2>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <button type="button" class="btn btn-ghost btn-sm" id="modal-copy-pose-link" title="העתק קישור ישיר לתנוחה">העתק קישור</button>
        <button type="button" class="icon-btn" id="modal-close-btn" aria-label="סגור">✕</button>
      </div>
    </div>

    <div class="dialog-body">
      <div class="detail-hero-media">
        <img src="${escapeHtml(pose.image)}" alt="${escapeHtml(pose.imageAlt)}" width="720" height="540">
      </div>

      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">
        <div>
          <div style="font-weight:600;color:var(--indigo);font-size:1.02rem" dir="ltr">${escapeHtml(pose.englishName)}</div>
          <div style="font-size:0.94rem;color:var(--ink-secondary)">${escapeHtml(pose.hebrewMeaning)}</div>
        </div>
        <button type="button" class="btn btn-sm ${mastered ? 'btn-success' : 'btn-secondary'}" id="modal-mastery-btn">
          ${mastered ? 'נשלטת ✓' : 'סמן כנשלטת'}
        </button>
      </div>

      <div class="etymology-box">
        <div class="etymology-label">משמעות השם (אטימולוגיה)</div>
        <div class="etymology-meaning">${escapeHtml(pose.hebrewMeaning)}</div>
        <div class="etymology-parts">${escapeHtml(pose.etymology)}</div>
      </div>

      ${vinyasaHtml}
      ${siblingsHtml}

      <div>
        <h3 style="font-size:0.96rem;margin-block-end:8px">איך נראה המנח ודגשים מרכזיים</h3>
        <ul class="detail-cues-list">
          ${pose.visualCues.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
        </ul>
      </div>

      <div class="detail-grid">
        <div class="detail-info-card">
          <div class="detail-info-label">דרישטי (מוקד מבט)</div>
          <div><strong>${escapeHtml(pose.drishti.hebrew)}</strong></div>
          <div style="font-size:0.82rem;color:var(--ink-muted)" dir="ltr">${escapeHtml(pose.drishti.sanskrit)}</div>
        </div>
        <div class="detail-info-card">
          <div class="detail-info-label">נשימות / חזרות וצדדים</div>
          <div><strong>${escapeHtml(pose.breaths)}</strong></div>
          <div style="font-size:0.82rem;color:var(--ink-muted)">${pose.bilateral ? 'מבוצעת בשני צדדים (ימין ושמאל)' : 'תנוחה סימטרית / צד אחד'}</div>
        </div>
      </div>

      <div class="detail-info-card">
        <div class="detail-info-label">מעבר והקשר ברצף</div>
        <div style="font-size:0.9rem;color:var(--ink-secondary)">${escapeHtml(pose.transitionNote)}</div>
      </div>

      <div class="seq-nav-cards">
        <button type="button" class="seq-nav-btn" ${prevPose ? `data-modal-pose="${prevPose.id}"` : 'disabled'}>
          <span class="seq-nav-label">→ התנוחה הקודמת ברצף</span>
          <span class="seq-nav-name" dir="ltr">${prevPose ? `#${prevPose.orderLabel} ${escapeHtml(prevPose.name)}` : 'תחילת הסדרה'}</span>
        </button>
        <button type="button" class="seq-nav-btn" ${nextPose ? `data-modal-pose="${nextPose.id}"` : 'disabled'}>
          <span class="seq-nav-label">התנוחה הבאה ברצף ←</span>
          <span class="seq-nav-name" dir="ltr">${nextPose ? `#${nextPose.orderLabel} ${escapeHtml(nextPose.name)}` : 'סיום הסדרה הראשונה ✨'}</span>
        </button>
      </div>
    </div>
  `;

  poseDialogBody.querySelector('#modal-close-btn').addEventListener('click', () => poseDialog.close());

  poseDialogBody.querySelector('#modal-copy-pose-link').addEventListener('click', async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'guide');
    url.searchParams.set('pose', pose.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('הקישור הישיר לתנוחה הועתק ללוח');
    } catch {
      showToast('העתיקו משורת הכתובת');
    }
  });

  poseDialogBody.querySelector('#modal-mastery-btn').addEventListener('click', () => {
    setMastered(state, pose.id, !isPoseMastered(state, pose.id));
    onProgressChange();
    renderPoseModal(pose.id);
  });

  poseDialogBody.querySelectorAll('[data-modal-pose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openPoseModal(btn.dataset.modalPose);
    });
  });

  syncUrl(activeTab, pose.id);
}

function openPoseModal(poseId) {
  if (!POSE_BY_ID[poseId]) return;
  renderPoseModal(poseId);
  if (!poseDialog.open) {
    poseDialog.showModal();
  }
  const body = poseDialogBody.querySelector('.dialog-body');
  if (body) body.scrollTop = 0;
}

poseDialog.addEventListener('close', () => {
  currentModalPoseId = null;
  syncUrl(activeTab, null);
});

for (const dlg of [poseDialog, progressDialog]) {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
}

function openProgressModal() {
  const totalMastered = countMastered(state, POSES);
  const overallPct = Math.round((totalMastered / POSES.length) * 100);
  const acc =
    state.quizStats.totalAnswered > 0
      ? Math.round((state.quizStats.totalCorrect / state.quizStats.totalAnswered) * 100)
      : 0;

  const stageRows = STAGES.map((stage) => {
    const items = getPosesByStage(stage.id);
    const done = countMastered(state, items);
    const pct = Math.round((done / items.length) * 100);
    return `
      <div style="display:flex;flex-direction:column;gap:5px">
        <div style="display:flex;justify-content:space-between;font-size:0.88rem">
          <strong>${escapeHtml(stage.name)}</strong>
          <span>${done} / ${items.length} (${pct}%)</span>
        </div>
        <div class="linear-bar"><div class="linear-bar-fill" style="width:${pct}%"></div></div>
      </div>`;
  }).join('');

  progressDialogBody.innerHTML = `
    <div class="dialog-header">
      <h2 class="dialog-title" id="progress-dialog-title">התקדמות הלמידה שלך</h2>
      <button type="button" class="icon-btn" id="prog-close" aria-label="סגור">✕</button>
    </div>
    <div class="dialog-body">
      <div class="summary-stats" style="margin-block:0">
        <div class="summary-stat-card">
          <div class="summary-stat-val">${overallPct}%</div>
          <div class="summary-stat-label">${totalMastered}/${POSES.length} נשלטות</div>
        </div>
        <div class="summary-stat-card">
          <div class="summary-stat-val">${acc}%</div>
          <div class="summary-stat-label">דיוק בחידונים (${state.quizStats.totalAnswered})</div>
        </div>
        <div class="summary-stat-card">
          <div class="summary-stat-val">${state.sequenceSolved || 0}</div>
          <div class="summary-stat-label">רצפים נכונים</div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">${stageRows}</div>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn btn-danger btn-sm" id="prog-reset-btn">אפס את כל ההתקדמות</button>
      <button type="button" class="btn btn-primary btn-sm" id="prog-done-btn">סגור</button>
    </div>
  `;

  progressDialogBody.querySelector('#prog-close').addEventListener('click', () => progressDialog.close());
  progressDialogBody.querySelector('#prog-done-btn').addEventListener('click', () => progressDialog.close());

  let confirmArmed = false;
  progressDialogBody.querySelector('#prog-reset-btn').addEventListener('click', (e) => {
    if (!confirmArmed) {
      confirmArmed = true;
      e.currentTarget.textContent = 'לחצו שוב לאישור איפוס סופי';
      return;
    }
    resetAllProgress(state);
    onProgressChange();
    sequenceCtrl.refresh();
    progressDialog.close();
    showToast('התקדמות הלמידה אופסה');
  });

  progressDialog.showModal();
}

applyTheme(state.theme || 'light');
updateHeaderMastery();

guideCtrl = createGuideController({
  state,
  onOpenPose: openPoseModal,
  onJumpTab: (t) => switchTab(t),
});

flashcardsCtrl = createFlashcardsController({
  state,
  onProgressChange,
  onOpenPose: openPoseModal,
});

quizCtrl = createQuizController({
  state,
  onProgressChange,
  onOpenPose: openPoseModal,
});

sequenceCtrl = createSequenceController({
  state,
  onOpenPose: openPoseModal,
});

modeTabs.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('brand-home').addEventListener('click', (e) => {
  e.preventDefault();
  switchTab('guide');
});

openProgressBtn.addEventListener('click', openProgressModal);

copyLinkBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast('הקישור הישיר הועתק ללוח');
  } catch {
    showToast('העתיקו את הקישור משורת הכתובת');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select')) return;

  if (poseDialog.open && currentModalPoseId) {
    const pose = POSE_BY_ID[currentModalPoseId];
    if (e.key === 'ArrowLeft' && pose?.nextId) {
      e.preventDefault();
      openPoseModal(pose.nextId);
    } else if (e.key === 'ArrowRight' && pose?.prevId) {
      e.preventDefault();
      openPoseModal(pose.prevId);
    }
    return;
  }

  if (progressDialog.open) return;

  if (activeTab === 'flashcards') {
    flashcardsCtrl.handleKeydown(e);
  } else if (activeTab === 'quiz') {
    quizCtrl.handleKeydown(e);
  }
});

const params = new URLSearchParams(window.location.search);
const initialTab = params.get('tab') || 'guide';
const initialPose = params.get('pose');
switchTab(initialTab, false);
if (initialPose && POSE_BY_ID[initialPose]) {
  openPoseModal(initialPose);
}
