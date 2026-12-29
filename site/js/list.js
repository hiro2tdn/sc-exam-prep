import { h } from './dom.js';

const uniq = (xs) => [...new Set(xs)];

export function renderList(root, index) {
  const filters = { exam: '', number: '' };
  const examOf = (q) => `${q.yearLabel} ${q.season}`;
  const results = h('div', { class: 'cards', 'aria-live': 'polite' });

  const draw = () => {
    const hits = index.questions.filter((q) =>
      (!filters.exam || examOf(q) === filters.exam) && (!filters.number || String(q.number) === filters.number));
    results.replaceChildren(...(hits.length
      ? hits.map((q) => h('article', { class: 'card' },
        h('p', { class: 'meta' }, `${examOf(q)} 午後 問${q.number}`),
        h('h2', {}, h('a', { href: `#/practice/${q.id}` }, q.title)),
        h('p', { class: 'chips-label' }, '設問から始める'),
        h('ul', { class: 'chips' }, q.subQuestions.map((s) =>
          h('li', {}, h('a', { href: `#/practice/${q.id}/${s.id}` }, s.label)))),
        h('p', { class: 'source' }, q.source)))
      : [h('p', { class: 'empty' }, index.questions.length
        ? '条件に合う問題がありません。絞り込みを変えてください。'
        : '問題データがまだありません。READMEの手順で追加してください。')]));
  };

  const select = (label, key, options) => h('label', {}, label,
    h('select', { onchange: (e) => { filters[key] = e.target.value; draw(); } },
      h('option', { value: '' }, 'すべて'),
      options.map(([value, text]) => h('option', { value }, text))));

  root.replaceChildren(
    h('header', { class: 'topbar' }, h('h1', {}, 'SC午後対策'), h('p', {}, '情報処理安全確保支援士試験 午後の設問別演習')),
    h('main', { class: 'page' },
      h('div', { class: 'filters' },
        select('年度・期', 'exam', uniq(index.questions.map(examOf)).map((e) => [e, e])),
        select('大問', 'number', uniq(index.questions.map((q) => q.number)).sort((a, b) => a - b).map((n) => [n, `問${n}`]))),
      results),
    h('footer', { class: 'site-footer' },
      h('p', {}, '個人学習用の非公式サイトです。独立行政法人情報処理推進機構（IPA）とは関係ありません。'),
      h('p', {}, '問題と解答例はIPAが公開している過去問題を出典とし、画面に合わせて構成を変えています。解答と採点はこのブラウザ内だけに保存し、外部へ送信しません。')));
  draw();
}
