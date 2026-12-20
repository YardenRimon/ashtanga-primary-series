// Pure calculations. Storage, clocks and rendering live outside this module.
import { POSES, STAGES } from './data/poses.js?v=3.0.1';
import { tasks, formSignature } from './catalog.js?v=3.0.1';
export const DAY = 86400000;
export const VERSION = 'primary-3.0';
export const RULES = 'knowledge-1';
export const titles = [
  'היכרות',
  'זיהוי ראשון',
  'שפת התנוחות',
  'ברכות השמש',
  'זיכרון הרצף',
  'בקיאות בסדרה הראשונה',
];
export const badges = { detail: 'עין לפרטים', return: 'חזרה מוצלחת', steady: 'התמדה שקטה' };
export const ratings = ['לא זכרתי', 'נעזרתי ברמז', 'זכרתי במאמץ', 'זכרתי בקלות'];
export const results = {
  correct: 'נכון',
  wrong: 'טעות',
  timeout: 'תם הזמן',
  skip: 'דילוג',
  invalid: 'תקלה טכנית',
};
export const valid = (e) => e.eventType === 'answer' && e.result !== 'invalid';
export const independent = (e) => valid(e) && !e.retryOf && !e.assisted;
export const right = (e) => e.result === 'correct';
export function score(events) {
  const answers = events.filter(valid);
  const total = answers.filter((e) => !e.retryOf).length;
  const hits = answers.filter((e) => independent(e) && right(e)).length;
  return {
    hits,
    total,
    percent: total ? Math.round((100 * hits) / total) : null,
    corrections: answers.filter((e) => e.retryOf && right(e)).length,
  };
}
export const stamp = (e) => Date.parse(e.occurredAt);
export function localDate(time, zone) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(time);
}
export function summarizeRatings(events) {
  const cancelled = new Set(events.filter((e) => e.eventType === 'undo_rating').map((e) => e.undoOf));
  const last = new Map();
  for (const e of events)
    if (e.eventType === 'self_rating' && !cancelled.has(e.eventId)) last.set(e.questionId, e.rating);
  return {
    count: last.size,
    average: last.size ? ([...last.values()].reduce((a, b) => a + b, 0) / last.size).toFixed(1) : null,
  };
}
export function passed(events) {
  return (
    score(events).hits >= 18 &&
    ['visual', 'meaning', 'flow', 'next'].every(
      (skill) => score(events.filter((e) => e.skill === skill)).hits >= 4,
    )
  );
}
export function thresholds(s) {
  const counts = s.counts;
  const exams = s.passes.some((p, i) =>
    s.passes.slice(0, i).some((a) => a.form !== p.form && p.time - a.time >= 7 * DAY),
  );
  const steps = [
    [[s.seen, 5, 'זיהויים עצמאיים']],
    [
      [s.known.size, 12, 'תנוחות מבוססות'],
      [counts.filter(Boolean).length, 2, 'שלבים'],
    ],
    [
      [s.known.size, 24, 'תנוחות מבוססות'],
      [s.flows, 26, 'ספירות נכונות'],
    ],
    [
      [s.known.size, 48, 'תנוחות מבוססות'],
      [Math.min(...counts), 4, 'לפחות בכל שלב'],
      [s.pairs, 40, 'מעברים'],
      [s.sequences.size, 3, 'שלבים עם חמישייה נכונה'],
    ],
    [
      [s.known.size, 65, 'תנוחות מבוססות'],
      ...[6, 15, 24, 14].map((n, i) => [counts[i], n, STAGES[i].shortName]),
      [s.pairs, 58, 'מעברים'],
      [exams ? 2 : s.passes.length ? 1 : 0, 2, 'מבחני סיום שונים בהפרש שבוע'],
    ],
  ];
  const missing = steps.findIndex((level) => level.some(([n, t]) => n < t));
  return { steps, level: missing < 0 ? steps.length : missing };
}
export function compute(state, now) {
  const due = {},
    last = {},
    evidence = {},
    failed = {},
    excludedUntil = {},
    daily = new Map(),
    recovered = new Set(),
    sequences = new Set(),
    known = new Set(),
    passes = [];
  for (const id of state.legacy.needsReview) due['visual:' + id] = 0;
  const events = [...state.journal, ...state.sessions.flatMap((s) => s.events)].sort(
    (a, b) => stamp(a) - stamp(b),
  );
  const cancelled = new Set(events.filter((e) => e.eventType === 'undo_rating').map((e) => e.undoOf));
  const excluded = new Set();
  for (const e of events) {
    const key = e.questionId,
      t = stamp(e),
      id = e.itemId;
    if (e.eventType === 'review_pinned') {
      if (e.pinned) due[key] = 0;
      else delete due[key];
      continue;
    }
    if (e.eventType === 'self_rating' && !cancelled.has(e.eventId)) {
      const next = t + [0, 1, 3, 7][e.rating] * DAY;
      due[key] = failed[key] != null ? Math.min(due[key] ?? Infinity, t + DAY, next) : next;
      continue;
    }
    if (!valid(e)) continue;
    if (!independent(e) || (right(e) && t < (excludedUntil[key] ?? 0))) {
      if (e.assisted) failed[key] = t;
      excluded.add(e.eventId);
      excludedUntil[key] = t + DAY;
      if (tasks[key]) due[key] = t + DAY;
      continue;
    }
    const day = e.localDay || localDate(t, e.timeZone);
    if (!daily.has(day)) daily.set(day, new Set());
    daily.get(day).add(key);
    // A success within 24 hours of exposure is practice. New mistakes still trigger review.
    excludedUntil[key] = t + DAY;
    last[key] = e;
    if (tasks[key]) due[key] = t + (right(e) ? 3 : 1) * DAY;
    if (right(e)) {
      if (t - failed[key] >= DAY) recovered.add(key);
      delete failed[key];
    } else {
      failed[key] = t;
    }
    if (e.skill === 'sequence' && right(e)) sequences.add(e.stage);
    if (!['visual', 'meaning'].includes(e.skill)) continue;
    if (!right(e)) {
      delete evidence[id];
      known.delete(id);
    } else {
      const row = (evidence[id] ??= {});
      const other = row[e.skill === 'meaning' ? 'visual' : 'meaning'];
      if (t - other >= DAY) known.add(id);
      row[e.skill] ??= t;
    }
  }
  const fourth = state.awards['level4']?.time;
  if (fourth != null)
    for (const s of state.sessions) {
      if (
        s.mode === 'exam' &&
        s.started >= fourth &&
        passed(s.events.filter((e) => !excluded.has(e.eventId)))
      )
        passes.push({ time: s.closed, form: formSignature(s.questions) });
    }
  passes.sort((a, b) => a.time - b.time);
  const count = (skill) => Object.values(last).filter((e) => e.skill === skill && right(e)).length;
  const counts = STAGES.map(
    (stage) => POSES.filter((p) => known.has(p.id) && stage.id === p.stage).length,
  );
  const week = new Set(
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      return localDate(d);
    }),
  );
  const days = [...daily].filter(([day, tasks]) => week.has(day) && tasks.size >= 5).length;
  const detail = POSES.filter(
    (p) => p.variationGroup === 'marichyasana' && right(last['visual:' + p.id] || {}),
  ).length;
  const stats = {
    known,
    counts,
    due,
    last,
    days,
    detail,
    passes,
    recovered: recovered.size,
    sequences,
    seen: count('visual'),
    flows: count('flow'),
    pairs: count('next'),
    reviews: Object.keys(due).filter((k) => tasks[k] && due[k] <= now),
    excluded,
  };
  return { ...stats, ...thresholds(stats) };
}
export function unlock(state, stats, now) {
  const earned = [];
  const give = (key, title, why) => {
    if (!state.awards[key]) {
      state.awards[key] = { time: now, title, why, rules: RULES, version: VERSION };
      earned.push(title);
    }
  };
  for (let i = 1; i <= stats.level; i++)
    give(
      'level' + i,
      titles[i],
      stats.steps[i - 1].map(([n, t, label]) => label + ' ' + n + ' מתוך ' + t).join(' · '),
    );
  if (stats.detail === 4) give('detail', badges.detail, 'זיהוי ארבע וריאציות מריצ׳י');
  if (stats.recovered >= 5) give('return', badges.return, 'חמש טעויות שהפכו להצלחות אחרי יום לפחות');
  if (stats.days >= 3)
    give('steady', badges.steady, 'חמש משימות שונות ביום בשלושה משבעת הימים האחרונים');
  return earned;
}
