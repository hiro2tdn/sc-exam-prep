import { h } from './dom.js';
import { examName, page } from './home.js';
import { REASONS } from './store.js';
import { formatDay, localDay } from './review.js';
import { accuracy, historyOf, reasonStats, statusOf, themeStats } from './stats.js';

const HISTORY_ROWS = 30;
const percent = (rate) => `${Math.round(rate * 100)}%`;

/** 割合の棒。値は必ず隣に文字で出すので、読み上げからは外す。 */
const bar = (rate) => {
  const fill = h('span');
  fill.style.width = `${rate * 100}%`;
  return h('span', { class: 'bar', 'aria-hidden': 'true' }, fill);
};

export const setHref = (kind, name) => `#/${kind}/${encodeURIComponent(name)}`;
const practiceHref = ({ question, sub }) => `#/practice/${question.id}/${sub.id}`;

/** 設問の状態を示す印。未着手は何も付けない。 */
export function statusMark(store, id) {
  const { state, grade } = statusOf(store, id);
  if (state === '未着手') return null;
  return h('span', { class: 'mark' }, state === '演習中' ? '演習中' : grade);
}

export const themeRows = (stats) => stats.map((t) => h('tr', {},
  h('th', { scope: 'row' }, h('a', { href: setHref('theme', t.theme) }, t.theme)),
  h('td', { class: 'bar-cell' }, t.rate === null ? h('span', { class: 'meta' }, '未採点') : bar(t.rate)),
  h('td', { class: 'num' }, t.rate === null ? '' : percent(t.rate)),
  h('td', { class: 'num meta' }, t.rate === null ? '' : `${t.correct} / ${t.graded}問`)));

export function renderStats(root, index, store, dueCount) {
  const history = historyOf(index, store);
  if (!history.length) {
    page(root, 'stats', dueCount,
      h('h1', {}, '集計'),
      h('p', {}, 'まだ採点した設問がありません。解答例を見たあとに○△×を付けると、テーマ別の正答率と落とした理由がここに出ます。'),
      h('p', { class: 'spaced' }, h('a', { class: 'button primary', href: '#/list' }, '問題を選ぶ')));
    return;
  }
  const reasons = reasonStats(history, REASONS);
  const historyList = h('ul', { class: 'queue' });
  const more = h('button', { type: 'button', onclick: () => { drawHistory(history.length); } }, `残り${history.length - HISTORY_ROWS}件も表示`);
  function drawHistory(n) {
    const before = historyList.children.length;
    historyList.replaceChildren(...history.slice(0, n).map((item) => h('li', {},
      h('div', {},
        h('a', { href: practiceHref(item) }, `${examName(item.question)} ${item.sub.label}`),
        h('p', { class: 'meta' }, item.question.title)),
      h('p', {}, item.attempt.grade, item.attempt.reasonTag && h('span', { class: 'meta' }, `　${item.attempt.reasonTag}`)),
      h('p', { class: 'meta' }, `${formatDay(localDay(new Date(item.attempt.answeredAt)))}　${item.attempt.mode}`))));
    more.hidden = history.length <= n;
    if (before) historyList.children[before]?.querySelector('a').focus();
  }
  drawHistory(HISTORY_ROWS);

  page(root, 'stats', dueCount,
    h('h1', {}, '集計'),
    h('section', {},
      h('h2', {}, 'テーマ別の正答率'),
      h('p', { class: 'meta' }, '設問ごとに最新の採点を数え、○の割合を低い順に並べています。テーマが複数ある設問は、それぞれのテーマで数えます。'),
      h('table', { class: 'stats' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'テーマ'), h('th', { scope: 'col', colspan: 2 }, '正答率'), h('th', { scope: 'col', class: 'num' }, '○ / 採点済み'))),
        h('tbody', {}, themeRows(themeStats(index, store))))),
    h('section', {},
      h('h2', {}, '落とした理由'),
      reasons.total
        ? [h('p', { class: 'meta' }, `△・×を付けた全${reasons.total}回の内訳です。同じ設問で繰り返し落とした分も数えます。`),
          h('table', { class: 'stats' },
            h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, '理由'), h('th', { scope: 'col', colspan: 2 }, '割合'), h('th', { scope: 'col', class: 'num' }, '回数'))),
            h('tbody', {}, reasons.rows.map((r) => h('tr', {},
              h('th', { scope: 'row' }, r.reason && r.count ? h('a', { href: setHref('reason', r.reason) }, r.reason) : r.reason ?? '（理由なし）'),
              h('td', { class: 'bar-cell' }, bar(r.rate)),
              h('td', { class: 'num' }, percent(r.rate)),
              h('td', { class: 'num meta' }, `${r.count}回`)))))]
        : h('p', {}, '△・×を付けた設問はまだありません。')),
    h('section', {}, h('h2', {}, `解答履歴　${history.length}件`), historyList, h('p', { class: 'spaced' }, more)));
}

/** テーマや理由で集めた設問の一覧。ここから順番に解く。 */
export function renderSet(root, store, dueCount, { kind, name, items }) {
  const title = kind === 'theme' ? `テーマ：${name}` : `落とした理由：${name}`;
  const href = ({ question, sub }) => `${setHref(kind, name)}/${question.id}/${sub.id}`;
  const { graded, correct, rate } = accuracy(items, store);
  const first = items.find(({ sub }) => statusOf(store, sub.id).state !== '採点済み');
  page(root, null, dueCount,
    h('p', {}, h('a', { href: kind === 'theme' ? '#/list' : '#/stats' }, kind === 'theme' ? '問題一覧へ戻る' : '集計へ戻る')),
    h('h1', {}, title),
    items.length
      ? [h('p', {}, `${items.length}問　採点済み${graded}問${rate === null ? '' : `　最新の採点が○ ${correct}問（${percent(rate)}）`}`),
        h('p', { class: 'spaced' }, h('a', { class: 'button primary', href: href(first ?? items[0]) },
          first && first !== items[0] ? '続きから順番に解く' : '順番に解く')),
        h('ul', { class: 'queue' }, items.map((item) => h('li', {},
          h('div', {},
            h('a', { href: href(item) }, `${examName(item.question)} ${item.sub.label}`),
            h('p', { class: 'meta' }, item.question.title)),
          h('p', {}, statusMark(store, item.sub.id) ?? h('span', { class: 'meta' }, '未着手')),
          h('p', { class: 'meta' }, item.sub.themes.join('、')))))]
      : h('p', { class: 'empty' }, '当てはまる設問はありません。'));
}
