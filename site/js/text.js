// 問題文のインライン記法と文字数計算。DOMに依存しない純粋な関数だけを置く。

/**
 * 答案の文字数。改行は答案用紙のマス目に存在しないので数えない。
 * 半角・全角とも1文字、サロゲートペアや結合文字も見た目どおり1文字とする。
 */
export function countChars(text) {
  return [...text.normalize('NFC').replace(/[\r\n]/g, '')].length;
}

/**
 * インライン記法を分解する。
 *   {{u|下線部の文字列}}  下線（中に空欄を含められる）
 *   {{b|a}}               空欄
 * @returns {Array<{type:'text'|'blank',text:string,underline:boolean}>}
 */
export function parseInline(source) {
  const out = [];
  const push = (type, text, underline) => {
    if (text) out.push({ type, text, underline });
  };
  const re = /\{\{u\||\{\{b\|([^{}]*)\}\}|\}\}/g;
  let underline = false;
  let last = 0;
  for (const m of source.matchAll(re)) {
    if (m[0] === '}}' && !underline) continue; // 下線の外の }} は本文の文字
    push('text', source.slice(last, m.index), underline);
    last = m.index + m[0].length;
    if (m[0] === '}}') underline = false;
    else if (m[1] !== undefined) push('blank', m[1], underline);
    else underline = true;
  }
  push('text', source.slice(last), underline);
  return out;
}
