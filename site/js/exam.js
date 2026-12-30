// 本番モードの時間の計算。残り時間は保存せず、開始時刻から毎回求める。

export const EXAM_MINUTES = 150;
const LIMIT = EXAM_MINUTES * 60 * 1000;

/**
 * 本番の記録と現在時刻から、今の状態を求める。
 * @param {{startedAt:string, endedAt:string|null, questionIds:string[]}|null} record
 * @returns {{active:boolean, timedOut:boolean, remaining:number, questionIds:string[]}|null} remaining はミリ秒
 */
export function examState(record, now) {
  if (!record) return null;
  const remaining = Math.max(0, Math.min(LIMIT, Date.parse(record.startedAt) + LIMIT - now.getTime()));
  const active = !record.endedAt && remaining > 0;
  return { active, timedOut: !record.endedAt && !active, remaining, questionIds: record.questionIds };
}

export function formatRemaining(ms) {
  const s = Math.ceil(ms / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

/** 警告の段階。残り30分以下で注意、10分以下で警告。 */
export function warningLevel(ms) {
  if (ms <= 10 * 60 * 1000) return 'danger';
  return ms <= 30 * 60 * 1000 ? 'caution' : 'normal';
}
