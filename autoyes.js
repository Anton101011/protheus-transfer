// 弹窗 · Pop-ups：按「弹窗规则」处理 Confirm 之后的提示框  v6
// 规则在桌面工具「配置」页设置：关键字（正则）→ 点哪个按钮 或 停下问我。没匹配上规则的提示框一律停下。
//   __y.halted  停下时的弹窗文字     __y.resume()  你处理完后继续     __y.stop()  停止监视     __y.log  已点过的
(() => {
  if (window.__y) window.__y.stop();
  const { T, CFG, txt, deepAll, vis, cap, up, dialogOf, click } = window.__c;
  const L = (zh, pt) => console.log(`[y] ${T(zh, pt)}`);
  // 动作 → 按钮（英文/葡语界面都认）；其他文字 = 按钮上的原文
  const ACT = { yes: /^&?(yes|sim)$/i, no: /^&?(no|n[aã]o)$/i, continue: /^&?(continue|continuar)$/i, ok: /^&?ok$/i,
    confirm: /^&?(confirm|confirmar)$/i, cancel: /^&?(cancel|cancelar)$/i };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const RULES = (CFG.rules || []).flatMap((r, i) => {
    try { return [{ ...r, rx: new RegExp(r.re, 'i') }]; } catch (e) { L(`⚠ 第 ${i + 1} 条规则的关键字不是合法正则，已忽略`, `⚠ Regra ${i + 1}: expressão inválida, ignorada`); return []; }
  });
  const btns = (root) => deepAll(root).filter((x) => x.tagName === 'WA-BUTTON' && vis(x));
  const btnFor = (d, action) => { const re = ACT[action.toLowerCase()] || new RegExp(`^&?${esc(action)}$`, 'i'); return btns(d).find((b) => re.test(cap(b) || txt(b))); };
  const GRID = new Set(['WA-TGRID', 'WA-TMSSELBR', 'WA-TGETDADOS']);
  const textOf = (d) => [d.getAttribute?.('title') || '', txt(d), ...[d, ...deepAll(d)].filter(vis).map((e) => (e.shadowRoot ? txt(e.shadowRoot) : '') + ' ' + cap(e))].join(' ');
  const isPrompt = (t) => t.length < 1500 && (t.includes('?') || RULES.some((r) => r.rx.test(t)));
  // 和 v4 一样：从按钮往上找最小的、含提示文字的容器（Protheus 的提示框不一定是 wa-dialog）
  const boxOf = (b) => { for (let el = up(b), i = 0; el && el.nodeType === 1 && i < 12; el = up(el), i++) { const t = textOf(el); if (isPrompt(t)) return { el, t }; } return null; };
  const BTN = /^&?(yes|sim|no|n[aã]o|ok|continue|continuar|confirm|confirmar|cancel|cancelar|close|fechar)$/i;
  // 提示框：没有表格；打印对话框 / Printing Manager / Transfer of Processes / 只有 Cancel 的进度框由一键流程处理，这里跳过
  const prompts = () => {
    const seen = new Set(), out = [];
    for (const b of deepAll().filter((x) => x.tagName === 'WA-BUTTON' && vis(x) && BTN.test(cap(x) || txt(x)))) {
      const box = boxOf(b);
      if (!box || seen.has(box.el)) continue;
      seen.add(box.el);
      if (deepAll(box.el).some((e) => GRID.has(e.tagName))) continue;
      if (/Transfer of Processes|Printing Manager/i.test(dialogOf(box.el)?.getAttribute('title') || '')) continue;
      const caps = btns(box.el).map(cap);
      if (caps.some((c) => /^Param\.?$/i.test(c)) || caps.every((c) => ACT.cancel.test(c))) continue;
      out.push({ d: box.el, t: box.t, rule: RULES.find((r) => r.rx.test(box.t)) });
    }
    return out;
  };

  const log = [];
  const S = { halted: null, busy: false };
  const halt = (t, zh, pt) => { S.halted = t.slice(0, 300); L(`⛔ ${zh}，已停下，没点任何按钮。请你在页面上处理，然后运行 __y.resume()：`, `⛔ ${pt}; parado sem clicar. Resolva na tela e rode __y.resume():`); console.log('[y]', S.halted); };
  const timer = setInterval(() => {
    if (S.busy || S.halted) return;
    const p = prompts()[0];
    if (!p) return;
    const { d, t, rule } = p;
    if (!rule) return halt(t, '没见过的弹窗（规则表里没有）', 'Janela desconhecida (sem regra)');
    if (rule.action.toLowerCase() === 'stop') return halt(t, `弹窗规则「${rule.zh}」设成了停下问我`, `Regra "${rule.pt}" está como parar e perguntar`);
    const b = btnFor(d, rule.action);
    if (!b) return halt(t, `规则「${rule.zh}」要点 ${rule.action}，但弹窗里没有这个按钮`, `Regra "${rule.pt}" manda clicar ${rule.action}, mas o botão não existe`);
    const reg = (t.match(/registra(?:tion|[cç][aã]o)\s*:?\s*(\d{6})/i) || [])[1] || (txt(document.body).match(/\w{4} \/ (\d{6}) \//) || [])[1] || '?';
    S.busy = true; click(b); log.push(`${reg} ${rule.zh}`);
    L(`✅ ${reg} ${rule.zh} → 已点 ${cap(b) || txt(b)}`, `✅ ${reg} ${rule.pt} → clicado ${cap(b) || txt(b)}`);
    setTimeout(() => { S.busy = false; }, 1500);
  }, 500);

  window.__y = {
    get halted() { return S.halted; }, log,
    resume: () => { S.halted = null; L('继续监视弹窗', 'Monitoramento retomado'); },
    stop: () => { clearInterval(timer); L(`已停止监视，共点 ${log.length} 次`, `Monitoramento parado; ${log.length} cliques`); },
  };
  L(`v6 开始监视弹窗（${RULES.length} 条规则）`, `v6 monitorando janelas (${RULES.length} regras)`);
})();
