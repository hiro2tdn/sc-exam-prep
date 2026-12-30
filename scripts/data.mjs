// 問題データの読込・検査・索引の生成
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { THEMES } from '../site/js/stats.js';

export const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const SEASONS = { 春期: 'spring', 秋期: 'autumn' };
const BLOCK_TYPES = ['heading', 'text', 'box', 'code', 'figure', 'table'];

export function loadQuestions() {
  const dir = `${SITE}data/questions/`;
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((file) => ({
    file, question: JSON.parse(readFileSync(dir + file, 'utf8')),
  }));
}

/** 不備を日本語の文の配列で返す。空なら正常。 */
export function validate(q, file, fileExists = (p) => existsSync(SITE + p)) {
  const errors = [];
  const check = (ok, message) => { if (!ok) errors.push(`${file}: ${message}`); };
  const filled = (v) => typeof v === 'string' && v.trim() !== '';

  check(q.id === `${q.year}-${SEASONS[q.season]}-pm-q${q.number}`, `id「${q.id}」が年度・期・大問番号と合わない`);
  check(file === `${q.id}.json`, 'ファイル名がidと合わない');
  for (const key of ['yearLabel', 'title', 'source']) check(filled(q[key]), `${key}がない`);
  check(typeof q.modifiedNote === 'string', 'modifiedNoteがない（改変がなければ空文字）');

  const checkBlock = (b) => {
    check(BLOCK_TYPES.includes(b.type), `段落${b.id}の種別「${b.type}」が不正`);
    if (['heading', 'text', 'box', 'code'].includes(b.type)) check(filled(b.text), `段落${b.id}の本文がない`);
    if (b.type === 'figure') {
      check(filled(b.src) && fileExists(b.src), `段落${b.id}の画像「${b.src}」がない`);
      check(filled(b.alt), `段落${b.id}の代替テキストがない`);
    }
    if (b.type === 'table') {
      const width = (b.header ?? b.rows?.[0])?.length;
      check(b.rows?.length > 0 && b.rows.every((r) => r.length === width), `段落${b.id}の表の列数がそろっていない`);
      check(b.rows?.[0]?.every((c) => c !== null), `段落${b.id}の表の先頭行が結合セルになっている`);
    }
  };
  const bodyIds = new Set();
  check(q.body?.length > 0, '問題文がない');
  for (const b of q.body ?? []) {
    check(filled(b.id) && !bodyIds.has(b.id), `段落id「${b.id}」が空か重複`);
    bodyIds.add(b.id);
    checkBlock(b);
  }

  const subIds = new Set();
  check(q.subQuestions?.length > 0, '設問がない');
  for (const s of q.subQuestions ?? []) {
    check(String(s.id).startsWith(`${q.id}-`) && !subIds.has(s.id), `設問id「${s.id}」が不正か重複`);
    subIds.add(s.id);
    for (const key of ['label', 'prompt', 'answerExample']) check(filled(s[key]), `${s.id}の${key}がない`);
    check(s.charLimit === null || (Number.isInteger(s.charLimit) && s.charLimit > 0), `${s.id}のcharLimitが不正`);
    check(typeof s.explanation === 'string', `${s.id}のexplanationがない（なければ空文字）`);
    check(s.themes?.length > 0 && s.themes.every((t) => THEMES.includes(t)), `${s.id}のテーマが不正`);
    check(Array.isArray(s.bodyRefs), `${s.id}のbodyRefsがない`);
    for (const ref of s.bodyRefs ?? []) check(bodyIds.has(ref), `${s.id}の参照段落「${ref}」がない`);
    (s.figures ?? []).forEach(checkBlock);
  }
  return errors;
}

export const loadGlossary = () => JSON.parse(readFileSync(`${SITE}data/glossary.json`, 'utf8'));

/** 略語辞書の不備を返す。subIds は収録済みの設問id。 */
export function validateGlossary(entries, subIds) {
  const errors = [];
  const seen = new Set();
  for (const e of entries) {
    const check = (ok, message) => { if (!ok) errors.push(`glossary.json: ${e.abbr}の${message}`); };
    for (const key of ['abbr', 'expansion', 'meaning']) check(typeof e[key] === 'string' && e[key].trim() !== '', `${key}がない`);
    check(e.themes?.length > 0 && e.themes.every((t) => THEMES.includes(t)), 'テーマが不正');
    check((e.spoils ?? []).every((id) => subIds.includes(id)), 'spoilsに、存在しない設問がある');
    check(!seen.has(`${e.abbr}|${e.expansion}`), '同じ英語が重複');
    seen.add(`${e.abbr}|${e.expansion}`);
  }
  return errors;
}

/** 一覧画面用の索引。新しい試験が先、同じ試験の中は大問番号順。 */
export function buildIndex(questions) {
  const order = (q) => q.year * 2 + (q.season === '秋期' ? 1 : 0);
  return {
    questions: [...questions].sort((a, b) => order(b) - order(a) || a.number - b.number).map((q) => ({
      id: q.id, year: q.year, yearLabel: q.yearLabel, season: q.season, number: q.number, title: q.title, source: q.source,
      subQuestions: q.subQuestions.map(({ id, label, themes }) => ({ id, label, themes })),
    })),
  };
}
