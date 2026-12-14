// 勾选 · Marcar：Transfers 勾选页逐个勾选名单里的人（选中行 → 双击）  v7
// 只勾名单里的人；不在名单的不勾。不点 Confirm。 / Só marca quem está na lista. Não clica em Confirm.
//   await __t.start({ dry: true })  试运行 / simulação     await __t.start({ limit: 3 })     await __t.start()
//   __t.stop()     __t.summary()     copy(__t.report())
(() => {
  const { T, S, sleep, txt, deepAll, heads, dialogOf, fire, click1, dbl, key } = window.__c;
  const LIST = /*__LIST__*/{};   // 工号 -> "行  工号  姓名  新CC"
  const GROUP = /*__GROUP__*/0;
  const STORE = 'transfer_missing';   // 每组"名单里有但列表里没显示"的人 / pessoas da lista que não aparecem
  const L = (zh, pt) => console.log(`[t] ${T(zh, pt)}`);

  const regIdx = (h) => h.findIndex((x) => /^(Registration|Matr[ií]cula)$/i.test(x));
  const nameIdx = (h) => h.findIndex((x) => /^(Employee name|Nome (do )?funcion[aá]rio)$/i.test(x));
  const deepGrids = () => deepAll().filter((e) => e.tagName === 'WA-TMSSELBR' || e.tagName === 'WA-TGRID');
  let _grid = null;
  const grid = () => {
    if (_grid?.isConnected) return _grid;
    _grid = deepGrids().find((g) => { const h = heads(g); return regIdx(h) >= 0 && nameIdx(h) >= 0; }) || null;
    return _grid;
  };
  const rows = () => {
    const h = heads(grid()), ri = regIdx(h), ni = nameIdx(h);
    return [...grid().shadowRoot.querySelectorAll('tbody tr')].map((tr) => ({
      tr, reg: txt(tr.children[ri]), name: txt(tr.children[ni]), regCell: tr.children[ri],
    })).filter((r) => /^\d{6}$/.test(r.reg));
  };
  const stateOf = (tr) => {
    const s = tr?.querySelector('div.image-cell')?.getAttribute('style') || '';
    return s.includes('lbok') ? '已勾' : s.includes('lbno') ? '未勾' : '?';
  };
  const isSelected = (tr) => tr.classList.contains('selected-row') || tr.classList.contains('lost-selected-row');
  const find = (reg) => rows().find((r) => r.reg === reg);
  const sig = () => rows().map((r) => r.reg).join(',');
  // 只看本弹窗是否 blocked（父窗口在弹窗打开时一直 blocked）
  const waitIdle = async (timeout = 10000) => {
    const t0 = Date.now(); await sleep(300);
    const d = dialogOf(grid());
    while (d?.hasAttribute('blocked') && Date.now() - t0 < timeout) await sleep(100);
    await sleep(100);
  };
  const page = async (k) => { key(grid().shadowRoot.querySelector('.horizontal-scroll') || grid(), k); await waitIdle(); };

  const results = new Map();
  const record = (r, status, zh = '', pt = '') => {
    results.set(r.reg, { reg: r.reg, name: r.name, status, detail: zh });
    const d = T(zh, pt);
    console.log(`[t] ${r.reg} ${r.name.slice(0, 28)} → ${S(status)}${d ? ' (' + d + ')' : ''}`);
  };
  const ctl = { stopping: false, running: false, skip: new Set() };
  const ticked = () => [...results.values()].filter((v) => ['成功', '原本已勾', '试运行-待勾'].includes(v.status)).length;

  async function tickOne(reg, dry) {
    let row = find(reg);
    if (!LIST[reg]) { record(row, '不在名单-未勾'); return 0; }
    if (ctl.skip.has(reg)) {
      if (stateOf(row.tr) === '已勾') { record(row, '失败', '这个人要排除，但已经勾上了，请手动取消', 'deveria ser excluído, mas já está marcado; desmarque manualmente'); return -1; }
      record(row, '排除-未勾'); return 0; }
    if (stateOf(row.tr) === '已勾') { record(row, '原本已勾'); return 0; }
    if (stateOf(row.tr) !== '未勾') { record(row, '失败', '读不到勾选状态', 'não foi possível ler a marcação'); return -1; }
    if (ticked() >= ctl.max) { L(`已勾满 ${ctl.max} 人（上限），停止`, `Limite de ${ctl.max} marcados atingido, parando`); ctl.stopping = true; return 0; }
    if (dry) { record(row, '试运行-待勾'); return 0; }
    for (let i = 0; i < 2 && !isSelected(row.tr); i++) {
      click1(row.regCell); await waitIdle();
      row = find(reg);
      if (!row) { record({ reg, name: '' }, '失败', '选中后行不在屏幕上', 'linha sumiu da tela após selecionar'); return -1; }
      if (stateOf(row.tr) === '已勾') { record(row, '成功'); return 1; }
    }
    if (!isSelected(row.tr)) { record(row, '失败', '无法选中该行', 'não foi possível selecionar a linha'); return -1; }
    dbl(row.regCell); await waitIdle();
    row = find(reg);
    const after = row ? stateOf(row.tr) : '?';
    if (after === '已勾') { record(row, '成功'); return 1; }
    record(row || { reg, name: '' }, '失败', `双击后状态: ${after}`, `estado após duplo clique: ${after}`); return -1;
  }

  async function start({ dry = false, limit = Infinity, max = 20, skip = [] } = {}) {
    if (ctl.running) return L('已经在运行', 'Já está em execução');
    ctl.max = max; ctl.skip = new Set(skip);
    if (!grid()) {
      L('没找到勾选页的表格（表头要有 Registration/Matrícula 和 Employee name/Nome funcionário）。页面上的表格：',
        'Tabela de seleção não encontrada (precisa de Registration/Matrícula e Employee name/Nome funcionário). Tabelas na página:');
      deepGrids().forEach((g, i) => console.log(`[t]   #${i}:`, JSON.stringify(heads(g))));
      return;
    }
    ctl.running = true; ctl.stopping = false; results.clear();
    let ok = 0, fails = 0; const t0 = Date.now();
    try {
      for (let i = 0; i < 20; i++) { const b = sig(); await page('PageUp'); if (sig() === b) break; }
      for (let stall = 0; !ctl.stopping;) {
        for (const r of rows()) {
          if (ctl.stopping) break;
          if (results.has(r.reg)) continue;
          const v = await tickOne(r.reg, dry);
          if (v === 1) { ok++; fails = 0; } else if (v === -1 && ++fails >= 3) { L('⚠ 连续 3 次失败，停止', '⚠ 3 falhas seguidas, parando'); ctl.stopping = true; }
          if (ok >= limit) { L(`已勾 ${limit} 人，按 limit 停止`, `${limit} marcados, parando pelo limit`); ctl.stopping = true; }
        }
        if (ctl.stopping) break;
        const b = sig(); await page('PageDown');
        if (sig() === b) { if (++stall >= 2) break; } else stall = 0;
      }
    } finally { ctl.running = false; }
    const sec = Math.round((Date.now() - t0) / 1000);
    L(`结束（${ctl.stopping ? '已停止' : '完成'}），用时 ${sec} 秒`, `Fim (${ctl.stopping ? 'parado' : 'concluído'}), ${sec} s`);
    summary();
    // 完整扫完列表（或勾满上限）时，缺的人才可信
    if (!dry && (!ctl.stopping || ticked() >= ctl.max)) saveMissing();
  }

  const loadAll = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } };
  function saveMissing() {
    const miss = Object.keys(LIST).filter((r) => !results.has(r)), n = Object.keys(LIST).length;
    const all = loadAll();
    all[GROUP] = { time: new Date().toLocaleString(), total: n, lines: miss.map((r) => LIST[r]) };
    localStorage.setItem(STORE, JSON.stringify(all));
    if (miss.length) L(`⚠ 第${GROUP}组 名单 ${n} 人，列表里没显示 ${miss.length} 人（已记录）：\n`, `⚠ Grupo ${GROUP}: ${miss.length} de ${n} da lista não aparecem (registrado):\n`), console.log(miss.map((r) => LIST[r]).join('\n'));
    else L(`第${GROUP}组 名单里的人全部在列表里`, `Grupo ${GROUP}: todos da lista aparecem`);
  }
  function report() {
    const all = loadAll(), out = [];
    for (const g of Object.keys(all).sort((a, b) => a - b)) {
      const v = all[g];
      out.push(`G${g}  ${v.total - v.lines.length}/${v.total}  (${v.time})`, ...v.lines, '');
    }
    return out.join('\n') || T('还没有记录', 'Ainda sem registros');
  }
  function summary() {
    const c = {}; for (const v of results.values()) c[S(v.status)] = (c[S(v.status)] || 0) + 1;
    const n = [...results.values()].filter((v) => ['成功', '原本已勾'].includes(v.status)).length;
    L(`共扫描 ${results.size} 行；已勾 ${n} 人`, `${results.size} linhas verificadas; ${n} marcados`), console.log('[t]', JSON.stringify(c));
    const bad = [...results.values()].filter((v) => !['成功', '原本已勾', '试运行-待勾'].includes(v.status));
    if (bad.length) L('需要人工检查：', 'Verificar manualmente:'), console.log('[t]', bad.map((v) => `${v.reg} ${v.name} ${S(v.status)} ${v.detail}`).join(' | '));
    return c;
  }

  window.__t = { start, stop: () => { ctl.stopping = true; L('收到停止指令', 'Parada solicitada'); }, summary, results, rows, report, LIST, GROUP,
    clearReport: () => localStorage.removeItem(STORE) };
  L(`v7 第${GROUP}组 已加载 ${Object.keys(LIST).length} 个工号`, `v7 grupo ${GROUP} carregado: ${Object.keys(LIST).length} matrículas`);
})();
