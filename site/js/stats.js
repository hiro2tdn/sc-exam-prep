// 設問の状態、テーマ別正答率、落とした理由の集計。すべて解答記録から毎回求める。

export const THEMES = ['認証', '暗号', 'ネットワーク', 'インシデント対応', '脆弱性', '法令', 'その他'];

const allItems = (index) => index.questions.flatMap((question) => question.subQuestions.map((sub) => ({ question, sub })));

/** 設問の状態。grade は最新の自己採点（なければ null）。解き直しの途中でも grade は残る。 */
export function statusOf(store, id) {
  const { text, revealed, attemptId } = store.getDraft(id);
  const grade = store.getAttempts(id).at(-1)?.grade ?? null;
  if (!attemptId && (text.trim() || revealed)) return { state: '演習中', grade };
  return { state: grade ? '採点済み' : '未着手', grade };
}

/** テーマの付いた設問。年度をまたぎ、問題一覧と同じ順に並べる。 */
export const byTheme = (index, theme) => allItems(index).filter(({ sub }) => sub.themes.includes(theme));

/** その理由で一度でも落とした設問。 */
export const byReason = (index, store, reason) =>
  allItems(index).filter(({ sub }) => store.getAttempts(sub.id).some((a) => a.reasonTag === reason));

/** 正答率。設問ごとに最新の採点を1回だけ数える。採点がなければ rate は null。 */
export function accuracy(items, store) {
  const grades = items.map(({ sub }) => statusOf(store, sub.id).grade).filter(Boolean);
  const correct = grades.filter((g) => g === '○').length;
  return { total: items.length, graded: grades.length, correct, rate: grades.length ? correct / grades.length : null };
}

/** テーマ別正答率。低い順に並べ、未採点のテーマは最後に置く。設問のないテーマは出さない。 */
export function themeStats(index, store) {
  return THEMES.map((theme) => ({ theme, ...accuracy(byTheme(index, theme), store) }))
    .filter((t) => t.total)
    .sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2));
}

/** 解答履歴。新しい順。 */
export function historyOf(index, store) {
  return allItems(index)
    .flatMap((item) => store.getAttempts(item.sub.id).map((attempt) => ({ ...item, attempt })))
    .sort((a, b) => b.attempt.answeredAt.localeCompare(a.attempt.answeredAt));
}

/** 落とした理由の内訳。△・×の全記録を数える。最後の行は理由を選ばなかった記録。 */
export function reasonStats(history, reasons) {
  const missed = history.map((h) => h.attempt).filter((a) => a.grade !== '○');
  const rows = [...reasons, null].map((reason) => {
    const count = missed.filter((a) => a.reasonTag === reason).length;
    return { reason, count, rate: missed.length ? count / missed.length : 0 };
  });
  return { total: missed.length, rows };
}

/** 並びの中で今の設問の次。最後なら null。 */
export function nextInSet(items, currentId) {
  const at = items.findIndex((i) => i.sub.id === currentId);
  return at < 0 ? null : items[at + 1] ?? null;
}
