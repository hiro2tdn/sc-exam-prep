import { writeFileSync } from 'node:fs';
import { SITE, buildIndex, loadGlossary, loadQuestions, validate, validateGlossary } from './data.mjs';

const loaded = loadQuestions();
const errors = loaded.flatMap(({ file, question }) => validate(question, file));
errors.push(...validateGlossary(loadGlossary(), loaded.flatMap((l) => l.question.subQuestions.map((s) => s.id))));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
writeFileSync(`${SITE}data/index.json`, `${JSON.stringify(buildIndex(loaded.map((l) => l.question)), null, 2)}\n`);
console.log(`大問${loaded.length}件の索引を更新しました。`);
