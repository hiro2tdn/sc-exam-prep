import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE, buildIndex, loadGlossary, loadQuestions, validate, validateGlossary } from '../scripts/data.mjs';

const loaded = loadQuestions();

test('収録済みの問題データに不備がない', () => {
  assert.deepEqual(loaded.flatMap(({ file, question }) => validate(question, file)), []);
});

test('索引が問題データと一致する（ずれたら npm run data）', () => {
  assert.deepEqual(JSON.parse(readFileSync(`${SITE}data/index.json`, 'utf8')), buildIndex(loaded.map((l) => l.question)));
});

test('検査が不備を見つける', () => {
  const q = {
    id: '2025-spring-pm-q1', year: 2025, yearLabel: '令和7年度', season: '春期', number: 1, title: 't', source: 's', modifiedNote: '',
    body: [{ id: 'p1', type: 'text', text: 'x' }],
    subQuestions: [{ id: '2025-spring-pm-q1-1', label: '設問1', prompt: 'p', charLimit: null, answerExample: 'a', explanation: '', themes: ['認証'], bodyRefs: ['p1'] }],
  };
  assert.deepEqual(validate(q, '2025-spring-pm-q1.json'), []);
  q.subQuestions[0].bodyRefs = ['p9'];
  q.subQuestions[0].charLimit = 0;
  assert.equal(validate(q, '2025-spring-pm-q1.json').length, 2);
});

test('略語辞書に不備がなく、不備があれば見つける', () => {
  const ids = loaded.flatMap((l) => l.question.subQuestions.map((s) => s.id));
  const glossary = loadGlossary();
  assert.deepEqual(validateGlossary(glossary, ids), []);
  assert.equal(validateGlossary([glossary[0], { ...glossary[0], themes: ['x'], spoils: ['y'] }], ids).length, 3);
});
