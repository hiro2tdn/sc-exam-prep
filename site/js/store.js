// 学習履歴の保存。端末内（localStorage）だけに置き、外部へは送らない。
//   draft:<設問id>    解答途中の内容 {text, revealed, attemptId, updatedAt}
//   attempts:<設問id> 解答記録（Attempt）の配列。古い順
//   exam              本番モードの記録 {startedAt, endedAt, questionIds}
//   examDraft:<設問id> 本番モードの解答。通常の解答途中とは混ぜない。形はdraftと同じ

import { examState } from './exam.js';

const PREFIX = 'sc-exam-prep:v1:';
export const GRADES = ['○', '△', '×'];
export const MODES = ['通常演習', '復習', '本番'];
export const REASONS = ['知識不足', '読み落とし', '言い回し', '時間切れ'];

export function createStore(storage, { onError = () => {}, now = () => new Date() } = {}) {
  const read = (key, fallback) => {
    try {
      const raw = storage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      storage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      onError(e);
      return false;
    }
  };

  const getAttempts = (id) => read(`attempts:${id}`, []);

  /** 設問ごとの操作。解答の置き場所（kind）だけが通常と本番で違い、解答記録は共通。 */
  const answers = (kind) => {
    const getDraft = (id) => ({ text: '', revealed: false, attemptId: null, ...read(`${kind}:${id}`, {}) });
    const putDraft = (id, patch) => {
      const draft = { ...getDraft(id), ...patch, updatedAt: now().toISOString() };
      write(`${kind}:${id}`, draft);
      return draft;
    };

    return {
      getDraft,
      getAttempts,

      /** 開示後の解答は比較対象として固定するため、上書きしない。 */
      saveText(id, text) {
        const draft = getDraft(id);
        return draft.revealed ? draft : putDraft(id, { text });
      },

      /** 画面に見えている解答を確定させてから開示済みにする。 */
      reveal(id, text) {
        const draft = getDraft(id);
        return draft.revealed ? draft : putDraft(id, { text, revealed: true });
      },

      /** 自己採点。開示前は記録しない。同じ解答の付け直しは記録を増やさず更新する。 */
      grade(id, grade, mode = MODES[0]) {
        if (!GRADES.includes(grade)) throw new Error(`不正な採点: ${grade}`);
        const draft = getDraft(id);
        if (!draft.revealed) return null;
        const attempts = getAttempts(id);
        const existing = attempts.find((a) => a.id === draft.attemptId);
        if (existing) {
          existing.grade = grade;
          if (grade === '○') existing.reasonTag = null;
          write(`attempts:${id}`, attempts);
          return existing;
        }
        const answeredAt = now().toISOString();
        const attempt = {
          id: `${answeredAt}-${attempts.length}`,
          subQuestionId: id,
          answerText: draft.text,
          grade,
          reasonTag: null,
          mode,
          answeredAt,
        };
        if (write(`attempts:${id}`, [...attempts, attempt])) putDraft(id, { attemptId: attempt.id });
        return attempt;
      },

      /** 今表示している解答の記録。採点前なら null。 */
      currentAttempt(id) {
        const { attemptId } = getDraft(id);
        return getAttempts(id).find((a) => a.id === attemptId) ?? null;
      },

      /** 落とした理由。△・×の記録にだけ付く。null で外す。 */
      setReason(id, reasonTag) {
        if (reasonTag !== null && !REASONS.includes(reasonTag)) throw new Error(`不正な理由: ${reasonTag}`);
        const attempts = getAttempts(id);
        const attempt = attempts.find((a) => a.id === getDraft(id).attemptId);
        if (!attempt || attempt.grade === '○') return;
        attempt.reasonTag = reasonTag;
        write(`attempts:${id}`, attempts);
      },

      /** 解き直す。解答欄は空に戻すが、過去の解答記録は残す。 */
      retry(id) {
        return putDraft(id, { text: '', revealed: false, attemptId: null });
      },
    };
  };

  const examAnswers = answers('examDraft');
  const getExam = () => examState(read('exam', null), now());
  return {
    ...answers('draft'),

    /** 本番モード。終了するまで解答例を開示できず、終了後は解答を変えられない。 */
    exam: {
      ...examAnswers,
      get: getExam,
      saveText: (id, text) => (getExam()?.active ? examAnswers.saveText(id, text) : examAnswers.getDraft(id)),
      reveal: (id) => (getExam()?.active ? examAnswers.getDraft(id) : examAnswers.reveal(id, examAnswers.getDraft(id).text)),
      /** 選んだ大問の解答欄を空にして始める。保存できなければ false。 */
      start(questionIds, subIds) {
        subIds.forEach((id) => examAnswers.retry(id));
        return write('exam', { startedAt: now().toISOString(), endedAt: null, questionIds });
      },
      finish() {
        if (getExam()?.active) write('exam', { ...read('exam', null), endedAt: now().toISOString() });
      },
    },
  };
}
