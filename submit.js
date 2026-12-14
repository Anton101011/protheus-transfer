// 第4步：填写全部成功后，脚本点 Transfer Data 页右上角 Confirm  v1
// 需要先加载 autoyes（__y）和填写脚本（__f）。用法：await __sub.start()
(() => {
  const deepAll = (root = document, out = []) => { for (const e of root.querySelectorAll('*')) { out.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, out); } return out; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const dialogOf = (el) => { for (let e = el; e; e = e.parentNode || e.host) if (e.tagName === 'WA-DIALOG') return e; return null; };
  const cap = (el) => (el.getAttribute('caption') || '').replace(/<[^>]+>/g, '').trim();
  const fire = (el, type) => { const b = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, detail: 1,
      clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, buttons: type === 'mousedown' ? 1 : 0 })); };
  async function start() {
    if (!window.__y) return console.log('[sub] autoyes 没加载（__y），先粘贴 autoyes，停止');
    if (!window.__f?.results) return console.log('[sub] 没有填写结果（__f），停止');
    const r = [...__f.results.values()];
    const bad = r.filter((v) => !['成功', '原本已改好'].includes(v.status));
    if (!r.length || bad.length) return console.log(`[sub] ⚠ 填写没有全部成功，不点 Confirm：${bad.map((v) => v.reg + ' ' + v.status).join(' | ') || '没有结果'}`);
    const t = __f.tgt?.();
    if (!t) return console.log('[sub] 没找到 Target Data 表，停止');
    const btn = [...dialogOf(t).querySelectorAll('wa-button')].find((b) => vis(b) && /^&?(confirm|confirmar)$/i.test(cap(b)));
    if (!btn) return console.log('[sub] 没找到 Confirm 按钮，停止');
    console.log(`[sub] 填写 ${r.length} 人全部成功，点 Confirm。之后的弹窗：认识的 autoyes 会点，不认识的请手动处理`);
    const el = btn.shadowRoot?.querySelector('button') || btn;
    ['mousedown', 'mouseup', 'click'].forEach((x) => fire(el, x));
    return true;
  }
  window.__sub = { start };
  console.log('[sub] v1 已加载。运行：await __sub.start()');
})();
