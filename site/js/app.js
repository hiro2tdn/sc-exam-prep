import { h } from './dom.js';
import { createStore } from './store.js';
import { renderList } from './list.js';
import { renderPractice } from './practice.js';
import { renderHome, renderQueue } from './home.js';
import { buildQueue, dueOnly, localDay } from './review.js';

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

let navigation = 0;
async function route() {
  const current = ++navigation;
  const [, screen, questionId, subId] = location.hash.split('/');
  try {
    const index = await getJson('data/index.json');
    const entry = (screen === 'practice' || screen === 'review') && index.questions.find((q) => q.id === questionId);
    const question = entry && await getJson(`data/questions/${entry.id}.json`);
    if (current !== navigation) return; // 読込中に別画面へ移った
    document.body.classList.toggle('practice', Boolean(question));
    if (question) {
      document.title = `${question.yearLabel} ${question.season} 問${question.number} - SC午後対策`;
      const getDue = () => dueOnly(buildQueue(index, store), localDay(new Date()));
      renderPractice(root, question, subId, store, screen === 'review' ? { getDue } : null);
    } else if (screen === 'review') {
      document.title = '復習 - SC午後対策';
      renderQueue(root, index, store);
    } else if (screen === 'list' || screen === 'practice') {
      document.title = '問題一覧 - SC午後対策';
      renderList(root, index, dueOnly(buildQueue(index, store), localDay(new Date())).length);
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
