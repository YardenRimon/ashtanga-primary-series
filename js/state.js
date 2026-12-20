import { POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import { tasks, sequences, contexts } from './catalog.js?v=3.0.1';
import { VERSION, RULES, localDate, results } from './learning.js?v=3.0.1';
export const uid = () =>
  crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint32Array(4))].join('-');
export const legacyKey = 'ashtanga_primary_progress_v1';
export function fresh(old = {}) {
  const ids = (data) => Object.keys(data || {}).filter((id) => data[id] && poses[id]);
  return {
    appId: 'ashtanga',
    schemaVersion: 3,
    revision: 0,
    theme: old.theme === 'dark' ? 'dark' : 'light',
    primary: 'he',
    goal: 3,
    remind: true,
    legacy: {
      mastered: ids(old.mastered),
      needsReview: ids(old.needsReview),
      quizStats: old.quizStats || {},
      sequenceSolved: Number(old.sequenceSolved) || 0,
    },
    journal: [],
    sessions: [],
    awards: {},
    draft: null,
    sequence: null,
    notes: [],
    cards: null,
    lastPose: null,
  };
}
export function event(eventType, q = {}, session = null, extra = {}) {
  const now = Date.now();
  return {
    schemaVersion: 1,
    appId: 'ashtanga',
    eventType,
    eventId: uid(),
    sessionId: session?.id ?? null,
    mode: session?.mode ?? 'cards',
    contentVersion: VERSION,
    rulesVersion: RULES,
    questionId: q.key,
    questionInstanceId: q.instance,
    itemId: q.itemId,
    skill: q.skill,
    stage: q.stage,
    context: q.context || null,
    attemptIndex: q.retryOf ? 2 : 1,
    retryOf: q.retryOf || null,
    assisted: false,
    occurredAt: new Date(now).toISOString(),
    localDay: localDate(now),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    source: 'device',
    ...extra,
  };
}
export function start(mode, questions, extra = {}) {
  const s = {
    id: uid(),
    started: Date.now(),
    mode,
    questions: questions.map((q) => ({ ...q, instance: uid() })),
    events: [],
    ...extra,
  };
  s.events.push(event('session_started', {}, s));
  return s;
}
export function finish(state, s) {
  if (state.sessions.some((r) => r.id === s.id)) return;
  s.closed = Date.now();
  s.events.push(event('session_completed', {}, s));
  state.sessions.push(s);
}
export function abandon(state, s) {
  if (s) state.journal.push(event('session_abandoned', {}, s));
}

// A revision check prevents a background tab from replacing a newer profile.
// Notes use their own record, and never participate in event exports by default.
export async function openStore(warn) {
  let db,
    legacy = {},
    legacyReadable = true;
  try {
    legacy = JSON.parse(localStorage.getItem(legacyKey) || '{}') || {};
  } catch {
    legacyReadable = false;
    warn('לא ניתן לקרוא את נתוני הגרסה הקודמת. הם נשארו במכשיר.');
  }
  let state = fresh(legacy);
  try {
    db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('ashtanga-local-v3', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('profiles');
      r.onsuccess = () => resolve(r.result);
      r.onerror = r.onblocked = () => reject(r.error);
    });
    await new Promise((resolve, reject) => {
      const t = db.transaction('profiles', 'readwrite'),
        s = t.objectStore('profiles');
      const data = s.get('device'),
        notes = s.get('device:notes');
      data.onsuccess = () => {
        if (data.result) {
          state = data.result;
          // If storage was temporarily unavailable, retry migration without overwriting v3 work.
          if (state.legacyPending && legacyReadable) {
            const recovered = fresh(legacy);
            state.legacy = mergeBackup(state, recovered).legacy;
            if (!state.revision) state.theme = recovered.theme;
            delete state.legacyPending;
            s.put(state, 'device');
          }
        } else {
          if (!legacyReadable) state.legacyPending = true;
          const { notes, ...profile } = state;
          s.put(profile, 'device');
        }
      };
      notes.onsuccess = () => (state.notes = notes.result || []);
      t.oncomplete = resolve;
      t.onabort = () => reject(t.error);
    });
  } catch {
    db = null;
    warn('השמירה במכשיר אינה זמינה. השינויים יישמרו רק עד סגירת המסך. אפשר לייצא גיבוי.');
  }
  function save() {
    if (!db) return Promise.resolve(false);
    const revision = state.revision++;
    const { notes, ...profile } = structuredClone(state);
    return new Promise((resolve) => {
      try {
        const t = db.transaction('profiles', 'readwrite'),
          s = t.objectStore('profiles'),
          r = s.get('device');
        r.onsuccess = () => {
          if (!db || r.result?.revision !== revision) {
            t.abort();
            return;
          }
          s.put(profile, 'device');
          s.put(notes, 'device:notes');
        };
        t.oncomplete = () => resolve(true);
        t.onabort = () => {
          db = null;
          warn('השמירה נעצרה. ייתכן שהנתונים השתנו בחלון אחר. יש לגבות את ההתקדמות ולרענן.');
          resolve(false);
        };
      } catch {
        db = null;
        warn('לא ניתן לשמור. אפשר להוריד גיבוי במסך ההתקדמות.');
        resolve(false);
      }
    });
  }
  return { state, save, available: () => !!db };
}
export function backup(state, withNotes = false) {
  const { notes, draft, sequence, cards, ...rest } = state;
  return { ...rest, ...(withNotes ? { notes } : {}) };
}
const questionMap = new Map([...Object.values(tasks), ...sequences].map((q) => [q.key, q]));
const stringId = (x) => typeof x === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(x);
export function mergeBackup(state, data) {
  const check = (ok) => {
    if (!ok) throw Error('קובץ גיבוי לא תואם או פגום');
  };
  check(
    data?.schemaVersion === 3 &&
      data.appId === 'ashtanga' &&
      Array.isArray(data.sessions) &&
      Array.isArray(data.journal),
  );
  const out = structuredClone(state);
  const cleanEvent = (e) => {
    check(
      e.appId === 'ashtanga' &&
        e.contentVersion === VERSION &&
        e.rulesVersion === RULES &&
        stringId(e.eventId) &&
        Number.isFinite(Date.parse(e.occurredAt)),
    );
    const q = questionMap.get(e.questionId);
    check(
      [
        'session_started',
        'session_abandoned',
        'session_completed',
        'answer',
        'review_pinned',
        'hint_used',
        'undo_rating',
        'self_rating',
      ].includes(e.eventType),
    );
    if (!e.eventType.startsWith('session_')) {
      check(q && e.itemId === q.itemId && e.skill === q.skill && q.stage === e.stage);
      if (e.eventType === 'answer')
        check(Object.hasOwn(results, e.result) && (!e.choiceId || poses[e.choiceId]));
      if (e.eventType === 'self_rating') check([0, 1, 2, 3].includes(e.rating));
    }
    return {
      ...e,
      context: q?.context || null,
      localDay: localDate(Date.parse(e.occurredAt), e.timeZone),
    };
  };
  const ids = new Set(out.sessions.map((s) => s.id));
  for (const s of data.sessions) {
    check(
      stringId(s.id) &&
        ['practice', 'exam', 'review', 'sequence'].includes(s.mode) &&
        Number.isFinite(s.closed) &&
        Number.isFinite(s.started),
    );
    if (ids.has(s.id)) continue;
    const questions = s.questions.map((q) => {
      const def = questionMap.get(q.key);
      check(def && stringId(q.instance) && (!q.retryOf || stringId(q.retryOf)));
      if (!def.order)
        check(
          new Set(q.options).size === 4 &&
            q.options.length === 4 &&
            q.options.every((id) => poses[id]) &&
            q.options.includes(def.target),
        );
      return { ...def, instance: q.instance, options: q.options, retryOf: q.retryOf };
    });
    const events = s.events.map(cleanEvent);
    const attempted = events.filter((e) => e.eventType === 'answer');
    check(
      attempted.length === questions.length &&
        new Set(attempted.map((e) => e.questionInstanceId)).size === questions.length,
    );
    for (const q of questions) {
      const a = attempted.find((e) => e.questionInstanceId === q.instance);
      check(a && a.questionId === q.key && a.retryOf == q.retryOf);
      if (q.skill === 'sequence')
        check(
          Array.isArray(a.choiceIds) &&
            a.choiceIds.length === 5 &&
            a.choiceIds.every((id) => q.order.includes(id)),
        );
      const correct =
        q.skill === 'sequence' ? q.order.join() === a.choiceIds.join() : a.choiceId === q.target;
      check((a.result === 'correct') === correct);
    }
    check(events.every((e) => e.sessionId === s.id));
    out.sessions.push({
      id: s.id,
      started: s.started,
      closed: s.closed,
      mode: s.mode,
      questions,
      events,
    });
    ids.add(s.id);
  }
  out.sessions.sort((a, b) => a.closed - b.closed);
  for (const [field, key, rows] of [
    ['journal', 'eventId', data.journal],
    ['notes', 'noteId', data.notes ?? []],
  ]) {
    const known = new Set(out[field].map((e) => e[key]));
    for (const e of rows) {
      if (known.has(e[key])) continue;
      if (field === 'notes') {
        check(
          stringId(e.noteId) &&
            poses[e.itemId] &&
            typeof e.text === 'string' &&
            e.text.length <= 2000 &&
            Number.isFinite(e.updatedAt) &&
            (!e.occurrenceId || contexts.some((q) => q.key === e.occurrenceId && q.target === e.itemId)),
        );
      } else check(!['answer', 'session_completed'].includes(e.eventType));
      out[field].push(field === 'notes' ? e : cleanEvent(e));
      known.add(e[key]);
    }
  }
  for (const field of ['mastered', 'needsReview'])
    out.legacy[field] = [
      ...new Set([...out.legacy[field], ...data.legacy[field].filter((x) => poses[x])]),
    ];
  if (!out.legacy.quizStats?.rounds && Number.isFinite(data.legacy.quizStats?.rounds))
    out.legacy.quizStats = data.legacy.quizStats;
  if (!out.legacy.sequenceSolved && Number.isFinite(data.legacy.sequenceSolved))
    out.legacy.sequenceSolved = data.legacy.sequenceSolved;
  for (const [key, a] of Object.entries(data.awards)) {
    check(
      /^(level[1-5]|detail|return|steady)$/.test(key) &&
        a.rules === RULES &&
        a.version === VERSION &&
        Number.isFinite(a.time) &&
        typeof a.title === 'string' &&
        typeof a.why === 'string',
    );
    if (!out.awards[key] || out.awards[key].time > a.time) out.awards[key] = a;
  }
  return out;
}
