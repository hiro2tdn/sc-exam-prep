import test from 'node:test';
import assert from 'node:assert/strict';
import { countChars, parseInline } from '../site/js/text.js';
import { createStore, REASONS } from '../site/js/store.js';
import { addDays, buildQueue, dueOnly, localDay, nextDue, scheduleOf } from '../site/js/review.js';
import { accuracy, byReason, byTheme, historyOf, nextInSet, reasonStats, statusOf, themeStats } from '../site/js/stats.js';
import { pickAnchor, probeLine } from '../site/js/sync.js';

test('文字数は改行を除き、半角も全角も1文字', () => {
  assert.equal(countChars(''), 0);
  assert.equal(countChars('IPアドレス\n𠮷野'), 8);
  assert.equal(countChars('か\u3099'), 1);
});

test('下線と空欄を分解し、本文の波括弧は残す', () => {
  assert.deepEqual(parseInline('前{{u|①下{{b|a}}線}}後'), [
    { type: 'text', text: '前', underline: false },
    { type: 'text', text: '①下', underline: true },
    { type: 'blank', text: 'a', underline: true },
    { type: 'text', text: '線', underline: true },
    { type: 'text', text: '後', underline: false },
  ]);
  assert.equal(parseInline('{"a":{"b":1}}').map((t) => t.text).join(''), '{"a":{"b":1}}');
});

function memory() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}

test('開示前は採点できず、開示後は解答が固定される', () => {
  const s = createStore(memory());
  s.saveText('x', '答え');
  assert.equal(s.grade('x', '○'), null);
  assert.deepEqual(s.getAttempts('x'), []);
  s.reveal('x', '答え2');
  s.saveText('x', '後から変更');
  assert.equal(s.getDraft('x').text, '答え2');
  assert.equal(s.getDraft('y').revealed, false);
});

test('採点の付け直しは更新、解き直しは新しい記録', () => {
  const s = createStore(memory());
  s.reveal('x', '1回目');
  s.grade('x', '×');
  s.grade('x', '△');
  s.retry('x');
  assert.equal(s.currentAttempt('x'), null);
  s.reveal('x', '2回目');
  s.grade('x', '○');
  assert.deepEqual(s.getAttempts('x').map((a) => [a.answerText, a.grade]), [['1回目', '△'], ['2回目', '○']]);
});

test('保存に失敗したら知らせ、壊れた保存値では止まらない', () => {
  let failed = 0;
  const s = createStore({ getItem: () => '{壊れた', setItem: () => { throw new Error('quota'); } }, { onError: () => failed++ });
  s.saveText('x', 'a');
  assert.equal(failed, 1);
  assert.equal(s.getDraft('x').text, '');
});

test('同期の判定線は両端の要素に届く', () => {
  const anchors = [{ id: 'a', top: 10 }, { id: 'b', top: 500 }, { id: 'c', top: 950 }];
  assert.equal(pickAnchor(anchors, probeLine(0, 400, 1000)), 'a');
  assert.equal(pickAnchor(anchors, probeLine(600, 400, 1000)), 'c');
});

test('同じ段落を参照する設問は、選択中のものを優先する', () => {
  const anchors = [{ id: 'a', top: 10 }, { id: 'b', top: 10 }];
  assert.equal(pickAnchor(anchors, 20, null), 'a');
  assert.equal(pickAnchor(anchors, 20, 'b'), 'b');
});

test('理由は△・×にだけ付き、○に直すと消える', () => {
  const s = createStore(memory());
  s.setReason('x', '知識不足'); // 採点前は何も起きない
  s.reveal('x', 'a');
  s.grade('x', '×');
  s.setReason('x', '読み落とし');
  s.grade('x', '△');
  assert.equal(s.currentAttempt('x').reasonTag, '読み落とし');
  s.grade('x', '○');
  assert.equal(s.currentAttempt('x').reasonTag, null);
  s.setReason('x', '知識不足');
  assert.equal(s.currentAttempt('x').reasonTag, null);
});

const at = (day, grade, hour = 12) => ({ grade, answeredAt: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString() });

test('復習は1日後、3日後、1週間後と進み、最後の○で完了する', () => {
  const log = [at('2026-12-29', '×')];
  assert.deepEqual(scheduleOf(log), { stage: 0, dueDate: '2026-12-30', done: false });
  log.push(at('2026-12-30', '○'));
  assert.deepEqual(scheduleOf(log), { stage: 1, dueDate: '2027-01-02', done: false });
  log.push(at('2027-01-05', '○')); // 期日を過ぎたら、解いた日から数える
  assert.deepEqual(scheduleOf(log), { stage: 2, dueDate: '2027-01-12', done: false });
  log.push(at('2027-01-12', '○'));
  assert.deepEqual(scheduleOf(log), { stage: 3, dueDate: null, done: true });
  log.push(at('2027-02-01', '△'));
  assert.deepEqual(scheduleOf(log), { stage: 0, dueDate: '2027-02-02', done: false });
});

test('途中の△・×は1日後に戻り、期日前の○では進まない', () => {
  assert.equal(scheduleOf([at('2026-12-01', '○')]), null);
  assert.equal(scheduleOf([at('2026-12-01', '×'), at('2026-12-01', '○')]).dueDate, '2026-12-02');
  assert.deepEqual(scheduleOf([at('2026-12-01', '×'), at('2026-12-02', '○'), at('2026-12-05', '△')]),
    { stage: 0, dueDate: '2026-12-06', done: false });
});

test('日付は端末の時間帯で数える', () => {
  assert.equal(scheduleOf([at('2026-12-31', '×', 0)]).dueDate, '2027-01-01');
  assert.equal(scheduleOf([at('2026-12-31', '×', 23)]).dueDate, '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(localDay(new Date(2026, 0, 2)), '2026-01-02');
});

test('復習キューは期日順。次の設問は飛ばしたものへ戻る', () => {
  const logs = { a: [at('2026-12-10', '×')], b: [at('2026-12-05', '△')], c: [at('2026-12-20', '×')], d: [at('2026-12-01', '○')] };
  const index = { questions: [{ id: 'q', subQuestions: ['a', 'b', 'c', 'd'].map((id) => ({ id })) }] };
  const queue = buildQueue(index, { getAttempts: (id) => logs[id] });
  assert.deepEqual(queue.map((i) => i.sub.id), ['b', 'a', 'c']);
  const due = dueOnly(queue, '2026-12-11');
  assert.deepEqual(due.map((i) => i.sub.id), ['b', 'a']);
  assert.equal(nextDue(due, 'b').sub.id, 'a');
  assert.equal(nextDue(due, 'a').sub.id, 'b');
  assert.equal(nextDue(due.slice(0, 1), 'b'), null);
});

const setIndex = { questions: [
  { id: 'q2', subQuestions: [{ id: 'a', themes: ['認証', '暗号'] }, { id: 'b', themes: ['暗号'] }] },
  { id: 'q1', subQuestions: [{ id: 'c', themes: ['認証'] }, { id: 'd', themes: ['脆弱性'] }] },
] };
function solve(s, id, grade, reason = null) {
  s.retry(id);
  s.reveal(id, 'x');
  s.grade(id, grade);
  s.setReason(id, reason);
}

test('状態は未着手、演習中、採点済み。解き直し中も前の採点が残る', () => {
  const s = createStore(memory());
  assert.deepEqual(statusOf(s, 'a'), { state: '未着手', grade: null });
  s.saveText('a', '途中');
  assert.equal(statusOf(s, 'a').state, '演習中');
  s.reveal('a', '途中');
  assert.equal(statusOf(s, 'a').state, '演習中');
  s.grade('a', '△');
  assert.deepEqual(statusOf(s, 'a'), { state: '採点済み', grade: '△' });
  s.retry('a');
  assert.deepEqual(statusOf(s, 'a'), { state: '採点済み', grade: '△' });
  s.saveText('a', '2回目');
  assert.deepEqual(statusOf(s, 'a'), { state: '演習中', grade: '△' });
});

test('正答率は設問ごとに最新の採点を数え、低い順、未採点は最後', () => {
  const s = createStore(memory());
  solve(s, 'a', '×');
  solve(s, 'a', '○');
  solve(s, 'b', '△');
  assert.deepEqual(themeStats(setIndex, s).map((t) => [t.theme, t.correct, t.graded, t.total, t.rate]),
    [['暗号', 1, 2, 2, 0.5], ['認証', 1, 1, 2, 1], ['脆弱性', 0, 0, 1, null]]);
  assert.equal(accuracy([], s).rate, null);
});

test('理由の内訳は△・×の全記録を数え、○になっても残る', () => {
  let t = 0;
  const s = createStore(memory(), { now: () => new Date(Date.UTC(2026, 11, 1, 0, t++)) });
  solve(s, 'a', '×', '知識不足');
  solve(s, 'c', '△');
  solve(s, 'a', '×', '知識不足');
  solve(s, 'a', '○');
  const history = historyOf(setIndex, s);
  assert.deepEqual(history.map((i) => i.sub.id + i.attempt.grade), ['a○', 'a×', 'c△', 'a×']);
  const { total, rows } = reasonStats(history, REASONS);
  assert.equal(total, 3);
  assert.deepEqual(rows.map((r) => r.count), [2, 0, 0, 0, 1]);
  assert.deepEqual(byReason(setIndex, s, '知識不足').map((i) => i.sub.id), ['a']);
  assert.equal(reasonStats([], REASONS).rows[0].rate, 0);
});

test('テーマの並びは大問をまたぎ、最後で終わる', () => {
  const items = byTheme(setIndex, '認証');
  assert.deepEqual(items.map((i) => i.sub.id), ['a', 'c']);
  assert.equal(nextInSet(items, 'a').sub.id, 'c');
  assert.equal(nextInSet(items, 'c'), null);
  assert.equal(nextInSet(items, 'b'), null);
});
