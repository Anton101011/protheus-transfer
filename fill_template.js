// Protheus Transfers → Transfer Data 页：Target Data 逐行改 Branch / Cost Center，Dep. Code / ProcessCode 填回原值  v1
// 不点 Confirm。改 Branch 后系统会清空 CC/Dep/Process，所以按 Branch → Cost Center → Dep. Code → ProcessCode 顺序填。
// 用法（控制台）：
//   await __f.start({ dry: true })   试运行：只核对，不改
//   await __f.start({ limit: 1 })    只改 1 个人（先验证）
//   await __f.start()                改完 Target Data 全部行
//   __f.stop()  停止      __f.summary()  统计
(() => {
  const MAP = /*__MAP__*/{};   // 工号 -> [Filial PARA, Centro de custo PARA]

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (e) => (e?.textContent || '').trim().replace(/\s+/g, ' ');
  const deepAll = (root = document, out = []) => { for (const e of root.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const heads = (g) => [...g.shadowRoot.querySelectorAll('thead th')].map(txt);
  const waitFor = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(150); } };
  const COL = {
    branch: /^(Branch|Filial)$/i, nbranch: /^(Name:Branch|Nome:?\s*Filial)$/i, reg: /^(Registration|Matr[ií]cula)$/i,
    cc: /^(Cost Center|C\.?\s*Custo|Centro (de )?Custo)$/i, ccd: /^(C Center des|Desc\.?\s*C\.?\s*Custo)$/i,
    dep: /^(Dep\. Code|C[oó]d\.?\s*Depto\.?)$/i, depd: /^(Dep\. Descr\.|Desc\.?\s*Depto\.?)$/i,
    pc: /^(ProcessCode|C[oó]d\.?\s*Processo)$/i, proc: /^(Process|Processo)$/i,
  };
  const cols = (g) => { const h = heads(g), c = {}; for (const k in COL) c[k] = h.findIndex((x) => COL[k].test(x)); return c; };
  // Source / Target 两张表：表头相同，上面是 Source，下面是 Target
  const grids = () => deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x))
    .filter((g) => { const c = cols(g); return ['branch', 'reg', 'cc', 'dep', 'pc'].every((k) => c[k] >= 0); })
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const src = () => { const g = grids(); return g.length >= 2 ? g[0] : null; };
  const tgt = () => { const g = grids(); return g.length >= 2 ? g.at(-1) : null; };
  const rowsOf = (g) => { const c = cols(g); return [...g.shadowRoot.querySelectorAll('tbody tr')].filter((tr) => /^\d{6}$/.test(txt(tr.children[c.reg]))); };
  const trOf = (g, reg) => { const c = cols(g); return rowsOf(g).find((tr) => txt(tr.children[c.reg]) === reg); };
  const cellOf = (g, reg, k) => trOf(g, reg)?.children[cols(g)[k]];
  const val = (g, reg, k) => txt(cellOf(g, reg, k));
  const dialogOf = (el) => { for (let e = el; e; e = e.parentNode || e.host) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const nDialogs = () => deepAll().filter((x) => x.tagName === 'WA-DIALOG' && vis(x)).length;
  const idle = async () => { const t0 = Date.now(); await sleep(300); const d = dialogOf(tgt()); while (d?.hasAttribute('blocked') && Date.now() - t0 < 10000) await sleep(100); await sleep(100); };

  const fire = (el, type, detail) => { const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 })); };
  const click1 = (el) => { fire(el, 'mousedown', 1); fire(el, 'mouseup', 1); fire(el, 'click', 1); };
  const dbl = (el) => { click1(el); fire(el, 'mousedown', 2); fire(el, 'mouseup', 2); fire(el, 'click', 2); fire(el, 'dblclick', 2); };
  const pressEnter = (el) => { for (const t of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true })); };
  const KC = { PageDown: 34, PageUp: 33 };
  const key = async (k) => { const el = tgt().shadowRoot.querySelector('.horizontal-scroll') || tgt();
    for (const t of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: k, code: k, keyCode: KC[k], which: KC[k], bubbles: true, cancelable: true, composed: true }));
    await idle(); };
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
      const b = x.getBoundingClientRect(); return Math.abs(b.top - cb.top) < 25 && b.left < cb.right && b.right > cb.left; }), 6000);
  }
  // 返回 '' 表示成功，否则返回失败原因
  async function setCell(reg, k, v) {
    const before = nDialogs();
    const ed = await openEditor(reg, k);
    if (!ed) return `${k} 双击后没出现输入框`;
    ed.focus();
    const host = ed.getRootNode().host;
    try { if (host) host.value = v; } catch (e) { /* 忽略 */ }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(ed, v);
    ed.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    ed.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    pressEnter(ed);
    await idle();
    if (vis(ed)) { (tgt().shadowRoot.querySelector('.horizontal-scroll') || tgt()).focus(); await idle(); }
    if (nDialogs() > before) return `${k}=${v} 后弹出窗口（请看页面）`;
    const ok = await waitFor(() => val(tgt(), reg, k) === v, 8000);
    return ok ? '' : `${k} 写入后显示「${val(tgt(), reg, k)}」≠ ${v}`;
  }

  const orig = new Map();   // 工号 -> {dep, pc}（改 Branch 前记下）
  const results = new Map();
  const record = (reg, status, detail = '') => {
    results.set(reg, { reg, status, detail });
    console.log(`[f] ${reg} → ${status}${detail ? '（' + detail + '）' : ''}`);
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
    if (!o) { record(reg, '失败', '找不到原 Dep. Code / ProcessCode（Source 表里也没看到这一行）'); return -1; }
    if (cur.branch === fil && cur.cc === cc && cur.dep === o.dep && cur.pc === o.pc) { record(reg, '原本已改好'); return 0; }
    if (dry) { record(reg, '试运行-待改', `Branch ${cur.branch}→${fil}，CC ${cur.cc || '空'}→${cc}，Dep ${o.dep}，Proc ${o.pc}`); return 0; }
    const steps = [['branch', fil], ['cc', cc], ['dep', o.dep], ['pc', o.pc]];
    for (const [k, v] of steps) {
      if (val(tgt(), reg, k) === v) continue;
      const err = await setCell(reg, k, v);
      if (err) { record(reg, '失败', err); return -1; }
    }
    // 最终核对：4 个值 + 系统带出的描述列不为空
    const g2 = tgt(), bad = [];
    for (const [k, v] of steps) if (val(g2, reg, k) !== v) bad.push(`${k}=${val(g2, reg, k) || '空'}`);
    for (const k of ['nbranch', 'ccd', 'depd', 'proc']) if (cols(g2)[k] >= 0 && !val(g2, reg, k)) bad.push(`${k} 为空`);
    if (bad.length) { record(reg, '失败', '核对不通过：' + bad.join('，')); return -1; }
    record(reg, '成功', `Branch ${fil}，CC ${cc}，Dep ${o.dep}，Proc ${o.pc}`);
    return 1;
  }

  async function start({ dry = false, limit = Infinity } = {}) {
    if (ctl.running) return console.log('[f] 已经在运行');
    if (!tgt()) { console.log('[f] 没找到 Source/Target 两张表。当前可见表格表头：'); deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x)).forEach((g, i) => console.log(`[f]   表格${i}:`, JSON.stringify(heads(g)))); return; }
    ctl.running = true; ctl.stopping = false; results.clear();
    let ok = 0, fails = 0; const t0 = Date.now();
    try {
      for (let i = 0; i < 20; i++) { const b = sig(); await key('PageUp'); if (sig() === b) break; }
      for (let stall = 0; !ctl.stopping;) {
        for (const tr of rowsOf(tgt())) {
          if (ctl.stopping) break;
          const reg = txt(tr.children[cols(tgt()).reg]);
          if (results.has(reg)) continue;
          const v = await doRow(reg, dry);
          if (v === 1) { ok++; fails = 0; }
          else if (v === -1) { fails++; if (!dry) { console.log('[f] ⚠ 出现失败，停止（请看页面，处理后可再运行 __f.start()）'); ctl.stopping = true; } }
          if (ok >= limit) { console.log(`[f] 已改 ${limit} 人，按 limit 停止`); ctl.stopping = true; }
          break; // 每处理一行重新取行（改完后表格可能重绘）
        }
        if (ctl.stopping) break;
        const pending = rowsOf(tgt()).some((tr) => !results.has(txt(tr.children[cols(tgt()).reg])));
        if (pending) continue;
        const b = sig(); await key('PageDown');
        if (sig() === b) { if (++stall >= 2) break; } else stall = 0;
      }
    } finally { ctl.running = false; }
    console.log(`[f] 结束（${ctl.stopping ? '已停止' : '完成'}），用时 ${Math.round((Date.now() - t0) / 1000)} 秒`);
    summary();
  }

  function summary() {
    const c = {}; for (const v of results.values()) c[v.status] = (c[v.status] || 0) + 1;
    console.log(`[f] Target Data 共处理 ${results.size} 行`, JSON.stringify(c));
    const bad = [...results.values()].filter((v) => !['成功', '原本已改好', '试运行-待改'].includes(v.status));
    if (bad.length) console.log('[f] 需要人工检查：', bad.map((v) => `${v.reg} ${v.status} ${v.detail}`).join(' | '));
    return c;
  }

  window.__f = { start, stop: () => { ctl.stopping = true; console.log('[f] 收到停止指令'); }, summary, results, tgt, src };
  console.log(`[f] v1 已加载 ${Object.keys(MAP).length} 个工号的 Filial/CC PARA。先试运行：await __f.start({ dry: true })，然后点一下网页空白处`);
})();
