// 填写 · Preencher：Transfer Data 页 Target Data 逐行改 Branch / Cost Center，Dep. Code / ProcessCode 填回原值  v2
// 不点 Confirm。改 Branch 后系统会清空 CC/Dep/Process，所以按 Branch → Cost Center → Dep. Code → ProcessCode 顺序填。
//   await __f.start({ dry: true })     await __f.start({ limit: 1 })     await __f.start()     __f.stop()     __f.summary()
(() => {
  const { T, S, sleep, txt, deepAll, vis, heads, dialogOf, dlgs, click1, dbl, key, waitFor } = window.__c;
  const MAP = /*__MAP__*/{};   // 工号 -> [Filial PARA, Centro de custo PARA]
  const L = (zh, pt) => console.log(`[f] ${T(zh, pt)}`);
  const COL = {
    branch: /^(Branch|Filial)$/i, nbranch: /^(Name:Branch|Nome:?\s*Filial)$/i, reg: /^(Registration|Matr[ií]cula)$/i,
    cc: /^(Cost Center|C\.?\s*Custo|Centro (de )?Custo)$/i, ccd: /^(C Center des|Desc\.?\s*C\.?\s*Custo)$/i,
    dep: /^(Dep\. Code|C[oó]d\.?\s*Depto\.?)$/i, depd: /^(Dep\. Descr\.|Desc\.?\s*Depto\.?)$/i,
    pc: /^(ProcessCode|C[oó]d\.?\s*Processo)$/i, proc: /^(Process|Processo)$/i,
  };
  const cols = (g) => { const h = heads(g), c = {}; for (const k in COL) c[k] = h.findIndex((x) => COL[k].test(x)); return c; };
  // Source / Target 两张表：表头相同，上面 Source，下面 Target
  const grids = () => deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x))
    .filter((g) => { const c = cols(g); return ['branch', 'reg', 'cc', 'dep', 'pc'].every((k) => c[k] >= 0); })
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const src = () => { const g = grids(); return g.length >= 2 ? g[0] : null; };
  const tgt = () => { const g = grids(); return g.length >= 2 ? g.at(-1) : null; };
  const rowsOf = (g) => { const c = cols(g); return [...g.shadowRoot.querySelectorAll('tbody tr')].filter((tr) => /^\d{6}$/.test(txt(tr.children[c.reg]))); };
  const trOf = (g, reg) => { const c = cols(g); return rowsOf(g).find((tr) => txt(tr.children[c.reg]) === reg); };
  const cellOf = (g, reg, k) => trOf(g, reg)?.children[cols(g)[k]];
  const val = (g, reg, k) => txt(cellOf(g, reg, k));
  const idle = async () => { const t0 = Date.now(); await sleep(300); const d = dialogOf(tgt()); while (d?.hasAttribute('blocked') && Date.now() - t0 < 10000) await sleep(100); await sleep(100); };
  const scroller = () => tgt().shadowRoot.querySelector('.horizontal-scroll') || tgt();
  const page = async (k) => { key(scroller(), k); await idle(); };
  const sig = () => rowsOf(tgt()).map((tr) => txt(tr.children[cols(tgt()).reg])).join(',');

  // 双击单元格 → 等盖在格子上的输入框出现
  async function openEditor(reg, k) {
    let cell = cellOf(tgt(), reg, k);
    if (!cell) return null;
    try { cell.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* 忽略 */ }
    await sleep(300);
    click1(cell); await idle();
    cell = cellOf(tgt(), reg, k); if (!cell) return null;
    dbl(cell);
    const cb = cell.getBoundingClientRect();
    return waitFor(() => deepAll().filter((x) => x.tagName === 'INPUT' && vis(x)).find((x) => {
      const b = x.getBoundingClientRect(); return Math.abs(b.top - cb.top) < 25 && b.left < cb.right && b.right > cb.left; }), 6000, 150);
  }
  // 返回 null = 成功，否则 [中文原因, 葡语原因]
  async function setCell(reg, k, v) {
    const before = dlgs().length;
    const ed = await openEditor(reg, k);
    if (!ed) return [`${k} 双击后没出现输入框`, `${k}: campo de edição não apareceu após duplo clique`];
    ed.focus();
    const host = ed.getRootNode().host;
    try { if (host) host.value = v; } catch (e) { /* 忽略 */ }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(ed, v);
    ed.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    ed.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    key(ed, 'Enter', ['keydown', 'keypress', 'keyup']);
    await idle();
    if (vis(ed)) { scroller().focus(); await idle(); }
    if (dlgs().length > before) return [`${k}=${v} 后弹出窗口（请看页面）`, `janela apareceu após ${k}=${v} (veja a tela)`];
    const ok = await waitFor(() => val(tgt(), reg, k) === v, 8000, 150);
    return ok ? null : [`${k} 写入后显示「${val(tgt(), reg, k)}」≠ ${v}`, `${k} mostra "${val(tgt(), reg, k)}" ≠ ${v}`];
  }

  const orig = new Map();   // 工号 -> {dep, pc}（改 Branch 前记下）
  const results = new Map();
  const record = (reg, status, zh = '', pt = '') => {
    results.set(reg, { reg, status, detail: zh });
    const d = T(zh, pt);
    console.log(`[f] ${reg} → ${S(status)}${d ? ' (' + d + ')' : ''}`);
  };
  const ctl = { stopping: false, running: false };

  async function doRow(reg, dry) {
    const g = tgt(), m = MAP[reg];
    if (!m) { record(reg, '不在名单-未改'); return 0; }
    const [fil, cc] = m;
    const cur = { branch: val(g, reg, 'branch'), cc: val(g, reg, 'cc'), dep: val(g, reg, 'dep'), pc: val(g, reg, 'pc') };
    if (!orig.has(reg)) {
      if (cur.dep && cur.pc) orig.set(reg, { dep: cur.dep, pc: cur.pc });
      else if (src() && val(src(), reg, 'dep') && val(src(), reg, 'pc')) orig.set(reg, { dep: val(src(), reg, 'dep'), pc: val(src(), reg, 'pc') });
    }
    const o = orig.get(reg);
    if (!o) { record(reg, '失败', '找不到原 Dep. Code / ProcessCode', 'Dep. Code / ProcessCode original não encontrado'); return -1; }
    if (cur.branch === fil && cur.cc === cc && cur.dep === o.dep && cur.pc === o.pc) { record(reg, '原本已改好'); return 0; }
    const plan = `Branch ${cur.branch}→${fil}, CC ${cur.cc || '-'}→${cc}, Dep ${o.dep}, Proc ${o.pc}`;
    if (dry) { record(reg, '试运行-待改', plan, plan); return 0; }
    const steps = [['branch', fil], ['cc', cc], ['dep', o.dep], ['pc', o.pc]];
    for (const [k, v] of steps) {
      if (val(tgt(), reg, k) === v) continue;
      const err = await setCell(reg, k, v);
      if (err) { record(reg, '失败', ...err); return -1; }
    }
    // 最终核对：4 个值 + 系统带出的描述列不为空
    const g2 = tgt(), bad = [];
    for (const [k, v] of steps) if (val(g2, reg, k) !== v) bad.push(`${k}=${val(g2, reg, k) || '-'}`);
    for (const k of ['nbranch', 'ccd', 'depd', 'proc']) if (cols(g2)[k] >= 0 && !val(g2, reg, k)) bad.push(`${k} = ''`);
    if (bad.length) { record(reg, '失败', '核对不通过：' + bad.join(', '), 'conferência falhou: ' + bad.join(', ')); return -1; }
    const done = `Branch ${fil}, CC ${cc}, Dep ${o.dep}, Proc ${o.pc}`;
    record(reg, '成功', done, done);
    return 1;
  }

  async function start({ dry = false, limit = Infinity } = {}) {
    if (ctl.running) return L('已经在运行', 'Já está em execução');
    if (!tgt()) { L('没找到 Source/Target 两张表。页面上的表格：', 'Tabelas Source/Target não encontradas. Tabelas na página:'); deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x)).forEach((g, i) => console.log(`[f]   #${i}:`, JSON.stringify(heads(g)))); return; }
    ctl.running = true; ctl.stopping = false; results.clear();
    let ok = 0; const t0 = Date.now();
    try {
      for (let i = 0; i < 20; i++) { const b = sig(); await page('PageUp'); if (sig() === b) break; }
      for (let stall = 0; !ctl.stopping;) {
        for (const tr of rowsOf(tgt())) {
          if (ctl.stopping) break;
          const reg = txt(tr.children[cols(tgt()).reg]);
          if (results.has(reg)) continue;
          const v = await doRow(reg, dry);
          if (v === 1) ok++;
          else if (v === -1 && !dry) { L('⚠ 出现失败，停止', '⚠ Houve falha, parando'); ctl.stopping = true; }
          if (ok >= limit) { L(`已改 ${limit} 人，按 limit 停止`, `${limit} alterados, parando pelo limit`); ctl.stopping = true; }
          break; // 每处理一行重新取行（改完后表格可能重绘）
        }
        if (ctl.stopping) break;
        if (rowsOf(tgt()).some((tr) => !results.has(txt(tr.children[cols(tgt()).reg])))) continue;
        const b = sig(); await page('PageDown');
        if (sig() === b) { if (++stall >= 2) break; } else stall = 0;
      }
    } finally { ctl.running = false; }
    const sec = Math.round((Date.now() - t0) / 1000);
    L(`结束（${ctl.stopping ? '已停止' : '完成'}），用时 ${sec} 秒`, `Fim (${ctl.stopping ? 'parado' : 'concluído'}), ${sec} s`);
    summary();
  }

  function summary() {
    const c = {}; for (const v of results.values()) c[S(v.status)] = (c[S(v.status)] || 0) + 1;
    L(`Target Data 共处理 ${results.size} 行`, `Target Data: ${results.size} linhas processadas`), console.log('[f]', JSON.stringify(c));
    const bad = [...results.values()].filter((v) => !['成功', '原本已改好', '试运行-待改'].includes(v.status));
    if (bad.length) L('需要人工检查：', 'Verificar manualmente:'), console.log('[f]', bad.map((v) => `${v.reg} ${S(v.status)} ${v.detail}`).join(' | '));
    return c;
  }

  window.__f = { start, stop: () => { ctl.stopping = true; L('收到停止指令', 'Parada solicitada'); }, summary, results, tgt, src };
  L(`v2 已加载 ${Object.keys(MAP).length} 个工号的 Filial/CC PARA`, `v2 carregado: Filial/CC PARA de ${Object.keys(MAP).length} matrículas`);
})();
