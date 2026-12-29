import { writeFileSync } from 'node:fs';
import { SITE, buildIndex, loadQuestions, validate } from './data.mjs';

const loaded = loadQuestions();
const errors = loaded.flatMap(({ file, question }) => validate(question, file));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
writeFileSync(`${SITE}data/index.json`, `${JSON.stringify(buildIndex(loaded.map((l) => l.question)), null, 2)}\n`);
console.log(`大問${loaded.length}件の索引を更新しました。`);
