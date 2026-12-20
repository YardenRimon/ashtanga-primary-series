import { POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import {
  skills,
  tasks,
  selectQuestions,
  exam,
  makeQuestion,
  shuffle,
  formSignature,
  textOnly,
  clue,
  meaning,
  flowLabel,
  taskLabel,
} from './catalog.js?v=3.0.1';
import { score, results, passed, right, ratings } from './learning.js?v=3.0.1';
import { start, finish, abandon, event } from './state.js?v=3.0.1';
import {
  $,
  esc,
  bi,
  button,
  empty,
  selects,
  stages,
  photo,
  pair,
  meter,
  focusAt,
  notify,
} from './ui.js?v=3.0.1';

export const defaults = { stage: 'all', type: 'mixed', length: '5', timed: false };
export function repeatQuestions(session) {
  return session.questions
    .filter((q) =>
      session.events.some(
        (e) =>
          e.eventType === 'answer' &&
          e.questionInstanceId === q.instance &&
          (!right(e) || e.assisted) &&
          e.result !== 'invalid',
      ),
    )
    .map((q) => ({
      ...q,
      hinted: false,
      flagged: false,
      remaining: 8000,
      options: shuffle(q.options),
      retryOf: q.retryOf || q.instance,
    }));
}
export function makeRound(options, stats, questions = null, mode = 'practice') {
  const list = questions ?? selectQuestions(options, stats);
  if (!list.length) return null;
  return start(mode, list, { options: { ...options }, at: 0, remaining: 8000, stage: options.stage });
}
const answerFor = (d, q) =>
  d.events.find((e) => e.eventType === 'answer' && e.questionInstanceId === q.instance);
export function recordAnswer(d, id, result, assisted = false) {
  const q = d.questions[d.at];
  if (answerFor(d, q)) return false;
  assisted = assisted || !!q.hinted;
  if (id && !q.options.includes(id)) return false;
  d.events.push(
    event('answer', q, d, {
      choiceId: id,
      result: id ? (id === q.target ? 'correct' : 'wrong') : result,
      assisted,
    }),
  );
  return true;
}
export function quizController(app) {
  const { state, save, render } = app;
  let timer = null,
    stamp = 0,
    last = '',
    settings = { ...defaults, ...state.draft?.options },
    emptyState = false;
  function pause() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    if (state.draft) save();
  }
  function reset() {
    pause();
    last = '';
    emptyState = false;
    settings = { ...defaults };
  }
  function begin(questions, mode = 'practice', config = defaults) {
    if (
      state.draft &&
      (state.draft.events.length > 1 || state.draft.remaining < 8000) &&
      !confirm('להחליף את הסבב השמור? התשובות שטרם הוגשו יימחקו.')
    )
      return;
    pause();
    abandon(state, state.draft);
    settings = { ...config };
    last = '';
    state.draft = makeRound(config, app.stats(), questions, mode);
    emptyState = !state.draft;
    save();
    app.go('quiz');
  }
  function renderSettings(d) {
    const s = d?.options || settings;
    return `<details class="box collapse" id="quiz-settings"><summary>הגדרות · ${stages[s.stage]} · ${skills[s.type] || (s.type === 'daily' ? 'תרגול קצר' : 'מעורב')} ${s.timed ? ' · 8 שנ׳' : ''}</summary>
  <div class="actions">${selects('qstage', 'שלב', stages, s.stage)}${selects('qtype', 'שאלות', { mixed: 'מעורב', ...Object.fromEntries(Object.entries(skills).filter(([k]) => k !== 'sequence')) }, s.type)}
   ${selects('qlength', 'אורך', { 5: '5 שאלות', 10: '10 שאלות', 20: '20 שאלות', all: 'כל המאגר המסונן' }, s.length)}
   <label><input type="checkbox" id="timed" ${s.timed ? 'checked' : ''}> 8 שניות לשאלה</label>
   ${button('restart', 'סבב חדש', '', 'primary')}</div><small>שינוי הגדרות נכנס לתוקף בהתחלת סבב חדש. שאלות סדר מתייחסות למגדיר החל מתנוחה 8. לספירות יש לבחור בברכות השמש.</small></details>`;
  }
  function screen() {
    if (!state.draft && !last && !emptyState) {
      state.draft = makeRound(settings, app.stats());
      save();
    }
    const d = state.draft;
    const options = renderSettings(d);
    if (!d) {
      const s = state.sessions.find((s) => s.id === last);
      if (!s)
        return (
          options + empty('אין שאלות בשילוב הזה', button('daily', 'תרגול קצר בכל השלבים', '', 'primary'))
        );
      const { total, hits, percent, corrections } = score(s.events);
      const errors = repeatQuestions(s);
      return `<div class="narrow">${options}<div class="box summary">
    <div class="eyebrow">${s.mode === 'review' ? 'תרגול תיקון' : s.mode === 'exam' ? 'מבחן סיום' : 'סיכום החידון'}</div>
    <h1>${s.mode === 'review' ? `${corrections} תיקונים מוצלחים` : total ? `${percent}% · ${hits} מתוך ${total}` : 'אין ציון'}</h1>
    <p>${s.mode === 'exam' ? (passed(s.events) ? 'עמדת בסף הציון. תנאי הזמן והעצמאות נבדקים במסך הדרגות.' : 'נדרשות לפחות 18 הצלחות ו־4 בכל תחום.') : s.mode === 'review' ? 'התיקונים נשמרו בנפרד מהציון.' : 'הציון מבוסס על התשובה הראשונה ללא עזרה.'}</p>
    <div class="actions">${errors.length ? button('retry', 'חזרה על טעויות · ' + errors.length, s.id, 'primary') : ''}${button('restart', 'סיבוב חדש')}${button('progress', 'ההתקדמות שלי')}</div>
    ${s.questions
      .map((q) => {
        const answer = answerFor(s, q);
        return `<div class="line answerrow"><span>${esc(taskLabel(q))}<small>תשובה · ${poses[q.target].commonNameHe} · ${bi(poses[q.target].name)}</small></span><strong>${answer?.assisted ? 'עם רמז · ' : ''}${results[answer?.result] || ''}</strong>${button('contact', q.flagged ? 'דיווח שסומן' : 'דיווח', q.itemId, 'quiet', `data-q="${q.key}"`)}</div>`;
      })
      .join('')}
    </div></div>`;
    }
    const q = d.questions[d.at],
      a = answerFor(d, q),
      p = poses[q.itemId],
      t = poses[q.target],
      isExam = d.mode === 'exam';
    const answered = d.events.filter((e) => e.eventType === 'answer').length;
    const timed = d.options.timed && !a;
    const streak = d.events
      .filter((e) => e.eventType === 'answer')
      .reverse()
      .findIndex((e) => !right(e) || e.assisted);
    const chain = streak < 0 ? answered : streak;
    const prompt = {
      meaning: 'מה משמעות השם?',
      visual: 'איזו תנוחה מוצגת?',
      next: 'מה מגיע מיד אחריה במגדיר?',
      flow: 'איזו תנוחה מגיעה בספירה הזאת?',
    }[q.skill];
    const clueText = q.skill === 'visual' && textOnly.has(p.id);
    const image = q.skill !== 'meaning' && !clueText && a?.result !== 'invalid';
    const explanation =
      q.skill === 'flow'
        ? flowLabel(q.context)
        : q.skill === 'next'
          ? 'לפי סדר המגדיר'
          : skills[q.skill];
    const hidden = timed && !timer;
    const rate = d.events.some(
      (e) => e.eventType === 'self_rating' && e.questionInstanceId === q.instance,
    );
    return `<section id="view-quiz" class="narrow">
    <div class="line"><h1 tabindex="-1" id="question-number">${isExam ? 'מבחן' : d.mode === 'review' ? 'תיקון' : 'שאלה'} ${d.at + 1} מתוך ${d.questions.length}</h1>
    <span class="sub">${isExam ? 'תוצאות בסיום' : d.mode === 'review' ? 'ללא ניקוד' : 'נכון · ' + score(d.events).hits + (chain > 1 ? ' · רצף ' + chain : '')}</span></div>
    ${meter(answered, d.questions.length)}
    ${isExam ? '' : options}
    ${timed ? `<div class="line clock"><progress id="timer" max="8000" value="${d.remaining}" aria-label="זמן שנותר"></progress>${button('clock', timer ? 'השהיה' : d.remaining === 8000 ? 'התחלה · 8 שניות' : 'המשך שעון', '', 'primary')}</div>` : ''}
    ${hidden ? '<div class="box empty">השאלה תופיע עם הפעלת השעון. אפשר לעצור בכל רגע.</div>' : ''}
    <div class="quizgrid ${hidden ? 'waiting' : ''}" id="quiz-board">
    <div class="stimulus">${image ? photo(p, q.skill === 'visual' ? 'איור לזיהוי. ניתן לעבור לתיאור מילולי.' : p.commonNameHe) : ''}
    ${clueText ? `<p>${esc(clue(p))}</p>` : ''}
    ${q.skill === 'meaning' ? `<h2>${bi(p.name)}</h2>` : ['flow', 'next'].includes(q.skill) ? pair(p, state) : ''}
    ${q.skill === 'visual' && !a && !clueText ? `<details class="alt"><summary>תיאור מילולי</summary>${esc(clue(p))}</details>` : ''}</div>
    <div><span class="eyebrow">${explanation}</span><h2 id="question">${prompt}</h2>
    ${q.hinted ? `<div class="call">רמז · ${q.skill === 'meaning' ? esc(meaning(t).slice(0, 9) + '…') : bi(t.name.slice(0, 5) + '…')}<small>השאלה לא תזכה בנקודה</small></div>` : ''}<div class="options">${q.options
      .map((id, i) => {
        const option = poses[id],
          yes = a && !isExam && id === q.target,
          no = a && !isExam && id === a.choiceId && !yes;
        const label = q.skill === 'meaning' ? esc(meaning(option)) : bi(option.name);
        return button(
          'answer',
          `<span class="number">${i + 1}</span><span>${label}${a && !isExam && q.skill !== 'meaning' ? `<small>${esc(option.commonNameHe)}</small>` : ''}</span>${yes ? ' ✓' : no ? ' ×' : ''}`,
          id,
          'option ' + (yes ? 'good' : no ? 'bad' : ''),
          a || hidden ? 'disabled' : '',
        );
      })
      .join('')}</div>
    ${
      a
        ? `<div class="answerbox ${isExam ? '' : right(a) ? 'good' : 'bad'}" id="quiz-feedback" tabindex="-1" role="status">
     ${
       isExam
         ? 'התשובה נשמרה'
         : `<strong>${a.result === 'invalid' ? 'המדיה לא זמינה · השאלה לא תיספר' : right(a) ? (a.assisted ? 'נכון עם רמז' : 'נכון!') : results[a.result] + ' · התשובה הנכונה'}</strong> · ${t.commonNameHe} · ${bi(t.name)}
     ${q.skill === 'meaning' ? '' : `<small>${q.skill === 'next' && t.id === 'paschimottanasana-d' ? 'ב־C האצבעות משולבות. ב־D יד אחת אוחזת בשורש כף היד השנייה.' : t.hebrewMeaning}</small>`}`
     }
     ${button('advance', answered === d.questions.length ? 'סיום והצגת תוצאות' : 'לשאלה הבאה ←', '', 'primary')}</div>
     ${!isExam && !rate && a.result !== 'invalid' ? `<details class="collapse"><summary>כמה זכרתי לפני החשיפה?</summary>${ratings.map((r, i) => button('quiz-rate', i + ' · ' + r, i)).join('')}</details>` : ''}`
        : `<div class="actions">${button('skip-final', 'לא יודע', '', 'quiet')}${!isExam && !q.hinted && d.mode !== 'review' ? button('hint', 'רמז ללא ניקוד', '', 'quiet') : ''}${d.questions.length - answered > 1 ? button('skip', 'דלג בינתיים', '', 'quiet') : ''}</div>`
    }
     </div></div>
     <div class="actions">${isExam ? button('flag', q.flagged ? 'סומן לדיווח בסוף' : 'סימון לדיווח בסוף', '', 'quiet') : button('report-question', 'דיווח על השאלה', '', 'quiet')}
     ${a && !isExam ? button('write', 'הערה לעצמי', q.target, 'quiet', `data-occ="${q.skill === 'flow' ? q.key : ''}"`) : ''}</div>
    </section>`;
  }
  function answer(id, result) {
    const d = state.draft;
    if (!d || (d.options.timed && !timer && result !== 'invalid')) return;
    if (!recordAnswer(d, id, result)) return;
    pause();
    save();
    render();
    focusAt('#quiz-feedback');
  }
  async function clock() {
    if (timer) {
      pause();
      render();
      return;
    }
    const d = state.draft;
    if (!d || !d.options.timed || answerFor(d, d.questions[d.at])) return;
    const img = $('#quiz-board img');
    if (img)
      try {
        await img.decode();
      } catch {
        if (img.isConnected) answer(null, 'invalid');
        return;
      }
    if (
      d !== state.draft ||
      answerFor(d, d.questions[d.at]) ||
      timer ||
      document.hidden ||
      $('dialog[open]') ||
      !$('#quiz-board')
    )
      return;
    stamp = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      d.remaining = Math.max(0, d.remaining - (now - stamp));
      stamp = now;
      if ($('#timer')) $('#timer').value = d.remaining;
      if (!d.remaining) answer(null, 'timeout');
    }, 70);
    render();
    focusAt('#question-number');
  }
  function action(a, v) {
    const d = state.draft,
      q = d?.questions[d.at];
    switch (a) {
      case 'daily':
        begin(null, 'practice', { ...defaults, type: 'daily' });
        break;
      case 'restart':
        begin(null, 'practice', {
          stage: $('#qstage').value,
          type: $('#qtype').value,
          length: $('#qlength').value,
          timed: $('#timed').checked,
        });
        break;
      case 'practice-one': {
        const skills = tasks['next:' + v] ? ['next', 'visual', 'meaning'] : ['visual', 'meaning'];
        begin(skills.map((skill) => makeQuestion(tasks[skill + ':' + v])));
        break;
      }
      case 'retry': {
        const s = state.sessions.find((s) => s.id === v);
        if (s) begin(repeatQuestions(s), 'review');
        break;
      }
      case 'exam': {
        const qs = exam(
          state.sessions.filter((s) => s.mode === 'exam').map((s) => formSignature(s.questions)),
        );
        if (qs.length) begin(qs, 'exam');
        else notify('טרם נמצא טופס מתאים');
        break;
      }
      case 'clock':
        clock();
        break;
      case 'hint':
        if (!q.hinted && !answerFor(d, q) && d.mode !== 'exam') {
          q.hinted = true;
          d.events.push(event('hint_used', q, d, { assisted: true }));
          save();
          render();
          focusAt('.option');
        }
        break;
      case 'answer':
        answer(v);
        break;
      case 'skip-final':
        answer(null, 'skip');
        break;
      case 'skip':
      case 'advance': {
        if (a === 'advance' && !answerFor(d, q)) break;
        if (a === 'skip' && d.options.timed && !timer) break;
        pause();
        const i = d.questions.findIndex((candidate, i) => i > d.at && !answerFor(d, candidate));
        const next = i >= 0 ? i : d.questions.findIndex((c) => !answerFor(d, c));
        q.remaining = d.remaining;
        if (next < 0) {
          finish(state, d);
          last = d.id;
          state.draft = null;
          app.update();
        } else {
          d.at = next;
          d.remaining = d.questions[next].remaining ?? 8000;
          save();
        }
        render();
        window.scrollTo(0, 0);
        focusAt('#question-number');
        break;
      }
      case 'quiz-rate':
        d.events.push(event('self_rating', q, d, { rating: Number(v) }));
        save();
        render();
        focusAt('#quiz-feedback');
        break;
      case 'flag':
        q.flagged = true;
        save();
        render();
        notify('סומן לדיווח בסיכום');
        break;
      case 'report-question':
        app.contact({
          itemId: answerFor(d, q) ? q.itemId : null,
          key: q.key,
          instance: q.instance,
          opaque: !answerFor(d, q),
          num: d.at + 1,
          kind: 'שאלה בחידון',
        });
        break;
    }
  }
  return {
    screen,
    action,
    pause,
    reset,
    begin,
    active: () => !!timer,
    mediaError: () => answer(null, 'invalid'),
  };
}
