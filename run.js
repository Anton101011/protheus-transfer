// 一键跑一组：勾选 → Confirm → 核对人数 → 填写（报错的人自动排除重来）→ Confirm → 等弹窗/报告 → Exit  v1
// 需要同一个文件里前面的 __t（勾选）、__go、__f（填写）、__y（autoyes）、__sub 都已加载。
// 用法：先自己过滤好，然后  await __run.start()      停止：__run.stop()      结果：copy(__run.report())
// Transfer of Processes 窗口：脚本不填，停下来等你手动填 Period To / Payment Nr. To 并点 Confirm，然后自动继续。
(() => {
  const STORE = 'transfer_runs';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const txt = (e) => (e?.textContent || '').trim().replace(/\s+/g, ' ');
  const deepAll = (root = document, out = []) => { for (const e of root.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const cap = (el) => (el.getAttribute('caption') || '').replace(/<[^>]+>/g, '').trim();
  const dialogOf = (el) => { for (let e = el; e; e = e.parentNode || e.host) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const dlgs = () => deepAll().filter((x) => x.tagName === 'WA-DIALOG' && vis(x));
  const dlgT = (re) => dlgs().find((d) => re.test(d.getAttribute('title') || ''));
  const btnsIn = (d) => [...d.querySelectorAll('wa-button')].filter(vis);
  const fire = (el, type) => { const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 })); };
  const click = (b) => { const el = b.shadowRoot?.querySelector('button') || b; ['mousedown', 'mouseup', 'click'].forEach((t) => fire(el, t)); };
  const waitFor = async (fn, ms) => { const t0 = Date.now(); for (;;) { if (ctl.stopping) return null; const v = fn(); if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(500); } };
  const selGrid = () => deepAll().find((g) => g.tagName === 'WA-TMSSELBR' && vis(g));
  const L = (s) => console.log(`[run] ${s}`);
  const ctl = { stopping: false, running: false };
  let last = null;

  const okStatus = (m, ok) => [...m.values()].filter((v) => ok.includes(v.status));

  async function start({ skip = [], maxRounds = 5 } = {}) {
    if (ctl.running) return L('已经在运行');
    for (const k of ['__t', '__go', '__f', '__y', '__sub']) if (!window[k]) return L(`缺少 ${k}，请粘贴完整的一键文件`);
    const G = __t.GROUP, LIST = __t.LIST;
    ctl.running = true; ctl.stopping = false;
    const st = { group: G, start: new Date().toLocaleString(), skip: new Set(skip), failed: [], done: [], pending: [], stage: '', yes0: __y.log.length };
    last = st;
    try {
      // ── 1-3：勾选 → Confirm → 核对 → 填写；有人报错就 Cancel，排除他，重来 ──
      let filled = false;
      for (let round = 1; round <= maxRounds && !ctl.stopping; round++) {
        st.stage = `第${round}轮 勾选`; L(`第${G}组 ${st.stage}（排除：${[...st.skip].join(' ') || '无'}）`);
        await __t.start({ skip: [...st.skip] });
        const ticked = okStatus(__t.results, ['成功', '原本已勾']).map((v) => v.reg);
        const tbad = okStatus(__t.results, ['失败']);
        if (tbad.length) return L(`⚠ 勾选有失败，停止，请看页面：${tbad.map((v) => v.reg + ' ' + v.detail).join(' | ')}`);
        if (!ticked.length) return L('⚠ 一个都没勾上，停止（过滤对吗？）');
        if (ctl.stopping) break;

        st.stage = `第${round}轮 Confirm+核对`;
        if (!(await __go.start({ group: G }))) return L('⚠ 进入 Transfer Data 或核对人数没通过，停止，请看上面的 [go] 日志');
        if (ctl.stopping) break;

        st.stage = `第${round}轮 填写`;
        await __f.start();
        const fbad = [...__f.results.values()].filter((v) => !['成功', '原本已改好'].includes(v.status));
        if (!fbad.length) { st.done = ticked; filled = true; break; }
        if (ctl.stopping) break;

        // 有人报错：记下 → 关输入框 → Cancel → 等 Removing selection → 回勾选页重来
        for (const v of fbad) { st.skip.add(v.reg); st.failed.push({ reg: v.reg, detail: `${v.status} ${v.detail}` }); }
        L(`⚠ 填写报错 ${fbad.length} 人：${fbad.map((v) => v.reg).join(' ')}，排除他们，Cancel 回勾选页重来`);
        for (const t of ['keydown', 'keyup']) (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(t, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, composed: true }));
        await sleep(1000);
        const tdDlg = dialogOf(__f.tgt());
        const cancel = tdDlg && btnsIn(tdDlg).find((b) => /^&?(cancel|cancelar)$/i.test(cap(b)));
        if (!cancel) return L('⚠ 没找到 Transfer Data 的 Cancel 按钮，停止');
        click(cancel);
        await sleep(2000);
        const back = await waitFor(() => !__f.tgt() && !dlgT(/Removing selection/i) && selGrid(), 60000);
        if (!back) return L('⚠ Cancel 后 60 秒没回到勾选页，停止，请看页面');
        await sleep(1500);
        if (!__t.rows().some((r) => LIST[r.reg])) {
          return L(`⚠ 回到勾选页，但列表里看不到这组的人（过滤可能没了）。请重新过滤，然后运行：\nawait __run.start({ skip: ${JSON.stringify([...st.skip])} })`);
        }
      }
      if (ctl.stopping) return;
      if (!filled) return L(`⚠ ${maxRounds} 轮后还有报错，停止`);

      // ── 4：Confirm ──
      st.stage = '提交 Confirm';
      if (!(await __sub.start())) return L('⚠ 提交没点成，停止');

      // ── 5：等后续：Confirm transfer?/Dismissed/pending approval 由 autoyes 点；Transfer of Processes 等你手动；打印 OK；Printing Manager Exit ──
      st.stage = '等待处理'; let toldTOP = false, printed = false;
      const end = await waitFor(() => {
        if (dlgT(/^Transfer of Processes$/i)) { if (!toldTOP) { toldTOP = true; L('⏸ Transfer of Processes：请手动填 Period To / Payment Nr. To，点 Confirm。脚本在等，之后自动继续'); } return false; }
        // 打印对话框：按钮 OK / Cancel / Param. / Schedule
        const pd = dlgs().find((d) => { const c = btnsIn(d).map(cap); return c.includes('OK') && c.some((x) => /^Param\.?$/i.test(x)); });
        if (pd && !printed) { printed = true; L('报告打印对话框 → 点 OK'); click(btnsIn(pd).find((b) => cap(b) === 'OK')); return false; }
        if (dlgT(/Printing Manager/i)) {
          const ex = deepAll().find((x) => x.tagName === 'WA-BUTTON' && vis(x) && /^&?(exit|sair)$/i.test(cap(x)));
          if (ex) { st.reportSeen = true; return ex; }
        }
        return false;
      }, 40 * 60000);
      if (!end) return L('⚠ 40 分钟内没等到报告页面（Printing Manager），停止，请看页面');
      await sleep(3000);   // 让你瞄一眼报告
      L('报告已生成 → 点 Exit'); click(end);
      await sleep(2000);
      await waitFor(() => !dlgT(/Removing selection/i) && !dlgT(/Printing Manager/i), 60000);

      st.pending = __y.log.slice(st.yes0).filter((x) => /pending/i.test(x)).map((x) => x.split(' ')[0]);
      st.end = new Date().toLocaleString(); st.stage = '完成';
      const all = JSON.parse(localStorage.getItem(STORE) || '{}'); all[G] = { ...st, skip: [...st.skip] }; localStorage.setItem(STORE, JSON.stringify(all));
      L(`✅ 第${G}组 完成（已记录）`);
      console.log(report());
    } finally {
      ctl.running = false;
      if (last && last.stage !== '完成') L(`停在：${last.stage}`);
    }
  }

  // 本组结果，格式：行  工号  姓名  新CC
  function report(g) {
    const all = JSON.parse(localStorage.getItem(STORE) || '{}');
    const st = g ? all[g] : (last ? { ...last, skip: [...last.skip] } : null);
    if (!st) return '还没有记录';
    const LIST = window.__t?.GROUP == st.group ? __t.LIST : {};
    const line = (r) => LIST[r] || r;
    const out = [...st.done.map(line), '', `second one  ${st.group}batch done`];
    if (st.failed.length) out.push('', `填写报错、已排除（${st.failed.length}人）：`, ...st.failed.map((f) => `${line(f.reg)}  ← ${f.detail}`));
    if (st.pending.length) out.push('', `pending approval（HR 申请待审批的数据不会转过去）：${st.pending.join(' ')}`);
    return out.join('\n');
  }

  window.__run = { start, stop: () => { ctl.stopping = true; __t.stop?.(); __f.stop?.(); L('收到停止指令'); }, report,
    all: () => JSON.parse(localStorage.getItem(STORE) || '{}'),
    json: () => JSON.stringify({ kind: 'transfer_run', data: JSON.parse(localStorage.getItem(STORE) || '{}') }) };
  L(`v1 已加载（第${window.__t?.GROUP}组）。过滤好以后运行：await __run.start()`);
})();
