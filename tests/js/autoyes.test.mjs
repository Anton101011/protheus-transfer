import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bundle, page, closeAll } from './helpers.mjs';

after(closeAll);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const RULES = [
  { re: 'Confirm transfer\?', action: 'yes', zh: '确认调动', pt: 'Confirmar' },
  { re: 'Dismissed', action: 'stop', zh: '离职', pt: 'Desligado' },
  { re: 'Algo\?', action: 'continue', zh: '继续', pt: 'Continuar' },
  { re: 'Prosseguir agora\?', action: 'Prosseguir', zh: '自定义', pt: 'custom' },
];
const dlg = (text, caps) => `<wa-dialog title="T"><span>${text}</span>${caps.map((c) => `<wa-button caption="${c}"></wa-button>`).join('')}</wa-dialog>`;

async function run(html) {
  const p = page(`<body>${html}</body>`);
  p.run(bundle({ cfg: { rules: RULES, steps: {} }, files: ['autoyes.js'] }));
  const clicked = [];
  p.win.document.querySelectorAll('wa-button').forEach((b) => b.addEventListener('click', () => clicked.push(b.getAttribute('caption'))));
  await sleep(800);
  return { p, clicked, y: p.win.__y };
}

test('yes rule clicks Yes', async () => {
  const { clicked, y } = await run(dlg('Confirm transfer?', ['Yes', 'No']));
  assert.deepEqual(clicked, ['Yes']);
  assert.equal(y.halted, null);
});

test('yes matches Sim', async () => {
  const { clicked } = await run(dlg('Confirm transfer?', ['Sim', 'Não']));
  assert.deepEqual(clicked, ['Sim']);
});

test('stop rule halts without click', async () => {
  const { clicked, y } = await run(dlg('There are employees with status Dismissed. Continue?', ['Yes', 'No']));
  assert.deepEqual(clicked, []);
  assert.match(y.halted, /Dismissed/);
});

test('unknown dialog halts', async () => {
  const { clicked, y } = await run(dlg('Deseja apagar tudo?', ['Yes', 'No']));
  assert.deepEqual(clicked, []);
  assert.match(y.halted, /apagar/);
});

test('button missing → stop', async () => {
  const { clicked, y } = await run(dlg('Algo?', ['Yes', 'No']));
  assert.deepEqual(clicked, []);
  assert.ok(y.halted);
});

test("custom caption 'Prosseguir' clicked", async () => {
  const { clicked } = await run(dlg('Prosseguir agora?', ['Prosseguir', 'Cancelar']));
  assert.deepEqual(clicked, ['Prosseguir']);
});

test('page dialogs with grids are ignored', async () => {
  const { clicked, y } = await run(`<wa-dialog title="Transfers"><span>Filtrar?</span><wa-tmsselbr></wa-tmsselbr><wa-button caption="Confirm"></wa-button></wa-dialog>`);
  assert.deepEqual(clicked, []);
  assert.equal(y.halted, null);
});

test('resume clears halt and clicks after rule change is not needed', async () => {
  const { p, y } = await run(dlg('Deseja apagar tudo?', ['Yes', 'No']));
  assert.ok(y.halted);
  p.win.document.querySelector('wa-dialog').remove();
  y.resume();
  await sleep(700);
  assert.equal(y.halted, null);
});

test('prompt that is not a wa-dialog is still handled', async () => {
  const { clicked } = await run('<div class="msg"><span>Confirm transfer?</span><wa-button caption="Yes"></wa-button><wa-button caption="No"></wa-button></div>');
  assert.deepEqual(clicked, ['Yes']);
});

test('print dialog and progress box are left alone', async () => {
  const { clicked, y } = await run(dlg('Imprimir relatório?', ['OK', 'Cancel', 'Param.']) + dlg('Preparing files for transfer. Wait?', ['Cancel']));
  assert.deepEqual(clicked, []);
  assert.equal(y.halted, null);
});
