import { POSE_BY_ID as poses } from './data/poses.js?v=3.0.1';
import { contexts, makeQuestion, tasks } from './catalog.js?v=3.0.1';
import { compute, unlock } from './learning.js?v=3.0.1';
import { openStore, event } from './state.js?v=3.0.1';
import { $, copy, notify } from './ui.js?v=3.0.1';
import { guide, renderGuide, guideResults, showPose, sources } from './ui-guide.js?v=3.0.1';
import { quizController } from './ui-quiz.js?v=3.0.1';
import { cardsController } from './ui-flashcards.js?v=3.0.1';
import { sequenceController } from './ui-sequence.js?v=3.0.1';
import { notesController } from './ui-notes.js?v=3.0.1';
import { progressController } from './ui-progress.js?v=3.0.1';

async function init() {
  const store = await openStore((text) => {
    const w = $('#warning');
    w.textContent = text;
    w.hidden = false;
  });
  const { state, save } = store;
  const main = $('#main-content'),
    panel = $('#panel'),
    editor = $('#editor');
  let tab = 'guide',
    pose = null,
    occ = '',
    stats = compute(state, Date.now()),
    origin = null;
  const app = {
    ...store,
    update,
    render,
    go,
    tab: () => tab,
    stats: () => stats,
    contact: (opts) => notes.contact(opts),
  };
  const quiz = (app.quiz = quizController(app)),
    cards = cardsController(app),
    sequence = sequenceController(app),
    notes = notesController(app),
    progress = progressController(app);
  const screens = {
    guide: () => renderGuide(state, stats),
    quiz: quiz.screen,
    sequence: sequence.screen,
    flashcards: cards.screen,
  };
  function header() {
    document.documentElement.dataset.theme = state.theme;
    const btn = $('#open-progress-btn');
    const past = state.legacy.mastered.length;
    const label =
      'ההתקדמות שלי · ' + stats.known.size + ' מבוססות' + (past ? ' · סומנו בעבר ' + past : '');
    btn.setAttribute('aria-label', label);
    $('#header-mastery-text').textContent = stats.known.size
      ? 'התקדמות · ' + stats.known.size
      : past
        ? 'סומנו בעבר · ' + past
        : 'ההתקדמות שלי';
    for (const el of document.querySelectorAll('.mode-tab')) {
      el.classList.toggle('is-active', el.dataset.tab === tab);
      if (el.dataset.tab === tab) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
  }
  function update() {
    const now = Date.now();
    stats = compute(state, now);
    const awarded = unlock(state, stats, now);
    if (awarded.length) notify('הישג חדש · ' + awarded.join(' · '));
    header();
    return save();
  }
  function render() {
    header();
    main.innerHTML = screens[tab]();
  }
  function stopClock() {
    if (quiz.active()) {
      quiz.pause();
      if (tab === 'quiz') render();
    }
  }
  function routeUrl(mode = tab, id = pose, context = occ) {
    const url = new URL(location.href);
    url.searchParams.set('tab', mode);
    for (const [k, v] of [
      ['pose', id],
      ['step', context],
    ])
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    return url.href;
  }
  function route(method, mode, id = null, step = '') {
    try {
      history[method + 'State']({ overlay: !!id, fromApp: !!id }, '', routeUrl(mode, id, step));
    } catch {}
  }
  function go(mode, push = true) {
    if (!Object.hasOwn(screens, mode)) mode = 'guide';
    quiz.pause();
    const replace = !!pose;
    pose = null;
    occ = '';
    if (panel.open) panel.close();
    if (push) route(replace || mode === tab ? 'replace' : 'push', mode);
    tab = mode;
    stats = compute(state, Date.now());
    render();
    if (push) {
      window.scrollTo(0, 0);
      main.focus({ preventScroll: true });
    }
  }
  function displayPose() {
    if (pose) showPose(pose, occ, state, stats);
  }
  function openPose(id, context = '', method = 'push') {
    if (!poses[id]) return;
    if (!panel.open) origin = document.activeElement;
    if (pose && method === 'push') method = 'replace';
    pose = id;
    occ = contexts.some((q) => q.key === context && q.target === id) ? context : '';
    if (method) route(method, tab, id, occ);
    state.lastPose = id;
    save();
    displayPose();
  }
  function loadRoute() {
    const params = new URLSearchParams(location.search);
    const mode = params.get('tab') || 'guide',
      id = params.get('pose');
    if (editor.open && !notes.confirmClose()) {
      route('push', tab, pose, occ);
      return;
    }
    if (panel.open) panel.close();
    if (editor.open) {
      editor.close();
    }
    pose = null;
    occ = '';
    if (tab !== mode || !main.childElementCount) go(mode, false);
    if (poses[id]) openPose(id, params.get('step'), null);
  }
  function closePanel() {
    if (pose && history.state?.fromApp) {
      history.back();
      return;
    }
    if (pose) route('replace', tab);
    pose = null;
    occ = '';
    panel.close();
  }
  panel.addEventListener('cancel', (e) => {
    e.preventDefault();
    closePanel();
  });
  panel.addEventListener('close', () => {
    if (panel.open) return;
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  });
  window.addEventListener('popstate', loadRoute);
  window.addEventListener('pagehide', stopClock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopClock();
    else stats = compute(state, Date.now());
  });
  document.addEventListener(
    'error',
    (e) => {
      if (e.target.tagName !== 'IMG' || !e.target.isConnected) return;
      const img = e.target,
        quizImage = img.closest('#quiz-board');
      const alt = document.createElement('span');
      alt.className = 'missing';
      alt.textContent = 'האיור אינו זמין';
      img.replaceWith(alt);
      if (quizImage && !$('#quiz-feedback')) quiz.mediaError();
    },
    true,
  );
  $('#brand-home').onclick = (e) => {
    e.preventDefault();
    Object.assign(guide, { stage: 'all', q: '', filter: 'all' });
    go('guide');
  };
  main.addEventListener(
    'toggle',
    (e) => {
      if (e.target.id === 'flows' && e.target.isConnected) guide.open = e.target.open;
    },
    true,
  );
  function results() {
    $('#welcome').hidden = !!guide.q;
    $('#guide-content').innerHTML = guideResults(state, stats);
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'guide-search') {
      guide.q = e.target.value;
      results();
    }
    if (e.target.id === 'note-search') notes.filter(e.target.value);
  });
  document.addEventListener('change', (e) => {
    const { id, value } = e.target;
    if (id === 'guide-filter') {
      guide.filter = value;
      results();
    } else if (id.startsWith('fc-')) cards.action(id, value);
    else if (id === 'seq-stage') sequence.action(id, value);
    else if (id === 'kind') $('#alias-field').hidden = value !== 'הצעת שם';
    else if (id === 'restore' && e.target.files[0]) progress.action('restore', e.target.files[0]);
    else if (e.target.dataset.option && e.target.closest('#panel')) progress.action(id, value);
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button');
    if (!el || el.disabled) return;
    if (el.dataset.tab) {
      go(el.dataset.tab);
      return;
    }
    const { action: a, value: v, occ: step, kind, q } = el.dataset;
    if (!a) return;
    if (
      [
        'pose',
        'progress',
        'notebook',
        'contact',
        'write',
        'alias',
        'report-question',
        'sources',
      ].includes(a)
    )
      stopClock();
    if (a === 'report-question') notes.onRefresh(() => {});
    switch (a) {
      case 'close':
        if (editor.open) {
          if (notes.confirmClose()) editor.close();
        } else closePanel();
        break;
      case 'theme':
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        header();
        save();
        break;
      case 'share':
        copy(routeUrl(pose ? 'guide' : tab), pose ? el : null);
        break;
      case 'prior-marks':
        Object.assign(guide, { q: '', stage: 'all', filter: 'legacy' });
        go('guide');
        break;
      case 'resume':
        go('quiz');
        break;
      case 'cards-link':
        go('flashcards');
        break;
      case 'sequence-link':
        go('sequence');
        break;
      case 'pose':
      case 'replace-pose':
        openPose(v, step, a === 'replace-pose' ? 'replace' : 'push');
        break;
      case 'sources':
        sources();
        break;
      case 'stage':
      case 'layout':
      case 'flow':
      case 'clear-search': {
        if (a === 'clear-search') {
          Object.assign(guide, { q: '', stage: 'all', filter: 'all' });
          render();
          $('#guide-search').focus();
        } else {
          guide[a] = v;
          if (a === 'flow') guide.open = true;
          render();
          $(`[data-action="${a}"][aria-pressed="true"]`)?.focus({ preventScroll: true });
        }
        break;
      }
      case 'practice-flow':
        quiz.begin(contexts.filter((q) => q.context.flow === v).map(makeQuestion), 'practice', {
          stage: 'opening',
          type: 'flow',
          timed: false,
          length: 'all',
        });
        break;
      case 'pin': {
        const task = tasks['visual:' + v];
        state.journal.push(event('review_pinned', task, null, { pinned: stats.due[task.key] !== 0 }));
        update();
        displayPose();
        if (tab === 'guide') results();
        else if (tab === 'flashcards') render();
        break;
      }
      case 'progress':
        progress.show('overview');
        break;
      case 'write':
      case 'edit-note':
        if (a === 'edit-note' && !pose) notes.action(a, v);
        else {
          notes.onRefresh(displayPose);
          if (a === 'edit-note') notes.action(a, v);
          else notes.write(v, step || occ);
        }
        break;
      case 'contact':
      case 'alias':
        notes.onRefresh(() => {});
        notes.contact({ itemId: v || pose, key: q || occ, kind: a === 'alias' ? 'הצעת שם' : kind });
        break;
      case 'notebook':
      case 'delete-note':
      case 'undo-note':
        notes.action(a, v);
        break;
      case 'flip':
      case 'step-card':
      case 'rate':
      case 'all-cards':
      case 'undo-rate':
        cards.action(a, v);
        break;
      case 'new-seq':
      case 'pick-seq':
      case 'check-seq':
      case 'remove-seq':
      case 'hide-images':
      case 'retry-seq':
      case 'undo-seq':
        sequence.action(a, v);
        break;
      case 'delete-notes':
        notes.clearUndo();
        progress.action(a, v);
        break;
      case 'panel-tab':
      case 'self-history':
      case 'history-row':
      case 'remind':
      case 'backup':
      case 'import':
      case 'reset':
      case 'due':
      case 'single-task':
        progress.action(a, v);
        break;
      default:
        quiz.action(a, v);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (
      editor.open ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.repeat ||
      e.target.closest('input,textarea,select')
    )
      return;
    if (panel.open) {
      if (pose && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const side = e.key === 'ArrowLeft' ? 1 : 0;
        e.preventDefault();
        $('#panel .nextprev')?.children[side]?.click();
      }
      return;
    }
    if (tab === 'flashcards') {
      if (e.key === ' ' && $('#fc-card') && !e.target.closest('button,summary,a')) {
        e.preventDefault();
        cards.action('flip');
      } else if ($('#fc-card') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        cards.action('step-card', e.key === 'ArrowLeft' ? '1' : '-1');
      }
    } else if (tab === 'quiz') {
      if (/^[1-4]$/.test(e.key)) document.querySelectorAll('.option')[Number(e.key) - 1]?.click();
      if (e.key === 'Enter' && !e.target.closest('button,summary,a'))
        $('[data-action=advance]')?.click();
    }
  });
  loadRoute();
}
init().catch((error) => {
  console.error(error);
  $('#warning').hidden = false;
  $('#warning').textContent = 'טעינת האפליקציה נכשלה. אפשר לרענן ולנסות שוב.';
});
