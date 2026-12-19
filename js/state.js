const STORAGE_KEY = 'ashtanga_primary_progress_v1';

const defaultProgress = () => ({
  mastered: {},      // { [poseId]: true }
  needsReview: {},   // { [poseId]: true }
  quizStats: {
    rounds: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    bestStreak: 0,
  },
  sequenceSolved: 0,
  theme: 'light',
});

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw);
    return {
      ...defaultProgress(),
      ...parsed,
      mastered: parsed.mastered || {},
      needsReview: parsed.needsReview || {},
      quizStats: {
        ...defaultProgress().quizStats,
        ...(parsed.quizStats || {}),
      },
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function setMastered(state, poseId, isMastered) {
  if (isMastered) {
    state.mastered[poseId] = true;
    delete state.needsReview[poseId];
  } else {
    delete state.mastered[poseId];
  }
  saveProgress(state);
}

export function markNeedsReview(state, poseId) {
  delete state.mastered[poseId];
  state.needsReview[poseId] = true;
  saveProgress(state);
}

export function isPoseMastered(state, poseId) {
  return Boolean(state.mastered[poseId]);
}

export function isPoseNeedsReview(state, poseId) {
  return Boolean(state.needsReview[poseId]);
}

export function countMastered(state, poses) {
  let n = 0;
  for (const p of poses) {
    if (state.mastered[p.id]) n += 1;
  }
  return n;
}

export function resetAllProgress(state) {
  const theme = state.theme || 'light';
  const fresh = defaultProgress();
  fresh.theme = theme;
  Object.assign(state, fresh);
  saveProgress(state);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
