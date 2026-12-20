import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackPayload, sendFeedback } from '../js/ui-notes.js?v=3.0.1';
import { fresh, backup, mergeBackup } from '../js/state.js?v=3.0.1';
import { POSES } from '../js/data/poses.js?v=3.0.1';
import { compute } from '../js/learning.js?v=3.0.1';

const sample = {
  submissionId: 'abc-1',
  kind: 'הצעת שם',
  alias: 'גשר',
  body: 'הצעה לבדיקה',
  context: 'פנייה כללית',
  reply: '  example@example.org ',
  notes: ['hidden text'],
  sessions: ['private session'],
  scores: [77],
  journal: ['secret'],
  name: 'sensitive',
};
test('POST is opt-in, with only the stated feedback fields and the Ashtanga subject', async () => {
  let calls = 0;
  const result = await sendFeedback(sample, async (url, init) => {
    calls++;
    assert.equal(url, 'https://formspree.io/f/mrpqyzlg');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.Accept, 'application/json');
    assert.equal(init.headers['Content-Type'], 'application/json');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'origin');
    const msg = JSON.parse(init.body);
    assert.deepEqual(Object.keys(msg).sort(), [
      'app',
      'context',
      'email',
      'message',
      'reference',
      'subject',
      'type',
      'version',
    ]);
    assert.equal(msg.email, 'example@example.org');
    assert.equal(msg.context, 'פנייה כללית');
    assert.equal(msg.subject, 'אשטנגה · הצעת שם');
    assert.equal(msg.message, 'שם מוצע · גשר\nהצעה לבדיקה');
    assert.ok(!/private|sensitive|hidden|secret/.test(init.body));
    return Response.json({ ok: true });
  });
  assert.equal(calls, 1);
  assert.equal(result.status, 'received');
});
test('No address required, fixed topics only, no POST for an empty message', async () => {
  const p = feedbackPayload({ ...sample, kind: 'unrecognized', reply: ' ' });
  assert.ok(!('email' in p));
  assert.equal(p.subject, 'אשטנגה · שאלה כללית');
  let called = false;
  assert.equal(
    (
      await sendFeedback({ body: '   ' }, () => {
        called = true;
      })
    ).status,
    'invalid',
  );
  assert.equal(called, false);
});
test('Failed, throttled and uncertain deliveries do not announce receipt or retry automatically', async () => {
  for (const [expected, response] of [
    ['limit', () => new Response(null, { status: 429 })],
    ['error', () => new Response(null, { status: 403 })],
    ['unknown', () => new Response('<html>check</html>')],
    [
      'unknown',
      () => {
        throw Error('offline');
      },
    ],
    ['unknown', () => Response.json({ ok: false })],
    ['received', () => Response.json({ next: '/thanks' })],
  ]) {
    let count = 0;
    const result = await sendFeedback(sample, async () => {
      count++;
      return response();
    });
    assert.equal(result.status, expected);
    assert.equal(count, 1);
  }
});
test('The 72 original pose ids keep their marks, old reviews, totals and theme across backup and restore', () => {
  const old = POSES.filter((p) => p.id !== 'paschimottanasana-d').map((p) => p.id);
  assert.equal(old.length, 72);
  const marks = old.filter((_, i) => i % 2 === 0).slice(-33);
  const reviews = [old[1], old[old.length - 1]];
  const map = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
  const prev = {
    mastered: map(marks),
    needsReview: map(reviews),
    quizStats: { totalCorrect: 43, totalAnswered: 55, bestStreak: 11, rounds: 7 },
    sequenceSolved: 4,
    theme: 'dark',
  };
  const state = fresh(prev);
  assert.deepEqual(state.legacy, {
    mastered: marks,
    needsReview: reviews,
    quizStats: prev.quizStats,
    sequenceSolved: 4,
  });
  assert.equal(state.theme, 'dark');
  assert.equal(state.sessions.length, 0);
  const stats = compute(state, Date.now());
  assert.equal(stats.known.size, 0);
  for (const id of reviews) assert.ok(stats.reviews.includes('visual:' + id));
  const restored = mergeBackup(fresh(), JSON.parse(JSON.stringify(backup(state))));
  assert.deepEqual(restored.legacy, state.legacy);
});
