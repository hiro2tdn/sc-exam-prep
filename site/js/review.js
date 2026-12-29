// 間隔反復の計算。期日は保存せず、解答記録から毎回求める。
// 採点を付け直しても、記録と期日が食い違わない。

/** 段階ごとの間隔（日）。最後の段階で○が付けば完了。 */
export const INTERVALS = [1, 3, 7];
export const STAGE_NAMES = ['1日後', '3日後', '1週間後'];

/** 端末の時間帯での日付。'2026-12-30' の形で、文字列のまま前後を比べられる。 */
export function localDay(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + n, 12));
}

export function formatDay(day) {
  const [, m, d] = day.split('-').map(Number);
  return `${m}月${d}日`;
}

/**
 * 解答記録（古い順）から復習予定を求める。
 * @returns {{stage:number, dueDate:string|null, done:boolean}|null} 一度も△・×がなければ null
 */
export function scheduleOf(attempts) {
  let s = null;
  for (const { grade, answeredAt } of attempts) {
    const day = localDay(new Date(answeredAt));
    if (grade !== '○') {
      s = { stage: 0, dueDate: addDays(day, INTERVALS[0]), done: false };
    } else if (s && !s.done && day >= s.dueDate) {
      // 期日より前の○では進めない（間隔を空けて思い出せたかを見るため）
      const stage = s.stage + 1;
      s = stage < INTERVALS.length
        ? { stage, dueDate: addDays(day, INTERVALS[stage]), done: false }
        : { stage, dueDate: null, done: true };
    }
  }
  return s;
}

/** 復習キュー。完了していない設問を期日順に並べる。同じ期日なら一覧の並び順。 */
export function buildQueue(index, store) {
  return index.questions
    .flatMap((question) => question.subQuestions.map((sub) => {
      const attempts = store.getAttempts(sub.id);
      return { question, sub, last: attempts.at(-1), schedule: scheduleOf(attempts) };
    }))
    .filter(({ schedule }) => schedule && !schedule.done)
    .sort((a, b) => a.schedule.dueDate.localeCompare(b.schedule.dueDate));
}

export const dueOnly = (queue, today) => queue.filter((i) => i.schedule.dueDate <= today);

/** 今の設問の次に復習する設問。最後まで来たら、飛ばしたものへ戻る。 */
export function nextDue(due, currentId) {
  const at = due.findIndex((i) => i.sub.id === currentId);
  return due[at + 1] ?? due.find((i) => i.sub.id !== currentId) ?? null;
}
