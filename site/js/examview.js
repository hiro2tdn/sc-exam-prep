import { h } from './dom.js';
import { examName, page } from './home.js';
import { EXAM_MINUTES, formatRemaining, warningLevel } from './exam.js';
import { GRADES, MODES } from './store.js';

const href = (questionId, subId) => `#/exam/${questionId}${subId ? `/${subId}` : ''}`;
const WARNINGS = { caution: '残り30分を切りました。', danger: '残り10分を切りました。' };

/** 残り時間。0になったら onEnd を1回呼ぶ。画面から外れたら止まる。 */
function timer(store, onEnd) {
  const time = h('span', { role: 'timer' });
  const notice = h('span', { class: 'timer-notice', role: 'status' });
  const el = h('span', { class: 'timer' }, h('span', {}, '残り '), time, notice);
  let shown = null;
  const tick = () => {
    const exam = store.exam.get();
    if (!exam?.active) return false;
    time.textContent = formatRemaining(exam.remaining);
    const level = warningLevel(exam.remaining);
    if (level !== shown) {
      el.dataset.level = level;
      notice.textContent = WARNINGS[level] ?? '';
      shown = level;
    }
    return true;
  };
  tick();
  const id = setInterval(() => {
    if (!el.isConnected) clearInterval(id);
    else if (!tick()) { clearInterval(id); onEnd(); }
  }, 500);
  return el;
}

const submitButton = (store, onEnd) => h('button', {
  type: 'button',
  onclick: () => {
    if (!confirm('提出して本番を終了しますか？\n終了後は解答を変えられません。')) return;
    store.exam.finish();
    onEnd();
  },
}, '提出する');

/** 本番の問題を開いたときの、演習画面の進み方。 */
export function examFlow(index, store, currentId, onEnd) {
  const { active, questionIds } = store.exam.get();
  const questions = index.questions.filter((q) => questionIds.includes(q.id));
  // 年度や期の違う問題を選んだときは、問番号だけでは区別できない
  const mixed = new Set(questions.map((q) => `${q.year}${q.season}`)).size > 1;
  return {
    mode: MODES[2],
    exam: active ? 'active' : 'ended',
    back: { text: active ? '本番の問題一覧' : '本番の結果', href: '#/exam' },
    tools: h('div', { class: 'exam-tools' },
      questions.length > 1 && h('nav', { 'aria-label': '本番の問題' }, questions.map((q) =>
        h('a', { href: href(q.id), 'aria-current': q.id === currentId ? 'page' : null, title: examName(q) }, mixed ? examName(q) : `問${q.number}`))),
      active && timer(store, onEnd),
      active && submitButton(store, onEnd)),
  };
}

function renderActive(root, store, dueCount, questions, onEnd) {
  const written = (q) => q.subQuestions.filter((s) => store.exam.getDraft(s.id).text.trim()).length;
  page(root, 'exam', dueCount,
    h('h1', {}, '本番モード'),
    h('div', { class: 'exam-status' }, timer(store, onEnd), submitButton(store, onEnd)),
    h('p', {}, 'ブラウザを閉じても時間は進みます。解答例は、提出するか時間切れになると見られます。'),
    h('div', { class: 'cards spaced' }, questions.map((q) => h('section', { class: 'card' },
      h('p', { class: 'meta' }, `${examName(q)}　記入済み ${written(q)} / ${q.subQuestions.length}問`),
      h('h2', {}, q.title),
      h('a', { class: 'button primary', href: href(q.id) }, '解く')))));
}

function setup(index, store, ungraded, onStart) {
  const chosen = new Set();
  const start = h('button', { type: 'button', class: 'primary', disabled: true, onclick: () => {
    if (ungraded && !confirm(`前回の本番に、採点していない設問が${ungraded}問あります。\n新しく始めると、その解答は消えます。始めますか？`)) return;
    const questions = index.questions.filter((q) => chosen.has(q.id));
    if (store.exam.start(questions.map((q) => q.id), questions.flatMap((q) => q.subQuestions.map((s) => s.id)))) onStart(questions[0].id);
  } });
  const update = () => {
    start.disabled = !chosen.size;
    start.textContent = chosen.size ? `${chosen.size}問を${EXAM_MINUTES}分で始める` : '大問を選んでください';
  };
  update();
  const exams = Map.groupBy(index.questions, (q) => `${q.yearLabel} ${q.season}`);
  return [
    h('p', {}, `実際の試験は、4問から2問を選んで${EXAM_MINUTES}分で解きます。1問だけでも始められますが、時間は${EXAM_MINUTES}分のままです。`),
    [...exams].map(([name, questions]) => h('fieldset', { class: 'exam-choice' },
      h('legend', {}, `${name} 午後`),
      questions.map((q) => h('label', {},
        h('input', { type: 'checkbox', value: q.id, onchange: (e) => { chosen[e.target.checked ? 'add' : 'delete'](q.id); update(); } }),
        `問${q.number}　${q.title}`)))),
    h('p', { class: 'spaced' }, start),
  ];
}

function renderResult(store, exam, questions) {
  const grade = (s) => store.exam.currentAttempt(s.id)?.grade ?? null;
  const subs = questions.flatMap((q) => q.subQuestions);
  const count = (g) => subs.filter((s) => grade(s) === g).length;
  const left = count(null);
  const first = questions.flatMap((q) => q.subQuestions.map((s) => ({ q, s }))).find(({ s }) => !grade(s));
  return h('section', {},
    h('h2', {}, '前回の結果'),
    h('p', {}, exam.timedOut ? '時間切れで終了しました。' : '提出して終了しました。',
      left ? `採点していない設問が${left}問あります。解答例と見比べて採点してください。` : 'すべて採点しました。'),
    h('p', { class: 'exam-score' }, GRADES.map((g) => h('span', {}, `${g} ${count(g)}問`))),
    first && h('p', { class: 'spaced' }, h('a', { class: 'button primary', href: href(first.q.id, first.s.id) },
      left === subs.length ? '採点を始める' : '採点を続ける')),
    h('div', { class: 'cards spaced' }, questions.map((q) => h('article', { class: 'card' },
      h('p', { class: 'meta' }, examName(q)),
      h('h3', {}, q.title),
      h('ul', { class: 'chips' }, q.subQuestions.map((s) => h('li', {},
        h('a', { href: href(q.id, s.id) }, s.label, h('span', { class: 'mark' }, grade(s) ?? '未採点')))))))));
}

export function renderExam(root, index, store, dueCount, { onEnd, onStart }) {
  const exam = store.exam.get();
  const questions = exam ? index.questions.filter((q) => exam.questionIds.includes(q.id)) : [];
  if (exam?.active) {
    renderActive(root, store, dueCount, questions, onEnd);
    return;
  }
  const ungraded = questions.flatMap((q) => q.subQuestions)
    .filter((s) => store.exam.getDraft(s.id).text.trim() && !store.exam.currentAttempt(s.id)).length;
  const form = setup(index, store, ungraded, onStart);
  page(root, 'exam', dueCount,
    h('h1', {}, '本番モード'),
    exam ? [renderResult(store, exam, questions), h('section', {}, h('h2', {}, '新しく始める'), form)] : form);
}
