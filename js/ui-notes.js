import { POSE_BY_ID as poses } from './data/poses.js';
import { contexts, flowLabel, normalize } from './catalog.js';
import { uid } from './state.js';
import { VERSION } from './learning.js';
import { $, esc, button, showDialog, shortDate, copy } from './ui.js';
const categories = [
  'הצעת שיפור',
  'הצעת שם',
  'טעות בהסבר',
  'איור',
  'ספירה או צד',
  'שאלה בחידון',
  'שאלה כללית',
];
const occurrence = (id) => contexts.find((q) => q.key === id);
export function formatFeedback(data) {
  return [
    'אשטנגה · ' + VERSION,
    data.kind,
    data.context,
    data.alias && 'שם מוצע · ' + data.alias,
    data.body,
    data.reply && 'אפשר לחזור אליי בכתובת ' + data.reply,
  ]
    .filter(Boolean)
    .join('\n');
}
// External delivery deliberately has no route in the device-only release.
export async function submitFeedback(data, adapter) {
  if (!adapter) return { status: 'preview', text: formatFeedback(data) };
  try {
    return await adapter(data);
  } catch {
    return { status: 'error' };
  }
}
export function notesController(app) {
  const { state } = app;
  let dirty = false,
    refresh = () => {},
    undo = null,
    contactInfo,
    editing;
  const editor = $('#editor');
  const confirmClose = () => !dirty || confirm('לסגור ולוותר על הטקסט שלא נשמר?');
  editor.addEventListener('input', () => (dirty = true));
  editor.addEventListener('cancel', (e) => {
    if (!confirmClose()) e.preventDefault();
  });
  editor.addEventListener('close', () => {
    dirty = false;
    refresh();
  });
  const contextText = (id, occ) =>
    [poses[id]?.commonNameHe, flowLabel(occurrence(occ)?.context)].filter(Boolean).join(' · ');
  function notebook() {
    refresh = notebook;
    showDialog(
      'panel',
      'ההערות שלי',
      `<p>הערות פרטיות בדפדפן הזה בלבד. במכשיר משותף הן זמינות גם למי שיש לו גישה לדפדפן.</p>
   ${state.notes.length ? '<input type="search" id="note-search" aria-label="חיפוש בהערות" placeholder="חיפוש בתוכן או בשם תנוחה">' : '<p>כדי להתחיל, יש לפתוח תנוחה ולבחור ״הערה לעצמי״.</p>'}
   ${undo ? button('undo-note', 'ביטול מחיקה') : ''}
   <div id="note-list">${[...state.notes]
     .sort((a, b) => b.updatedAt - a.updatedAt)
     .map(
       (n) => `<article class="box">
    <b>${esc(contextText(n.itemId, n.occurrenceId))}</b> · ${shortDate(n.updatedAt)}<p class="note">${esc(n.text)}</p>
    <div class="actions">${button('pose', 'לתנוחה', n.itemId, 'quiet', `data-occ="${esc(n.occurrenceId || '')}"`)}${button('edit-note', 'עריכה', n.noteId)}${button('delete-note', 'מחיקה', n.noteId, 'danger')}</div></article>`,
     )
     .join('')}</div>`,
    );
  }
  function write(id, occ, existing) {
    if (!poses[id]) return;
    dirty = false;
    editing = {
      itemId: id,
      noteId: existing?.noteId || uid(),
      createdAt: existing?.createdAt || Date.now(),
    };
    const choices = contexts.filter((q) => q.target === id);
    showDialog(
      'editor',
      'הערה לעצמי',
      `<h3>${esc(poses[id].commonNameHe)}</h3>
    <form id="note-form"><label>שיוך ההערה<select name="occ"><option value="">התנוחה בכל הסדרה</option>${choices.map((q) => `<option value="${q.key}" ${q.key === occ ? 'selected' : ''}>${flowLabel(q.context)}</option>`).join('')}</select></label>
    <label>מה ארצה לזכור?<textarea name="text" required maxlength="2000" rows="5">${esc(existing?.text)}</textarea></label>
    <small>במכשיר הזה בלבד. אין שיתוף עם הצוות.</small>
    <button class="primary" type="submit">שמירת הערה</button><p role="status"></p></form>`,
    );
  }
  function contact({ itemId, key, num, opaque, instance, kind = 'הצעת שיפור' } = {}) {
    dirty = false;
    const p = poses[itemId];
    const label = opaque
      ? `שאלה ${num} · דיווח לפני חשיפה`
      : p
        ? contextText(itemId, key)
        : 'פנייה כללית';
    const screen = { quiz: 'חידון', flashcards: 'כרטיסיות', guide: 'מגדיר', sequence: 'רצף' }[app.tab()];
    const context = [label, screen, opaque ? '' : itemId, opaque ? instance : key]
      .filter(Boolean)
      .join(' · ');
    contactInfo = { submissionId: uid(), context };
    showDialog(
      'editor',
      'פנייה לצוות',
      `<form id="contact-form">
   <div class="call"><strong>הכנת פנייה פרטית</strong><p>הטופס מכין טקסט להעתקה. אין חיבור לצוות בגרסה המקומית.</p></div>
   <label>נושא<select name="kind" id="kind">${categories.map((k) => `<option ${k === kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
   <label id="alias-field" ${kind === 'הצעת שם' ? '' : 'hidden'}>אצלנו קוראים לזה…<input name="alias" maxlength="80"></label>
   <label>תוכן הפנייה<textarea name="body" maxlength="2000" rows="4" placeholder="מה רצית להציע או לתקן?"></textarea></label>
   <label>דוא״ל לחזרה (רשות)<input name="reply" type="email" dir="ltr" maxlength="200"></label>
   <label><input type="checkbox" name="include" checked> לצרף את ההקשר הבא</label><small>${esc(context)} · ${VERSION}</small>
   <button type="submit" class="primary">העתקת הפנייה</button>
   <p role="status">טרם נשלח</p></form>`,
    );
  }
  editor.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target,
      fd = new FormData(f),
      status = f.querySelector('[role=status]'),
      submit = f.querySelector('button[type=submit]');
    if (submit.disabled) return;
    const values = Object.fromEntries([...fd].map(([k, v]) => [k, v.trim()]));
    if (f.id === 'note-form') {
      if (!values.text) {
        status.textContent = 'יש לכתוב הערה';
        return;
      }
      if (!app.available()) {
        status.textContent = 'השמירה חסומה. יש להעתיק את הטקסט לפני סגירה.';
        return;
      }
      const n = {
        ...editing,
        appId: 'ashtanga',
        localProfileId: 'device',
        text: values.text,
        occurrenceId: values.occ,
        updatedAt: Date.now(),
      };
      state.notes = state.notes.filter((x) => x.noteId !== n.noteId).concat(n);
      submit.disabled = true;
      const success = await app.save();
      submit.disabled = false;
      if (success) {
        dirty = false;
        editor.close();
      } else status.textContent = 'השמירה נכשלה. אפשר להעתיק את הטקסט.';
    } else {
      const alias = values.kind === 'הצעת שם';
      if (alias ? !values.alias : !values.body) {
        status.textContent = alias ? 'יש למלא שם מוצע' : 'יש לכתוב את תוכן הפנייה';
        return;
      }
      submit.disabled = true;
      const result = await submitFeedback({
        ...contactInfo,
        ...values,
        alias: alias ? values.alias : '',
        context: values.include ? contactInfo.context : 'פנייה כללית',
      });
      if (result.status === 'preview') {
        await copy(result.text, submit);
        dirty = false;
        status.textContent = 'טרם נשלח · אפשר להדביק את הטקסט בערוץ הקשר שבחרת.';
      } else status.textContent = 'לא התקבל אישור. אפשר לנסות שוב.';
      submit.disabled = false;
    }
  });
  function action(a, v) {
    if (a === 'notebook') notebook();
    if (a === 'edit-note') {
      const n = state.notes.find((n) => n.noteId === v);
      if (n) write(n.itemId, n.occurrenceId, n);
    }
    if (a === 'delete-note') {
      undo = state.notes.find((n) => n.noteId === v);
      state.notes = state.notes.filter((n) => n.noteId !== v);
      app.save();
      notebook();
    }
    if (a === 'undo-note' && undo) {
      state.notes.push(undo);
      undo = null;
      app.save();
      notebook();
    }
  }
  return {
    action,
    write,
    contact,
    confirmClose,
    clearUndo: () => (undo = null),
    onRefresh: (fn) => (refresh = fn),
    filter: (val) =>
      document
        .querySelectorAll('#note-list article')
        .forEach((el) => (el.hidden = !normalize(el.textContent).includes(normalize(val)))),
  };
}
