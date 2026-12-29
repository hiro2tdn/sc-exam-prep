// 左右スクロールの同期。
// 左右で長さも並びも違うため、割合ではなく「設問 ⇔ 参照段落」の対応で同期する。
// 利用者が操作している側だけを主導側とし、追従側のスクロールは相手へ伝えない。

/** 端まで送ったとき先頭・末尾の要素にも必ず届くよう、判定線を進み具合に応じて動かす。 */
export function probeLine(scrollTop, clientHeight, scrollHeight) {
  const max = scrollHeight - clientHeight;
  return max <= 0 ? 0 : scrollTop + clientHeight * Math.min(1, Math.max(0, scrollTop / max));
}

/**
 * 判定線を越えた最後の位置にある設問のid。anchorsは [{id, top}] で、topの昇順。
 * 同じ段落を参照する設問が並ぶときは、選択中のもの、なければ最初のものを選ぶ。
 */
export function pickAnchor(anchors, line, activeId) {
  const passed = anchors.filter((a) => a.top <= line);
  const top = (passed.at(-1) ?? anchors[0]).top;
  const tied = anchors.filter((a) => a.top === top);
  return (tied.find((a) => a.id === activeId) ?? tied[0]).id;
}

/**
 * @param items [{id, card, refs: Element[]}] 画面の並び順
 * @param onActive 主導側のスクロールで対象の設問が変わったとき。(id, 主導側)
 */
export function createSync({ left, right, items, isEnabled, getActive, onActive }) {
  let driver = null;
  let quietUntil = 0;
  const top = (pane, el) => el.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
  const scrollTo = (pane, el, offset, instant) => {
    const smooth = !instant && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    pane.scrollTo({ top: Math.max(0, top(pane, el) - offset), behavior: smooth ? 'smooth' : 'auto' });
  };

  for (const pane of [left, right]) {
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      pane.addEventListener(type, () => { driver = pane; }, { passive: true });
    }
    let queued = false;
    pane.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (driver !== pane || !isEnabled() || performance.now() < quietUntil) return;
        // 入力中に問題文を読み返しても、書いている解答欄を動かさない
        if (pane === left && right.contains(document.activeElement) && document.activeElement.matches('textarea')) return;
        const anchors = (pane === left
          ? items.filter((i) => i.refs.length).map((i) => ({ id: i.id, top: top(left, i.refs[0]) }))
          : items.map((i) => ({ id: i.id, top: top(right, i.card) }))
        ).sort((a, b) => a.top - b.top);
        if (!anchors.length) return;
        const line = probeLine(pane.scrollTop, pane.clientHeight, pane.scrollHeight);
        const id = pickAnchor(anchors, line, getActive());
        if (id !== getActive()) onActive(id, pane === left ? 'left' : 'right');
      });
    });
  }

  return {
    /** 問題文を参照箇所へ。参照箇所がなければ先頭へ移動する。 */
    showBody(item, { instant = false } = {}) {
      if (item.refs.length) scrollTo(left, item.refs[0], 56, instant);
      else left.scrollTo({ top: 0 });
    },
    showCard(item, { instant = false } = {}) { scrollTo(right, item.card, 0, instant); },
    /** クリックやフォーカスで設問を選んだ直後の自動スクロールを、同期の入力と誤認しない。 */
    hush(ms = 700) { quietUntil = performance.now() + ms; },
  };
}
