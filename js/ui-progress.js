import { POSES, POSE_BY_ID as poses, STAGES } from './data/poses.js?v=3.0.1';
import { skills, modes, tasks, makeQuestion, taskLabel } from './catalog.js?v=3.0.1';
import {
  score,
  results,
  valid,
  right,
  ratings,
  DAY,
  titles,
  badges,
  summarizeRatings,
  stamp,
} from './learning.js?v=3.0.1';
import { fresh, backup, mergeBackup } from './state.js?v=3.0.1';
import {
  esc,
  bi,
  button,
  empty,
  selects,
  stages,
  chips,
  meter,
  ratio,
  showDialog,
  shortDate,
  $,
} from './ui.js?v=3.0.1';

const panes = { overview: 'שלי', history: 'ציונים', awards: 'דרגות ותגים', settings: 'הגדרות וגיבוי' };
const filters = { days: 'all', stage: 'all', skill: 'all', mode: 'practice' };
const line = (name, n, t) =>
  `<div class="stat"><div class="line"><span>${esc(name)}</span><b>${ratio(n, t)}</b></div>${meter(n, t)}</div>`;
const accuracy = (s) => (s.percent === null ? 'טרם נמדד' : s.percent + '%');
const metric = (v, t) => `<div><b>${v}</b><small>${t}</small></div>`;

export function filtered(state, filters, now) {
  const match = (e) =>
    (filters.skill === 'all' || e.skill === filters.skill) &&
    (filters.stage === 'all' || filters.stage === e.stage) &&
    (filters.days === 'all' || now - stamp(e) <= Number(filters.days) * DAY);
  return state.sessions
    .filter((s) => s.mode === filters.mode)
    .map((s) => ({ ...s, answers: s.events.filter((e) => e.eventType === 'answer' && match(e)) }))
    .filter((s) => s.answers.length)
    .reverse();
}
export function ratingRows(state, filters, now) {
  const events = [...state.journal, ...state.sessions.flatMap((s) => s.events)];
  const undone = new Set(events.filter((e) => e.eventType === 'undo_rating').map((e) => e.undoOf));
  return events
    .filter(
      (e) =>
        e.eventType === 'self_rating' &&
        !undone.has(e.eventId) &&
        (filters.stage === 'all' || filters.stage === e.stage) &&
        (filters.skill === 'all' || filters.skill === e.skill) &&
        (filters.days === 'all' || now - stamp(e) <= Number(filters.days) * DAY),
    )
    .sort((a, b) => stamp(b) - stamp(a));
}
function ratingTable(state, stats) {
  const rows = ratingRows(state, filters, Date.now());
  const summary = summarizeRatings([...rows].reverse());
  if (!rows.length)
    return empty('אין דירוגים במסנן הזה', button('cards-link', 'לכרטיסיות', '', 'primary'));
  return `<p>ביטחון עצמי ממוצע · ${bi(summary.average + ' / 3')} לפי הדירוג האחרון בכל משימה. מספר משימות · ${summary.count}. לחיצה על משימה תפתח אותה לתרגול.</p>
 <div class="tablewrap"><table class="rating-history"><thead><tr><th>מועד</th><th>משימה</th><th>דירוג</th><th>חזרה מתוכננת</th></tr></thead><tbody>
 ${rows
   .map((e) => {
     const next = stats.due[e.questionId];
     return `<tr><td>${bi(shortDate(stamp(e)))}</td><td>${button('single-task', esc(taskLabel(tasks[e.questionId])), e.questionId, 'quiet')}</td>
  <td>${e.rating} · ${ratings[e.rating]}</td><td>${next == null ? '—' : next <= Date.now() ? 'היום' : bi(shortDate(next))}</td></tr>`;
   })
   .join('')}</tbody></table></div>`;
}
function historyPane(state, stats) {
  const list = filtered(state, filters, Date.now());
  const answers = list.flatMap((s) => s.answers);
  const summary = score(answers);
  const covered = new Set(answers.filter(valid).map((e) => e.itemId)).size;
  return `<div class="actions filters">
  ${selects('mode', 'סוג סבב', { practice: modes.practice, ratings: 'ציון עצמי', sequence: modes.sequence, review: modes.review, exam: modes.exam }, filters.mode)}
  ${selects('days', 'תקופה', { 7: '7 ימים', 30: '30 ימים', all: 'הכול' }, filters.days)}
  ${selects('stage', 'שלב', stages, filters.stage)}
  ${selects('skill', 'מיומנות', { all: 'כל המיומנויות', ...skills }, filters.skill)}</div>
  ${
    filters.mode === 'ratings'
      ? ratingTable(state, stats)
      : `<div class="metrics">${metric(accuracy(summary), 'דיוק משוקלל')}${metric(summary.total, 'משימות לניקוד')}${metric(covered, 'פריטים שונים')}${metric(summary.corrections, 'תוקנו')}</div>
  ${
    list.length
      ? `<div class="tablewrap"><table><thead><tr><th>מועד</th><th>שלב</th><th>נכון</th><th>דיוק</th><th>תוקנו</th></tr></thead>
  <tbody>${list
    .map((s) => {
      const sc = score(s.answers),
        areas = new Set(s.answers.map((e) => e.stage));
      return `<tr><td>${button('history-row', bi(shortDate(s.closed)), s.id, 'quiet')}</td><td>${areas.size === 1 ? stages[[...areas][0]] : 'מעורב'}</td>
   <td>${sc.total ? ratio(sc.hits, sc.total) : '—'}</td><td>${sc.percent === null ? '—' : sc.percent + '%'}</td><td>${sc.corrections}</td></tr>`;
    })
    .join(
      '',
    )}</tbody></table></div><small>לחיצה על התאריך פותחת את כל הניסיונות בסבב. דיוק משוקלל מחושב לפי סך התשובות הראשונות. תיקונים נשמרים בנפרד.</small>`
      : empty('טרם נמדד', button('daily', 'תרגול קצר', '', 'primary'))
  }`
  }`;
}
function awardPane(state, stats) {
  const stamps = Object.entries(state.awards);
  const badgeTargets = {
    detail: [stats.detail, 4, 'זיהוי וריאציות מריצ׳י'],
    return: [stats.recovered, 5, 'טעויות שתוקנו עצמאית אחרי יום'],
    steady: [stats.days, 3, 'ימים עם חמש משימות בשבוע'],
  };
  return `<p>הדרגות מצטברות. הישג שהושג נשמר גם אם יש מה לרענן היום. החותם מתאר ידע בסדרה בלבד ואינו הסמכה להוראה או לביצוע.</p>
 <div class="achievements">${stats.steps
   .map(
     (rows, i) => `<details class="box collapse" ${i === stats.level ? 'open' : ''}>
 <summary><span class="number">${i + 1}</span> ${titles[i + 1]} ${state.awards['level' + (i + 1)] ? '✓' : ''}</summary>
 ${rows.map(([n, t, label]) => line(label, n, t)).join('')}
 ${i === 4 ? '<p>לכל מבחן דרושות 18 תשובות נכונות מתוך 20, ולפחות 4 מתוך 5 בכל תחום. רק מבחנים שהחלו אחרי קבלת דרגה 4 נחשבים.</p>' : ''}</details>`,
   )
   .join('')}</div>
 <h3>תגים אישיים</h3>${Object.entries(badgeTargets)
   .map(([key, [n, t, why]]) => line(badges[key] + ' · ' + why, n, t))
   .join('')}
 <h3>חותמי הידע שלי</h3>
 ${stamps.length ? stamps.map(([key, a]) => `<article class="seal"><img src="./assets/favicon.svg" width="46" alt=""><div><h3>${esc(a.title)}</h3><p>${esc(a.why)}</p><small>${shortDate(a.time)} · במכשיר זה · ${bi(a.version)} · ${bi(a.rules)}</small></div></article>`).join('') : '<p>החותם הראשון יופיע כאן אחרי חמישה זיהויים עצמאיים שונים.</p>'}`;
}
function previousProgress(state) {
  const { mastered, needsReview, quizStats, sequenceSolved } = state.legacy;
  if (
    !mastered.length &&
    !needsReview.length &&
    !quizStats.rounds &&
    !sequenceSolved &&
    !quizStats.totalAnswered
  )
    return '';
  return `<div class="call previous"><strong>ההתקדמות שלך מהגרסה הקודמת נשמרה</strong>
 <p>תנוחות שסומנו · ${mastered.length} מתוך 72 &nbsp;|&nbsp; לחזרה · ${needsReview.length}</p>
 <small>סבבים · ${Number(quizStats.rounds) || 0} &nbsp;|&nbsp; תשובות נכונות · ${Number(quizStats.totalAnswered) > 0 ? ratio(Number(quizStats.totalCorrect) || 0, Number(quizStats.totalAnswered)) : '—'} &nbsp;|&nbsp; שיא ברצף · ${Number(quizStats.bestStreak) || 0} &nbsp;|&nbsp; חמישיות · ${Number(sequenceSolved) || 0}</small>
 <small>הסימונים נשמרו לפי תנוחה. בגרסה החדשה יש 73 תנוחות ומדד הבקיאות מחושב בנפרד.</small>
 ${mastered.length ? button('prior-marks', 'צפייה בתנוחות שסומנו', '', 'quiet') : ''}</div>`;
}
function overview(state, s) {
  const rated = summarizeRatings(
    state.journal.concat(state.sessions.flatMap((r) => r.events)).sort((a, b) => stamp(a) - stamp(b)),
  );
  const goal = s.steps[s.level];
  const quiz = state.sessions.filter((r) => r.mode === 'practice').flatMap((r) => r.events);
  const allReviews = s.reviews.map((key) => tasks[key]);
  return `${previousProgress(state)}<div class="call"><div class="line"><h2>${titles[s.level]}</h2>${button('panel-tab', 'לכל הדרגות', 'awards', 'quiet')}</div>
 <p>${s.level ? 'דרגת ידע נוכחית · ' + s.level : 'הדרך לדרגה הראשונה מתחילה בזיהוי של חמש תנוחות.'}</p>
 ${goal ? `<h3>היעד הבא · ${titles[s.level + 1]}</h3>${goal.map(([n, t, l]) => line(l, n, t)).join('')}` : 'כל דרגות הידע הושגו'}
 </div>
 <div class="metrics">${metric(ratio(s.known.size, POSES.length), 'מבוססות')}${metric(accuracy(score(quiz)), 'דיוק בחידון')}${metric(rated.average ? bi(rated.average + ' / 3') : '—', 'ביטחון עצמי · ' + (rated.count === 1 ? 'דירוג אחד' : rated.count + ' דירוגים'))}${metric(s.reviews.length, 'לחזרה היום')}</div>
 <p>תנוחה מתבססת אחרי זיהוי ומשמעות נכונים בלי עזרה, בהפרש של לפחות 24 שעות. טעות מחזירה אותה לחזרה.</p>
 <div class="actions">${state.draft ? button('resume', 'המשך טיוטה', '', 'primary') : button('daily', 'תרגול קצר', '', 'primary')}
 ${allReviews.length ? button('due', 'חזרה ממוקדת') : ''}${button('notebook', 'הערות אישיות · ' + state.notes.length)}${button('self-history', 'הציונים העצמיים שלי')}
 ${state.awards.level4 ? button('exam', 'מבחן סיום · 20 שאלות') : ''}</div>
 ${state.remind ? line('ימי תרגול בשבעת הימים האחרונים', s.days, state.goal) : ''}
 <small>יום תרגול כולל חמש משימות עצמאיות שונות.</small>
 <details class="box collapse"><summary>תור החזרות</summary>${
   Object.entries(s.due)
     .filter(([key]) => tasks[key])
     .sort((a, b) => a[1] - b[1])
     .map(([k, t]) =>
       button(
         'single-task',
         esc(taskLabel(tasks[k])) + ' · ' + (t <= Date.now() ? 'היום' : shortDate(t)),
         k,
         'note',
       ),
     )
     .join('') || 'אין חזרות מתוכננות'
 }</details>
 <h3>התקדמות לפי שלב</h3>
 ${STAGES.map((stage, i) => line(stage.name, s.counts[i], POSES.filter((p) => p.stage === stage.id).length)).join('')}
 ${line('ספירות בברכות', s.flows, 26)}${line('מעברים במגדיר', s.pairs, POSES.length - 8)}`;
}
function settings(state, available) {
  return `<div class="actions">${selects('primary', 'כותרת התנוחה', { he: 'עברית', sa: 'סנסקריט' }, state.primary)}
 ${selects('goal', 'ימי למידה בשבוע', { 1: 'יום אחד', 3: 'שלושה', 5: 'חמישה' }, state.goal)}
 ${button('remind', state.remind ? 'הסתרת יעד שבועי' : 'הצגת יעד שבועי')}${button('theme', 'החלפת ערכת צבע')}</div>
 <h3>סימונים מהגרסה הקודמת</h3><p>${state.legacy.mastered.length} סומנו בעבר · ${state.legacy.needsReview.length} הוגדרו לחזרה · ${Number(state.legacy.quizStats?.rounds) || 0} סבבים · ${Number(state.legacy.sequenceSolved) || 0} רצפים.</p><small>נתוני העבר מוצגים בנפרד ואינם מעניקים דרגות.</small>
 <h3>שמירה ופרטיות</h3><p>${available ? 'נשמר בדפדפן במכשיר הזה.' : 'שמירה זמנית בלבד.'} בדפדפן משותף אנשים אחרים עשויים לראות את הנתונים. אין סנכרון בין מכשירים.</p>
 <p>הגיבוי כולל הישגים, היסטוריה, דירוגים וסימונים. טיוטות פעילות נשארות כאן. בייבוא יתווספו רשומות חסרות בלבד.</p>
 <label><input type="checkbox" id="withNotes"> לכלול הערות אישיות בגיבוי</label>
 <div class="actions">${button('backup', 'ייצוא גיבוי', '', 'primary')}${button('import', 'ייבוא קובץ')}<input type="file" id="restore" accept=".json" hidden></div>
 <h3>איפוס במכשיר</h3><div class="actions">${button('reset', 'איפוס למידה', '', 'danger')}${button('delete-notes', 'מחיקת כל ההערות', '', 'danger')}</div>`;
}
export function progressController(app) {
  const { state } = app;
  let pane = 'overview';
  function show(next = pane) {
    pane = next;
    const s = app.stats();
    showDialog(
      'panel',
      'ההתקדמות שלי',
      `<div class="tabs">${chips('panel-tab', panes, pane)}</div>${pane === 'history' ? historyPane(state, s) : pane === 'awards' ? awardPane(state, s) : pane === 'settings' ? settings(state, app.available()) : overview(state, s)}`,
    );
  }
  async function action(a, v) {
    switch (a) {
      case 'panel-tab':
        show(v);
        break;
      case 'self-history':
        Object.assign(filters, { mode: 'ratings', stage: 'all', skill: 'all', days: 'all' });
        show('history');
        break;
      case 'history-row': {
        const s = state.sessions.find((s) => s.id === v);
        const failed = s.events.some((e) => valid(e) && (!right(e) || e.assisted));
        showDialog(
          'panel',
          modes[s.mode] + ' · ' + shortDate(s.closed),
          `${button('panel-tab', '→ חזרה לציונים', 'history', 'quiet')}
     ${s.events
       .filter((e) => e.eventType === 'answer')
       .map((e) => {
         const q = tasks[e.questionId] || e;
         return `<div class="answerrow"><b>${esc(taskLabel(q))}</b> · ${results[e.result]} ${e.assisted ? '· נעזר ברמז' : ''} ${e.retryOf ? '· תיקון' : ''}
      <small>${e.choiceId ? 'נבחרה ' + poses[e.choiceId].commonNameHe : ''} ${q.target ? ' · היעד ' + poses[q.target].commonNameHe : ''}</small>
      ${app.stats().excluded.has(e.eventId) ? '<small>חזרה סמוכה או מסייעת · לא נזקפה לדרגה</small>' : ''}
      ${button('pose', 'פתיחת הפריט', e.itemId, 'quiet')}${button('write', 'הערה לעצמי', q.target || q.itemId, 'quiet', `data-occ="${q.skill === 'flow' ? q.key : ''}"`)}</div>`;
       })
       .join('')}
     ${s.mode === 'sequence' ? button('sequence-link', 'למצב רצף') : failed ? button('retry', 'חזרה על טעויות', s.id, 'primary') : button('daily', 'תרגול נוסף', '', 'primary')}`,
        );
        break;
      }
      case 'due':
        app.quiz.begin(
          app
            .stats()
            .reviews.slice(0, 5)
            .map((k) => makeQuestion(tasks[k])),
        );
        break;
      case 'single-task':
        app.quiz.begin([makeQuestion(tasks[v])]);
        break;
      case 'primary':
      case 'goal':
      case 'remind':
        state[a] = a === 'remind' ? !state.remind : a === 'goal' ? Number(v) : v;
        app.save();
        app.render();
        show();
        break;
      case 'backup': {
        const file = new Blob([JSON.stringify(backup(state, $('#withNotes').checked))], {
          type: 'application/json',
        });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = 'ashtanga-progress.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
        break;
      }
      case 'import':
        $('#restore').click();
        break;
      case 'restore': {
        try {
          const merged = mergeBackup(state, JSON.parse(await v.text()));
          if (
            confirm(
              `להוסיף ${merged.sessions.length - state.sessions.length} סבבים ו־${merged.notes.length - state.notes.length} הערות חדשות?`,
            )
          ) {
            Object.assign(state, merged);
            app.update();
            app.render();
            show('overview');
          }
        } catch {
          alert('לא ניתן לייבא את הגיבוי. יש לבדוק את סוג הקובץ והגרסה.');
        }
        break;
      }
      case 'reset':
      case 'delete-notes': {
        if (!app.available()) {
          alert('האחסון אינו זמין. לא ניתן לאשר מחיקה במכשיר.');
          break;
        }
        if (
          !confirm(
            a === 'reset'
              ? 'לאפס את ההתקדמות, הסימונים, היעדים והטיוטות? ההערות וערכת הצבע נשמרות. אפשר לבטל ולייצא גיבוי קודם.'
              : 'למחוק את כל ההערות במכשיר לצמיתות?',
          )
        )
          break;
        if (a === 'reset') {
          app.quiz.reset();
          delete state.legacyPending;
          const { theme, notes, revision } = state;
          Object.assign(state, fresh(), { theme, notes, revision });
          Object.assign(filters, { mode: 'practice', stage: 'all', skill: 'all', days: 'all' });
        } else state.notes = [];
        await app.update();
        app.go('guide');
        break;
      }
      default:
        if (Object.hasOwn(filters, a)) {
          filters[a] = v;
          show();
          $('#' + a)?.focus();
        }
    }
  }
  return { show, action };
}
