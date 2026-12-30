import { h } from './dom.js';
import { themeStats } from './stats.js';
import { themeRows } from './summary.js';
import { buildQueue, dueOnly, formatDay, localDay, STAGE_NAMES } from './review.js';

/** ホーム・問題一覧・復習で共通の枠。 */
export function page(root, current, dueCount, ...content) {
  const link = (screen, href, text) => h('a', { href, 'aria-current': screen === current ? 'page' : null }, text);
  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('p', { class: 'site-name' }, 'SC午後対策'),
      h('nav', { 'aria-label': '画面' },
        link('home', '#/', 'ホーム'),
        link('list', '#/list', '問題一覧'),
        link('review', '#/review', dueCount ? `復習（${dueCount}件）` : '復習'),
        link('exam', '#/exam', '本番'),
        link('stats', '#/stats', '集計'),
        link('glossary', '#/glossary', '略語'))),
    h('main', { class: 'page' }, content),
    h('footer', { class: 'site-footer' },
      h('p', {}, '個人学習用の非公式サイトです。独立行政法人情報処理推進機構（IPA）とは関係ありません。'),
      h('p', {}, '問題と解答例はIPAが公開している過去問題を出典とし、画面に合わせて構成を変えています。解答と採点はこのブラウザ内だけに保存し、外部へ送信しません。')));
}

export const examName = (q) => `${q.yearLabel} ${q.season} 問${q.number}`;
const reviewHref = ({ question, sub }) => `#/review/${question.id}/${sub.id}`;

/** 解きかけ（書いたが採点していない）の設問のうち、最後に触ったもの。 */
function findUnfinished(index, store) {
  return index.questions
    .flatMap((question) => question.subQuestions.map((sub) => ({ question, sub, draft: store.getDraft(sub.id) })))
    .filter(({ draft }) => draft.text.trim() && !draft.attemptId)
    .sort((a, b) => b.draft.updatedAt.localeCompare(a.draft.updatedAt))[0];
}

export function renderHome(root, index, store) {
  const queue = buildQueue(index, store);
  const due = dueOnly(queue, localDay(new Date()));
  const unfinished = findUnfinished(index, store);
  const weak = themeStats(index, store).filter((t) => t.rate !== null).slice(0, 3);
  const inExam = store.exam.get()?.active;
  page(root, 'home', due.length,
    h('h1', {}, '今日やること'),
    h('div', { class: 'cards' },
      inExam && h('section', { class: 'card' },
        h('h2', {}, '本番モードの途中です'),
        h('p', {}, 'この画面を見ている間も、時間は進んでいます。'),
        h('a', { class: 'button primary', href: '#/exam' }, '本番に戻る')),
      h('section', { class: 'card' },
        h('h2', {}, '復習'),
        due.length
          ? [h('p', { class: 'big-count' }, `${due.length}件`), h('p', {}, '復習の期日が来た設問があります。'),
            h('a', { class: 'button primary', href: reviewHref(due[0]) }, '復習を始める')]
          : [h('p', {}, queue.length
            ? `今日の復習はありません。次は${formatDay(queue[0].schedule.dueDate)}です。`
            : '復習する設問はありません。△か×を付けた設問が、翌日からここに出ます。')]),
      unfinished && h('section', { class: 'card' },
        h('h2', {}, '続きから'),
        h('p', {}, `${examName(unfinished.question)} ${unfinished.sub.label}`),
        h('p', { class: 'meta' }, unfinished.question.title),
        h('a', { class: 'button', href: `#/practice/${unfinished.question.id}/${unfinished.sub.id}` }, '続きを解く')),
      h('section', { class: 'card' },
        h('h2', {}, '新しく解く'),
        h('p', {}, '大問か設問を選んで始めます。'),
        h('a', { class: 'button', href: '#/list' }, '問題を選ぶ')),
      !inExam && h('section', { class: 'card' },
        h('h2', {}, '本番モード'),
        h('p', {}, '大問を選び、150分で通して解きます。'),
        h('a', { class: 'button', href: '#/exam' }, '本番モードへ')),
      weak.length > 0 && h('section', { class: 'card' },
        h('h2', {}, 'テーマ別の正答率（低い順）'),
        h('table', { class: 'stats', 'aria-label': 'テーマ別の正答率' }, h('tbody', {}, themeRows(weak))),
        h('a', { class: 'button', href: '#/stats' }, '集計を見る'))));
}

export function renderQueue(root, index, store) {
  const today = localDay(new Date());
  const queue = buildQueue(index, store);
  const due = dueOnly(queue, today);
  const later = queue.slice(due.length);
  const rows = (items, isDue) => h('ul', { class: 'queue' }, items.map((item) => h('li', {},
    h('div', {},
      isDue
        ? h('a', { href: reviewHref(item) }, `${examName(item.question)} ${item.sub.label}`)
        : h('span', {}, `${examName(item.question)} ${item.sub.label}`),
      h('p', { class: 'meta' }, item.question.title)),
    h('p', { class: 'meta' },
      `前回 ${item.last.grade}${item.last.reasonTag ? `（${item.last.reasonTag}）` : ''}`),
    h('p', {},
      `${formatDay(item.schedule.dueDate)}${item.schedule.dueDate < today ? '（期日超過）' : ''}`,
      h('span', { class: 'meta' }, `　${STAGE_NAMES[item.schedule.stage]}の復習`)))));
  page(root, 'review', due.length,
    h('h1', {}, '復習'),
    h('section', {},
      h('h2', {}, `今日の復習　${due.length}件`),
      due.length
        ? [h('p', {}, h('a', { class: 'button primary', href: reviewHref(due[0]) }, '順番に復習する')), rows(due, true)]
        : h('p', { class: 'empty' }, '期日が来た設問はありません。')),
    later.length > 0 && h('section', {}, h('h2', {}, `これからの復習　${later.length}件`), rows(later, false)));
}
