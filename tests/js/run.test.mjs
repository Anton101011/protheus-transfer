import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bundle, page, closeAll } from './helpers.mjs';

after(closeAll);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AUTO = { tick: 'auto', confirm_sel: 'auto', fill: 'auto', retry: 'auto', submit: 'auto', top: 'manual', print_ok: 'auto', exit: 'auto' };

// 假的 __t/__go/__f/__sub/__y：记录调用；__sub.start 后出现 Printing Manager，点 Exit 后消失
function setup(steps = {}) {
  const p = page('<body></body>');
  p.run(bundle({ cfg: { rules: [], steps: { ...AUTO, ...steps } }, files: [] }));
  p.run(`
    window.calls = [];
    const ok = new Map([['123456', { reg: '123456', status: '成功' }]]);
    window.tgtOn = true;
    window.__t = { GROUP: 1, LIST: { '123456': 'x' }, results: ok, rows: () => [{ reg: '123456' }], stop() {},
      start: async (o) => { calls.push(['t', o]); if (o && o.dry) window.__t.results = new Map([['123456', { reg: '123456', status: '原本已勾' }]]); } };
    window.__go = { start: async (o) => { calls.push(['go', o]); return true; } };
    window.__f = { results: new Map([['123456', { reg: '123456', status: '成功' }]]), tgt: () => (window.tgtOn ? document.body : null), stop() {},
      start: async (o) => { calls.push(['f', o]); if (o && o.dry) window.__f.results = new Map([['123456', { reg: '123456', status: '原本已改好' }]]); } };
    window.haltedVal = null;
    window.__y = { log: [], get halted() { return window.haltedVal; }, resume() { window.haltedVal = null; } };
    window.showPM = () => { const d = document.createElement('wa-dialog'); d.setAttribute('title', 'Printing Manager');
      const b = document.createElement('wa-button'); b.setAttribute('caption', 'Exit'); b.addEventListener('click', () => d.remove()); d.append(b); document.body.append(d); };
    window.__sub = { start: async () => { calls.push(['sub']); window.tgtOn = false; setTimeout(showPM, 100); return true; } };
  `);
  p.run(bundle({ cfg: { rules: [], steps: { ...AUTO, ...steps } }, files: ['run.js'] }));
  return p;
}
const calls = (p) => JSON.parse(p.run('JSON.stringify(calls)'));
const finished = (p) => p.logs.some((l) => l.includes('concluído'));

test('all auto runs to done', { timeout: 20000 }, async () => {
  const p = setup();
  await p.run('__run.start()');
  assert.ok(finished(p), p.logs.join('\n'));
  assert.deepEqual(calls(p).map((c) => c[0]), ['t', 'go', 'f', 'sub']);
});

test('next() releases tick wait', { timeout: 20000 }, async () => {
  const p = setup({ tick: 'manual' });
  const run = p.run('__run.start()');
  await sleep(800);
  assert.equal(calls(p).length, 0);
  assert.ok(p.logs.some((l) => l.includes('__run.next()')), p.logs.join('\n'));
  p.run('__run.next()');
  await run;
  assert.deepEqual(calls(p)[0], ['t', { dry: true, skip: [] }]);
  assert.ok(finished(p));
});

test('confirm_sel manual passes manual to go', { timeout: 20000 }, async () => {
  const p = setup({ confirm_sel: 'manual' });
  await p.run('__run.start()');
  assert.equal(calls(p).find((c) => c[0] === 'go')[1].manual, true);
});

test('submit manual waits until Target Data closes', { timeout: 20000 }, async () => {
  const p = setup({ submit: 'manual' });
  const run = p.run('__run.start()');
  await sleep(1000);
  assert.ok(!calls(p).some((c) => c[0] === 'sub'));
  p.run('tgtOn = false; setTimeout(showPM, 100)');
  await run;
  assert.ok(finished(p), p.logs.join('\n'));
});

test('halted popup pauses run with message', { timeout: 20000 }, async () => {
  const p = setup();
  p.run(`__sub.start = async () => { calls.push(['sub']); tgtOn = false; haltedVal = 'Deseja X?'; return true; }`);
  const run = p.run('__run.start()');
  await sleep(1500);
  assert.ok(p.logs.some((l) => l.includes('__y.resume()')), p.logs.join('\n'));
  assert.ok(!finished(p));
  p.run('haltedVal = null; showPM()');
  await run;
  assert.ok(finished(p));
});
