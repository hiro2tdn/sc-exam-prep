// 実際のブラウザ（Chrome）で画面を動かす統合テスト。Chromeの場所は CHROME_PATH で変えられる
import test, { after, before, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { SITE, loadQuestions } from '../scripts/data.mjs';
import { startSite } from './helper.mjs';

const PORT = 18789, URL_ = `http://localhost:${PORT}/`;
const START = new Date('2026-12-01T10:00:00+09:00');
const HOUR = 60 * 60 * 1000;
const questions = JSON.parse(readFileSync(`${SITE}data/index.json`, 'utf8')).questions;
const full = new Map(loadQuestions().map((l) => [l.question.id, l.question]));
const q = full.get(questions[0].id), sub = q.subQuestions[0];

// Cloudflareの公開前のビルドにはChromeがないので、画面のテストはプルリクエストのチェックに任せる
describe('画面', { skip: process.env.WORKERS_CI ? 'Workers BuildsにはChromeがない' : false }, () => {
  let stop, browser, context, page;
  const problems = []; // 画面で起きた例外、コンソールのエラー、外部への通信

  const title = (name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
  const open = async (hash, name) => { await page.evaluate((h) => { location.hash = h; }, hash); await title(name); };
  const card = (id) => page.locator(`[data-sub="${id}"]`);
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const answer = (id) => card(id).locator('textarea');

  before(async () => {
    stop = await startSite(PORT);
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  }, { timeout: 60000 });
  after(async () => { await browser?.close(); stop?.(); });

  // 学習履歴が混ざらないよう、テストごとに新しいブラウザの状態で始める
  beforeEach(async () => {
    await context?.close();
    context = await browser.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
    page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    page.on('request', (r) => { if (!r.url().startsWith(URL_) && !r.url().startsWith('data:')) problems.push(`外部への通信: ${r.url()}`); });
    await page.clock.install({ time: START });
    await page.goto(URL_);
    await title('今日やること');
  });

  test('解答から採点、翌日の復習、集計まで', async () => {
    await page.getByRole('link', { name: '問題を選ぶ' }).click();
    await title('問題一覧');
    await page.getByRole('link', { name: q.title, exact: true }).click();
    await title(q.source);

    // 解答例は、開くまで画面に出ない。開いたあとは解答を変えられない
    await answer(sub.id).fill('<b>見本</b>の解答');
    assert.equal(await card(sub.id).locator('.official').count(), 0);
    await page.reload();
    await title(q.source);
    assert.equal(await answer(sub.id).inputValue(), '<b>見本</b>の解答'); // 読み込み直しても残る
    await button('解答例を見る', card(sub.id)).click();
    assert.equal(await card(sub.id).locator('.official p').textContent(), sub.answerExample);
    assert.equal(await answer(sub.id).getAttribute('readonly'), '');
    await button('× 不正解', card(sub.id)).click();
    await button('知識不足', card(sub.id)).click();
    assert.match(await card(sub.id).locator('.schedule-note').innerText(), /1日後の復習/);

    // 当日は復習に出ず、翌日に出る
    await open('#/review', '復習');
    await page.getByText('今日の復習　0件').waitFor();
    await page.clock.setSystemTime(new Date(START.getTime() + 24 * HOUR));
    await open('#/', '今日やること');
    await page.getByRole('link', { name: '復習（1件）' }).waitFor();
    await page.getByRole('link', { name: '復習を始める' }).click();
    await title(q.source);
    assert.equal(await answer(sub.id).inputValue(), ''); // 前回の解答は、解答例を開くまで出さない
    assert.equal(await card(sub.id).locator('.history').count(), 0);
    await button('解答例を見る', card(sub.id)).click();
    assert.equal(await card(sub.id).locator('.history .past-answer').innerText(), '<b>見本</b>の解答'); // 入力した記号はそのまま文字で出る
    await button('○ 正解', card(sub.id)).click();
    assert.match(await card(sub.id).locator('.schedule-note').innerText(), /3日後の復習/);

    await open('#/stats', '集計');
    await page.getByText('解答履歴　2件').waitFor();
    await page.getByRole('link', { name: '知識不足', exact: true }).click();
    await title('落とした理由：知識不足');
    assert.equal(await page.locator('.queue li').count(), 1);
  });

  test('本番モードは終わるまで解答例を開けず、提出か時間切れで終わる', async () => {
    page.on('dialog', (d) => d.accept());
    const begin = async () => {
      await page.locator(`input[value="${q.id}"]`).check();
      await button('1問を150分で始める').click();
      await title(q.source);
    };
    await open('#/exam', '本番モード');
    await begin();
    await answer(sub.id).fill('本番の解答');
    assert.equal(await button('解答例を見る').count(), 0);
    // ほかの入口から開いても、本番の画面になる
    await page.evaluate((id) => { location.hash = `#/practice/${id}`; }, q.id);
    await page.waitForURL(`${URL_}#/exam/${q.id}`);
    await page.getByRole('timer').waitFor();
    assert.equal(await button('解答例を見る').count(), 0);
    await button('提出する').click();
    await page.getByText('提出して終了しました。').waitFor();
    await page.getByRole('link', { name: '採点を始める' }).click();
    await title(q.source);
    assert.equal(await answer(sub.id).inputValue(), '本番の解答');
    await button('解答例を見る', card(sub.id)).click();
    await button('△ 部分的に正解', card(sub.id)).click();

    await open('#/exam', '本番モード');
    await begin();
    assert.equal(await answer(sub.id).inputValue(), ''); // 新しく始めると空になる
    await page.clock.fastForward(2.5 * HOUR + 1000);
    await page.getByText('時間切れで終了しました。').waitFor();
  });

  test('問題一覧の絞り込みと、テーマ順の演習', async () => {
    const theme = sub.themes[0];
    const all = questions.flatMap((x) => x.subQuestions).filter((s) => s.themes.includes(theme));
    await open('#/list', '問題一覧');
    assert.equal(await page.locator('article.card').count(), questions.length);
    await page.getByLabel('テーマ').selectOption(theme);
    assert.equal(await page.locator('article.card .chips li').count(), all.length);
    await page.getByRole('link', { name: `「${theme}」を全年度から続けて解く（${all.length}問）` }).click();
    await title(`テーマ：${theme}`);
    assert.equal(await page.locator('.queue li').count(), all.length);
    await page.getByRole('link', { name: '順番に解く', exact: true }).click();
    await button('解答例を見る', card(all[0].id)).click();
    await card(all[0].id).getByRole('link', { name: `「${theme}」の次の設問へ（2 / ${all.length}）` }).click();
    await page.waitForURL((u) => u.hash.endsWith(`/${all[1].id}`));
  });

  test('略語の辞書と、問題文の略語の説明', async () => {
    await open('#/glossary', '略語辞書');
    await page.getByRole('searchbox').fill('ａｅｓ');
    assert.equal(await page.locator('.glossary dt').first().innerText(), 'AES');
    await page.getByRole('searchbox').fill('該当なしの言葉');
    await page.getByText('見つかりませんでした').waitFor();

    await open(`#/practice/${q.id}`, q.source);
    const term = page.locator('.pane-body .term').first(), abbr = await term.innerText();
    await term.click();
    await page.getByRole('dialog', { name: `${abbr}の意味` }).waitFor();
    await button('閉じる').click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  });

  test('全問題で、設問と図が表示され、スマホの幅でもはみ出さない', async () => {
    await page.setViewportSize({ width: 375, height: 667 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    for (const [hash, name] of [['#/', '今日やること'], ['#/list', '問題一覧'], ['#/review', '復習'], ['#/exam', '本番モード'], ['#/stats', '集計'], ['#/glossary', '略語辞書']]) {
      await open(hash, name);
      assert.ok(await overflow() <= 0, `${name}が横にはみ出す`);
    }
    for (const x of full.values()) {
      await open(`#/practice/${x.id}`, x.source);
      assert.equal(await page.locator('[data-sub]').count(), x.subQuestions.length, x.id);
      assert.ok(await overflow() <= 0, `${x.id}が横にはみ出す`);
      const broken = await page.locator('#app img').evaluateAll(async (imgs) => {
        const results = await Promise.all(imgs.map((i) => i.decode().then(() => null, () => i.getAttribute('src'))));
        return results.filter(Boolean);
      });
      assert.deepEqual(broken, [], x.id);
    }
  });

  test('例外、コンソールのエラー、外部への通信が起きていない', () => {
    assert.deepEqual(problems, []);
  });
});
