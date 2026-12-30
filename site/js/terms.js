import { h } from './dom.js';
import { page } from './home.js';
import { searchTerms, splitTerms, spoiledBy, termPattern } from './glossary.js';

/** 略語1件の説明。設問の答えに当たるものは、解答例を見るまで折りたたむ。 */
function describe(entry, store, nameOf) {
  const content = [h('p', { class: 'term-expansion', lang: 'en' }, entry.expansion), h('p', {}, entry.meaning)];
  const spoiled = spoiledBy(entry, store);
  return h('div', { class: 'term-entry' }, spoiled.length
    ? h('details', {}, h('summary', {}, `説明を開く（${spoiled.map(nameOf).join('、')}の答えに関わります）`), content)
    : content);
}

/**
 * 問題文の略語を押せるようにする。押すと、その場に意味を出す。
 * @returns {(root: Element) => void} 渡した要素の中の略語を置き換える関数
 */
export function createTermLinks(entries, store, nameOf) {
  const pattern = termPattern(entries);
  const seen = new Set();
  let popup = null;
  const close = () => popup?.remove();

  function open(link, abbr) {
    close();
    popup = h('div', { class: 'term-popup', popover: 'auto', tabindex: -1, role: 'dialog', 'aria-label': `${abbr}の意味` },
      h('p', { class: 'term-abbr' }, abbr),
      entries.filter((e) => e.abbr === abbr).map((e) => describe(e, store, nameOf)),
      h('button', { type: 'button', onclick: () => popup.hidePopover() }, '閉じる'));
    popup.addEventListener('toggle', (e) => { if (e.newState === 'closed') e.target.remove(); });
    document.getElementById('app').append(popup);
    popup.showPopover();
    const at = link.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: height } = popup;
    popup.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
    popup.style.top = `${at.bottom + 6 + height <= innerHeight - 8 ? at.bottom + 6 : Math.max(8, at.top - 6 - height)}px`;
    popup.focus({ preventScroll: true });
    addEventListener('resize', close, { once: true }); // 位置は開いたときに決めるので、画面の大きさが変わったら閉じる
  }

  const link = (abbr) => {
    // Tabで止まるのは、略語ごとに最初の1か所だけにする
    const first = !seen.has(abbr);
    seen.add(abbr);
    const el = h('span', {
      class: 'term', role: 'button', tabindex: first ? 0 : -1, 'aria-haspopup': 'dialog',
      onclick: () => { if (!String(getSelection())) open(el, abbr); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(el, abbr); } },
    }, abbr);
    return el;
  };

  return (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) =>
      (node.parentElement.closest('pre, .blank, .source, button, a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const parts = splitTerms(node.data, pattern);
      if (parts.some((p) => p.abbr)) node.replaceWith(...parts.map((p) => (p.abbr ? link(p.abbr) : p.text)));
    }
  };
}

export function renderGlossary(root, entries, store, dueCount, nameOf) {
  const list = h('dl', { class: 'glossary' });
  const count = h('p', { class: 'meta', role: 'status' });
  const draw = (query) => {
    const hits = searchTerms(entries, query);
    count.textContent = hits.length ? `${hits.length}件` : '見つかりませんでした。別の言葉で探してください。';
    list.replaceChildren(...hits.map((e) => h('div', {},
      h('dt', {}, e.abbr),
      h('dd', {}, describe(e, store, nameOf), h('p', { class: 'meta' }, e.themes.join('、'))))));
  };
  page(root, 'glossary', dueCount,
    h('h1', {}, '略語辞書'),
    h('p', { class: 'meta' }, '収録済みの問題に出てくる略語を集めました。説明は自作で、IPA公式のものではありません。'),
    h('div', { class: 'filters' }, h('label', {}, '略語・英語・意味から探す',
      h('input', { type: 'search', autocomplete: 'off', oninput: (e) => draw(e.target.value) }))),
    count, list);
  draw('');
}
