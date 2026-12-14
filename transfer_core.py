"""Transfers 桌面工具的核心：读名单（Excel 文件或粘贴的表格）→ 20 人一组 → 校验 → 生成脚本 → 结果写回 Excel。"""
import csv
import io
import json
import re
import sys
from datetime import datetime
from pathlib import Path

import openpyxl
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

import settings

HERE = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent))   # 打包成 exe 后，JS 模板在临时解压目录
SIZE = 20
NEED = {'reg': 'Matricula', 'cpf': 'CPF', 'name': 'Nome…', 'fil': 'Filial PARA', 'cc': 'Centro de custo PARA'}
OUT_COLS = ['组号 · Grupo', '执行结果 · Execução', '核查结果 · Conferência', '核查依据 · Evidência', '核查时间 · Data da conferência']
# 主页面搜工号会同时出来新网点(0117)和旧网点(01C3)两条记录；有新网点那条就按它判断（含成本中心）。
# 只有旧网点记录时看旧记录的图例：br_pink = 已转出（但没找到新记录，要确认）；br_verde = 正常在职 = 没转
DEFAULT_LEGEND = {'verde': '❌未转岗（只有原网点，在职）', 'vermelho': '➖已离职，不用转',
                  'amarelo': '❌未转岗（只有原网点，离岗/休假）', 'pink': '⚠已转出但没找到新网点记录'}
# 顺序有用：先看有没有在用的记录（绿/红/黄），都没有才看粉色。例：某人有 0192 粉色（以前转出过）+ 01C3 绿色 → 未转
FILL = {'✅': 'C6EFCE', '➖': 'D9D9D9', '⚠': 'FFC7CE', '❌': 'FFC7CE', '❓': 'FFEB9C'}
DISMISSED = '➖已离职，不用转'


def vstatus(s):
    """规则：只有原网点记录、且是离职（红色图例 br_vermelho）→ 不用转。旧核查结果（❌已离职 / ❓待判断+红色）也按这个改"""
    v, ev = s.get('verify') or '未查', (s.get('evidence') or '').lower()
    if v.startswith(('✅', '⚠成本中心', '➖')) or v in ('未查', '❓没搜到'):
        return v
    if 'vermelho' in ev and 'verde' not in ev and 'amarelo' not in ev:
        return DISMISSED
    return v


def _find_cols(h):
    h = [str(x or '').strip() for x in h]
    low = [x.lower() for x in h]
    c = {}
    for k, name in [('reg', 'matricula'), ('cpf', 'cpf'), ('fil', 'filial para'), ('cc', 'centro de custo para')]:
        if name in low:
            c[k] = low.index(name)
    c['name'] = next((i for i, x in enumerate(low) if x.startswith('nome')), None)
    miss = [NEED[k] for k in NEED if c.get(k) is None]
    if miss:
        raise ValueError(f'表头缺少：{"、".join(miss)}\n现有表头：{" | ".join(x for x in h if x)}')
    return c


def _people(header, body):
    """body: [(excel 行号, 行值)] → 人员列表"""
    c = _find_cols(header)
    out = []
    for n, r in body:
        r = list(r) + [None] * (len(header) - len(r))
        if not str(r[c['reg']] or '').strip():
            continue
        out.append({
            'row': n,
            'reg': ''.join(ch for ch in str(r[c['reg']]).strip().split('.')[0] if ch.isdigit()).zfill(6),
            'cpf': ''.join(ch for ch in str(r[c['cpf']] or '') if ch.isdigit()).zfill(11),
            'name': ' '.join(str(r[c['name']] or '').split()),
            'fil': str(r[c['fil']] or '').strip().split('.')[0].zfill(4),
            'cc': str(r[c['cc']] or '').strip().split('.')[0],
        })
    return out


def load_xlsx(path, start=2):
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).active
    rows = list(ws.iter_rows(values_only=True))
    return _people(rows[0], [(n, r) for n, r in enumerate(rows[1:], 2) if n >= start])


def load_pasted(text):
    """从 Excel 复制的表格（制表符分隔，第一行是表头）。行号按粘贴顺序记为 2, 3, …"""
    # Excel 复制时，含制表符/换行的格子会加引号，用 csv 解析才不会错列
    rows = [r for r in csv.reader(io.StringIO(text.replace('\r\n', '\n')), delimiter='\t') if any(x.strip() for x in r)]
    if len(rows) < 2:
        raise ValueError('剪贴板里没有表格（要连表头一起复制）')
    people = _people(rows[0], list(enumerate(rows[1:], 2)))
    for p in people:
        p['raw'] = rows[p['row'] - 1]   # 写回时原样还原这一行
    return rows[0], people


def split(people):
    return [people[i:i + SIZE] for i in range(0, len(people), SIZE)]


def check(people):
    """返回问题列表（字符串）。空 = 全部通过"""
    bad = []
    seen_r, seen_c = {}, {}
    for p in people:
        w = f"第{p['row']}行 {p['reg']} {p['name'][:25]}"
        if len(p['reg']) != 6:
            bad.append(f'{w}：工号不是 6 位')
        if len(p['cpf']) != 11 or p['cpf'] == '0' * 11:
            bad.append(f'{w}：CPF 不是 11 位')
        if not p['fil'].strip('0') or not p['cc']:
            bad.append(f'{w}：Filial PARA 或 Centro de custo PARA 为空')
        if p['reg'] in seen_r:
            bad.append(f'{w}：工号和第{seen_r[p["reg"]]}行重复')
        if p['cpf'] in seen_c:
            bad.append(f'{w}：CPF 和第{seen_c[p["cpf"]]}行重复')
        seen_r.setdefault(p['reg'], p['row'])
        seen_c.setdefault(p['cpf'], p['row'])
    return bad


def line(p):
    return f"{p['row']}  {p['reg']}  {p['name']}  {p['cc']}"


def filter_expr(grp):
    return '\n'.join(f"SRA->RA_CIC =='{p['cpf']}'" + (' .OR.' if i < len(grp) - 1 else '') for i, p in enumerate(grp)) + '\n'


def _t(name):
    return (HERE / name).read_text(encoding='utf-8')


def _common(cfg, lang):
    return (_t('common.js').replace("/*__LANG__*/'pt'", json.dumps(lang))
            .replace('/*__CFG__*/{}', json.dumps(cfg, ensure_ascii=False, indent=1)))


def run_script(g, grp, skip=(), cfg=None, lang='pt'):
    cfg = settings._fix(cfg or settings.DEFAULT)
    errs = settings.validate(cfg)
    if errs:
        raise ValueError('\n'.join(errs))
    lst = {p['reg']: line(p) for p in grp}
    mp = {p['reg']: [p['fil'], p['cc']] for p in grp}
    head = (f"// ===== 第{g}组 — Excel 第{grp[0]['row']}-{grp[-1]['row']}行 — {len(grp)}人 — 第一个: {grp[0]['reg']} {grp[0]['name'][:30]}"
            f" — 生成于 {datetime.now():%Y-%m-%d %H:%M}\n")
    tick = _t('tick_template.js').replace('/*__LIST__*/{}', json.dumps(lst, ensure_ascii=False)).replace('/*__GROUP__*/0', str(g))
    fill = _t('fill_template.js').replace('/*__MAP__*/{}', json.dumps(mp, ensure_ascii=False))
    auto = f"\nawait __run.start({{ skip: {json.dumps(list(skip))} }});\n"
    return head + '\n'.join([_common(cfg, lang), tick, _t('go.js'), fill, _t('autoyes.js'), _t('submit.js'), _t('run.js')]) + auto


def verify_script(people, groups_of, legend=None, lang='pt'):
    data = {p['reg']: [p['fil'], p['cc'], groups_of[p['reg']], line(p)] for p in people}
    return _common({}, lang) + '\n' + (_t('verify_template.js').replace('/*__PEOPLE__*/{}', json.dumps(data, ensure_ascii=False))
            .replace('/*__LEGEND__*/{}', json.dumps(legend or DEFAULT_LEGEND, ensure_ascii=False)))


def merge_result(state, text):
    """把控制台复制出来的 JSON（__run.json() 或 __v.json()）合并进 state。返回说明文字"""
    obj = json.loads(text)
    kind, data = obj.get('kind'), obj.get('data') or {}
    st = state.setdefault('status', {})
    if kind == 'transfer_run':
        n = 0
        for g, r in data.items():
            when = r.get('end') or r.get('start', '')
            pend = set(r.get('pending') or [])
            for reg in r.get('done') or []:
                st.setdefault(reg, {})['exec'] = f"已提交 第{g}组 {when}" + ('；pending approval（待审批数据不会转）' if reg in pend else '')
                n += 1
            failed = {f['reg']: f['detail'] for f in r.get('failed') or []}
            for reg in r.get('skip') or []:
                st.setdefault(reg, {})['exec'] = f"未提交（第{g}组排除）" + (f"：{failed[reg]}" if reg in failed else '')
        return f'执行记录 · Execução: {len(data)} 组 · grupos, {n} 人已提交 · enviados'
    if kind == 'transfer_verify':
        for reg, v in data.items():
            st.setdefault(reg, {}).update(verify=v['status'], evidence=v.get('detail', ''), vtime=v.get('time', ''))
        return f'核查结果 · Conferência: {len(data)} 人 · pessoas'
    raise ValueError('不认识的内容 · Conteúdo não reconhecido')


def write_excel(state, out):
    """把状态写到 out（xlsx）。源是文件：复制原表再加列；源是粘贴：新建表"""
    st, gof = state.get('status', {}), state['groups_of']
    if state.get('src'):
        wb = openpyxl.load_workbook(state['src'])
        ws = wb.active
        h = [str(c.value or '').strip() for c in ws[1]]
        regc = [x.lower() for x in h].index('matricula') + 1
        rowmap = {}
        for r in range(2, ws.max_row + 1):
            v = ws.cell(r, regc).value
            if v is not None and str(v).strip():
                rowmap[''.join(ch for ch in str(v).strip().split('.')[0] if ch.isdigit()).zfill(6)] = r
    else:
        wb = openpyxl.Workbook()
        ws = wb.active
        h = state['header']
        ws.append(h)
        rowmap = {}
        for p in state['people']:
            ws.append(p.get('raw') or [])
            rowmap[p['reg']] = ws.max_row
    # 已有状态列就覆盖；没有就放在最后一个非空表头后面
    base = next((i + 1 for i, x in enumerate(h) if x == OUT_COLS[0]), max(i + 1 for i, x in enumerate(h) if x) + 1)
    for j, name in enumerate(OUT_COLS):
        c = ws.cell(1, base + j, name)
        c.font = Font(bold=True)
    for p in state['people']:
        r = rowmap.get(p['reg'])
        if not r:
            continue
        s = st.get(p['reg'], {})
        vals = [gof[p['reg']], bi_exec(s.get('exec', '')), bi_verify(vstatus(s)), bi_evid(s.get('evidence', '')), s.get('vtime', '')]
        for j, v in enumerate(vals):
            ws.cell(r, base + j, v)
        color = next((c for k, c in FILL.items() if str(vals[2]).startswith(k)), None)
        if color:
            ws.cell(r, base + 2).fill = PatternFill('solid', fgColor=color)
    last = get_column_letter(base + len(OUT_COLS) - 1)
    ws.auto_filter.ref = f'A1:{last}{max(rowmap.values(), default=1)}'
    write_summary(wb, state)
    wb.save(out)


# 中文状态 → 葡语（导出 Excel 用“中文 · Português”）
PT = [
    ('✅已转岗（成本中心未核）', 'Transferido (centro de custo não conferido)'),
    ('✅已转岗（图例:已转出）', 'Transferido'),
    ('✅已转岗', 'Transferido'),
    ('⚠成本中心不符', 'Centro de custo divergente'),
    ('⚠已转出但没找到新网点记录', 'Baixado na origem, sem registro na filial nova'),
    ('❌未转岗（只有原网点，在职）', 'Não transferido (só filial de origem, ativo)'),
    ('➖已离职，不用转', 'Desligado, não precisa transferir'),
    ('❌未转岗（只有原网点，离岗/休假）', 'Não transferido (só filial de origem, afastado/férias)'),
    ('❌未转岗', 'Não transferido'),
    ('❓没搜到', 'Não encontrado'),
    ('❓待判断', 'A verificar'),
    ('未查', 'Não verificado'),
]


def bi_verify(v):
    v = v or '未查'
    return next((f'{zh} · {pt}' for zh, pt in PT if v == zh), next((f'{v} · {pt}' for zh, pt in PT if v.startswith(zh)), v))


def bi_exec(v):
    if not v:
        return ''
    m = re.match(r'已提交 第(\d+)组 (.*?)(；pending approval.*)?$', v)
    if m:
        out = f'已提交 · Enviado — G{m[1]} {m[2]}'
        return out + ('；pending approval（待审批数据不会转 · dados pendentes de aprovação não transferidos）' if m[3] else '')
    m = re.match(r'未提交（第(\d+)组排除）(：.*)?$', v)
    if m:
        return f'未提交（排除）· Não enviado (excluído) — G{m[1]}' + (m[2] or '')
    return v


def bi_evid(v):
    return (v or '').replace('图例:', 'Legenda:').replace('应为:', 'esperado:')


def kind(v):
    """核查结果 → 汇总分类"""
    v = v or '未查'
    return '✅已转岗' if v.startswith('✅') else '➖离职不用转' if v.startswith('➖') else '❌未转岗' if v.startswith('❌') else '未查' if v == '未查' else '⚠/❓待确认'


SUM_COLS = ['人数', '已提交', '✅已转岗', '➖离职不用转', '❌未转岗', '⚠/❓待确认', '未查']
SUM_PT = {'人数': '人数 · Total', '已提交': '已提交 · Enviados', '✅已转岗': '✅已转岗 · Transferidos',
          '➖离职不用转': '➖离职不用转 · Desligados (não transferir)',
          '❌未转岗': '❌未转岗 · Não transferidos', '⚠/❓待确认': '⚠/❓待确认 · A verificar', '未查': '未查 · Não verificados'}


NOTES = [
    '1. ✅已转岗：系统里有新网点记录，成本中心一致 · Transferido: existe registro na filial nova com o centro de custo correto',
    '2. ➖离职不用转：系统里只有原网点记录，且状态是离职（红色图例）→ 按规定不用调动，算已完成 · '
    'Desligado (legenda vermelha), só na filial de origem → não precisa transferir; conta como concluído',
    '3. ❌未转岗：只有原网点记录，且在职或离岗/休假 → 仍需调动 · Não transferido: só na filial de origem, ativo ou afastado/férias → ainda precisa transferir',
    '4. ⚠/❓待确认：成本中心不符、没搜到等，需人工确认 · A verificar: centro de custo divergente, não encontrado etc.',
    '5. 完成率 = (✅已转岗 + ➖离职不用转) ÷ 人数 · % concluído = (Transferidos + Desligados) ÷ Total',
]


def summarize(state):
    """[(组号, Excel行, {SUM_COLS 计数})]，以及没转成功/待确认的人"""
    st, out, bad = state.get('status', {}), {}, []
    for p in state['people']:
        g = state['groups_of'][p['reg']]
        s = st.get(p['reg'], {})
        c = out.setdefault(g, {'rows': [p['row'], p['row']], **{k: 0 for k in SUM_COLS}})
        c['rows'][1] = p['row']
        c['人数'] += 1
        c['已提交'] += s.get('exec', '').startswith('已提交')
        k = kind(vstatus(s))
        c[k] += 1
        if k in ('❌未转岗', '⚠/❓待确认'):
            bad.append((g, p, s))
    return out, bad


def write_summary(wb, state):
    name = '汇总 · Resumo'
    if name in wb.sheetnames:
        del wb[name]
    ws = wb.create_sheet(name, 0)
    groups, bad = summarize(state)
    bold = Font(bold=True)
    # 没有一键脚本的执行记录（手动做的）时，不显示“已提交”列，免得全是 0 误导
    cols = [k for k in SUM_COLS if k != '已提交' or any(c['已提交'] for c in groups.values())]
    has_exec = '已提交' in cols
    ws.append([f"调动核查汇总 · Resumo da conferência de transferências — 生成时间 · Gerado em {datetime.now():%d/%m/%Y %H:%M}"])
    ws[1][0].font = Font(bold=True, size=13)
    ws.append(['按组统计 · Por grupo（每组 20 人 · 20 por grupo；核查 = 系统逐个工号搜索新网点记录和成本中心 · '
               'conferência = busca de cada matrícula no sistema, filial nova e centro de custo）'])
    ws.append([])
    ws.append(['说明 · Observações'])
    ws[ws.max_row][0].font = bold
    for t in NOTES:
        ws.append([t])
    ws.append([])
    ws.append(['组号 · Grupo', 'Excel 行 · Linhas', *[SUM_PT[k] for k in cols], '完成率 · % concluído'])
    hdr = ws.max_row
    for c in ws[hdr]:
        c.font = bold
    tot = {k: 0 for k in SUM_COLS}
    for g, c in sorted(groups.items()):
        ws.append([f'G{g}', f"{c['rows'][0]}-{c['rows'][1]}", *[c[k] for k in cols], f"{(c['✅已转岗'] + c['➖离职不用转']) / c['人数']:.0%}"])
        for k in SUM_COLS:
            tot[k] += c[k]
    ws.append(['合计 · Total', '', *[tot[k] for k in cols], f"{(tot['✅已转岗'] + tot['➖离职不用转']) / max(tot['人数'], 1):.0%}"])
    for c in ws[ws.max_row]:
        c.font = bold
    for r in ws.iter_rows(min_row=hdr + 1, max_row=ws.max_row):
        for c, k in zip(r[2:2 + len(cols)], cols):
            if c.value and k in ('❌未转岗', '⚠/❓待确认'):
                c.fill = PatternFill('solid', fgColor=FILL['❌' if k == '❌未转岗' else '❓'])
            elif c.value and k in ('✅已转岗', '➖离职不用转'):
                c.fill = PatternFill('solid', fgColor=FILL[k[0]])
    ws.append([])
    ws.append([f'没转成功 / 待确认的人（{len(bad)} 人）· Não transferidos / a verificar ({len(bad)} pessoas)'])
    ws[ws.max_row][0].font = bold
    ws.append(['组号 · Grupo', 'Excel 行 · Linha', '工号 · Matrícula', '姓名 · Nome', '新网点 · Filial nova', '新CC · CC novo',
               *(['执行结果 · Execução'] if has_exec else []), '核查结果 · Conferência', '核查依据 · Evidência'])
    for c in ws[ws.max_row]:
        c.font = bold
    for g, p, s in bad:
        ws.append([f'G{g}', p['row'], p['reg'], p['name'], p['fil'], p['cc'], *([bi_exec(s.get('exec', ''))] if has_exec else []),
                   bi_verify(vstatus(s)), bi_evid(s.get('evidence', ''))])
        ws.cell(ws.max_row, 8 if has_exec else 7).fill = PatternFill('solid', fgColor=FILL['❌' if vstatus(s).startswith('❌') else '❓'])
    for col, w in zip('ABCDEFGHI', [14, 14, 14, 36, 16, 16, *([40] if has_exec else []), 48, 52]):
        ws.column_dimensions[col].width = w


# ---------- 补做 · Refazer ----------
REDO_KINDS = ['❌在职', '❌离岗休假', '⚠成本中心不符', '❓待确认', '➖离职']


def redo_candidates(state):
    """按核查结论分类可以补做的人（✅ 和未查的不在里面）"""
    out = {k: [] for k in REDO_KINDS}
    for p in state['people']:
        v = vstatus(state.get('status', {}).get(p['reg'], {}))
        k = (('❌离岗休假' if '离岗' in v else '❌在职') if v.startswith('❌') else '⚠成本中心不符' if v.startswith('⚠成本中心')
             else '➖离职' if v.startswith('➖') else '❓待确认' if v.startswith(('⚠', '❓')) else None)
        if k:
            out[k].append(p)
    return {k: v for k, v in out.items() if v}


def make_redo_groups(state, people):
    """补做的人按 20 人一组，组号接在原组和已有补做组后面。返回新组号"""
    rg = state.setdefault('redo_groups', {})
    n = max([*state['groups_of'].values(), *map(int, rg), 0])
    new = []
    for grp in split(people):
        n += 1
        rg[str(n)] = [p['reg'] for p in grp]
        new.append(n)
    return new


def group_people(state, g):
    rg = state.get('redo_groups', {})
    if str(g) in rg:
        by = {p['reg']: p for p in state['people']}
        return [by[r] for r in rg[str(g)] if r in by]
    return [p for p in state['people'] if state['groups_of'][p['reg']] == g]
