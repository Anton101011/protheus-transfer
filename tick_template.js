// Protheus Transfers 弹窗：逐个勾选（选中行 → 双击）  v6（记录名单里有但列表里没显示的人）
// 只勾“工号在 Excel 名单里”的人；不在名单的人不勾，报告出来。不点 Confirm。
// 用法（控制台）：
//   await __t.start({ dry: true })   试运行：只扫描核对，不点击
//   await __t.start({ limit: 3 })    只勾 3 个人就停（先小批量验证）
//   await __t.start()                勾当前弹窗里名单内的人，勾满 20 人（系统上限）自动停
//   __t.stop()  停止      __t.summary()  统计
(() => {
  const LIST = /*__LIST__*/{};   // 工号 -> "行  工号  姓名  新CC"
  const GROUP = /*__GROUP__*/0;
  const STORE = 'transfer_missing';   // localStorage：每组“名单里有但列表里没显示”的人，跨组累计

  const txt = (el) => (el?.innerText || '').trim().replace(/\s+/g, ' ');
  // 穿透所有 shadow DOM 找表格组件
  const deepGrids = (root = document, out = []) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.tagName === 'WA-TMSSELBR' || el.tagName === 'WA-TGRID') out.push(el);  // Transfers 弹窗是 wa-tmsselbr
      if (el.shadowRoot) deepGrids(el.shadowRoot, out);
    }
    return out;
  };
  const heads = (g) => [...(g.shadowRoot?.querySelectorAll('thead th') || [])].map((th) => (th.textContent || '').trim().replace(/\s+/g, ' '));
  // 英文/葡语界面表头都认
  const regIdx = (h) => h.findIndex((x) => /^(Registration|Matr[ií]cula)$/i.test(x));
  const nameIdx = (h) => h.findIndex((x) => /^(Employee name|Nome (do )?funcion[aá]rio)$/i.test(x));
  let _grid = null;
  const grid = () => {
    if (_grid?.isConnected) return _grid;
    _grid = deepGrids().find((g) => { const h = heads(g); return regIdx(h) >= 0 && nameIdx(h) >= 0; }) || null;
    return _grid;
  };
  // 包含表格的最里层弹窗（穿透 shadow 往上找）
  const dialogOf = (el) => { for (let e = el; e; e = e.parentNode || e.host) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const cols = () => {
    const ths = heads(grid());
    return { reg: regIdx(ths), name: nameIdx(ths) };
  };
  const rows = () => {
    const c = cols();
    return [...grid().shadowRoot.querySelectorAll('tbody tr')].map((tr) => ({
      tr, reg: txt(tr.children[c.reg]), name: txt(tr.children[c.name]), regCell: tr.children[c.reg],
    })).filter((r) => /^\d{6}$/.test(r.reg));
  };
  const stateOf = (tr) => {
    const s = tr?.querySelector('div.image-cell')?.getAttribute('style') || '';
    return s.includes('lbok') ? '已勾' : s.includes('lbno') ? '未勾' : '?';
  };
  const isSelected = (tr) => tr.classList.contains('selected-row') || tr.classList.contains('lost-selected-row');
  const find = (reg) => rows().find((r) => r.reg === reg);
  const sig = () => rows().map((r) => r.reg).join(',');

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 只看本弹窗是否 blocked（父窗口在弹窗打开时一直是 blocked，不能用）
  const waitIdle = async (timeout = 10000) => {
    const t0 = Date.now(); await sleep(300);
    const d = dialogOf(grid());
    while (d?.hasAttribute('blocked') && Date.now() - t0 < timeout) await sleep(100);
    await sleep(100);
  };
  const fire = (el, type, detail) => {
    const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 }));
  };
  const clickOnce = (el) => { fire(el, 'mousedown', 1); fire(el, 'mouseup', 1); fire(el, 'click', 1); };
  const dblClick = (el) => { clickOnce(el); fire(el, 'mousedown', 2); fire(el, 'mouseup', 2); fire(el, 'click', 2); fire(el, 'dblclick', 2); };
  const KC = { PageDown: 34, PageUp: 33 };
  const key = async (k) => {
    const el = grid().shadowRoot.querySelector('.horizontal-scroll') || grid();
    for (const type of ['keydown', 'keyup'])
      el.dispatchEvent(new KeyboardEvent(type, { key: k, code: k, keyCode: KC[k], which: KC[k], bubbles: true, cancelable: true, composed: true }));
    await waitIdle();
  };

  const results = new Map();
  const record = (r, status, detail = '') => {
    results.set(r.reg, { reg: r.reg, name: r.name, status, detail });
    console.log(`[t] ${r.reg} ${r.name.slice(0, 28)} → ${status}${detail ? '（' + detail + '）' : ''}`);
  };
  const ctl = { stopping: false, running: false, skip: new Set() };

  async function tickOne(reg, dry) {
    let row = find(reg);
    if (!LIST[reg]) { record(row, '不在名单-未勾'); return 0; }
    if (ctl.skip.has(reg)) {
      if (stateOf(row.tr) === '已勾') { record(row, '失败', '这个人要排除，但已经勾上了，请手动取消'); return -1; }
      record(row, '排除-未勾'); return 0; }
    if (stateOf(row.tr) === '已勾') { record(row, '原本已勾'); return 0; }
    if (stateOf(row.tr) !== '未勾') { record(row, '失败', '读不到勾选状态'); return -1; }
    if (ticked() >= ctl.max) { console.log(`[t] 已勾满 ${ctl.max} 人（系统上限），停止`); ctl.stopping = true; return 0; }
    if (dry) { record(row, '试运行-待勾'); return 0; }
    for (let i = 0; i < 2 && !isSelected(row.tr); i++) {
      clickOnce(row.regCell); await waitIdle();
      row = find(reg);
      if (!row) { record({ reg, name: '' }, '失败', '选中后行不在屏幕上'); return -1; }
      if (stateOf(row.tr) === '已勾') { record(row, '成功', '选中时已勾上'); return 1; }
    }
    if (!isSelected(row.tr)) { record(row, '失败', '无法选中该行'); return -1; }
    dblClick(row.regCell); await waitIdle();
    row = find(reg);
    const after = row ? stateOf(row.tr) : '行不在屏幕上';
    if (after === '已勾') { record(row, '成功'); return 1; }
    record(row || { reg, name: '' }, '失败', `双击后状态: ${after}`); return -1;
  }

  // 系统一次最多勾 20 人（"Number of Codes Reserved is higher than 20"）
  const ticked = () => [...results.values()].filter((v) => ['成功', '原本已勾', '试运行-待勾'].includes(v.status)).length;
  async function start({ dry = false, limit = Infinity, max = 20, skip = [] } = {}) {
    if (ctl.running) return console.log('[t] 已经在运行');
    ctl.max = max; ctl.skip = new Set(skip);
    if (!grid()) {
      console.log('[t] 没找到 Transfers 弹窗里的表格（表头要有 Registration/Matrícula、Employee name/Nome funcionário）。页面上的表格：');
      deepGrids().forEach((g, i) => console.log(`[t]   表格${i}:`, JSON.stringify(heads(g))));
      return;
    }
    ctl.running = true; ctl.stopping = false; results.clear();
    let ok = 0, fails = 0; const t0 = Date.now();
    try {
      for (let i = 0; i < 20; i++) { const b = sig(); await key('PageUp'); if (sig() === b) break; }
      for (let stall = 0; !ctl.stopping;) {
        for (const r of rows()) {
          if (ctl.stopping) break;
          if (results.has(r.reg)) continue;
          const v = await tickOne(r.reg, dry);
          if (v === 1) { ok++; fails = 0; } else if (v === -1 && ++fails >= 3) { console.log('[t] ⚠ 连续 3 次失败，停止'); ctl.stopping = true; }
          if (ok >= limit) { console.log(`[t] 已勾 ${limit} 人，按 limit 停止`); ctl.stopping = true; }
        }
        if (ctl.stopping) break;
        const b = sig(); await key('PageDown');
        if (sig() === b) { if (++stall >= 2) break; } else stall = 0;
      }
    } finally { ctl.running = false; }
    console.log(`[t] 结束（${ctl.stopping ? '已停止' : '完成'}），用时 ${Math.round((Date.now() - t0) / 1000)} 秒`);
    summary();
    // 只有完整扫完列表（或已勾满上限）时，缺的人才可信
    if (!dry && (!ctl.stopping || ticked() >= ctl.max)) saveMissing();
  }

  const loadAll = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } };
  function saveMissing() {
    const miss = Object.keys(LIST).filter((r) => !results.has(r));
    const all = loadAll();
    all[GROUP] = { time: new Date().toLocaleString(), total: Object.keys(LIST).length, lines: miss.map((r) => LIST[r]) };
    localStorage.setItem(STORE, JSON.stringify(all));
    if (miss.length) console.log(`[t] ⚠ 第${GROUP}组 名单 ${Object.keys(LIST).length} 人，列表里没显示 ${miss.length} 人（已记录）：\n` + miss.map((r) => LIST[r]).join('\n'));
    else console.log(`[t] 第${GROUP}组 名单里的人全部在列表里（已记录）`);
  }
  // 所有组的缺人汇总：copy(__t.report())
  function report() {
    const all = loadAll(), out = [];
    for (const g of Object.keys(all).sort((a, b) => a - b)) {
      const v = all[g];
      out.push(`第${g}组  ${v.total - v.lines.length}/${v.total} 显示  （${v.time}）`, ...v.lines, '');
    }
    return out.join('\n') || '还没有记录';
  }

  function summary() {
    const c = {}; for (const v of results.values()) c[v.status] = (c[v.status] || 0) + 1;
    const ticked = rows().length ? [...results.values()].filter((v) => ['成功', '原本已勾'].includes(v.status)).length : 0;
    console.log(`[t] 弹窗中共扫描 ${results.size} 行；已勾（成功+原本已勾）${ticked} 人`, JSON.stringify(c));
    const bad = [...results.values()].filter((v) => !['成功', '原本已勾', '试运行-待勾'].includes(v.status));
    if (bad.length) console.log('[t] 需要人工检查：', bad.map((v) => `${v.reg} ${v.name} ${v.status} ${v.detail}`).join(' | '));
    return c;
  }

  window.__t = { start, stop: () => { ctl.stopping = true; console.log('[t] 收到停止指令'); }, summary, results, rows, report, LIST, GROUP,
    clearReport: () => { localStorage.removeItem(STORE); console.log('[t] 缺人记录已清空'); } };
  console.log(`[t] v6 第${GROUP}组 已加载名单 ${Object.keys(LIST).length} 个工号。运行：await __t.start()　　所有组缺人汇总：copy(__t.report())`);
})();
