import { h } from './dom.js';
import { createStore, MODES, REASONS } from './store.js';
import { renderList } from './list.js';
import { renderPractice } from './practice.js';
import { examName, renderHome, renderQueue } from './home.js';
import { examFlow, renderExam } from './examview.js';
import { createTermLinks, renderGlossary } from './terms.js';
import { renderSet, renderStats, setHref } from './summary.js';
import { buildQueue, dueOnly, localDay, nextDue } from './review.js';
import { byReason, byTheme, nextInSet, THEMES } from './stats.js';

const root = document.getElementById('app');
const store = createStore(
  // localStorage自体が使えない環境でも、解答は入力できるようにする
  { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) },
  { onError: () => { document.getElementById('storage-warning').hidden = false; } },
);

async function getJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

/** テーマか理由で集めた設問の並び。知らない名前なら null。 */
function findSet(index, kind, encoded) {
  let name;
  try { name = decodeURIComponent(encoded ?? ''); } catch { return null; }
  if (kind === 'theme' && THEMES.includes(name)) return { kind, name, items: byTheme(index, name) };
  if (kind === 'reason' && REASONS.includes(name)) return { kind, name, items: byReason(index, store, name) };
  return null;
}

/** 復習での進み方。期日が来ていれば、前回の解答と解答例を隠して解き直すところから始める。 */
function reviewFlow(getDue, subId) {
  if (store.currentAttempt(subId) && getDue().some((i) => i.sub.id === subId)) store.retry(subId);
  return {
    mode: MODES[1],
    back: { text: '復習の一覧', href: '#/review' },
    next: (id) => {
      const due = getDue();
      const to = nextDue(due, id);
      return to
        ? { text: `次の復習へ（残り${due.filter((i) => i.sub.id !== id).length}件）`, href: `#/review/${to.question.id}/${to.sub.id}` }
        : { text: '復習を終える', href: '#/review' };
    },
  };
}

/** テーマ順・理由順の進み方。採点で並びが変わらないよう、開いた時点の並びを使う。 */
function setFlow({ kind, name, items }) {
  const href = setHref(kind, name);
  return {
    mode: MODES[0],
    back: { text: `「${name}」の設問`, href },
    next: (id) => {
      const to = nextInSet(items, id);
      return to
        ? { text: `「${name}」の次の設問へ（${items.indexOf(to) + 1} / ${items.length}）`, href: `${href}/${to.question.id}/${to.sub.id}` }
        : { text: `「${name}」の一覧へ`, href };
    },
  };
}

/** 本番が終わったら結果の画面へ移る。 */
function endExam() {
  if (location.hash === '#/exam') route();
  else location.hash = '#/exam';
}

let navigation = 0;
async function route() {
  const current = ++navigation;
  const [, screen, ...rest] = location.hash.split('/');
  const inSet = screen === 'theme' || screen === 'reason';
  const [questionId, subId] = inSet ? rest.slice(1) : rest;
  try {
    const index = await getJson('data/index.json');
    const entry = (screen === 'practice' || screen === 'review' || screen === 'exam' || inSet) && index.questions.find((q) => q.id === questionId);
    if (current !== navigation) return;
    const exam = store.exam.get();
    const inExam = entry && exam?.questionIds.includes(entry.id);
    // 本番で解いている間は、同じ問題をほかの入口から開いても本番の画面にする。本番にない問題は本番の画面で開かない
    if (inExam && exam.active && screen !== 'exam') { location.replace(`#/exam/${entry.id}`); return; }
    if (entry && !inExam && screen === 'exam') { location.replace('#/exam'); return; }
    // 辞書を読めなくても演習はできるようにする
    const [question, glossary] = await Promise.all([
      entry && getJson(`data/questions/${entry.id}.json`),
      screen === 'glossary' ? getJson('data/glossary.json')
        : entry && !(screen === 'exam' && exam.active) ? getJson('data/glossary.json').catch(() => []) : [],
    ]);
    const nameOf = (id) => {
      const q = index.questions.find((x) => x.subQuestions.some((s) => s.id === id));
      return `${examName(q)} ${q.subQuestions.find((s) => s.id === id).label}`;
    };
    if (current !== navigation) return; // 読込中に別画面へ移った
    const getDue = () => dueOnly(buildQueue(index, store), localDay(new Date()));
    const set = inSet ? findSet(index, screen, rest[0]) : null;
    document.body.classList.toggle('practice', Boolean(question));
    if (question) {
      document.title = `${question.yearLabel} ${question.season} 問${question.number} - SC午後対策`;
      const flow = screen === 'exam' ? examFlow(index, store, question.id, endExam)
        : screen === 'review' ? reviewFlow(getDue, subId)
          : set?.items.some((i) => i.sub.id === subId) ? setFlow(set)
            : null;
      renderPractice(root, question, subId, screen === 'exam' ? store.exam : store, flow,
        glossary.length ? createTermLinks(glossary, store, nameOf) : null);
    } else if (screen === 'review') {
      document.title = '復習 - SC午後対策';
      renderQueue(root, index, store);
    } else if (set) {
      document.title = `${set.name} - SC午後対策`;
      renderSet(root, store, getDue().length, set);
    } else if (screen === 'exam') {
      document.title = '本番モード - SC午後対策';
      renderExam(root, index, store, getDue().length, { onEnd: endExam, onStart: (id) => { location.hash = `#/exam/${id}`; } });
    } else if (screen === 'glossary') {
      document.title = '略語辞書 - SC午後対策';
      renderGlossary(root, glossary, store, getDue().length, nameOf);
    } else if (screen === 'stats') {
      document.title = '集計 - SC午後対策';
      renderStats(root, index, store, getDue().length);
    } else if (screen === 'list' || screen === 'practice' || inSet) {
      document.title = '問題一覧 - SC午後対策';
      renderList(root, index, store, getDue().length);
    } else {
      document.title = 'SC午後対策';
      renderHome(root, index, store);
    }
  } catch (e) {
    console.error(e);
    if (current !== navigation) return;
    document.body.classList.remove('practice');
    root.replaceChildren(h('main', { class: 'page' },
      h('p', { role: 'alert' }, '問題データを読み込めませんでした。通信状態を確かめて、もう一度読み込んでください。'),
      h('button', { type: 'button', class: 'primary', onclick: route }, 'もう一度読み込む')));
  }
}

addEventListener('hashchange', route);
// 開いたまま日付が変わったら、復習の件数を数え直す（演習中の画面は動かさない）
let shownDay = localDay(new Date());
document.addEventListener('visibilitychange', () => {
  const today = localDay(new Date());
  if (document.hidden || today === shownDay || document.body.classList.contains('practice')) return;
  shownDay = today;
  route();
});
route();
