import { parseInline } from './text.js';

/** 要素を作る。文字列は必ずテキストノードになる（HTMLとして解釈しない）。 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function inline(source) {
  return parseInline(source).map(({ type, text, underline }) => {
    const node = type === 'blank' ? h('span', { class: 'blank', 'aria-label': `空欄${text}` }, text) : text;
    return underline ? h('u', {}, node) : node;
  });
}

/** null のセルは「すぐ上のセルと結合」を表す。 */
function rowspan(rows, y, x) {
  let n = 1;
  while (rows[y + n]?.[x] === null) n++;
  return n > 1 ? n : null;
}

/** 問題文の1段落を描画する。 */
export function block(b) {
  const attrs = { id: `p-${b.id}`, class: `block block-${b.type}`, 'data-block': b.id };
  switch (b.type) {
    case 'heading':
      return h('h3', attrs, inline(b.text));
    case 'text':
      return h('p', attrs, inline(b.text));
    case 'box': // 枠で囲まれた文章の図。項目ごとに段落を分け、続く枠とは見た目でつなげる
      return h('div', attrs, h('p', {}, inline(b.text)), b.caption && h('p', { class: 'caption' }, inline(b.caption)));
    case 'code':
      return h('figure', attrs, h('pre', { tabindex: 0 }, inline(b.text)), b.caption && h('figcaption', {}, b.caption));
    case 'figure':
      return h('figure', attrs,
        h('a', { href: b.src, target: '_blank', rel: 'noopener', title: '画像を別タブで拡大' },
          h('img', { src: b.src, alt: b.alt, width: b.width, height: b.height })),
        b.caption && h('figcaption', {}, inline(b.caption)));
    case 'table':
      return h('figure', attrs,
        b.caption && h('figcaption', {}, inline(b.caption)),
        h('div', { class: 'table-scroll', tabindex: 0, role: 'group', 'aria-label': b.caption ?? '表' },
          h('table', {},
            b.header && h('thead', {}, h('tr', {}, b.header.map((c) => h('th', { scope: 'col' }, inline(c))))),
            h('tbody', {}, b.rows.map((r, y) => h('tr', {}, r.map((c, x) =>
              c === null ? null : h('td', { rowspan: rowspan(b.rows, y, x) }, inline(c)))))))),
        b.note && h('p', { class: 'note' }, inline(b.note)));
    default:
      throw new Error(`未対応の段落種別: ${b.type}`);
  }
}
