// 测试用：把模板拼起来，在 jsdom 里执行，收集 console 输出
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

const ROOT = new URL('../../', import.meta.url);
export const read = (f) => readFileSync(new URL(f, ROOT), 'utf8');

export function bundle({ lang = 'pt', cfg = {}, files = ['tick_template.js', 'go.js', 'fill_template.js', 'autoyes.js', 'submit.js', 'run.js'] } = {}) {
  const common = read('common.js').replace("/*__LANG__*/'pt'", JSON.stringify(lang)).replace('/*__CFG__*/{}', JSON.stringify(cfg));
  const body = files.map((f) => read(f).replace('/*__LIST__*/{}', '{"123456":"2  123456  TESTE  316111"}')
    .replace('/*__GROUP__*/0', '1').replace('/*__MAP__*/{}', '{"123456":["0117","316111"]}')
    .replace('/*__PEOPLE__*/{}', '{"123456":["0117","316111",1,"2  123456  TESTE  316111"]}').replace('/*__LEGEND__*/{}', '{}'));
  return [common, ...body].join('\n');
}

const doms = [];
export const closeAll = () => doms.splice(0).forEach((d) => d.window.close());

export function page(html = '<body></body>') {
  const logs = [];
  const vc = new VirtualConsole();
  vc.on('log', (...a) => logs.push(a.map(String).join(' ')));
  vc.on('jsdomError', (e) => logs.push('JSDOMERROR ' + e.message));
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc, url: 'https://example.test/' });
  doms.push(dom);
  // jsdom 没有布局：让所有元素都“看得见”
  dom.window.eval(`Element.prototype.getBoundingClientRect = function () { return { top: 10, left: 10, right: 110, bottom: 30, width: 100, height: 20 }; };`);
  return { dom, win: dom.window, logs, run: (code) => dom.window.eval(code) };
}
