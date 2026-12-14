// Protheus Transfers 主页面：一个工号一个工号搜索，核查是否已转岗  v1
// 在 Transfers 主页面（不是勾选弹窗）用。不改任何数据，只搜索和读取。
// 用法（控制台）：
//   await __v.start({ limit: 3 })   先查 3 个人
//   await __v.start()               查全部（已 ✅ 的跳过；加 redo: true 全部重查）
//   await __v.start({ groups: [8, 12] })  只查某几组     await __v.start({ regs: ['123456'] })  只查某几个工号
//   __v.stop()  停止     copy(__v.report())  汇总+没转成功名单     copy(__v.json())  复制结果 → 粘贴到桌面工具写回 Excel
// 遇到弹窗、找不到搜索框、搜索失败 → 立即停下，等你确认。
(() => {
  const PEOPLE = /*__PEOPLE__*/{};   // 工号 -> [Filial PARA, CC PARA, 组号, "行  工号  姓名  新CC"]
  const STORE = 'transfer_verify';
  // 图例颜色 → 含义（看到探测结果后补全）。key 是图例图片文件名里的关键字
  const LEGEND = /*__LEGEND__*/{};

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (el) => (el?.innerText || el?.textContent || '').trim().replace(/\s+/g, ' ');
  const norm = (s) => (s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const deepAll = (root = document, out = []) => { for (const el of root.querySelectorAll('*')) { out.push(el); if (el.shadowRoot) deepAll(el.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const heads = (g) => [...(g.shadowRoot?.querySelectorAll('thead th') || [])].map(txt);
  const waitFor = async (fn, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(250)) { const v = fn(); if (v) return v; } return null; };

  const grid = () => deepAll().filter((x) => x.tagName === 'WA-TGRID' && vis(x))
    .find((g) => heads(g).some((h) => /^(Registration|Matr[ií]cula)$/i.test(h)));
  const rows = () => {
    const g = grid(); if (!g) return [];
    const h = heads(g);
    return [...g.shadowRoot.querySelectorAll('tbody tr')].map((tr) => {
      const cells = {}; h.forEach((k, i) => { if (k) cells[k] = txt(tr.children[i]); });
      const st = [...tr.querySelectorAll('[style*="url"]')].map((e) => e.getAttribute('style')).join(' ');
      const legend = (st.match(/([\w-]+)\.(png|gif|svg)/i) || [])[1] || '';
      const get = (re) => { const k = h.find((x) => re.test(x)); return k ? cells[k] : ''; };
      return { reg: get(/^(Registration|Matr[ií]cula)$/i), branch: get(/^(Branch|Filial)$/i), legend, cells };
    }).filter((r) => r.reg);
  };
  const sig = () => JSON.stringify(rows().map((r) => r.reg + r.branch));
  // 搜索框：placeholder 以 Search 开头，或紧贴表格上方右半边的输入框（同家属项目）
  const parts = () => {
    const tis = deepAll().filter((x) => x.tagName === 'WA-TEXT-INPUT' && x.shadowRoot?.querySelector('input') && vis(x));
    const g = grid(), gb = g?.getBoundingClientRect();
    // 注意：页面顶部还有一个全局菜单搜索（placeholder 也是 Search…，会弹 Search results 窗口），不能用它
    const h = tis.find((x) => /^(Search|Pesquis\w*) \(/i.test(x.shadowRoot.querySelector('input').placeholder || '')) ||
      (gb && tis.find((x) => { const b = x.getBoundingClientRect(); return b.bottom <= gb.top + 5 && gb.top - b.bottom < 80 && b.left > gb.left + gb.width / 2; }));
    const el = h?.shadowRoot.querySelector('input');
    const ib = el?.getBoundingClientRect();
    const btn = el && (h.querySelector('button.button-image') || deepAll().filter((x) => x.tagName === 'BUTTON' && x.classList.contains('button-image'))
      .find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && Math.abs(b.top - ib.top) < 30 && b.left > ib.left; }));
    return { h, el, btn };
  };
  // 弹窗：看得见、不包含主表格的 wa-dialog 都算（例如 Search results）。主页面本身也在一个 wa-dialog 里，不算
  const popup = () => {
    const g = grid(); const inside = (d) => { for (let e = g; e; e = e.parentNode || e.host) if (e === d) return true; return false; };
    return deepAll().find((x) => x.tagName === 'WA-DIALOG' && vis(x) && !inside(x)) || null;
  };
  async function search(reg) {
    const { h, el, btn } = parts();
    if (!el || !btn) throw new Error('没找到搜索框或放大镜（是不是不在 Transfers 主页面？）');
    if (!/Registration|Matr[ií]cula/i.test(el.placeholder)) throw new Error(`搜索框现在按「${el.placeholder}」搜，请点搜索框左边 ||| 改回 Registration`);
    if (!search.told) { search.told = true; console.log(`[v] 用的搜索框：placeholder="${el.placeholder}"，位置 上${Math.round(el.getBoundingClientRect().top)} 左${Math.round(el.getBoundingClientRect().left)}`); }
    const before = sig();
    el.focus();
    try { h.value = reg; } catch (e) { /* 忽略 */ }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, reg);
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    btn.focus();
    await waitFor(() => el.value !== reg && norm(el.value) === norm(reg), 3000);
    await sleep(300);
    if (norm(el.value) !== norm(reg)) throw new Error(`搜索框值没写进去：${el.value}`);
    btn.click();
    // 等表格稳定：出现这个工号且 0.5 秒不变；或变了 1.5 秒不变；或 6 秒都没变
    const t0 = Date.now(); let last = sig(), since = Date.now();
    while (Date.now() - t0 < 15000) {
      await sleep(200);
      if (popup()) { await sleep(2000); if (popup()) return null; }
      const cur = sig();
      if (cur !== last) { last = cur; since = Date.now(); continue; }
      const has = rows().some((r) => r.reg === reg);
      if (has && Date.now() - since >= 500) return rows();
      if (cur !== before && Date.now() - since >= 1500) return rows();
      if (cur === before && Date.now() - t0 >= 6000) return rows();
    }
    return rows();
  }

  // 判定：搜到目标网点的记录 → 比成本中心；只搜到原网点 → 看图例（LEGEND）；认不出的图例 → ❓待判断
  function judge(reg, found) {
    const [fil, cc] = PEOPLE[reg];
    const mine = found.filter((r) => r.reg === reg);
    if (!mine.length) return ['❓没搜到', ''];
    const raw = mine.map((r) => `${r.branch} 图例:${r.legend || '?'}`).join(' ; ');
    const dest = mine.filter((r) => r.branch.startsWith(fil));
    if (dest.length) {
      const ccv = dest.map((r) => { const k = Object.keys(r.cells).find((x) => /^(C\.?\s*Center|Cost Center|C\.?\s*Custo|Centro (de )?Custo)$/i.test(x)); return k ? r.cells[k] : null; });
      if (ccv.every((v) => v === null)) return ['✅已转岗（成本中心未核）', raw];
      return ccv.some((v) => v && v.startsWith(cc)) ? ['✅已转岗', raw] : ['⚠成本中心不符', `${raw} CC:${ccv.join('/')} 应为:${cc}`];
    }
    const k = Object.keys(LEGEND).find((x) => mine.some((r) => r.legend.toLowerCase().includes(x.toLowerCase())));
    if (k) return [LEGEND[k], raw];
    return ['❓待判断', raw];
  }

  const ctl = { stopping: false, running: false };
  const load = () => JSON.parse(localStorage.getItem(STORE) || '{}');
  const save = (all) => localStorage.setItem(STORE, JSON.stringify(all));
  const ok = (s) => /^[✅➖]/.test(s || '');   // ➖ = 已离职不用转，也算完成

  // regs：只查这些工号；groups：只查这些组；默认查本脚本里的全部人。已经 ✅ 的跳过（redo: true 全部重查）
  async function start({ limit = Infinity, redo = false, regs = null, groups = null } = {}) {
    if (ctl.running) return console.log('[v] 已经在运行');
    if (!grid()) return console.log('[v] ⚠ 没找到主列表（Registration 列）。请先关掉 Transfers 弹窗，回到主页面');
    ctl.running = true; ctl.stopping = false;
    const all = load(); let n = 0;
    const list = (regs || Object.keys(PEOPLE)).map((x) => String(x).padStart(6, '0'))
      .filter((r) => PEOPLE[r] && (!groups || groups.includes(PEOPLE[r][2])));
    try {
      for (const reg of list) {
        if (ctl.stopping || n >= limit) break;
        if (!redo && ok(all[reg]?.status)) continue;
        const pop = popup();
        if (pop) { console.log(`[v] ⛔ 出现弹窗，停止，请处理后再运行 __v.start()：${pop.getAttribute('title') || ''} ${txt(pop.shadowRoot || pop).slice(0, 200)}`); break; }
        let found;
        try { found = await search(reg); } catch (e) { console.log(`[v] ⛔ ${reg} ${e.message}，停止`); break; }
        if (found === null) { const p = popup(); console.log(`[v] ⛔ ${reg} 搜索后出现弹窗，停止：${p?.getAttribute('title') || ''} ${txt(p?.shadowRoot || p).slice(0, 200)}`); break; }
        let [status, detail] = judge(reg, found);
        if (status === '❓没搜到') {   // 表格可能还没刷新：等 3 秒再搜一次
          await sleep(3000);
          try { found = await search(reg); } catch (e) { console.log(`[v] ⛔ ${reg} ${e.message}，停止`); break; }
          if (found === null) { console.log(`[v] ⛔ ${reg} 搜索后出现弹窗，停止`); break; }
          [status, detail] = judge(reg, found);
        }
        all[reg] = { reg, group: PEOPLE[reg][2], status, detail, time: new Date().toLocaleString() };
        save(all); n++;
        console.log(`%c[v] ${PEOPLE[reg][3]}  → ${status}  ${detail}`, ok(status) ? 'color:green' : 'color:red;font-weight:bold');
      }
    } finally { ctl.running = false; }
    console.log(`[v] 本次查了 ${n} 人`);
    console.log(report());
  }

  // 每组统计 + 没转成功的人（行  工号  姓名  新CC  → 状态）
  function report() {
    const all = load(), by = {}, bad = [];
    for (const [reg, [, , g, line]] of Object.entries(PEOPLE)) {
      const s = all[reg]?.status || '未查';
      const c = by[g] || (by[g] = { 组: `G${g}`, 人数: 0, '✅已转岗': 0, '➖离职不用转': 0, '❌未转岗': 0, '⚠/❓待确认': 0, 未查: 0 });
      c.人数++;
      if (s.startsWith('✅')) c['✅已转岗']++; else if (s.startsWith('➖')) c['➖离职不用转']++; else if (s.startsWith('❌')) c['❌未转岗']++; else if (s === '未查') c.未查++; else c['⚠/❓待确认']++;
      if (!ok(s) && s !== '未查') bad.push(`G${g}  ${line}  → ${s}  ${all[reg]?.detail || ''}`);
    }
    const rows = Object.values(by);
    console.table(rows);
    const tot = rows.reduce((t, r) => { for (const k in r) if (typeof r[k] === 'number') t[k] = (t[k] || 0) + r[k]; return t; }, {});
    return [`核查汇总：共 ${tot.人数} 人，✅已转岗 ${tot['✅已转岗']}，➖离职不用转 ${tot['➖离职不用转']}，❌未转岗 ${tot['❌未转岗']}，⚠/❓待确认 ${tot['⚠/❓待确认']}，未查 ${tot.未查}`,
      ...(bad.length ? ['', `没转成功 / 要确认的（${bad.length}人）：`, ...bad] : [])].join('\n');
  }
  window.__v = { start, stop: () => { ctl.stopping = true; console.log('[v] 收到停止指令（查完当前这个人停）'); },
    report, rows, all: load, clear: () => localStorage.removeItem(STORE),
    json: () => JSON.stringify({ kind: 'transfer_verify', data: Object.fromEntries(Object.entries(load()).filter(([k]) => PEOPLE[k])) }) };
  const gs = [...new Set(Object.values(PEOPLE).map((v) => v[2]))].sort((a, b) => a - b);
  const done = Object.keys(PEOPLE).filter((r) => ok(load()[r]?.status)).length;
  console.log(`[v] v1 已加载：${Object.keys(PEOPLE).length} 人（第 ${gs.join(', ')} 组），其中 ${done} 人之前已查过是 ✅/➖，会自动跳过，只查剩下的 ${Object.keys(PEOPLE).length - done} 人
  先试 3 个：await __v.start({ limit: 3 })
  没问题查全部：await __v.start()
  全部从头重查（不跳过）：await __v.start({ redo: true })
  只查某几个工号：await __v.start({ regs: ['123456', '234567'] })   只查某几组：await __v.start({ groups: [1, 11] })
  停止：__v.stop()   汇总：copy(__v.report())   导出结果写回 Excel：copy(__v.json())`);
})();
