// 弹窗 · Pop-ups：Confirm 后自动点确认弹窗的 Yes/Sim  v5（规则在下一版改成可配置）
(() => {
  if (window.__y) window.__y.stop();
  const { T, txt, deepAll, vis, cap, up, click } = window.__c;
  const L = (zh, pt) => console.log(`[y] ${T(zh, pt)}`);
  const RULES = [
    [['pending approval', 'aprovação pendente'], /pending approval|aprova[cç][aã]o pendente|pendentes? de aprova/i],
    [['NCC 供应商代码不一致→更新', 'NCC fornecedores → atualizar'], /NCC.*fornecedores.*atualizar/i],
    [['有离职(Dismissed)员工，继续', 'funcionários demitidos, continuar'], /employees with status Dismissed\.?\s*Continue\?|funcion[aá]rios? com situa[cç][aã]o demitid/i],
    [['Confirm transfer?（确认调动，不可撤销）', 'Confirmar transferência (irreversível)'], /Confirm transfer\?|Confirma(r)? (a )?transfer[eê]ncia/i],
  ];
  const YES = /^&?(yes|sim)$/i;
  const allText = (root) => [root, ...deepAll(root)].filter((e) => vis(e)).map((e) => (e.shadowRoot ? txt(e.shadowRoot) : '') + ' ' + cap(e)).join(' ');
  const boxOf = (b) => {   // 从 Yes 按钮往上找最小的、含提示文字的弹窗容器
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
    for (const b of deepAll().filter((x) => x.tagName === 'WA-BUTTON' && vis(x) && YES.test(cap(x) || txt(x)))) {
      const box = boxOf(b); if (!box) continue;
      const rule = RULES.find(([, re]) => re.test(box.t));
      if (rule) {
        const reg = (box.t.match(/registra(?:tion|[cç][aã]o)\s*:?\s*(\d{6})/i) || [])[1] || (allText(document.body).match(/\w{4} \/ (\d{6}) \//) || [])[1] || '?';
        busy = true; click(b); log.push(`${reg} ${rule[0][0]}`);
        L(`✅ ${reg} ${rule[0][0]} → 已点 ${cap(b) || txt(b)}`, `✅ ${reg} ${rule[0][1]} → clicado ${cap(b) || txt(b)}`);
        setTimeout(() => { busy = false; }, 1500);
        return;
      }
      const k = box.t.slice(0, 120);
      if (!warned.has(k)) { warned.add(k); L('⚠ 有别的弹窗，没点，请自己看：', '⚠ Outra janela, não cliquei; veja você:'); console.log('[y]', box.t.slice(0, 300)); }
    }
  }, 500);
  window.__y = { stop: () => { clearInterval(timer); L(`已停止，共点 ${log.length} 次`, `Parado; ${log.length} cliques`); }, log };
  L('v5 开始监视弹窗', 'v5 monitorando janelas');
})();
