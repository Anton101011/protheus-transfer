// Protheus Transfers：Confirm 后自动点确认弹窗的 Yes/Sim  v2
// 只点这三种：① pending approval … Continue?（Yes）② código NCC … fornecedores … Deseja atualizar?（Sim）③ Confirm transfer?（Yes）④ There are employees with status Dismissed.Continue?（Yes）
// 别的弹窗不点，只在控制台提示。
// 用法：填写完 → 粘贴本脚本回车（自动开始监视）→ 自己点 Confirm。
//   __y.stop()   停止监视      __y.log   已点过的工号
(() => {
  if (window.__y) window.__y.stop();
  const RULES = [
    ['pending approval', /pending approval|aprova[cç][aã]o pendente|pendentes? de aprova/i],
    ['NCC 供应商代码不一致→更新', /NCC.*fornecedores.*atualizar/i],
    ['有离职(Dismissed)员工，继续', /employees with status Dismissed\.?\s*Continue\?|funcion[aá]rios? com situa[cç][aã]o demitid/i],
    ['Confirm transfer?（确认调动，不可撤销）', /Confirm transfer\?|Confirma(r)? (a )?transfer[eê]ncia/i],
  ];
  const YES = /^&?(yes|sim)$/i;
  const txt = (el) => (el?.innerText || el?.textContent || '').trim().replace(/\s+/g, ' ');
  const vis = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const deepAll = (root = document, out = []) => {
    for (const el of root.querySelectorAll('*')) { out.push(el); if (el.shadowRoot) deepAll(el.shadowRoot, out); }
    return out;
  };
  const cap = (el) => (el.getAttribute('caption') || '').replace(/<[^>]+>/g, '').trim();
  const allText = (root) => [root, ...deepAll(root)].filter((e) => vis(e))
    .map((e) => (e.shadowRoot ? txt(e.shadowRoot) : '') + ' ' + cap(e)).join(' ');
  const up = (el) => el.parentElement || el.getRootNode()?.host || null;
  const fire = (el, type) => {
    const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 }));
  };
  const click = (b) => { const el = b.shadowRoot?.querySelector('button') || b; ['mousedown', 'mouseup', 'click'].forEach((t) => fire(el, t)); };

  // 从 Yes 按钮往上找最小的、含提示文字的弹窗容器
  const boxOf = (b) => {
    let el = b;
    for (let i = 0; i < 12 && el; i++, el = up(el)) {
      if (el === b) continue;
      const t = allText(el);
      if (/\?/.test(t) && t.length < 1500) return { el, t };
    }
    return null;
  };

  const log = [], warned = new Set();
  let busy = false;
  const timer = setInterval(() => {
    if (busy) return;
    const btns = deepAll().filter((x) => x.tagName === 'WA-BUTTON' && vis(x) && YES.test(cap(x) || txt(x)));
    for (const b of btns) {
      const box = boxOf(b); if (!box) continue;
      const rule = RULES.find(([, re]) => re.test(box.t));
      if (rule) {
        const reg = (box.t.match(/registra(?:tion|[cç][aã]o)\s*:?\s*(\d{6})/i) || [])[1] ||
          (allText(document.body).match(/\w{4} \/ (\d{6}) \//) || [])[1] || '?';
        busy = true; click(b); log.push(`${reg} ${rule[0]}`);
        console.log(`[y] ✅ ${reg} ${rule[0]} → 已点 ${cap(b) || txt(b)}（第 ${log.length} 个）`);
        setTimeout(() => { busy = false; }, 1500);
        return;
      }
      const k = box.t.slice(0, 120);
      if (!warned.has(k)) { warned.add(k); console.log('[y] ⚠ 有别的弹窗，没点，请自己看：', box.t.slice(0, 300)); }
    }
  }, 500);

  window.__y = { stop: () => { clearInterval(timer); console.log(`[y] 已停止，共点 Yes ${log.length} 次：`, log.join(' ')); }, log };
  console.log('[y] v4 开始监视：Confirm transfer? / Dismissed.Continue? / pending approval 点 Yes、NCC fornecedores 点 Sim。现在可以点 Confirm。停止：__y.stop()');
})();
