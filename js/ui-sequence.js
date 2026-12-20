import { POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import { sequences, shuffle } from './catalog.js?v=3.0.1';
import { start, event, finish, abandon } from './state.js?v=3.0.1';
import { button, selects, stages, photo, pair, focusAt } from './ui.js?v=3.0.1';
const mix = (order) => {
  const ids = shuffle(order);
  return ids.join() === order.join() ? ids.reverse() : ids;
};
export function buildSequence(stage, hide = false, previous = null, retry = null) {
  const def =
    retry ||
    shuffle(sequences.filter((q) => (stage === 'all' || stage === q.stage) && q.key !== previous))[0];
  const q = { ...def, options: mix(def.order) };
  if (retry) q.retryOf = retry.retryOf || retry.instance;
  return start('sequence', [q], { stage, hide, selected: [] });
}
export function checkSequence(state) {
  const s = state.sequence,
    q = s.questions[0];
  if (s.closed || s.selected.length !== 5 || new Set(s.selected).size !== 5) return;
  const correct = q.order.every((id, i) => s.selected[i] === id);
  s.events.push(event('answer', q, s, { choiceIds: s.selected, result: correct ? 'correct' : 'wrong' }));
  finish(state, s);
}
export function sequenceController(app) {
  const { state } = app;
  function screen() {
    const s = (state.sequence ??= buildSequence('all')),
      q = s.questions[0];
    const ok = s.selected.join() === q.order.join();
    const won = state.sessions.filter(
      (r) => r.mode === 'sequence' && r.events.some((e) => e.result === 'correct' && !e.retryOf),
    ).length;
    return `<section id="view-sequence"><div class="line"><h1>סדר הרצף</h1><span>${won} חמישיות נכונות</span></div>
   <details class="box collapse"><summary>${stages[s.stage]} · ${s.hide ? 'שמות בלבד' : 'שמות ואיורים'}</summary>
   <div class="actions">${selects('seq-stage', 'שלב', Object.fromEntries(Object.entries(stages).filter(([k]) => k !== 'opening')), s.stage)}
   ${button('hide-images', s.hide ? 'הצגת איורים' : 'שמות בלבד')}${button('new-seq', 'החלפת חמישייה')}</div><small>בפתיחה מתרגלים את הספירות בחידון ברכות השמש.</small></details>
   <p>יש לבחור חמש תנוחות לפי הסדר במגדיר, מימין לשמאל. לחיצה על בחירה מסירה אותה.</p>
   <div class="slots">${Array.from({ length: 5 }, (_, i) => {
     const p = poses[s.selected[i]];
     return p
       ? button(
           'remove-seq',
           `<span>${i + 1}</span>${p.commonNameHe}`,
           p.id,
           '',
           s.closed ? 'disabled' : '',
         )
       : `<span>${i + 1}</span>`;
   }).join('')}</div>
   ${
     s.closed
       ? `<div class="answerbox ${ok ? 'good' : 'bad'}" tabindex="-1" id="seq-result">
    <h3>${ok ? (q.retryOf ? 'הרצף תוקן' : 'כל החמישייה נכונה!') : 'הסדר הנכון במגדיר'}</h3>
    <ol>${q.order.map((id) => `<li>${poses[id].commonNameHe}</li>`).join('')}</ol>
    <div class="actions">${ok ? '' : button('retry-seq', 'תרגול חוזר ללא ניקוד')}${button('new-seq', 'לחמישייה הבאה', '', 'primary')}${button('contact', 'דיווח על הרצף', q.itemId)}</div></div>`
       : `
    <div class="actions">${button('check-seq', 'בדיקת הרצף', '', 'primary', s.selected.length < 5 ? 'disabled' : '')}${button('undo-seq', 'ביטול אחרון', '', '', s.selected.length ? '' : 'disabled')}${q.retryOf ? '<small>תרגול תיקון</small>' : ''}</div>
    <div class="seqcards">${q.options.map((id) => button('pick-seq', (s.hide ? '' : photo(poses[id], '')) + pair(poses[id], state), id, '', `aria-pressed="${s.selected.includes(id)}"`)).join('')}</div>`
   }</section>`;
  }
  function action(a, v) {
    const s = state.sequence,
      q = s.questions[0];
    if (a === 'new-seq' || a === 'seq-stage') {
      if (!s.closed && s.selected.length && !confirm('להחליף את החמישייה ולוותר על הבחירות?')) {
        app.render();
        return;
      }
      if (!s.closed) abandon(state, s);
      state.sequence = buildSequence(a === 'seq-stage' ? v : s.stage, s.hide, q.key);
    } else if (a === 'hide-images') s.hide = !s.hide;
    else if (s.closed && a === 'retry-seq') state.sequence = buildSequence(s.stage, s.hide, null, q);
    else if (s.closed) return;
    else if (a === 'check-seq') {
      checkSequence(state);
      app.update();
    } else if (a === 'undo-seq') s.selected.pop();
    else if (q.order.includes(v))
      s.selected = s.selected.includes(v) ? s.selected.filter((id) => id !== v) : [...s.selected, v];
    app.save();
    app.render();
    if (a === 'check-seq') focusAt('#seq-result');
    else if (a === 'pick-seq' || a === 'remove-seq')
      focusAt(
        s.selected.length === 5
          ? '[data-action="check-seq"]'
          : `[data-action="pick-seq"][data-value="${v}"]`,
      );
    else if (a === 'undo-seq') focusAt('[data-action="undo-seq"]');
  }
  return { screen, action };
}
