import { POSES, STAGES, POSE_BY_ID, getPosesByStage } from './data/poses.js';
import {
  isPoseMastered,
  setMastered,
  saveProgress,
  escapeHtml,
  shuffleArray,
} from './state.js';

export function createQuizController({ state, onProgressChange, onOpenPose }) {
  const ui = {
    stage: 'all',
    qtype: 'mixed', // 'mixed' | 'visual' | 'next' | 'meaning'
    length: '10',
    timerEnabled: false,
    questions: [],
    idx: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    answered: false,
    missedIds: [],
    timerHandle: null,
  };

  const stageFiltersEl = document.getElementById('quiz-stage-filters');
  const typeFiltersEl = document.getElementById('quiz-type-filters');
  const lengthSelect = document.getElementById('quiz-length-select');
  const timerToggle = document.getElementById('quiz-timer-toggle');
  const restartBtn = document.getElementById('quiz-restart-btn');

  const activeWrap = document.getElementById('quiz-active');
  const summaryWrap = document.getElementById('quiz-summary');
  const progressText = document.getElementById('quiz-progress-text');
  const scoreText = document.getElementById('quiz-score-text');
  const streakText = document.getElementById('quiz-streak-text');
  const timerTrack = document.getElementById('quiz-timer-track');
  const timerFill = document.getElementById('quiz-timer-fill');
  const boardEl = document.getElementById('quiz-board');
  const feedbackEl = document.getElementById('quiz-feedback');

  function clearTimer() {
    if (ui.timerHandle) {
      clearInterval(ui.timerHandle);
      ui.timerHandle = null;
    }
  }

  function pickDistractors(correctPose, pool, count = 3) {
    const candidates = pool.filter((p) => p.id !== correctPose.id);
    const sameGroup = candidates.filter(
      (p) => correctPose.variationGroup && p.variationGroup === correctPose.variationGroup
    );
    const sameStage = candidates.filter(
      (p) => p.stage === correctPose.stage && !sameGroup.includes(p)
    );
    const others = candidates.filter((p) => p.stage !== correctPose.stage);

    const picked = [];
    for (const bucket of [shuffleArray(sameGroup), shuffleArray(sameStage), shuffleArray(others)]) {
      for (const item of bucket) {
        if (picked.length < count) picked.push(item);
      }
    }
    return picked.slice(0, count);
  }

  function buildQuestion(pose, requestedType) {
    let type = requestedType;
    if (type === 'mixed') {
      const types = pose.nextId ? ['visual', 'next', 'meaning'] : ['visual', 'meaning'];
      type = types[Math.floor(Math.random() * types.length)];
    }
    if (type === 'next' && !pose.nextId) {
      type = 'visual';
    }

    if (type === 'visual') {
      const distractors = pickDistractors(pose, POSES, 3);
      const options = shuffleArray([pose, ...distractors]).map((p) => ({
        id: p.id,
        title: p.name,
        titleLtr: true,
        sub: `${p.englishName} • ${p.hebrewMeaning}`,
        isCorrect: p.id === pose.id,
      }));
      return {
        type: 'visual',
        targetPose: pose,
        heading: 'איזו תנוחה מופיעה באיור?',
        options,
      };
    }

    if (type === 'next') {
      const nextPose = POSE_BY_ID[pose.nextId];
      const nearby = POSES.filter(
        (p) => p.id !== nextPose.id && p.id !== pose.id && Math.abs(p.order - nextPose.order) <= 6
      );
      const fallbackPool = nearby.length >= 3 ? nearby : POSES.filter((p) => p.id !== pose.id);
      const distractors = pickDistractors(nextPose, fallbackPool, 3);
      const options = shuffleArray([nextPose, ...distractors]).map((p) => ({
        id: p.id,
        title: p.name,
        titleLtr: true,
        sub: `${p.englishName} • ${p.hebrewMeaning}`,
        isCorrect: p.id === nextPose.id,
      }));
      return {
        type: 'next',
        targetPose: pose,
        answerPose: nextPose,
        heading: `איזו תנוחה מגיעה מיד אחרי ${pose.name} ברצף?`,
        options,
      };
    }

    const distinctPool = POSES.filter(
      (p) => p.id !== pose.id && p.hebrewMeaning !== pose.hebrewMeaning && p.variationGroup !== pose.variationGroup
    );
    const distractors = pickDistractors(pose, distinctPool, 3);
    const options = shuffleArray([pose, ...distractors]).map((p) => ({
      id: p.id,
      title: p.hebrewMeaning,
      titleLtr: false,
      sub: p.englishName,
      subLtr: true,
      isCorrect: p.id === pose.id,
    }));
    return {
      type: 'meaning',
      targetPose: pose,
      heading: 'מה משמעות שם התנוחה?',
      options,
    };
  }

  function startRound(customPoseList = null) {
    clearTimer();
    let pool = customPoseList ? [...customPoseList] : getPosesByStage(ui.stage);
    if (ui.qtype === 'next') {
      pool = pool.filter((p) => Boolean(p.nextId));
    }
    pool = shuffleArray(pool);
    const maxLen = ui.length === 'all' || customPoseList ? pool.length : Math.min(Number(ui.length), pool.length);
    const selected = pool.slice(0, maxLen);

    ui.questions = selected.map((pose) => buildQuestion(pose, ui.qtype));
    ui.idx = 0;
    ui.score = 0;
    ui.streak = 0;
    ui.bestStreak = 0;
    ui.answered = false;
    ui.missedIds = [];

    activeWrap.hidden = false;
    summaryWrap.hidden = true;
    renderFilters();
    renderQuestion();
  }

  function renderFilters() {
    const stages = [
      { id: 'all', label: `הכל (${POSES.length})` },
      ...STAGES.map((s) => ({
        id: s.id,
        label: `${s.shortName} (${getPosesByStage(s.id).length})`,
      })),
    ];
    stageFiltersEl.innerHTML = stages
      .map(
        (s) =>
          `<button type="button" class="pill-btn ${ui.stage === s.id ? 'is-active' : ''}" data-quiz-stage="${s.id}">${escapeHtml(s.label)}</button>`
      )
      .join('');

    typeFiltersEl.querySelectorAll('.pill-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.qtype === ui.qtype);
    });

    timerToggle.textContent = `מצב מהיר (8 שנ׳): ${ui.timerEnabled ? 'פעיל' : 'כבוי'}`;
    timerToggle.classList.toggle('is-active', ui.timerEnabled);
    timerToggle.setAttribute('aria-pressed', String(ui.timerEnabled));
  }

  function startQuestionTimer() {
    clearTimer();
    if (!ui.timerEnabled) {
      timerTrack.hidden = true;
      return;
    }
    timerTrack.hidden = false;
    const total = 8000;
    const start = Date.now();
    timerFill.style.width = '100%';
    ui.timerHandle = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.max(0, 100 - (elapsed / total) * 100);
      timerFill.style.width = `${pct}%`;
      if (elapsed >= total) {
        clearTimer();
        submitAnswer(-1);
      }
    }, 80);
  }

  function renderQuestion() {
    if (ui.idx >= ui.questions.length) {
      renderSummary();
      return;
    }
    const q = ui.questions[ui.idx];
    const pose = q.targetPose;
    ui.answered = false;

    progressText.textContent = `שאלה ${ui.idx + 1} מתוך ${ui.questions.length}`;
    scoreText.textContent = `ניקוד: ${ui.score}`;
    streakText.textContent = ui.streak > 1 ? `רצף: ${ui.streak} 🔥` : `רצף: ${ui.streak}`;
    feedbackEl.hidden = true;

    let stimulusHtml = '';
    if (q.type === 'visual') {
      stimulusHtml = `
        <div class="quiz-stimulus-card">
          <div class="quiz-img-wrap">
            <img src="${escapeHtml(pose.image)}" alt="תנוחת אשטנגה לזיהוי" width="560" height="420">
            <span class="pose-num-badge">שלב: ${escapeHtml(pose.stageInfo.shortName)}</span>
          </div>
          <p style="font-size:0.84rem;color:var(--ink-muted)">שימו לב למנח הידיים, הרגליים, הפיתול והווריאציה.</p>
        </div>`;
    } else if (q.type === 'next') {
      stimulusHtml = `
        <div class="quiz-stimulus-card">
          <div class="quiz-img-wrap">
            <img src="${escapeHtml(pose.image)}" alt="${escapeHtml(pose.imageAlt)}" width="560" height="420">
            <span class="pose-num-badge">#${pose.orderLabel}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:2px">
            <strong style="font-size:1.12rem" dir="ltr">${escapeHtml(pose.name)}</strong>
            <span style="font-size:0.86rem;color:var(--ink-secondary)">${escapeHtml(pose.englishName)} • ${escapeHtml(pose.hebrewMeaning)}</span>
          </div>
        </div>`;
    } else {
      stimulusHtml = `
        <div class="quiz-stimulus-card">
          <div class="quiz-text-stimulus">
            <span class="stage-badge stage-${pose.stage}" style="margin-block-end:10px">#${pose.orderLabel} • ${escapeHtml(pose.stageInfo.shortName)}</span>
            <div class="fc-prompt-sanskrit" dir="ltr">${escapeHtml(pose.name)}</div>
          </div>
          <p style="font-size:0.84rem;color:var(--ink-muted)">בחרו את המשמעות המדויקת של שם התנוחה.</p>
        </div>`;
    }

    const optionsHtml = q.options
      .map(
        (opt, i) => `
        <button type="button" class="quiz-option" data-opt-idx="${i}">
          <span class="quiz-option-num">${i + 1}</span>
          <span class="quiz-option-main">
            <span class="quiz-option-title" ${opt.titleLtr ? 'dir="ltr"' : ''}>${escapeHtml(opt.title)}</span>
            ${opt.sub ? `<span class="quiz-option-sub" ${opt.subLtr ? 'dir="ltr"' : ''}>${escapeHtml(opt.sub)}</span>` : ''}
          </span>
        </button>`
      )
      .join('');

    boardEl.innerHTML = `
      ${stimulusHtml}
      <div>
        <h2 class="quiz-question-heading">${escapeHtml(q.heading)}</h2>
        <div class="quiz-options-list" id="quiz-options-list">${optionsHtml}</div>
      </div>
    `;

    startQuestionTimer();
  }

  function submitAnswer(optIdx) {
    if (ui.answered) return;
    ui.answered = true;
    clearTimer();

    const q = ui.questions[ui.idx];
    const chosen = optIdx >= 0 ? q.options[optIdx] : null;
    const isCorrect = Boolean(chosen && chosen.isCorrect);
    const focusPose = q.type === 'next' ? q.answerPose : q.targetPose;

    if (isCorrect) {
      ui.score += 1;
      ui.streak += 1;
      if (ui.streak > ui.bestStreak) ui.bestStreak = ui.streak;
      setMastered(state, focusPose.id, true);
    } else {
      ui.streak = 0;
      if (!ui.missedIds.includes(focusPose.id)) {
        ui.missedIds.push(focusPose.id);
      }
    }

    state.quizStats.totalAnswered += 1;
    if (isCorrect) state.quizStats.totalCorrect += 1;
    if (ui.bestStreak > state.quizStats.bestStreak) {
      state.quizStats.bestStreak = ui.bestStreak;
    }
    saveProgress(state);
    onProgressChange();

    scoreText.textContent = `ניקוד: ${ui.score}`;
    streakText.textContent = ui.streak > 1 ? `רצף: ${ui.streak} 🔥` : `רצף: ${ui.streak}`;

    const buttons = boardEl.querySelectorAll('.quiz-option');
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      const opt = q.options[i];
      if (opt.isCorrect) {
        btn.classList.add('is-correct');
      } else if (i === optIdx) {
        btn.classList.add('is-wrong');
      } else {
        btn.classList.add('is-dimmed');
      }
    });

    const verdict =
      optIdx === -1
        ? `נגמר הזמן — התשובה הנכונה: ${focusPose.name}`
        : isCorrect
        ? `מדויק! ${focusPose.name}`
        : `לא מדויק — התשובה הנכונה: ${focusPose.name}`;

    const masteredNow = isPoseMastered(state, focusPose.id);
    const nextLabel = ui.idx + 1 < ui.questions.length ? 'לשאלה הבאה ←' : 'לסיכום החידון ←';

    feedbackEl.className = `quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    feedbackEl.hidden = false;
    feedbackEl.innerHTML = `
      <div class="quiz-feedback-head">
        <div class="quiz-feedback-verdict">${escapeHtml(verdict)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm ${masteredNow ? 'btn-success' : 'btn-ghost'}" id="quiz-toggle-mastery">
            ${masteredNow ? 'נשלטת ✓' : 'סמן כנשלטת'}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="quiz-open-detail">כרטיס מלא</button>
          <button type="button" class="btn btn-primary btn-sm" id="quiz-next-btn">${nextLabel}</button>
        </div>
      </div>
      <div style="display:grid;gap:6px;font-size:0.9rem;color:var(--ink-secondary)">
        <div><strong>משמעות:</strong> <span dir="ltr">${escapeHtml(focusPose.englishName)}</span> · ${escapeHtml(focusPose.hebrewMeaning)} — <span>${escapeHtml(focusPose.etymology)}</span></div>
        ${focusPose.variationDiff ? `<div><strong>הבחנת הווריאציה:</strong> ${escapeHtml(focusPose.variationDiff)}</div>` : ''}
        <div><strong>מיקום ברצף:</strong> #${focusPose.orderLabel} (${escapeHtml(focusPose.stageInfo.name)}) ${focusPose.nextName ? `• הבאה ברצף: <strong dir="ltr">${escapeHtml(focusPose.nextName)}</strong>` : '• סיום הסדרה'}</div>
      </div>
    `;

    feedbackEl.querySelector('#quiz-next-btn').addEventListener('click', () => {
      ui.idx += 1;
      renderQuestion();
    });

    feedbackEl.querySelector('#quiz-open-detail').addEventListener('click', () => {
      onOpenPose(focusPose.id);
    });

    feedbackEl.querySelector('#quiz-toggle-mastery').addEventListener('click', (e) => {
      const nextState = !isPoseMastered(state, focusPose.id);
      setMastered(state, focusPose.id, nextState);
      onProgressChange();
      e.currentTarget.textContent = nextState ? 'נשלטת ✓' : 'סמן כנשלטת';
      e.currentTarget.className = `btn btn-sm ${nextState ? 'btn-success' : 'btn-ghost'}`;
    });
  }

  function renderSummary() {
    clearTimer();
    activeWrap.hidden = true;
    summaryWrap.hidden = false;

    state.quizStats.rounds += 1;
    saveProgress(state);

    const total = ui.questions.length || 1;
    const acc = Math.round((ui.score / total) * 100);
    const headline =
      acc >= 90
        ? 'שליטה מרשימה בסדרה הראשונה!'
        : acc >= 70
        ? 'התקדמות נהדרת — הרצף מתחיל להיטמע!'
        : 'סיבוב תרגול מצוין — חזרה ממוקדת על הטעויות תחזק את הזיכרון.';

    const missedHtml = ui.missedIds.length
      ? `
        <h3 style="font-size:1rem;margin-block-start:16px">תנוחות שכדאי לחזור עליהן (לחצו לפרטים):</h3>
        <div class="missed-list">
          ${ui.missedIds
            .map((id) => {
              const p = POSE_BY_ID[id];
              return `<button type="button" class="pill-btn" data-summary-pose="${p.id}" dir="ltr">#${p.orderLabel} ${escapeHtml(p.name)}</button>`;
            })
            .join('')}
        </div>`
      : `<p style="color:var(--success-ink);font-weight:600;margin-block:14px">ללא אף טעות בסיבוב זה! ✨</p>`;

    summaryWrap.innerHTML = `
      <span class="eyebrow">סיכום סיבוב</span>
      <h2 class="mode-title">${headline}</h2>
      <div class="summary-stats">
        <div class="summary-stat-card">
          <div class="summary-stat-val">${ui.score}/${ui.questions.length}</div>
          <div class="summary-stat-label">ציון</div>
        </div>
        <div class="summary-stat-card">
          <div class="summary-stat-val">${acc}%</div>
          <div class="summary-stat-label">דיוק</div>
        </div>
        <div class="summary-stat-card">
          <div class="summary-stat-val">${ui.bestStreak}</div>
          <div class="summary-stat-label">רצף שיא</div>
        </div>
      </div>
      ${missedHtml}
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-block-start:10px">
        ${ui.missedIds.length ? `<button type="button" class="btn btn-warn" id="quiz-retry-missed">תרגל רק את הטעויות (${ui.missedIds.length})</button>` : ''}
        <button type="button" class="btn btn-primary" id="quiz-new-round">התחל סיבוב חדש</button>
      </div>
    `;

    summaryWrap.querySelectorAll('[data-summary-pose]').forEach((b) => {
      b.addEventListener('click', () => onOpenPose(b.dataset.summaryPose));
    });
    summaryWrap.querySelector('#quiz-retry-missed')?.addEventListener('click', () => {
      const missedPoses = ui.missedIds.map((id) => POSE_BY_ID[id]).filter(Boolean);
      startRound(missedPoses);
    });
    summaryWrap.querySelector('#quiz-new-round').addEventListener('click', () => startRound());
  }

  stageFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-quiz-stage]');
    if (!btn) return;
    ui.stage = btn.dataset.quizStage;
    startRound();
  });

  typeFiltersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-qtype]');
    if (!btn) return;
    ui.qtype = btn.dataset.qtype;
    startRound();
  });

  lengthSelect.addEventListener('change', () => {
    ui.length = lengthSelect.value;
    startRound();
  });

  timerToggle.addEventListener('click', () => {
    ui.timerEnabled = !ui.timerEnabled;
    renderFilters();
    if (!ui.answered && !activeWrap.hidden) startQuestionTimer();
  });

  restartBtn.addEventListener('click', () => startRound());

  boardEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-opt-idx]');
    if (!btn || ui.answered) return;
    submitAnswer(Number(btn.dataset.optIdx));
  });

  function handleKeydown(e) {
    if (activeWrap.hidden) return;
    if (!ui.answered && ['1', '2', '3', '4'].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (ui.questions[ui.idx]?.options[idx]) {
        e.preventDefault();
        submitAnswer(idx);
      }
    } else if (ui.answered && e.key === 'Enter') {
      e.preventDefault();
      ui.idx += 1;
      renderQuestion();
    }
  }

  renderFilters();

  return {
    ensureStarted: () => {
      if (ui.questions.length === 0) startRound();
    },
    pauseTimer: clearTimer,
    handleKeydown,
  };
}
