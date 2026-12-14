// 一键 · Fluxo completo：勾选 → Confirm → 核对人数 → 填写（报错的人自动排除重来）→ Confirm → 弹窗/报告 → Exit  v2
// 需要同一个文件里前面的 __t、__go、__f、__y、__sub。  await __run.start()     __run.stop()     copy(__run.report())     copy(__run.json())
// Transfer of Processes：脚本不填，停下来等你填 Period To / Payment Nr. To 并点 Confirm，之后自动继续。
(() => {
  const { T, CFG, sleep, deepAll, vis, cap, dialogOf, dlgs, dlgT, btnsIn, click, key, waitFor } = window.__c;
  const STORE = 'transfer_runs';
  const L = (zh, pt) => console.log(`[run] ${T(zh, pt)}`);
  const selGrid = () => deepAll().find((g) => g.tagName === 'WA-TMSSELBR' && vis(g));
  const ctl = { stopping: false, running: false, next: false };
  const wait = (fn, ms) => waitFor(fn, ms, 500, () => ctl.stopping);
  // 流程步骤：'auto' 自动 / 'manual' 停下等我（Transfer of Processes 永远等你）
  const manual = (k) => (CFG.steps || {})[k] === 'manual';
  const pause = (zh, pt, done = () => false) => { ctl.next = false;
    L(`⏸ ${zh}。完成后运行 __run.next()（能检测到的步骤会自动继续）`, `⏸ ${pt}. Depois rode __run.next() (etapas detectáveis continuam sozinhas)`);
    return wait(() => ctl.next || done(), 4 * 3600000); };
  let last = null;
  const okStatus = (m, ok) => [...m.values()].filter((v) => ok.includes(v.status));

  async function start({ skip = [], maxRounds = 5 } = {}) {
    if (ctl.running) return L('已经在运行', 'Já está em execução');
    for (const k of ['__t', '__go', '__f', '__y', '__sub']) if (!window[k]) return L(`缺少 ${k}，请粘贴完整的一键文件`, `Falta ${k}; cole o arquivo completo`);
    const G = __t.GROUP, LIST = __t.LIST;
    ctl.running = true; ctl.stopping = false;
    const st = { group: G, start: new Date().toLocaleString(), skip: new Set(skip), failed: [], done: [], pending: [], stage: '', yes0: __y.log.length };
    last = st;
    try {
      // ── 1-3：勾选 → Confirm → 核对 → 填写；有人报错就 Cancel，排除他，重来 ──
      let filled = false;
      for (let round = 1; round <= maxRounds && !ctl.stopping; round++) {
        st.stage = `round ${round}: tick`;
        L(`第${G}组 第${round}轮 勾选（排除：${[...st.skip].join(' ') || '无'}）`, `Grupo ${G}, rodada ${round}: marcando (excluídos: ${[...st.skip].join(' ') || '-'})`);
        if (manual('tick')) {
          if (!(await pause(`请你手动勾选这组的人${st.skip.size ? '（不要勾：' + [...st.skip].join(' ') + '）' : ''}`, `Marque manualmente as pessoas do grupo${st.skip.size ? ' (não marque: ' + [...st.skip].join(' ') + ')' : ''}`))) return;
          await __t.start({ dry: true, skip: [...st.skip] });   // 只扫描，读出勾了谁
        } else await __t.start({ skip: [...st.skip] });
        const ticked = okStatus(__t.results, ['成功', '原本已勾']).map((v) => v.reg);
        const tbad = okStatus(__t.results, ['失败']);
        if (tbad.length) return L(`⚠ 勾选有失败，停止，请看页面：${tbad.map((v) => v.reg + ' ' + v.detail).join(' | ')}`, `⚠ Falha na marcação, parando; veja a tela: ${tbad.map((v) => v.reg).join(' ')}`);
        if (!ticked.length) return L('⚠ 一个都没勾上，停止（过滤对吗？）', '⚠ Ninguém foi marcado, parando (o filtro está certo?)');
        if (ctl.stopping) break;

        st.stage = `round ${round}: confirm`;
        if (!(await __go.start({ group: G, stop: () => ctl.stopping, manual: manual('confirm_sel') }))) return L('⚠ 进入 Transfer Data 或核对人数没通过，停止，请看上面的 [go]', '⚠ Entrada em Transfer Data ou conferência falhou, parando; veja [go] acima');
        if (ctl.stopping) break;

        st.stage = `round ${round}: fill`;
        if (manual('fill')) {
          if (!(await pause('请你手动填写 Target Data（Branch、Cost Center、Dep. Code、ProcessCode）', 'Preencha manualmente o Target Data (Branch, Cost Center, Dep. Code, ProcessCode)'))) return;
          await __f.start({ dry: true });   // 只核对
        } else await __f.start();
        const fbad = [...__f.results.values()].filter((v) => !['成功', '原本已改好'].includes(v.status));
        if (!fbad.length) { st.done = ticked; filled = true; break; }
        if (manual('fill')) return L(`⚠ 核对没通过：${fbad.map((v) => v.reg).join(' ')}，请改好后重新运行`, `⚠ Conferência falhou: ${fbad.map((v) => v.reg).join(' ')}; corrija e rode de novo`);
        if (ctl.stopping) break;

        // 有人报错：记下 → 关输入框 → Cancel → 等 Removing selection → 回勾选页重来
        for (const v of fbad) { st.skip.add(v.reg); st.failed.push({ reg: v.reg, detail: `${v.status} ${v.detail}` }); }
        const bad = fbad.map((v) => v.reg).join(' ');
        L(`⚠ 填写报错 ${fbad.length} 人：${bad}，排除他们，Cancel 回勾选页重来`, `⚠ Erro no preenchimento de ${fbad.length}: ${bad}; excluindo e voltando com Cancel`);
        const back = () => !__f.tgt() && !dlgT(/Removing selection/i) && selGrid();
        if (manual('retry')) {
          if (!(await pause('请按 Esc，再点 Transfer Data 的 Cancel，回到勾选页', 'Pressione Esc e clique em Cancel do Transfer Data para voltar à seleção', back))) return;
        } else {
          key(document.activeElement || document.body, 'Escape');
          await sleep(1000);
          const tdDlg = dialogOf(__f.tgt());
          const cancel = tdDlg && btnsIn(tdDlg).find((b) => /^&?(cancel|cancelar)$/i.test(cap(b)));
          if (!cancel) return L('⚠ 没找到 Transfer Data 的 Cancel 按钮，停止', '⚠ Botão Cancel de Transfer Data não encontrado, parando');
          click(cancel);
          await sleep(2000);
        }
        if (!(await wait(back, 60000))) return L('⚠ Cancel 后 60 秒没回到勾选页，停止', '⚠ Não voltou à seleção em 60 s após Cancel, parando');
        await sleep(1500);
        if (!__t.rows().some((r) => LIST[r.reg])) {
          const cmd = `await __run.start({ skip: ${JSON.stringify([...st.skip])} })`;
          return L(`⚠ 回到勾选页，但列表里看不到这组的人（过滤可能没了）。重新过滤后运行：\n${cmd}`, `⚠ De volta à seleção, mas ninguém do grupo aparece (filtro perdido?). Refaça o filtro e rode:\n${cmd}`);
        }
      }
      if (ctl.stopping) return;
      if (!filled) return L(`⚠ ${maxRounds} 轮后还有报错，停止`, `⚠ Ainda há erros após ${maxRounds} rodadas, parando`);

      // ── 4：Confirm ──
      st.stage = 'submit';
      if (manual('submit')) {
        if (!(await pause('请你点 Transfer Data 的 Confirm 提交', 'Clique em Confirm do Transfer Data para enviar', () => !__f.tgt()))) return;
      } else if (!(await __sub.start())) return L('⚠ 提交没点成，停止', '⚠ Envio não realizado, parando');

      // ── 5：等后续：弹窗由 autoyes 处理；Transfer of Processes 等你；打印 OK；Printing Manager Exit ──
      st.stage = 'wait'; let toldTOP = false, printed = false, toldHalt = false, toldExit = false;
      const end = await wait(() => {
        if (__y.halted) { if (!toldHalt) { toldHalt = true; L('⏸ 弹窗停下了（见上面 [y]）。在页面上处理好，然后运行 __y.resume()，脚本继续等', '⏸ Janela parada (veja [y] acima). Resolva na tela e rode __y.resume(); o script continua aguardando'); } return false; }
        toldHalt = false;
        if (dlgT(/^Transfer of Processes$/i)) { if (!toldTOP) { toldTOP = true; L('⏸ Transfer of Processes：请手动填 Period To / Payment Nr. To，点 Confirm。脚本在等', '⏸ Transfer of Processes: preencha Period To / Payment Nr. To e clique em Confirm. O script está aguardando'); } return false; }
        const pd = dlgs().find((d) => { const c = btnsIn(d).map(cap); return c.includes('OK') && c.some((x) => /^Param\.?$/i.test(x)); });
        if (pd && !printed) { printed = true;
          if (manual('print_ok')) L('⏸ 报告打印对话框：请你点 OK', '⏸ Diálogo de impressão: clique em OK');
          else { L('报告打印对话框 → 点 OK', 'Diálogo de impressão → OK'); click(btnsIn(pd).find((b) => cap(b) === 'OK')); }
          return false; }
        if (dlgT(/Printing Manager/i)) {
          const ex = deepAll().find((x) => x.tagName === 'WA-BUTTON' && vis(x) && /^&?(exit|sair)$/i.test(cap(x)));
          if (ex && manual('exit')) { if (!toldExit) { toldExit = true; L('⏸ 报告已生成：看完请你点 Exit', '⏸ Relatório gerado: depois de ver, clique em Exit'); } return false; }
          if (ex) return ex;
        }
        return toldExit && !dlgT(/Printing Manager/i) ? 'manual-exit' : false;
      }, 40 * 60000);
      if (!end) return L('⚠ 40 分钟内没等到报告（Printing Manager），停止', '⚠ Relatório (Printing Manager) não apareceu em 40 min, parando');
      if (end !== 'manual-exit') {
        await sleep(3000);   // 让你瞄一眼报告
        L('报告已生成 → 点 Exit', 'Relatório gerado → Exit'); click(end);
        await sleep(2000);
      }
      await wait(() => !dlgT(/Removing selection/i) && !dlgT(/Printing Manager/i), 60000);

      st.pending = __y.log.slice(st.yes0).filter((x) => /pending/i.test(x)).map((x) => x.split(' ')[0]);
      st.end = new Date().toLocaleString(); st.stage = 'done';
      const all = JSON.parse(localStorage.getItem(STORE) || '{}'); all[G] = { ...st, skip: [...st.skip] }; localStorage.setItem(STORE, JSON.stringify(all));
      L(`✅ 第${G}组 完成（已记录）。下一步：copy(__run.json()) → 桌面工具「写回 Excel」`, `✅ Grupo ${G} concluído (registrado). Próximo: copy(__run.json()) → "Gravar no Excel" no programa`);
      console.log(report());
    } finally {
      ctl.running = false;
      if (last && last.stage !== 'done') L(`停在：${last.stage}`, `Parou em: ${last.stage}`);
    }
  }

  // 本组结果：行  工号  姓名  新CC
  function report(g) {
    const all = JSON.parse(localStorage.getItem(STORE) || '{}');
    const st = g ? all[g] : (last ? { ...last, skip: [...last.skip] } : null);
    if (!st) return T('还没有记录', 'Ainda sem registros');
    const LIST = window.__t?.GROUP == st.group ? __t.LIST : {};
    const line = (r) => LIST[r] || r;
    const out = [...st.done.map(line), '', `second one  ${st.group}batch done`];
    if (st.failed.length) out.push('', T(`填写报错、已排除（${st.failed.length}人）：`, `Erro no preenchimento, excluídos (${st.failed.length}):`), ...st.failed.map((f) => `${line(f.reg)}  ← ${f.detail}`));
    if (st.pending.length) out.push('', T('pending approval（HR 申请待审批的数据不会转过去）：', 'pending approval (dados pendentes de aprovação não são transferidos):') + ' ' + st.pending.join(' '));
    return out.join('\n');
  }

  window.__run = { start, next: () => { ctl.next = true; }, stop: () => { ctl.stopping = true; __t.stop?.(); __f.stop?.(); L('收到停止指令', 'Parada solicitada'); }, report,
    all: () => JSON.parse(localStorage.getItem(STORE) || '{}'),
    json: () => JSON.stringify({ kind: 'transfer_run', data: JSON.parse(localStorage.getItem(STORE) || '{}') }) };
  L(`v2 已加载（第${window.__t?.GROUP}组）。过滤好以后：await __run.start()`, `v2 carregado (grupo ${window.__t?.GROUP}). Depois de filtrar: await __run.start()`);
})();
