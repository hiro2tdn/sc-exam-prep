// 略語辞書の検索と、文中の略語の切り出し。DOMに依存しない。

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');

/**
 * 登録済みの略語に一致する正規表現。英数字の並びの途中には一致させない（例：FWはFW1に一致しない）。
 * ただし「CVSSv3」のように版の番号が続くものは、略語の部分だけに一致させる。
 */
export function termPattern(entries) {
  const names = [...new Set(entries.map((e) => e.abbr))].sort((a, b) => b.length - a.length);
  return names.length ? new RegExp(`(?<![A-Za-z0-9])(?:${names.map(escape).join('|')})(?=v\\d|(?![A-Za-z0-9]))`, 'g') : null;
}

/** 文を、略語とそれ以外に分ける。 */
export function splitTerms(text, pattern) {
  const out = [];
  let last = 0;
  for (const m of pattern ? text.matchAll(pattern) : []) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], abbr: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const fold = (s) => s.normalize('NFKC').toLowerCase();

/** 略語・英語・意味・テーマから探す。空白で区切ると、すべてを含むものに絞る。略語の一致を先に出す。 */
export function searchTerms(entries, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const hits = entries.filter((e) => {
    const text = fold([e.abbr, e.expansion, e.meaning, ...e.themes].join('\n'));
    return words.every((w) => text.includes(w));
  });
  const rank = (e) => (words.length && fold(e.abbr).startsWith(words[0]) ? 0 : 1);
  return hits.sort((a, b) => rank(a) - rank(b));
}

/** 説明が答えに当たる設問のうち、まだ解答例を見ていないもの。 */
export const spoiledBy = (entry, store) => (entry.spoils ?? [])
  .filter((id) => !store.getDraft(id).revealed && !store.exam.getDraft(id).revealed);
