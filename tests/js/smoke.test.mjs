import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bundle, page, closeAll } from './helpers.mjs';

after(closeAll);

test('all modules load', () => {
  const p = page();
  p.run(bundle());
  for (const k of ['__c', '__t', '__go', '__f', '__y', '__sub', '__run']) assert.ok(p.win[k], k);
  assert.ok(!p.logs.some((l) => l.startsWith('JSDOMERROR')), p.logs.join('\n'));
});

test('verify loads', () => {
  const p = page();
  p.run(bundle({ files: ['verify_template.js'] }));
  assert.ok(p.win.__v);
});

test('language zh', () => {
  const p = page();
  p.run(bundle({ lang: 'zh' }));
  assert.ok(p.logs.some((l) => l.includes('[run]') && l.includes('已加载')), p.logs.join('\n'));
});

test('language pt', () => {
  const p = page();
  p.run(bundle({ lang: 'pt' }));
  assert.ok(p.logs.some((l) => l.includes('[run]') && l.includes('carregado')), p.logs.join('\n'));
  assert.ok(!p.logs.some((l) => /[一-鿿]/.test(l)), '葡语模式下不应有中文：\n' + p.logs.filter((l) => /[一-鿿]/.test(l)).join('\n'));
});
