// 进入 Transfer Data · Entrar em Transfer Data：勾选页点 Confirm → 核对 Target Data 人数没丢  v5（返回 true = 人数对上）
// 需要先跑勾选（__t）。 await __go.start({ group: 12 })     只核对不点：await __go.check({ group: 12 })
(() => {
  const { T, sleep, txt, deepAll, vis, cap, heads, dialogOf, dlgs, btnsIn, fire, click, key, waitFor } = window.__c;
  const STORE = 'transfer_step2';
  const L = (zh, pt) => console.log(`[go] ${T(zh, pt)}`);
  const isReg = /^(Registration|Matr[ií]cula)$/i;
  const selGrid = () => deepAll().find((g) => g.tagName === 'WA-TMSSELBR' && vis(g) && heads(g).some((h) => isReg.test(h)));
  const need = [/^(Branch|Filial)$/i, isReg, /^(Cost Center|C\.?\s*Custo|Centro (de )?Custo)$/i];
  const tdGrids = () => deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x) && x.tagName !== 'WA-TMSSELBR')
    .filter((g) => { const h = heads(g); return need.every((re) => h.some((x) => re.test(x))); })
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const regsVisible = (g) => { const i = heads(g).findIndex((x) => isReg.test(x));
    return [...g.shadowRoot.querySelectorAll('tbody tr')].map((tr) => txt(tr.children[i])).filter((r) => /^\d{6}$/.test(r)); };
  // 等表格所在窗口不再 blocked（翻页要和服务器来回）
  const idle = async (g) => { const t0 = Date.now(); await sleep(300); const d = dialogOf(g); while (d?.hasAttribute('blocked') && Date.now() - t0 < 10000) await sleep(100); await sleep(200); };
  const page = async (g, k) => { key(g.shadowRoot.querySelector('.horizontal-scroll') || g, k); await idle(g); };
  // 翻页收集整张表的工号（先单击第一行工号格让表格拿到焦点，否则 PageDown 不动）
  async function allRegs(get) {
    const i = heads(get()).findIndex((x) => isReg.test(x));
    const cell = [...get().shadowRoot.querySelectorAll('tbody tr')].map((tr) => tr.children[i]).find((td) => /^\d{6}$/.test(txt(td)));
    if (cell) { ['mousedown', 'mouseup', 'click'].forEach((t) => fire(cell, t)); await idle(get()); }
    const top = async () => { for (let i = 0; i < 20; i++) { const b = regsVisible(get()).join(); await page(get(), 'PageUp'); if (regsVisible(get()).join() === b) break; } };
    await top();
    const seen = new Set();
    for (let stall = 0, i = 0; i < 50; i++) {
      const before = seen.size; regsVisible(get()).forEach((r) => seen.add(r));
      const b = regsVisible(get()).join(); await page(get(), 'PageDown');
      if (regsVisible(get()).join() === b && seen.size === before) { if (++stall >= 2) break; } else stall = 0;
    }
    regsVisible(get()).forEach((r) => seen.add(r));
    await top();
    return [...seen];
  }
  const tickedRegs = () => [...__t.results.values()].filter((v) => ['成功', '原本已勾'].includes(v.status)).map((v) => v.reg);

  // manual = true：不点 Confirm，等你自己点（流程步骤"停下等我"）
  async function start({ group = '?', manual = false, stop = () => false } = {}) {
    if (!window.__t?.results) return L('没找到勾选结果（__t），先跑勾选', 'Resultado da marcação (__t) não encontrado; marque primeiro');
    const ticked = tickedRegs();
    if (tdGrids().length >= 2) { L('已经在 Transfer Data 页，只核对人数', 'Já está em Transfer Data; só conferindo a quantidade'); return verify(group, ticked); }
    const g = selGrid();
    if (!g) return L('没找到勾选页的表格，停止', 'Tabela de seleção não encontrada, parando');
    const before = new Set(dlgs());
    if (manual) L(`⏸ 已勾 ${ticked.length} 人。请你自己点勾选页的 Confirm，脚本在等`, `⏸ ${ticked.length} marcados. Clique você em Confirm na tela de seleção; o script está aguardando`);
    else {
      const btn = btnsIn(dialogOf(g)).find((b) => /^&?(confirm|confirmar)$/i.test(cap(b)));
      if (!btn) return L('勾选页上没找到 Confirm 按钮，停止', 'Botão Confirm não encontrado na tela de seleção, parando');
      L(`已勾 ${ticked.length} 人，点 Confirm…`, `${ticked.length} marcados, clicando em Confirm…`);
      click(btn);
    }
    // 等 Transfer Data 的 Source/Target 两张表；期间冒出别的提示框就停（只有 Cancel 的是进度框，不算）
    let popup = null;
    const ok = await waitFor(() => {
      if (tdGrids().length >= 2) return true;
      const p = dlgs().filter((x) => !before.has(x)).find((d) => {
        const caps = btnsIn(d).map(cap);
        return caps.some((c) => /^&?(ok|yes|no|sim|n[aã]o|fechar|close)$/i.test(c))
          && caps.every((c) => /^&?(ok|yes|no|sim|n[aã]o|cancel|cancelar|fechar|close)$/i.test(c)); });
      if (p) { popup = p; return true; }
      return false;
    }, manual ? 30 * 60000 : 90000, 300, stop);
    if (popup && tdGrids().length < 2) return L(`⚠ 点 Confirm 后弹出窗口，停止，请看页面：${txt(popup).slice(0, 300)}`, `⚠ Apareceu uma janela após Confirm, parando; veja a tela: ${txt(popup).slice(0, 300)}`);
    if (!ok) return L('⚠ 没进入 Transfer Data 页，停止，请看页面', '⚠ Não entrou em Transfer Data, parando; veja a tela');
    await sleep(1500);
    return verify(group, ticked);
  }

  async function verify(group, ticked) {
    const tgt = await allRegs(() => tdGrids().at(-1));   // 只核对下面的 Target Data
    const miss = ticked.filter((r) => !tgt.includes(r)), extra = tgt.filter((r) => !ticked.includes(r));
    const all = JSON.parse(localStorage.getItem(STORE) || '{}');
    all[group] = { time: new Date().toLocaleString(), ticked: ticked.length, target: tgt.length, miss, extra };
    localStorage.setItem(STORE, JSON.stringify(all));
    const good = !miss.length && !extra.length && tgt.length > 0;
    if (good) L(`✅ 第${group}组 已进入 Transfer Data：勾选 ${ticked.length} 人 = Target Data ${tgt.length} 行`, `✅ Grupo ${group} em Transfer Data: ${ticked.length} marcados = ${tgt.length} linhas no Target Data`);
    else L(`⚠ 第${group}组 人数对不上：勾选 ${ticked.length}，Target Data ${tgt.length}；丢了：${miss.join(' ') || '无'}；多了：${extra.join(' ') || '无'}`,
      `⚠ Grupo ${group}: quantidade não confere: marcados ${ticked.length}, Target Data ${tgt.length}; faltando: ${miss.join(' ') || '-'}; sobrando: ${extra.join(' ') || '-'}`);
    return good;
  }
  const check = async ({ group = '?' } = {}) => verify(group, tickedRegs());
  window.__go = { start, check, tdGrids, selGrid, report: () => localStorage.getItem(STORE) };
  L('v5 已加载', 'v5 carregado');
})();
