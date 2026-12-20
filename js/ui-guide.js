import { POSES, POSE_BY_ID as poses, SURYA_FLOWS, AUTHORITATIVE_SOURCES } from './data/poses.js?v=3.0.1';
import { search, contexts, flowLabel } from './catalog.js?v=3.0.1';
import {
  esc,
  bi,
  button,
  empty,
  selects,
  stages,
  chips,
  photo,
  pair,
  ratio,
  reviewButton,
  showDialog,
} from './ui.js?v=3.0.1';
import { titles } from './learning.js?v=3.0.1';

export const guide = { q: '', stage: 'all', filter: 'all', layout: 'grid', flow: 'A', open: false };
export const statuses = {
  all: 'כל התנוחות',
  new: 'חדשות',
  due: 'לחזרה היום',
  planned: 'מתוכננות',
  known: 'מבוססות',
  legacy: 'סומן בעבר',
};
export function include(p, filter, state, stats) {
  const keys = ['visual:', 'meaning:', 'next:'].map((k) => k + p.id);
  switch (filter) {
    case 'due':
      return keys.some((k) => stats.reviews.includes(k));
    case 'new':
      return (
        keys.every((k) => stats.due[k] == null && !stats.last[k]) &&
        !state.legacy.mastered.includes(p.id)
      );
    case 'known':
      return stats.known.has(p.id);
    case 'planned':
      return keys.some((k) => stats.due[k] > Date.now());
    case 'legacy':
      return state.legacy.mastered.includes(p.id);
    default:
      return true;
  }
}
const status = (p, state, stats) =>
  stats.known.has(p.id)
    ? 'מבוססת'
    : include(p, 'due', state, stats)
      ? 'לחזרה'
      : state.legacy.mastered.includes(p.id)
        ? 'סומן בעבר'
        : '';
function flowList() {
  const steps = SURYA_FLOWS[guide.flow].steps;
  return `<details id="flows" class="box collapse" ${guide.open ? 'open' : ''}><summary>ברכות השמש · תרגול לפי ספירה</summary>
 <div class="actions">${chips('flow', { A: 'ברכה A · 9 ספירות', B: 'ברכה B · 17 ספירות' }, guide.flow)}${button('practice-flow', 'לתרגל את הברכה', guide.flow, 'primary')}</div>
 <div class="steps">${steps
   .map((s) => {
     const task = contexts.find(
       (q) => q.context.flow === guide.flow && q.context.targetCount === Number(s.count),
     );
     const p = poses[s.poseId];
     return button(
       'pose',
       `<span class="number">${s.count}</span>${photo(p, '', '', true)}<span><strong>${esc(p.commonNameHe)}</strong> · ${s.breath}<small>${bi(s.sanskritCount)} · ${s.note}</small></span>`,
       p.id,
       'step',
       task ? `data-occ="${task.key}"` : '',
     );
   })
   .join('')}</div></details>`;
}
export function renderGuide(state, stats) {
  const d = state.draft,
    resume = d && (d.events.length > 1 || d.remaining < 8000) && d.questions.length;
  const text = resume ? 'ממשיכים בתרגול?' : stats.reviews.length ? 'זמן לחזרה קצרה' : 'מה מתרגלים היום?';
  const feature = POSES[9];
  return `<section id="view-guide">
 <div id="welcome" class="hero" ${guide.q ? 'hidden' : ''}><div>
 <div class="eyebrow">תרגול אישי · ${titles[stats.level]}</div><h1>${text}</h1>
 <p>${resume ? `תשובות שנשמרו · ${ratio(d.events.filter((e) => e.eventType === 'answer').length, resume)}` : stats.reviews.length ? `משימות לחזרה · ${stats.reviews.length}` : 'חמש שאלות על שמות, תנוחות ורצף'}</p>
 <div class="actions">${button(resume ? 'resume' : 'daily', resume ? 'המשך תרגול ←' : 'התחל תרגול קצר ←', '', 'primary')}
 ${state.lastPose ? button('pose', 'לתנוחה האחרונה', state.lastPose, 'quiet') : ''}</div></div>
 ${photo(feature, '', 'hero-image')}</div>
 <div class="guidehead"><h2>מגדיר התנוחות</h2><div class="actions">${chips('layout', { grid: 'כרטיסים', list: 'רשימה' }, guide.layout)}</div></div>
 <div class="searchrow"><div class="search"><label class="sr" for="guide-search">חיפוש לפי שם או מספר</label><svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
 <input type="search" id="guide-search" autocomplete="off" placeholder="שם, כינוי או מספר · למשל גשר" value="${esc(guide.q)}"></div>
 ${selects('guide-filter', 'מצב למידה', statuses, guide.filter)}</div>
 <div class="stagebar">${chips('stage', { ...stages, all: 'הכול', opening: 'ברכות' }, guide.stage)}</div>
 <div id="guide-content">${guideResults(state, stats)}</div>
 </section>`;
}
export function guideResults(state, stats) {
  const all = search(guide.q);
  const list = all.filter(
    (p) => (guide.stage === 'all' || p.stage === guide.stage) && include(p, guide.filter, state, stats),
  );
  const active = guide.q || guide.filter !== 'all' || guide.stage !== 'all';
  const cards = list
    .map((p) => {
      const tag = status(p, state, stats);
      return `<article class="tile"><button data-action="pose" data-value="${p.id}">
  <span class="art">${photo(p, '', '', p.order > 8)}<span class="num">${p.orderLabel}</span>${tag ? `<span class="tag">${tag}</span>` : ''}</span>
  <span class="description"><span class="stage ${p.stage}">${p.stageInfo.shortName}</span>${pair(p, state)}
  ${p.disambiguationHe ? `<small>${p.disambiguationHe}</small>` : ''}</span></button></article>`;
    })
    .join('');
  return `<div class="meta"><span role="status">${list.length} מתוך ${POSES.length} תנוחות ${guide.q && all.length > list.length ? ' · הוסתרו בסינון ' + (all.length - list.length) : ''}</span>
 ${active ? button('clear-search', 'ניקוי סינון', '', 'quiet') : button('contact', 'הצעות ושאלות', '', 'quiet')}</div>
 ${!guide.q && guide.filter === 'all' && ['opening', 'all'].includes(guide.stage) ? flowList() : ''}
 ${list.length ? `<div class="tiles ${guide.layout}">${cards}</div>` : empty('לא נמצאה התאמה', button('clear-search', 'לכל התנוחות') + button('contact', 'הצעת שם חדש', '', 'primary'))}`;
}
export function showPose(id, occ, state, stats) {
  const p = poses[id],
    task = contexts.find((q) => q.key === occ && q.target === id);
  if (!p) return;
  const step = task ? SURYA_FLOWS[task.context.flow].steps[task.context.targetCount] : null;
  const nav = (delta) => {
    const other = task
      ? contexts.find(
          (q) =>
            q.context.flow === task.context.flow &&
            q.context.targetCount === task.context.targetCount + delta,
        )
      : null;
    const next = task ? poses[other?.target] : POSES[p.index + delta];
    return next
      ? button(
          'replace-pose',
          `<small>${delta < 0 ? '→ הקודמת' : 'הבאה ←'}</small>${next.commonNameHe}`,
          next.id,
          '',
          `data-occ="${other?.key || ''}"`,
        )
      : '<span></span>';
  };
  const notes = state.notes.filter(
    (n) => n.itemId === p.id && (!n.occurrenceId || n.occurrenceId === task?.key),
  );
  showDialog(
    'panel',
    `<span class="stage ${p.stage}">${p.orderLabel} · ${p.stageInfo.shortName}</span>`,
    `
 <div class="detail"><div>${photo(p)}
 <div class="actions">${reviewButton(p.id, stats)}${button('share', 'העתקת קישור')}</div></div>
 <div><h2>${state.primary === 'he' ? p.commonNameHe : bi(p.name)}</h2><h3>${state.primary === 'he' ? bi(p.name) : p.commonNameHe}</h3>
 <p>${p.transliterationHe}<br>${bi(p.englishName)}</p>
 ${step ? `<div class="call"><b>${flowLabel(task.context)}</b><br>${step.breath} · ${step.note}</div>` : ''}
 <div class="actions">${button('write', 'הערה לעצמי', id, 'primary')}${button('contact', 'פנייה לצוות', id)}</div>
 <p class="sub">שמות נוספים · ${p.aliasesHe.slice(0, 4).map(esc).join(' · ')}</p>${button('alias', 'אצלנו קוראים לזה…', id, 'quiet')}
 </div></div>
 ${notes.map((n) => button('edit-note', esc(n.text), n.noteId, 'note')).join('')}
 <nav class="nextprev" aria-label="מעבר בין תנוחות">${nav(-1)}${nav(1)}</nav>
 ${p.siblings.length ? `<h3>השוואת וריאציות</h3><div class="siblings">${p.siblings.map((k) => button('replace-pose', photo(poses[k], '') + bi(poses[k].name.split(' ').at(-1)), k, '', `aria-pressed="${k === id}"`)).join('')}</div><p>${p.variationDiff || ''}</p>` : ''}
 <h3>משמעות השם</h3><p>${p.hebrewMeaning}</p><small>${p.etymology}</small>
 <h3>איך מזהים?</h3><ul>${p.visualCues.map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
 <div class="call"><b>מבט</b> · ${p.drishti.hebrew} ${bi(p.drishti.sanskrit)}<br><b>שהייה</b> · ${p.breaths} ${p.bilateral ? ' · לשני הצדדים' : ''}</div>
 <h3>ברצף</h3><p>${p.vinyasaRole || ''} ${p.transitionNote}</p>
 <div class="actions">${button('practice-one', p.nextId && p.order >= 8 ? 'תרגול התנוחה והמעבר הבא' : 'תרגול התנוחה', id, 'primary')}${button('contact', 'דיווח על האיור', id, '', 'data-kind="איור"')}</div>`,
  );
}
export function sources() {
  showDialog(
    'panel',
    'על הסדרה',
    `<p>גרסה 3.0 · מגדיר ללימוד שמות ורצף. המידע והאיורים מיועדים ללמידה ולא להנחיה אישית או להסמכה.</p>
 <p>במגדיר הזה ארבע וריאציות של הכפיפה בישיבה. שמות ואחיזות משתנים בין מורים. ראו <a href="https://www.joekotlan.com/yoga/" target="_blank" rel="noopener">פירוט ההבדל בין C ל־D</a> ו<a href="https://www.ashtangayoga.info/ashtanga-yoga/primary-series-yoga-chikitsa-1/200406-pashchimottanasana-d-ronald-richard/" target="_blank" rel="noopener">תיאור D</a>.</p>
 ${AUTHORITATIVE_SOURCES.map((x) => `<h3>${bi(x.title)}</h3><small>${bi(x.author)}</small><p>${x.note}</p>`).join('')}`,
  );
}
