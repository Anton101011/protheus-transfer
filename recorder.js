// Protheus 流程录制器（只记录，不点任何东西）  v1
// 粘贴回车后照常手动操作；结束后在控制台运行  copy(__rec.dump())  把记录复制到剪切板，发给 Claude
// 记录：每次出现/消失的弹窗（标题、文字、按钮）、你点了哪个按钮、出现了哪些表格（表头）
(() => {
  if (window.__rec) { console.log('[rec] 已经在录了，条数：', window.__rec.log.length); return; }
  const deepAll = (r = document, o = []) => { for (const e of r.querySelectorAll('*')) { o.push(e); if (e.shadowRoot) deepAll(e.shadowRoot, o); } return o; };
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const t = (s, n = 400) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const now = () => new Date().toTimeString().slice(0, 8);
  const log = [];
  const add = (s) => { log.push(`${now()} ${s}`); console.log('[rec]', s); };
  const allText = (e) => { let s = e.innerText || ''; for (const x of e.querySelectorAll('*')) if (x.shadowRoot) s += ' ' + (x.shadowRoot.textContent || ''); return s; };
  const descDialog = (d) => {
    const btns = [...d.querySelectorAll('wa-button')].filter(vis).map((b) => b.getAttribute('caption') || t(b.innerText, 30));
    const attrs = [...d.attributes].map((a) => `${a.name}=${t(a.value, 60)}`).join(' ');
    return `[${attrs}] 按钮:${JSON.stringify(btns)} 文字:${t(allText(d))}`;
  };
  let seenD = new Map(), seenG = new Map();
  const tick = () => {
    const all = deepAll();
    const ds = all.filter((x) => x.tagName === 'WA-DIALOG' && vis(x));
    for (const d of ds) if (!seenD.has(d)) { seenD.set(d, 1); add('弹窗出现 ' + descDialog(d)); }
    for (const d of [...seenD.keys()]) if (!ds.includes(d)) { seenD.delete(d); add('弹窗消失 ' + t(d.getAttribute('title') || allText(d), 80)); }
    const gs = all.filter((x) => x.shadowRoot?.querySelector('thead th') && vis(x));
    for (const g of gs) if (!seenG.has(g)) { seenG.set(g, 1); add(`表格出现 <${g.tagName.toLowerCase()} id=${g.id}> 表头:${JSON.stringify([...g.shadowRoot.querySelectorAll('thead th')].map((h) => t(h.textContent, 30)).filter(Boolean))}`); }
    for (const g of [...seenG.keys()]) if (!gs.includes(g)) seenG.delete(g);
  };
  const timer = setInterval(tick, 500);
  const onClick = (ev) => {
    const p = ev.composedPath();
    const b = p.find((e) => e.tagName === 'WA-BUTTON');
    const other = p.find((e) => e.tagName && /^WA-/.test(e.tagName));
    if (b) add(`你点了按钮「${b.getAttribute('caption') || t(b.innerText, 30)}」 id=${b.id}`);
    else if (other && ev.type === 'dblclick') add(`你双击了 <${other.tagName.toLowerCase()} id=${other.id}> ${t(p[0]?.textContent, 60)}`);
  };
  window.addEventListener('click', onClick, true);
  window.addEventListener('dblclick', onClick, true);
  window.__rec = { log, dump: () => log.join('\n'), stop: () => { clearInterval(timer); window.removeEventListener('click', onClick, true); window.removeEventListener('dblclick', onClick, true); delete window.__rec; console.log('[rec] 已停止'); } };
  add('开始录制'); tick();
})();
