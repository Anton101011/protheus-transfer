// 提交 · Enviar：填写全部成功后，点 Transfer Data 页的 Confirm  v2
// 需要先加载 autoyes（__y）和填写（__f）。 await __sub.start()
(() => {
  const { T, S, btnsIn, cap, dialogOf, click } = window.__c;
  const L = (zh, pt) => console.log(`[sub] ${T(zh, pt)}`);
  async function start() {
    if (!window.__y) return L('autoyes（__y）没加载，停止', 'autoyes (__y) não carregado, parando');
    if (!window.__f?.results) return L('没有填写结果（__f），停止', 'Sem resultado do preenchimento (__f), parando');
    const r = [...__f.results.values()];
    const bad = r.filter((v) => !['成功', '原本已改好'].includes(v.status));
    if (!r.length || bad.length) return L(`⚠ 填写没有全部成功，不点 Confirm：${bad.map((v) => v.reg + ' ' + S(v.status)).join(' | ')}`,
      `⚠ Preenchimento não foi 100%, Confirm não clicado: ${bad.map((v) => v.reg + ' ' + S(v.status)).join(' | ')}`);
    const t = __f.tgt?.();
    if (!t) return L('没找到 Target Data 表，停止', 'Tabela Target Data não encontrada, parando');
    const btn = btnsIn(dialogOf(t)).find((b) => /^&?(confirm|confirmar)$/i.test(cap(b)));
    if (!btn) return L('没找到 Confirm 按钮，停止', 'Botão Confirm não encontrado, parando');
    L(`填写 ${r.length} 人全部成功，点 Confirm`, `${r.length} preenchidos com sucesso, clicando em Confirm`);
    click(btn);
    return true;
  }
  window.__sub = { start };
  L('v2 已加载', 'v2 carregado');
})();
