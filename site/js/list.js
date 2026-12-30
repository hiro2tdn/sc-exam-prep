import { h } from './dom.js';
import { page } from './home.js';
import { byTheme, statusOf, THEMES } from './stats.js';
import { setHref, statusMark } from './summary.js';

const uniq = (xs) => [...new Set(xs)];

export function renderList(root, index, store, dueCount) {
  const filters = { exam: '', number: '', theme: '' };
  const examOf = (q) => `${q.yearLabel} ${q.season}`;
  const themeLink = h('p', { class: 'theme-link', hidden: true });
  const results = h('div', { class: 'cards', 'aria-live': 'polite' });

  const draw = () => {
    const hits = index.questions.filter((q) =>
      (!filters.exam || examOf(q) === filters.exam) && (!filters.number || String(q.number) === filters.number)
      && (!filters.theme || q.subQuestions.some((s) => s.themes.includes(filters.theme))));
    const shown = (q) => q.subQuestions.filter((s) => !filters.theme || s.themes.includes(filters.theme));
    const done = (q) => q.subQuestions.filter((s) => statusOf(store, s.id).state === '採点済み').length;
    themeLink.hidden = !filters.theme;
    if (filters.theme) {
      themeLink.replaceChildren(h('a', { class: 'button primary', href: setHref('theme', filters.theme) },
        `「${filters.theme}」を全年度から続けて解く（${byTheme(index, filters.theme).length}問）`));
    }
    results.replaceChildren(...(hits.length
      ? hits.map((q) => h('article', { class: 'card' },
        h('p', { class: 'meta' }, `${examOf(q)} 午後 問${q.number}　採点済み ${done(q)} / ${q.subQuestions.length}問`),
        h('h2', {}, h('a', { href: `#/practice/${q.id}` }, q.title)),
        h('p', { class: 'chips-label' }, filters.theme ? `「${filters.theme}」の設問` : '設問から始める'),
        h('ul', { class: 'chips' }, shown(q).map((s) =>
          h('li', {}, h('a', { href: `#/practice/${q.id}/${s.id}` }, s.label, statusMark(store, s.id))))),
        h('p', { class: 'source' }, q.source)))
      : [h('p', { class: 'empty' }, index.questions.length
        ? '条件に合う問題がありません。絞り込みを変えてください。'
        : '問題データがまだありません。READMEの手順で追加してください。')]));
  };

  const select = (label, key, options) => h('label', {}, label,
    h('select', { onchange: (e) => { filters[key] = e.target.value; draw(); } },
      h('option', { value: '' }, 'すべて'),
      options.map(([value, text]) => h('option', { value }, text))));

  page(root, 'list', dueCount,
    h('h1', {}, '問題一覧'),
    h('div', { class: 'filters' },
      select('年度・期', 'exam', uniq(index.questions.map(examOf)).map((e) => [e, e])),
      select('大問', 'number', uniq(index.questions.map((q) => q.number)).sort((a, b) => a - b).map((n) => [n, `問${n}`])),
      select('テーマ', 'theme', THEMES.filter((t) => byTheme(index, t).length).map((t) => [t, t]))),
    themeLink,
    h('p', { class: 'meta legend' }, '設問の右の印は、最新の自己採点か「演習中」です。印のない設問は未着手です。'),
    results);
  draw();
}
