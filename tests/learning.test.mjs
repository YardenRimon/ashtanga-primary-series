import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { POSES, POSE_BY_ID as poses, STAGES } from '../js/data/poses.js?v=3.0.1';
import {
  makeQuestion,
  bank,
  tasks,
  contexts,
  exam,
  meaning,
  sequences,
  search,
  formSignature,
  selectQuestions,
} from '../js/catalog.js?v=3.0.1';
import { score, compute, thresholds, unlock, passed, DAY, summarizeRatings } from '../js/learning.js?v=3.0.1';
import { fresh, event, start, finish, backup, mergeBackup } from '../js/state.js?v=3.0.1';
import { recordAnswer, makeRound, defaults, repeatQuestions } from '../js/ui-quiz.js?v=3.0.1';
import { deckFor } from '../js/ui-flashcards.js?v=3.0.1';
import { buildSequence, checkSequence } from '../js/ui-sequence.js?v=3.0.1';
import { formatFeedback, submitFeedback } from '../js/ui-notes.js?v=3.0.1';
const base = Date.parse('2026-12-01T08:00Z');
const item = POSES[0].id;
const task = (skill, id = item) => tasks[skill + ':' + id];
const answer = (q, h = 0, result = 'correct', extra = {}) =>
  event('answer', q, undefined, {
    result,
    occurredAt: new Date(base + h * 3600000).toISOString(),
    ...extra,
  });
const profile = (events) => ({ ...fresh(), sessions: [{ mode: 'practice', events }] });
test('73 stable pose IDs, photos, neighbours and Hebrew labels', () => {
  assert.equal(POSES.length, 73);
  assert.equal(new Set(POSES.map((p) => p.id)).size, 73);
  assert.equal(new Set(POSES.map(meaning)).size, 73);
  assert.deepEqual(
    STAGES.map((s) => POSES.filter((p) => p.stage === s.id).length),
    [7, 18, 31, 17],
  );
  POSES.forEach((p, i) => {
    assert.equal(p.order, i + 1);
    assert.equal(p.prevId, POSES[i - 1]?.id ?? null);
    assert.equal(p.nextId, POSES[i + 1]?.id ?? null);
    assert.ok(existsSync(new URL('../' + p.image, import.meta.url)));
    assert.ok(p.commonNameHe && p.transliterationHe);
    for (const s of [p.name, p.order, p.commonNameHe, p.transliterationHe, ...p.aliasesHe])
      assert.ok(search(s).includes(p), s);
  });
});
test('C → D → reverse plank in every sequential exercise', () => {
  const [c, d, reverse] = POSES.slice(28, 31);
  assert.equal(c.id, 'paschimottanasana-c');
  assert.equal(d.id, 'paschimottanasana-d');
  assert.equal(d.siblings.length, 4);
  assert.match(c.hebrewMeaning, /שילוב אצבעות/);
  assert.match(d.hebrewMeaning, /שורש/);
  assert.equal(d.nextId, 'purvottanasana');
  assert.equal(reverse.prevId, d.id);
  assert.equal(task('next', c.id).target, d.id);
  assert.equal(task('next', d.id).target, reverse.id);
  assert.deepEqual(sequences.find((q) => q.itemId === c.id).order.slice(0, 3), [c.id, d.id, reverse.id]);
});
test('popular names, ranking, short tokens, variants and diacritics', () => {
  for (const [term, answers] of Object.entries({
    גשר: [57, 56],
    גֶּשֶׁר: [57, 56],
    'קשת כלפי מעלה': [57],
    גלגל: [57],
    פרפר: [47, 48],
    'פרפר ב': [48],
    נר: [59],
    'לוחם שני': [25],
    כסא: [23],
    Śavāsana: [73],
    'סטו בנדהאסנה': [56],
    'paschimottanasana D': [30],
  }))
    assert.deepEqual(
      search(term).map((p) => p.order),
      answers,
      term,
    );
});
test('65 pairs and 26 distinct flow steps including both sides', () => {
  assert.equal(bank.length, 237);
  assert.equal(contexts.length, 26);
  assert.equal(bank.filter((q) => q.skill === 'next').length, 65);
  assert.equal(tasks['surya-b-07'].context.side, 'right');
  assert.equal(tasks['surya-b-11'].context.side, 'left');
  for (const def of bank) {
    const q = makeQuestion(def);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options.filter((id) => id === q.target).length, 1);
    if (q.skill === 'meaning') assert.ok(!q.options.some((id) => /\s[A-D]\b/.test(meaning(poses[id]))));
  }
});
test('last pair and C → D mistake retry preserve original stimulus, exact choices and retry parent', () => {
  for (const p of [POSES[28], POSES[71]]) {
    const q = makeQuestion(task('next', p.id));
    const d = makeRound(defaults, {}, [q]);
    assert.ok(
      recordAnswer(
        d,
        q.options.find((id) => id !== q.target),
      ),
    );
    assert.ok(!recordAnswer(d, q.target));
    const retry = repeatQuestions(d);
    assert.equal(retry.length, 1);
    assert.equal(retry[0].itemId, p.id);
    assert.equal(retry[0].target, p.nextId);
    assert.equal(retry[0].retryOf, d.questions[0].instance);
    assert.deepEqual(new Set(retry[0].options), new Set(q.options));
    const r = makeRound(defaults, {}, retry, 'review');
    recordAnswer(r, p.nextId);
    assert.deepEqual(score(r.events), { hits: 0, total: 0, percent: null, corrections: 1 });
  }
});
test('empty round, duplicate answer, timeout and invalid media cannot inflate score', () => {
  assert.equal(makeRound(defaults, {}, []), null);
  assert.equal(makeRound({ ...defaults, stage: 'opening', type: 'next' }, { due: {} }), null);
  const d = makeRound(defaults, {}, [makeQuestion(bank[0])]);
  assert.ok(recordAnswer(d, null, 'timeout'));
  assert.ok(!recordAnswer(d, bank[0].target));
  assert.equal(score(d.events).hits, 0);
  assert.equal(score([answer(bank[0], 1, 'invalid')]).percent, null);
  assert.equal(score([answer(bank[0], 1, 'correct', { assisted: true })]).percent, 0);
});
test('weighted score from 8/10 and 1/5 is 60%', () => {
  const round = (n, h) => bank.slice(0, n).map((q, i) => answer(q, 0, i < h ? 'correct' : 'wrong'));
  assert.equal(score([...round(10, 8), ...round(5, 1)]).percent, 60);
});
test('confidence, undo, pinned reviews and legacy records never grant knowledge', () => {
  const s = fresh({ mastered: { [item]: true }, needsReview: { [POSES[1].id]: true }, theme: 'dark' });
  const e = event('self_rating', task('visual'), null, { rating: 3 });
  s.journal.push(e);
  let t = compute(s, Date.now());
  assert.equal(t.level, 0);
  assert.equal(t.known.size, 0);
  assert.equal(t.reviews.length, 1);
  assert.deepEqual(summarizeRatings(s.journal), { count: 1, average: '3.0' });
  s.journal.push(event('undo_rating', task('visual'), null, { undoOf: e.eventId }));
  assert.equal(summarizeRatings(s.journal).count, 0);
  assert.equal(deckFor({ stage: 'all', filter: 'all', mode: 'next' }, s, t).length, 65);
  assert.equal(deckFor({ stage: 'all', filter: 'known', mode: 'visual' }, s, t).length, 0);
  assert.equal(
    selectQuestions({ ...defaults, type: 'daily' }, t)[0].key,
    task('visual', POSES[1].id).key,
  );
});
test('knowledge requires two independent skills at least 24h apart and resets on error', () => {
  const e = [answer(task('visual')), answer(task('meaning'), 23)];
  const s = profile(e);
  assert.equal(compute(s, base + DAY).known.size, 0);
  e[1] = answer(task('meaning'), 24);
  assert.equal(compute(s, base + DAY).known.size, 1);
  e.push(
    answer(task('visual'), 25, 'wrong'),
    answer(task('visual'), 26, 'correct', { retryOf: 'first' }),
  );
  assert.equal(compute(s, base + 2 * DAY).known.size, 0);
  e.push(answer(task('visual'), 50), answer(task('meaning'), 74));
  assert.equal(compute(s, base + 4 * DAY).known.size, 1);
});
test('sequence choices lock, a correction earns no first attempt points', () => {
  const s = fresh();
  const first = (s.sequence = buildSequence('seated'));
  first.selected = [...first.questions[0].order].reverse();
  checkSequence(s);
  checkSequence(s);
  const r = (s.sequence = buildSequence('seated', false, null, first.questions[0]));
  r.selected = [...r.questions[0].order];
  checkSequence(s);
  assert.equal(s.sessions.length, 2);
  assert.equal(compute(s, base).sequences.size, 0);
  assert.equal(score(r.events).corrections, 1);
});
test('thresholds guard every missing prerequisite, proportional coverage and seven-day exam gap', () => {
  const stats = {
    seen: 73,
    known: new Set(POSES.slice(0, 65)),
    flows: 26,
    pairs: 58,
    sequences: new Set(['a', 'b', 'c']),
    counts: [6, 16, 28, 15],
    passes: [
      { time: base, form: 'a' },
      { time: base + 7 * DAY, form: 'b' },
    ],
  };
  assert.equal(thresholds(stats).level, 5);
  for (const [missing, level] of [
    [{ seen: 4 }, 0],
    [{ known: new Set(POSES.slice(0, 11)) }, 1],
    [{ flows: 25 }, 2],
    [{ pairs: 39 }, 3],
    [{ pairs: 57 }, 4],
    [{ counts: [5, 17, 28, 15] }, 4],
    [
      {
        passes: [
          { time: base, form: 'a' },
          { time: base + 7 * DAY - 1, form: 'b' },
        ],
      },
      4,
    ],
  ])
    assert.equal(thresholds({ ...stats, ...missing }).level, level);
});
test('two distinct possible exams, balanced 5/5/5/5 and 5/5/5/3 fails', () => {
  const one = exam(),
    two = exam([formSignature(one)]);
  assert.notEqual(formSignature(one), formSignature(two));
  for (const form of [one, two]) {
    assert.equal(form.length, 20);
    for (const skill of ['visual', 'meaning', 'next', 'flow'])
      assert.equal(form.filter((q) => q.skill === skill).length, 5);
    assert.equal(form.filter((q) => q.context?.flow === 'A').length, 2);
    let n = 0;
    const events = form.map((q) => answer(q, 0, q.skill === 'flow' && ++n > 3 ? 'wrong' : 'correct'));
    assert.equal(score(events).percent, 90);
    assert.equal(passed(events), false);
  }
});
test('all five levels can be earned from the real bank, awards are unique and historical', () => {
  const events = bank.map((q) => answer(q, q.skill === 'meaning' ? 24 : 0));
  for (const stage of STAGES.slice(1)) events.push(answer(sequences.find((q) => q.stage === stage.id)));
  const state = profile(events);
  let stats = compute(state, base + 2 * DAY);
  assert.equal(stats.level, 4);
  assert.equal(unlock(state, stats, base + 2 * DAY).length, 5);
  const one = exam(),
    two = exam([formSignature(one)]);
  for (const [i, form] of [one, two].entries()) {
    const time = base + (3 + i * 7) * DAY;
    state.sessions.push({
      mode: 'exam',
      questions: form,
      started: time,
      closed: time,
      events: form.map((q) => answer(q, 24 * (3 + i * 7))),
    });
  }
  stats = compute(state, base + 11 * DAY);
  assert.equal(stats.level, 5);
  unlock(state, stats, base + 11 * DAY);
  assert.deepEqual(unlock(state, stats, base + 12 * DAY), []);
  events.push(answer(task('visual'), 300, 'wrong'));
  assert.ok(state.awards.level5);
});
test('backup excludes notes unless selected, merge is idempotent and invalid imports are rejected', () => {
  const s = fresh();
  const d = makeRound(defaults, {}, [makeQuestion(bank[0])]);
  recordAnswer(d, bank[0].target);
  finish(s, d);
  s.notes.push({ itemId: item, noteId: 'my-note', text: 'privateNote', updatedAt: base });
  assert.ok(!JSON.stringify(backup(s)).includes('privateNote'));
  const data = JSON.parse(JSON.stringify(backup(s, true)));
  const once = mergeBackup(fresh(), data);
  assert.equal(once.notes.length, 1);
  assert.deepEqual(mergeBackup(once, data), once);
  data.sessions[0].events[1].result = 'wrong';
  assert.throws(() => mergeBackup(fresh(), data));
});
test('preview, failed and delayed fake feedback use no automatic network or personal history', async () => {
  const data = { kind: 'איור', body: 'הערה', context: 'test', notes: 'omit' };
  assert.equal((await submitFeedback(data)).status, 'preview');
  assert.ok(!formatFeedback(data).includes('omit'));
  assert.equal((await submitFeedback(data, () => Promise.reject(Error()))).status, 'error');
  assert.equal((await submitFeedback(data, async () => ({ status: 'received' }))).status, 'received');
});

import { ratingRows, filtered } from '../js/ui-progress.js?v=3.0.1';
test('rating history respects filters and undone ratings, answered and self-assessed scores stay separate', () => {
  const s = fresh();
  const make = (id, h) =>
    event('self_rating', task('visual', id), null, {
      rating: 2,
      occurredAt: new Date(base + h * 3600000).toISOString(),
    });
  s.journal.push(make(item, 0), make(POSES[10].id, 215), make(POSES[11].id, 210));
  s.journal.push(
    event('undo_rating', task('visual', POSES[10].id), null, { undoOf: s.journal[1].eventId }),
  );
  const filters = { stage: 'all', skill: 'all', days: '7', mode: 'practice' };
  assert.equal(ratingRows(s, filters, base + 10 * DAY).length, 1);
  assert.equal(ratingRows(s, { ...filters, days: 'all' }, base + 10 * DAY).length, 2);
  assert.equal(ratingRows(s, { ...filters, stage: 'opening' }, base + 10 * DAY).length, 0);
  assert.equal(filtered(s, filters, base + 10 * DAY).length, 0);
});
test('hints and repeats do not expose the answer on the next round', () => {
  const d = makeRound(defaults, {}, [makeQuestion(bank[0])]);
  d.questions[0].hinted = true;
  recordAnswer(d, d.questions[0].target);
  const retry = repeatQuestions(d);
  assert.equal(score(d.events).hits, 0);
  assert.equal(retry[0].hinted, false);
  assert.ok(retry[0].retryOf);
});
test('immediate success after a previously exposed task is excluded from evidence', () => {
  const first = answer(task('visual'));
  const again = answer(task('visual'), 1);
  const s = compute(profile([first, again]), base + DAY);
  assert.ok(s.excluded.has(again.eventId));
  assert.equal(s.seen, 1);
});
test('undo and backup also cover sequences, corrections and user-selected data', () => {
  const s = fresh();
  s.sequence = buildSequence('all');
  s.sequence.selected = [...s.sequence.questions[0].order].reverse();
  checkSequence(s);
  s.sequence = buildSequence('all', false, null, s.sequence.questions[0]);
  s.sequence.selected = [...s.sequence.questions[0].order];
  checkSequence(s);
  const restored = mergeBackup(fresh(), JSON.parse(JSON.stringify(backup(s))));
  assert.equal(restored.sessions.length, 2);
  assert.equal(score(restored.sessions[1].events).corrections, 1);
});
