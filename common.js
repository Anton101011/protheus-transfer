// Protheus 转岗工具 · Ferramenta de transferências Protheus — 公共函数 / funções comuns
// 由桌面工具生成时替换 LANG（'pt' / 'zh'）和 CFG（弹窗规则 + 流程步骤）。
(() => {
  const LANG = /*__LANG__*/'pt';
  const CFG = /*__CFG__*/{};
  const T = (zh, pt) => (LANG === 'zh' ? zh : pt);
  // 脚本之间传递的状态值是中文常量；显示时翻译 / status internos em chinês, traduzidos na exibição
  const ST = {
    成功: 'sucesso', 原本已勾: 'já marcado', 失败: 'falha', '不在名单-未勾': 'fora da lista - não marcado',
    '排除-未勾': 'excluído - não marcado', '试运行-待勾': 'simulação - a marcar', 原本已改好: 'já preenchido',
    '不在名单-未改': 'fora da lista - não alterado', '试运行-待改': 'simulação - a alterar',
  };
  const S = (s) => (LANG === 'zh' ? s : ST[s] || s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (e) => (e?.innerText || e?.textContent || '').trim().replace(/\s+/g, ' ');
  const deepAll = (root = document, out = []) => { for (const e of root.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const cap = (el) => (el.getAttribute('caption') || '').replace(/<[^>]+>/g, '').trim();
  const heads = (g) => [...(g.shadowRoot?.querySelectorAll('thead th') || [])].map(txt);
  const up = (e) => e.parentNode || e.host || null;
  const dialogOf = (el) => { for (let e = el; e; e = up(e)) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const dlgs = () => deepAll().filter((x) => x.tagName === 'WA-DIALOG' && vis(x));
  const dlgT = (re) => dlgs().find((d) => re.test(d.getAttribute('title') || ''));
  const btnsIn = (d) => [...d.querySelectorAll('wa-button')].filter(vis);
  const fire = (el, type, detail = 1) => { const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 })); };
  const click1 = (el) => ['mousedown', 'mouseup', 'click'].forEach((t) => fire(el, t, 1));
  const dbl = (el) => { click1(el); ['mousedown', 'mouseup', 'click', 'dblclick'].forEach((t) => fire(el, t, 2)); };
  const click = (b) => click1(b.shadowRoot?.querySelector('button') || b);   // wa-button
  const KC = { PageDown: 34, PageUp: 33, Escape: 27, Enter: 13 };
  const key = (el, k, types = ['keydown', 'keyup']) => { for (const t of types)
    el.dispatchEvent(new KeyboardEvent(t, { key: k, code: k, keyCode: KC[k], which: KC[k], bubbles: true, cancelable: true, composed: true })); };
  // 每 step 毫秒检查一次 fn()，超时或 stop() 为真时返回 null
  const waitFor = async (fn, ms, step = 300, stop = () => false) => {
    for (const t0 = Date.now(); ;) { if (stop()) return null; const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(step); } };
  window.__c = { LANG, CFG, T, S, sleep, txt, deepAll, vis, cap, heads, up, dialogOf, dlgs, dlgT, btnsIn, fire, click1, dbl, click, key, waitFor };
})();
