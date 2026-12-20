import { POSES, POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import { shuffle, tasks, textOnly, clue } from './catalog.js?v=3.0.1';
import { ratings } from './learning.js?v=3.0.1';
import { event } from './state.js?v=3.0.1';
import { include, statuses } from './ui-guide.js?v=3.0.1';
import { esc, button, selects, stages, photo, pair, empty, meter, focusAt } from './ui.js?v=3.0.1';

export function deckFor(c, state, stats) {
  return POSES.filter(
    (p) =>
      (c.stage === 'all' || c.stage === p.stage) &&
      include(p, c.filter, state, stats) &&
      (c.mode !== 'next' || tasks['next:' + p.id]),
  );
}
const initial = () => ({
  stage: 'all',
  filter: 'all',
  mode: 'visual',
  order: 'series',
  ids: [],
  id: null,
  flipped: false,
});
export function cardsController(app) {
  const { state } = app;
  function rebuild(next) {
    const c = (state.cards ??= initial());
    const available = deckFor(c, state, app.stats()).map((p) => p.id);
    if (c.order === 'shuffle') {
      const kept = c.ids.filter((id) => available.includes(id));
      c.ids = [...kept, ...shuffle(available.filter((id) => !kept.includes(id)))];
    } else c.ids = available;
    const id = c.ids.includes(next) ? next : c.ids.includes(c.id) ? c.id : c.ids[0];
    if (id !== c.id) c.flipped = false;
    c.id = id;
    return c;
  }
  function screen() {
    const c = rebuild(),
      p = poses[c.id],
      i = c.ids.indexOf(c.id),
      n = c.ids.length,
      answer = c.mode === 'next' ? poses[p?.nextId] : p;
    const opts = `<details class="box collapse" ${p ? '' : 'open'}><summary>${stages[c.stage]} · ${statuses[c.filter]} · ${{ visual: 'מתמונה לשם', name: 'משם לתמונה', next: 'מה בא אחרי?' }[c.mode]}</summary><div class="actions">
   ${selects('fc-stage', 'שלב', stages, c.stage)}${selects('fc-filter', 'מצב', statuses, c.filter)}
   ${selects('fc-mode', 'כיוון', { visual: 'מתמונה לשם', name: 'משם לתמונה', next: 'הבאה במגדיר' }, c.mode)}
   ${selects('fc-order', 'סדר', { series: 'לפי הסדרה', shuffle: 'ערבוב' }, c.order)}</div></details>`;
    return `<section class="narrow" id="view-flashcards"><div class="line"><h1>כרטיסיות</h1><span>${n ? i + 1 : 0} מתוך ${n}</span></div>${meter(i + 1, n || 1)}${opts}
   ${
     p
       ? `<article class="box flash" id="fc-card">
    <div class="eyebrow">${c.flipped ? 'התשובה' : c.mode === 'next' ? 'מה מגיע מיד אחרי התנוחה במגדיר?' : c.mode === 'visual' ? 'מה שם התנוחה?' : 'איך נראית התנוחה?'}</div>
    ${
      c.flipped
        ? `${photo(answer)}${pair(answer, state)}<small>${answer.transliterationHe} · ${answer.hebrewMeaning}</small>
    <h3>כמה זכרתי לפני החשיפה?</h3>
    <div class="rates">${ratings.map((r, i) => button('rate', `${i} · ${r}<small>${['בסוף הסבב', 'מחר', 'בעוד 3 ימים', 'בעוד שבוע'][i]}</small>`, i)).join('')}</div>
    <small>דירוג עצמי קובע חזרות בלבד. טעות בחידון מקדימה חזרה.</small>
    <div class="actions">${button('pose', 'פרטי התנוחה', answer.id, 'quiet')}${button('write', 'הערה לעצמי', answer.id, 'quiet')}${button('contact', 'דיווח', answer.id, 'quiet')}</div>`
        : `${c.mode !== 'name' ? photo(p, 'איור ללימוד') : ''}${c.mode !== 'visual' ? pair(p, state) : ''}
    ${c.mode === 'visual' && textOnly.has(p.id) ? `<p>${esc(clue(p))}</p>` : ''}
    ${button('flip', 'חשיפת התשובה', '', 'primary')}`
    }
    <div class="line">${button('step-card', '→ הקודמת', '-1')}${button('step-card', 'הבאה ←', '1')}</div></article>`
       : empty('אין כרטיסיות במסנן הזה', button('all-cards', 'לכל הכרטיסיות'))
   }
    ${c.undo ? button('undo-rate', 'ביטול הדירוג האחרון', '', 'quiet') : ''}
    </section>`;
  }
  function action(a, v) {
    const c = state.cards,
      i = c.ids.indexOf(c.id),
      q = tasks[{ visual: 'visual', name: 'meaning', next: 'next' }[c.mode] + ':' + c.id];
    if (a.startsWith('fc-')) {
      c[a.slice(3)] = v;
      c.flipped = false;
      c.ids = [];
      c.id = null;
    } else if (a === 'all-cards') state.cards = initial();
    else if (a === 'step-card') {
      c.id = c.ids[(i + Number(v) + c.ids.length) % c.ids.length];
      c.flipped = false;
    } else if (a === 'flip' && q) c.flipped = true;
    else if (a === 'rate' && c.flipped) {
      const e = event('self_rating', q, null, { rating: Number(v) });
      c.undo = { event: e.eventId, id: c.id, key: q.key };
      state.journal.push(e);
      c.flipped = false;
      app.update();
      rebuild(c.ids[(i + 1) % c.ids.length]);
    } else if (a === 'undo-rate' && c.undo) {
      state.journal.push(event('undo_rating', tasks[c.undo.key], null, { undoOf: c.undo.event }));
      app.update();
      rebuild(c.undo.id);
      c.flipped = true;
      c.undo = null;
    } else return;
    app.save();
    app.render();
    if (a.startsWith('fc-')) {
      document.querySelector('#view-flashcards details').open = true;
      focusAt('#' + a);
    } else focusAt(c.flipped ? '[data-action="rate"]' : '[data-action="flip"]');
  }
  return { screen, action };
}
