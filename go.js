// 第2步：勾选页点 Confirm → 进入 Transfer Data → 核对人数没丢，并记录  v4（返回 true=人数对上）
// 需要先跑过勾选脚本（__t）。用法：await __go.start({ group: 12 })
(() => {
  const STORE = 'transfer_step2';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (e) => (e?.textContent || '').trim().replace(/\s+/g, ' ');
  const deepAll = (root = document, out = []) => { for (const e of root.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const heads = (g) => [...g.shadowRoot.querySelectorAll('thead th')].map(txt);
  const dialogOf = (el) => { for (let e = el; e; e = e.parentNode || e.host) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const cap = (el) => (el.getAttribute('caption') || '').replace(/<[^>]+>/g, '').trim();
  const fire = (el, type) => { const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 })); };
  const click = (b) => { const el = b.shadowRoot?.querySelector('button') || b; ['mousedown', 'mouseup', 'click'].forEach((t) => fire(el, t)); };
  const waitFor = async (fn, ms) => { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(300); } };

  const selGrid = () => deepAll().find((g) => g.tagName === 'WA-TMSSELBR' && vis(g) && heads(g).some((h) => /^(Registration|Matr[ií]cula)$/i.test(h)));
  const isReg = /^(Registration|Matr[ií]cula)$/i;
  const need = [/^(Branch|Filial)$/i, isReg, /^(Cost Center|C\.?\s*Custo|Centro (de )?Custo)$/i];
  const tdGrids = () => deepAll().filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x) && x.tagName !== 'WA-TMSSELBR')
    .filter((g) => { const h = heads(g); return need.every((re) => h.some((x) => re.test(x))); })
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
  const regsVisible = (g) => { const i = heads(g).findIndex((x) => isReg.test(x));
    return [...g.shadowRoot.querySelectorAll('tbody tr')].map((tr) => txt(tr.children[i])).filter((r) => /^\d{6}$/.test(r)); };
  const KC = { PageDown: 34, PageUp: 33 };
  // 等表格所在窗口不再 blocked（翻页要和服务器来回）
  const idle = async (g) => { const t0 = Date.now(); await sleep(300); const d = dialogOf(g); while (d?.hasAttribute('blocked') && Date.now() - t0 < 10000) await sleep(100); await sleep(200); };
  const key = async (g, k) => { const el = g.shadowRoot.querySelector('.horizontal-scroll') || g;
    for (const t of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: k, code: k, keyCode: KC[k], which: KC[k], bubbles: true, cancelable: true, composed: true }));
    await idle(g); };
  // 翻页收集整张表的工号（先单击第一行的工号格，让表格拿到焦点，否则 PageDown 不动）
  async function allRegs(get) {
    const i = heads(get()).findIndex((x) => isReg.test(x));
    const cell = [...get().shadowRoot.querySelectorAll('tbody tr')].map((tr) => tr.children[i]).find((td) => /^\d{6}$/.test(txt(td)));
    if (cell) { ['mousedown', 'mouseup', 'click'].forEach((t) => fire(cell, t)); await idle(get()); }
    for (let i = 0; i < 20; i++) { const b = regsVisible(get()).join(); await key(get(), 'PageUp'); if (regsVisible(get()).join() === b) break; }
    const seen = new Set();
    for (let stall = 0, i = 0; i < 50; i++) {
      const before = seen.size; regsVisible(get()).forEach((r) => seen.add(r));
      const b = regsVisible(get()).join(); await key(get(), 'PageDown');
      if (regsVisible(get()).join() === b && seen.size === before) { if (++stall >= 2) break; } else stall = 0;
    }
    regsVisible(get()).forEach((r) => seen.add(r));
    for (let i = 0; i < 20; i++) { const b = regsVisible(get()).join(); await key(get(), 'PageUp'); if (regsVisible(get()).join() === b) break; }
    return [...seen];
  }

  async function start({ group = '?' } = {}) {
    if (!window.__t?.results) return console.log('[go] 没找到勾选脚本的结果（__t），先跑勾选脚本');
    const ticked = [...__t.results.values()].filter((v) => ['成功', '原本已勾'].includes(v.status)).map((v) => v.reg);
    if (tdGrids().length >= 2) { console.log('[go] 已经在 Transfer Data 页，不点 Confirm，只核对人数'); return verify(group, ticked); }
    const g = selGrid();
    if (!g) return console.log('[go] 没找到勾选页的表格，停止');
    const dlg = dialogOf(g);
    const btn = [...dlg.querySelectorAll('wa-button')].find((b) => vis(b) && /^&?(confirm|confirmar)$/i.test(cap(b)));
    if (!btn) return console.log('[go] 勾选页上没找到 Confirm 按钮，停止');
    const dlgBefore = new Set(deepAll().filter((x) => x.tagName === 'WA-DIALOG' && vis(x)));
    console.log(`[go] 已勾 ${ticked.length} 人，点 Confirm…`);
    click(btn);
    // 等 Transfer Data 的 Source/Target 两张表；期间如果冒出别的弹窗就停
    let popup = null;
    const ok = await waitFor(() => {
      if (tdGrids().length >= 2) return true;
      // 提示框：新出现、按钮只有 Ok/Yes/No/Sim/Cancel 之类的弹窗
      const p = deepAll().filter((x) => x.tagName === 'WA-DIALOG' && vis(x) && !dlgBefore.has(x)).find((d) => {
        const caps = [...d.querySelectorAll('wa-button')].filter(vis).map(cap);
        // 只有 Cancel 的是进度框（如 Booking records for transfer / Processing…），不算
        return caps.some((c) => /^&?(ok|yes|no|sim|n[aã]o|fechar|close)$/i.test(c))
          && caps.every((c) => /^&?(ok|yes|no|sim|n[aã]o|cancel|cancelar|fechar|close)$/i.test(c)); });
      if (p) { popup = p; return true; }
      return false;
    }, 90000);
    if (popup && tdGrids().length < 2) { console.log('[go] ⚠ 点 Confirm 后弹出窗口，停止，请看页面：', txt(popup).slice(0, 300)); return; }
    if (!ok) return console.log('[go] ⚠ 90 秒内没进入 Transfer Data 页，停止，请看页面');
    await sleep(1500);
    return verify(group, ticked);
  }

  async function verify(group, ticked) {
    // 只核对下面的 Target Data（填写也是改这张表）
    const tgt = await allRegs(() => tdGrids().at(-1));
    const miss = ticked.filter((r) => !tgt.includes(r)), extra = tgt.filter((r) => !ticked.includes(r));
    const rec = { time: new Date().toLocaleString(), ticked: ticked.length, target: tgt.length, miss, extra };
    const all = JSON.parse(localStorage.getItem(STORE) || '{}'); all[group] = rec; localStorage.setItem(STORE, JSON.stringify(all));
    const good = !miss.length && !extra.length && tgt.length > 0;
    if (good)
      console.log(`[go] ✅ 第${group}组 已进入 Transfer Data：勾选 ${ticked.length} 人 = Target Data ${tgt.length} 行，人数没丢（已记录）`);
    else console.log(`[go] ⚠ 第${group}组 人数对不上（已记录）：勾选 ${ticked.length}，Target Data ${tgt.length}；丢了：${miss.join(' ') || '无'}；多了：${extra.join(' ') || '无'}`);
    return good;
  }
  // 只核对、不点 Confirm（已经在 Transfer Data 页时用）
  const check = async ({ group = '?' } = {}) => verify(group, [...__t.results.values()].filter((v) => ['成功', '原本已勾'].includes(v.status)).map((v) => v.reg));
  window.__go = { start, check, report: () => localStorage.getItem(STORE) };
  console.log('[go] v4 已加载。运行：await __go.start({ group: 12 })');
})();
