// 核查 · Conferência：Transfers 主页面一个工号一个工号搜索，核查是否已转岗  v2（只搜索和读取，不改数据）
// 遇到弹窗、找不到搜索框、搜索失败 → 立即停下。 / Para em qualquer janela, campo de busca ausente ou erro.
(() => {
  const { T, sleep, txt, deepAll, vis, heads, up, waitFor } = window.__c;
  const PEOPLE = /*__PEOPLE__*/{};   // 工号 -> [Filial PARA, CC PARA, 组号, "行  工号  姓名  新CC"]
  const STORE = 'transfer_verify';
  const LEGEND = /*__LEGEND__*/{};   // 图例图片名关键字 -> 结论（只有原网点记录时用）
  const L = (zh, pt) => console.log(`[v] ${T(zh, pt)}`);
  // 结论是中文常量（写回 Excel 用）；葡语界面显示时翻译
  const VS = [['✅已转岗（成本中心未核）', '✅ Transferido (CC não conferido)'], ['✅已转岗', '✅ Transferido'], ['➖已离职，不用转', '➖ Desligado, não transferir'],
    ['⚠成本中心不符', '⚠ Centro de custo divergente'], ['⚠已转出但没找到新网点记录', '⚠ Baixado na origem, sem registro na filial nova'],
    ['❌未转岗（只有原网点，在职）', '❌ Não transferido (ativo)'], ['❌未转岗（只有原网点，离岗/休假）', '❌ Não transferido (afastado/férias)'],
    ['❌未转岗', '❌ Não transferido'], ['❓没搜到', '❓ Não encontrado'], ['❓待判断', '❓ A verificar'], ['未查', 'Não verificado']];
  const V = (s) => T(s, (VS.find(([zh]) => s.startsWith(zh)) || [, s])[1]);
  const norm = (s) => (s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const isReg = /^(Registration|Matr[ií]cula)$/i;

  const grid = () => deepAll().filter((x) => x.tagName === 'WA-TGRID' && vis(x)).find((g) => heads(g).some((h) => isReg.test(h)));
  const rows = () => {
    const g = grid(); if (!g) return [];
    const h = heads(g);
    return [...g.shadowRoot.querySelectorAll('tbody tr')].map((tr) => {
      const cells = {}; h.forEach((k, i) => { if (k) cells[k] = txt(tr.children[i]); });
      const st = [...tr.querySelectorAll('[style*="url"]')].map((e) => e.getAttribute('style')).join(' ');
      const legend = (st.match(/([\w-]+)\.(png|gif|svg)/i) || [])[1] || '';
      const get = (re) => { const k = h.find((x) => re.test(x)); return k ? cells[k] : ''; };
      return { reg: get(isReg), branch: get(/^(Branch|Filial)$/i), legend, cells };
    }).filter((r) => r.reg);
  };
  const sig = () => JSON.stringify(rows().map((r) => r.reg + r.branch));
  // 搜索框：placeholder "Search (…)"；页面顶部的全局菜单搜索（会弹 Search results）不能用
  const parts = () => {
    const tis = deepAll().filter((x) => x.tagName === 'WA-TEXT-INPUT' && x.shadowRoot?.querySelector('input') && vis(x));
    const gb = grid()?.getBoundingClientRect();
    const h = tis.find((x) => /^(Search|Pesquis\w*) \(/i.test(x.shadowRoot.querySelector('input').placeholder || '')) ||
      (gb && tis.find((x) => { const b = x.getBoundingClientRect(); return b.bottom <= gb.top + 5 && gb.top - b.bottom < 80 && b.left > gb.left + gb.width / 2; }));
    const el = h?.shadowRoot.querySelector('input');
    const ib = el?.getBoundingClientRect();
    const btn = el && (h.querySelector('button.button-image') || deepAll().filter((x) => x.tagName === 'BUTTON' && x.classList.contains('button-image'))
      .find((x) => { const b = x.getBoundingClientRect(); return b.width > 0 && Math.abs(b.top - ib.top) < 30 && b.left > ib.left; }));
    return { h, el, btn };
  };
  // 弹窗：看得见、不包含主表格的 wa-dialog（主页面本身也在一个 wa-dialog 里，不算）
  const popup = () => {
    const g = grid(); const inside = (d) => { for (let e = g; e; e = up(e)) if (e === d) return true; return false; };
    return deepAll().find((x) => x.tagName === 'WA-DIALOG' && vis(x) && !inside(x)) || null;
  };
  const popText = (p) => `${p?.getAttribute('title') || ''} ${txt(p?.shadowRoot || p).slice(0, 200)}`;
  class Stop extends Error { constructor(zh, pt) { super(T(zh, pt)); } }

  async function search(reg) {
    const { h, el, btn } = parts();
    if (!el || !btn) throw new Stop('没找到搜索框或放大镜（是不是不在 Transfers 主页面？）', 'Campo de busca ou lupa não encontrado (está na tela principal de Transfers?)');
    if (!/Registration|Matr[ií]cula/i.test(el.placeholder)) throw new Stop(`搜索框现在按「${el.placeholder}」搜，请点搜索框左边 ||| 改回 Registration`, `A busca está por "${el.placeholder}"; clique em ||| à esquerda da busca e escolha Registration/Matrícula`);
    if (!search.told) { search.told = true; L(`用的搜索框：placeholder="${el.placeholder}"`, `Campo de busca usado: placeholder="${el.placeholder}"`); }
    const before = sig();
    el.focus();
    try { h.value = reg; } catch (e) { /* 忽略 */ }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, reg);
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    btn.focus();
    await waitFor(() => el.value !== reg && norm(el.value) === norm(reg), 3000, 250);
    await sleep(300);
    if (norm(el.value) !== norm(reg)) throw new Stop(`搜索框值没写进去：${el.value}`, `Valor não entrou no campo de busca: ${el.value}`);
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
    return k ? [LEGEND[k], raw] : ['❓待判断', raw];
  }

  const ctl = { stopping: false, running: false };
  const load = () => JSON.parse(localStorage.getItem(STORE) || '{}');
  const save = (all) => localStorage.setItem(STORE, JSON.stringify(all));
  const ok = (s) => /^[✅➖]/.test(s || '');   // ➖ = 已离职不用转，也算完成

  // regs：只查这些工号；groups：只查这些组；默认全部。已 ✅/➖ 的跳过（redo: true 全部重查）
  async function start({ limit = Infinity, redo = false, regs = null, groups = null } = {}) {
    if (ctl.running) return L('已经在运行', 'Já está em execução');
    if (!grid()) return L('⚠ 没找到主列表（Registration 列）。请先关掉 Transfers 弹窗，回到主页面', '⚠ Lista principal (coluna Registration) não encontrada. Feche a janela de Transfers e volte à tela principal');
    ctl.running = true; ctl.stopping = false;
    const all = load(); let n = 0;
    const list = (regs || Object.keys(PEOPLE)).map((x) => String(x).padStart(6, '0'))
      .filter((r) => PEOPLE[r] && (!groups || groups.includes(PEOPLE[r][2])));
    try {
      for (const reg of list) {
        if (ctl.stopping || n >= limit) break;
        if (!redo && ok(all[reg]?.status)) continue;
        const pop = popup();
        if (pop) { L(`⛔ 出现弹窗，停止，处理后再运行 __v.start()：${popText(pop)}`, `⛔ Janela aberta, parando; resolva e rode __v.start(): ${popText(pop)}`); break; }
        let found, status, detail;
        try {
          found = await search(reg);
          if (found !== null) {
            [status, detail] = judge(reg, found);
            if (status === '❓没搜到') {   // 表格可能还没刷新：等 3 秒再搜一次
              await sleep(3000);
              found = await search(reg);
              if (found !== null) [status, detail] = judge(reg, found);
            }
          }
        } catch (e) { L(`⛔ ${reg} ${e.message}，停止`, `⛔ ${reg} ${e.message}; parando`); break; }
        if (found === null) { L(`⛔ ${reg} 搜索后出现弹窗，停止：${popText(popup())}`, `⛔ ${reg} janela após a busca, parando: ${popText(popup())}`); break; }
        all[reg] = { reg, group: PEOPLE[reg][2], status, detail, time: new Date().toLocaleString() };
        save(all); n++;
        console.log(`%c[v] ${PEOPLE[reg][3]}  → ${V(status)}  ${detail}`, ok(status) ? 'color:green' : 'color:red;font-weight:bold');
      }
    } finally { ctl.running = false; }
    L(`本次查了 ${n} 人`, `${n} conferidos nesta execução`);
    console.log(report());
    L('下一步：copy(__v.json()) → 桌面工具点「写回 Excel」', 'Próximo: copy(__v.json()) → clique em "Gravar no Excel" no programa');
  }

  // 每组统计 + 没转成功的人
  function report() {
    const all = load(), by = {}, bad = [];
    const K = T(['组', '人数', '✅已转岗', '➖离职不用转', '❌未转岗', '⚠/❓待确认', '未查'], ['Grupo', 'Total', '✅', '➖', '❌', '⚠/❓', 'Não conf.']);
    for (const [reg, [, , g, line]] of Object.entries(PEOPLE)) {
      const s = all[reg]?.status || '未查';
      const c = by[g] || (by[g] = { [K[0]]: `G${g}`, [K[1]]: 0, [K[2]]: 0, [K[3]]: 0, [K[4]]: 0, [K[5]]: 0, [K[6]]: 0 });
      c[K[1]]++;
      c[K[s.startsWith('✅') ? 2 : s.startsWith('➖') ? 3 : s.startsWith('❌') ? 4 : s === '未查' ? 6 : 5]]++;
      if (!ok(s) && s !== '未查') bad.push(`G${g}  ${line}  → ${V(s)}  ${all[reg]?.detail || ''}`);
    }
    const rows = Object.values(by);
    console.table(rows);
    const t = rows.reduce((a, r) => { K.slice(1).forEach((k) => { a[k] = (a[k] || 0) + r[k]; }); return a; }, {});
    return [T(`核查汇总：共 ${t[K[1]]} 人，✅已转岗 ${t[K[2]]}，➖离职不用转 ${t[K[3]]}，❌未转岗 ${t[K[4]]}，⚠/❓待确认 ${t[K[5]]}，未查 ${t[K[6]]}`,
      `Resumo: ${t[K[1]]} pessoas; ✅ transferidos ${t[K[2]]}, ➖ desligados ${t[K[3]]}, ❌ não transferidos ${t[K[4]]}, ⚠/❓ a verificar ${t[K[5]]}, não conferidos ${t[K[6]]}`),
      ...(bad.length ? ['', T(`没转成功 / 要确认的（${bad.length}人）：`, `Não transferidos / a verificar (${bad.length}):`), ...bad] : [])].join('\n');
  }
  window.__v = { start, stop: () => { ctl.stopping = true; L('收到停止指令（查完当前这个人停）', 'Parada solicitada (para após a pessoa atual)'); },
    report, rows, all: load, clear: () => localStorage.removeItem(STORE),
    json: () => JSON.stringify({ kind: 'transfer_verify', data: Object.fromEntries(Object.entries(load()).filter(([k]) => PEOPLE[k])) }) };
  const gs = [...new Set(Object.values(PEOPLE).map((v) => v[2]))].sort((a, b) => a - b);
  const n = Object.keys(PEOPLE).length, done = Object.keys(PEOPLE).filter((r) => ok(load()[r]?.status)).length;
  L(`v2 已加载：${n} 人（第 ${gs.join(', ')} 组），其中 ${done} 人之前已查过是 ✅/➖，会自动跳过，只查剩下的 ${n - done} 人
  先试 3 个：await __v.start({ limit: 3 })
  没问题查全部：await __v.start()
  全部从头重查（不跳过）：await __v.start({ redo: true })
  只查某几个工号：await __v.start({ regs: ['123456', '234567'] })   只查某几组：await __v.start({ groups: [1, 11] })
  停止：__v.stop()   汇总：copy(__v.report())   导出结果写回 Excel：copy(__v.json())`,
  `v2 carregado: ${n} pessoas (grupos ${gs.join(', ')}); ${done} já conferidas como ✅/➖ serão puladas; faltam ${n - done}
  Testar 3: await __v.start({ limit: 3 })
  Todos: await __v.start()
  Refazer tudo (sem pular): await __v.start({ redo: true })
  Só algumas matrículas: await __v.start({ regs: ['123456', '234567'] })   Só alguns grupos: await __v.start({ groups: [1, 11] })
  Parar: __v.stop()   Resumo: copy(__v.report())   Exportar para o Excel: copy(__v.json())`);
})();
