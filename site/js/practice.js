import { h, inline, block } from './dom.js';
import { countChars } from './text.js';
import { createSync } from './sync.js';
import { GRADES } from './store.js';

const GRADE_NAMES = { '○': '正解', '△': '部分的に正解', '×': '不正解' };
const SYNC_KEY = 'sc-exam-prep:v1:sync';

const readSync = () => { try { return localStorage.getItem(SYNC_KEY) !== 'off'; } catch { return true; } };
const writeSync = (on) => { try { localStorage.setItem(SYNC_KEY, on ? 'on' : 'off'); } catch { /* 既定値で動く */ } };

function renderCard(sub, { store, next, goTo }) {
  const promptId = `prompt-${sub.id}`;
  const countId = `count-${sub.id}`;
  const count = h('output', { class: 'count', id: countId });
  const textarea = h('textarea', {
    rows: sub.charLimit ? Math.min(6, Math.ceil(sub.charLimit / 25) + 1) : 3,
    'aria-label': `${sub.label}の解答`,
    'aria-describedby': `${promptId} ${countId}`,
    spellcheck: 'false',
    oninput: () => { store.saveText(sub.id, textarea.value); updateCount(); },
  });
  const heading = h('button', { type: 'button', class: 'sub-heading', onclick: () => goTo(sub.id, { force: true }) }, sub.label);
  const after = h('div', { class: 'after' });

  function updateCount() {
    const n = countChars(textarea.value);
    const over = Boolean(sub.charLimit) && n > sub.charLimit;
    count.textContent = sub.charLimit ? `${n} / ${sub.charLimit}字${over ? `（${n - sub.charLimit}字超過）` : ''}` : `${n}字`;
    count.classList.toggle('over', over);
  }

  function drawAfter({ focus } = {}) {
    const { revealed } = store.getDraft(sub.id);
    textarea.readOnly = revealed;
    if (!revealed) {
      after.replaceChildren(h('button', {
        type: 'button',
        class: 'primary',
        onclick: () => { store.reveal(sub.id, textarea.value); drawAfter({ focus: 'official' }); },
      }, '解答例を見る'));
      return;
    }
    const official = h('section', { class: 'official', tabindex: -1, 'aria-label': `${sub.label} IPA公式の解答例` },
      h('h4', {}, 'IPA公式の解答例'), h('p', {}, sub.answerExample));
    const grades = GRADES.map((g) => h('button', {
      type: 'button',
      class: 'grade',
      'data-grade': g,
      'aria-label': `${g} ${GRADE_NAMES[g]}`,
      onclick: () => { store.grade(sub.id, g); paintGrades(); },
    }, g));
    const paintGrades = () => {
      const current = store.currentGrade(sub.id);
      grades.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.grade === current)));
    };
    paintGrades();
    after.replaceChildren(
      official,
      ...(sub.explanation
        ? [h('section', { class: 'explanation' }, h('h4', {}, '自作解説（非公式）'), h('p', {}, inline(sub.explanation)))]
        : []),
      h('div', { class: 'grading', role: 'group', 'aria-label': `${sub.label}の自己採点` }, h('span', {}, '自己採点'), grades),
      h('div', { class: 'actions' },
        h('button', {
          type: 'button',
          onclick: () => { store.retry(sub.id); textarea.value = ''; updateCount(); drawAfter(); textarea.focus(); },
        }, 'もう一度解く'),
        next && h('button', { type: 'button', onclick: () => goTo(next.id, { force: true, focus: true }) }, `次へ：${next.label}`)));
    if (focus === 'official') official.focus({ preventScroll: true });
  }

  textarea.value = store.getDraft(sub.id).text;
  updateCount();
  drawAfter();

  const card = h('section', { class: 'sub', 'data-sub': sub.id, 'aria-label': sub.label },
    h('h3', {}, heading),
    h('p', { class: 'prompt', id: promptId }, inline(sub.prompt)),
    (sub.figures ?? []).map(block),
    textarea,
    h('div', { class: 'count-row' }, count),
    after);
  // 設問のどこを押しても問題文の該当箇所を示す（ボタンや解答欄の操作は妨げない）
  card.addEventListener('click', (e) => {
    if (!e.target.closest('button, textarea, a') && !String(getSelection())) goTo(sub.id, { force: true });
  });
  card.addEventListener('focusin', () => goTo(sub.id));
  return { card, textarea };
}

export function renderPractice(root, question, startId, store) {
  const blocks = new Map(question.body.map((b) => [b.id, block(b)]));
  let active = null;
  let syncOn = readSync();

  const items = question.subQuestions.map((sub, i) => ({
    id: sub.id,
    refs: sub.bodyRefs.map((ref) => blocks.get(ref)), // 先頭が主な参照箇所（スクロール先）
    ...renderCard(sub, { store, next: question.subQuestions[i + 1], goTo }),
  }));
  const byId = new Map(items.map((i) => [i.id, i]));

  const left = h('div', { class: 'pane pane-body', tabindex: 0, role: 'region', 'aria-label': '問題文' },
    h('p', { class: 'pane-label' }, '問題文'),
    h('div', { class: 'body-inner' },
      h('p', { class: 'source' }, question.source, question.modifiedNote && h('span', {}, question.modifiedNote)),
      h('h2', {}, `問${question.number}　${question.title}`),
      [...blocks.values()],
      h('p', { class: 'source' }, '個人学習用の非公式サイトです。IPAとは関係ありません。')));
  const right = h('div', { class: 'pane pane-answers', role: 'region', 'aria-label': '設問と解答欄' }, items.map((i) => i.card));
  const panes = h('div', { class: 'panes', 'data-size': 'even' }, left, sizeBar(), right);

  function sizeBar() {
    const sizes = [['body', '問題文を広く'], ['even', '半分ずつ'], ['answers', '解答を広く']];
    const bar = h('div', { class: 'size-bar', role: 'group', 'aria-label': '表示の広さ' }, sizes.map(([value, text]) =>
      h('button', {
        type: 'button',
        'aria-pressed': String(value === 'even'),
        onclick: (e) => {
          panes.dataset.size = value;
          for (const b of bar.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        },
      }, text)));
    return bar;
  }

  const sync = createSync({
    left, right, items,
    isEnabled: () => syncOn,
    getActive: () => active,
    onActive: (id, from) => {
      setActive(id);
      if (from === 'left') sync.showCard(byId.get(id));
      else sync.showBody(byId.get(id));
    },
  });

  function setActive(id) {
    active = id;
    for (const el of blocks.values()) el.classList.remove('hit');
    for (const item of items) {
      item.card.classList.toggle('active', item.id === id);
      if (item.id === id) item.refs.forEach((el) => el.classList.add('hit'));
    }
  }

  /** 設問を選ぶ。force でなければ、選択中の設問を触っても読んでいる位置を動かさない。 */
  function goTo(id, { force = false, focus = false } = {}) {
    if (id === active && !force) return;
    const item = byId.get(id);
    setActive(id);
    sync.hush();
    sync.showBody(item);
    if (focus) {
      item.textarea.focus({ preventScroll: true });
      sync.showCard(item);
    }
  }

  root.replaceChildren(
    h('header', { class: 'topbar compact' },
      h('a', { href: '#/' }, '問題一覧'),
      h('h1', {}, question.source),
      h('label', { class: 'sync-toggle' },
        h('input', { type: 'checkbox', checked: syncOn, onchange: (e) => { syncOn = e.target.checked; writeSync(syncOn); } }),
        'スクロールを同期')),
    panes);

  const start = byId.get(startId) ?? items[0];
  setActive(start.id);
  if (byId.has(startId)) {
    sync.hush();
    sync.showBody(start, { instant: true });
    sync.showCard(start, { instant: true });
  }
}
