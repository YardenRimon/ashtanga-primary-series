import { POSES, POSE_BY_ID as byId, SURYA_FLOWS } from './data/poses.js?v=3.0.1';

export const normalize = (text) =>
  String(text)
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{Mark}/gu, '')
    .replace(/['"׳״’‘]/gu, '')
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .trim();
const index = new Map(
  POSES.map((p) => [
    p.id,
    [
      p.commonNameHe,
      p.name,
      p.transliterationHe,
      ...p.aliasesHe,
      p.englishName,
      p.hebrewMeaning,
      p.etymology,
      p.variationLabel,
      p.vinyasaRole,
    ]
      .filter(Boolean)
      .map(normalize),
  ]),
);
export function search(text) {
  const q = normalize(text);
  if (!q) return POSES;
  if (/^\d+$/.test(q)) return POSES.filter((p) => p.order === Number(q));
  const groups = [[], [], [], []];
  for (const p of POSES) {
    const f = index.get(p.id);
    if (f[0] === q) groups[0].push(p);
    else if (f.includes(q)) groups[1].push(p);
    else if (f.some((s) => (' ' + s + ' ').includes(' ' + q + ' '))) groups[2].push(p);
    else if (q.split(' ').at(-1).length >= 3 && f.some((s) => (' ' + s).includes(' ' + q)))
      groups[3].push(p);
  }
  return groups.flat();
}
export function shuffle(values) {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const skills = {
  visual: 'זיהוי',
  meaning: 'משמעות',
  next: 'מה בא אחרי?',
  flow: 'ברכות השמש',
  sequence: 'חמישיות',
};
export const modes = {
  practice: 'חידון',
  review: 'תיקון',
  exam: 'מבחן סיום',
  sequence: 'רצף',
  cards: 'כרטיסיות',
};
export const contexts = Object.entries(SURYA_FLOWS).flatMap(([flow, { steps }]) =>
  steps.slice(1, -1).map((step, i) => ({
    key: `surya-${flow.toLowerCase()}-${step.count.padStart(2, '0')}`,
    skill: 'flow',
    itemId: steps[i].poseId,
    target: step.poseId,
    stage: 'opening',
    context: {
      flow,
      fromCount: i,
      targetCount: i + 1,
      side: flow === 'B' ? { 7: 'right', 11: 'left' }[i + 1] || null : null,
    },
  })),
);
export const bank = [
  ...POSES.flatMap((p) =>
    ['visual', 'meaning'].map((skill) => ({
      skill,
      key: skill + ':' + p.id,
      itemId: p.id,
      target: p.id,
      stage: p.stage,
    })),
  ),
  ...POSES.filter((p) => p.order >= 8 && p.nextId).map((p) => ({
    skill: 'next',
    key: 'next:' + p.id,
    itemId: p.id,
    target: p.nextId,
    stage: p.stage,
  })),
  ...contexts,
];
export const tasks = Object.fromEntries(bank.map((q) => [q.key, q]));
export const sequences = POSES.filter(
  (p) => p.stage !== 'opening' && POSES[p.index + 4]?.stage === p.stage,
).map((p) => ({
  key: 'seq:' + p.id,
  skill: 'sequence',
  stage: p.stage,
  itemId: p.id,
  order: POSES.slice(p.index, p.index + 5).map((v) => v.id),
}));
export const textOnly = new Set([
  'padahastasana',
  'janu-sirsasana-a',
  'janu-sirsasana-b',
  'paschimottanasana-c',
  'paschimottanasana-d',
]);
export const clue = (p) => p.visualCues.join(' ').split(/(?:בספר|וריאציה)/)[0];
export function meaning(p) {
  // A variation letter in the prompt must not identify the correct response.
  return p.hebrewMeaning
    .replace(/\s[A-D](?:\/D)?(?=\s|$)/g, '')
    .replace(/לוחם \(לוחם (\d)\)/, 'לוחם $1');
}
export function makeQuestion(q) {
  const target = byId[q.target];
  const pool = POSES.filter(
    (p) =>
      p.id !== q.target &&
      p.id !== q.itemId &&
      p.commonNameHe !== target.commonNameHe &&
      meaning(p) !== meaning(target),
  );
  const siblings = target.variationGroup
    ? pool.filter((p) => p.variationGroup === target.variationGroup)
    : [];
  const choices = [
    ...new Set([
      ...shuffle(siblings).slice(0, 2),
      ...shuffle(pool.filter((p) => p.stage === target.stage)),
      ...shuffle(pool),
    ]),
  ].slice(0, 3);
  return { ...q, options: shuffle([target, ...choices].map((p) => p.id)) };
}

export function selectQuestions({ type, stage, length }, stats, now = Date.now()) {
  const matching = bank.filter(
    (q) =>
      (stage === 'all' || q.stage === stage) && (['mixed', 'daily'].includes(type) || type === q.skill),
  );
  const count = length === 'all' ? matching.length : Number(length);
  const due = shuffle(matching.filter((q) => stats.due[q.key] <= now)).sort(
    (a, b) => stats.due[a.key] - stats.due[b.key],
  );
  const fresh = shuffle(matching.filter((q) => stats.due[q.key] == null));
  const later = shuffle(matching.filter((q) => stats.due[q.key] > now));
  const candidates =
    type === 'daily' ? [...due.slice(0, 3), ...fresh, ...due.slice(3), ...later] : shuffle(matching);
  const selected = [];
  for (const q of candidates) {
    if (type === 'daily' && selected.some((t) => t.itemId === q.itemId)) continue;
    selected.push(makeQuestion(q));
    if (selected.length >= count) break;
  }
  return selected;
}
export const formSignature = (questions) =>
  questions
    .map((q) => q.key)
    .sort()
    .join('|');
export function exam(previousForms = []) {
  for (let i = 0; i < 10; i++) {
    const parts = ['visual', 'meaning', 'next', 'A', 'B'].map((s, k) => {
      const n = [5, 5, 5, 2, 3][k],
        pool = bank.filter((q) => q.skill === s || q.context?.flow === s);
      return shuffle(pool).slice(0, n);
    });
    const qs = shuffle(parts.flat());
    if (qs.length === 20 && !previousForms.includes(formSignature(qs))) return qs.map(makeQuestion);
  }
  return [];
}
export function flowLabel(context) {
  if (!context) return '';
  const side = context.side === 'right' ? ' · ימין' : context.side === 'left' ? ' · שמאל' : '';
  return `ברכה ${context.flow} · ספירה ${context.targetCount}${side}`;
}
export const taskLabel = (q) =>
  q.skill === 'flow' ? flowLabel(q.context) : `${skills[q.skill]} · ${byId[q.itemId].commonNameHe}`;
