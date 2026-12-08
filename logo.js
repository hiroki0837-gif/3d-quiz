// 番組風ロゴのHTMLを作る（司会画面・スマホ共通）
// 「…感謝祭」で終わるタイトルは 上段＝前半 / 下段＝感謝祭 の2段にする
window.QuizLogo = {
  html(title, esc) {
    esc = esc || ((s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
    const t = String(title || "");
    const m = t.match(/^(.*?)(感謝祭)$/);
    const l1 = m ? m[1] : "", l2 = m ? m[2] : t;
    const shrink = l2.length > 4 ? ` style="font-size:${(4 / l2.length).toFixed(2)}em"` : "";
    return `<div class="logo3d">${l1 ? `<div class="tx l1" data-t="${esc(l1)}">${esc(l1)}</div>` : ""}` +
      `<div class="row2"><div class="tx l2" data-t="${esc(l2)}"${shrink}>${esc(l2)}</div>` +
      `<div class="tx st" data-t="★">★</div><div class="tx st s2" data-t="★">★</div></div></div>`;
  },
};
