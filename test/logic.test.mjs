import test from 'node:test';
import assert from 'node:assert/strict';
import { countChars, parseInline } from '../site/js/text.js';
import { createStore } from '../site/js/store.js';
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
  assert.equal(s.currentGrade('x'), null);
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
