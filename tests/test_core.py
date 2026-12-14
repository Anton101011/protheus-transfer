import openpyxl

import transfer_core as core
from fixtures import make_people, make_xlsx


def test_load_xlsx(tmp_path):
    ps = core.load_xlsx(make_xlsx(tmp_path / 'a.xlsx', 25))
    assert len(ps) == 25
    assert all(len(p['reg']) == 6 and len(p['cpf']) == 11 for p in ps)


def test_split_sizes():
    assert [len(g) for g in core.split(make_people(45))] == [20, 20, 5]


def test_check_dup_reg():
    ps = make_people(3)
    ps[2]['reg'] = ps[0]['reg']
    assert any('重复' in x for x in core.check(ps))


def test_vstatus_dismissed():
    assert core.vstatus({'verify': '❓待判断', 'evidence': '01C3 图例:br_vermelho_mdi'}) == '➖已离职，不用转'


def test_vstatus_green_wins():
    s = {'verify': '❌未转岗（只有原网点，在职）', 'evidence': '0192 图例:br_vermelho_mdi ; 01C3 图例:br_verde_mdi'}
    assert core.vstatus(s) == s['verify']


def _state(src, n):
    ps = core.load_xlsx(src)
    gs = core.split(ps)
    return {'stem': 't', 'src': str(src), 'header': None, 'start': 2, 'people': ps,
            'groups_of': {p['reg']: g for g, grp in enumerate(gs, 1) for p in grp}, 'status': {}, 'bad': []}


def test_write_excel_roundtrip(tmp_path):
    st = _state(make_xlsx(tmp_path / 'a.xlsx', 5), 5)
    st['status'][st['people'][0]['reg']] = {'verify': '✅已转岗', 'evidence': 'x'}
    out = tmp_path / 'o.xlsx'
    core.write_excel(st, out)
    wb = openpyxl.load_workbook(out)
    assert wb.sheetnames[0] == '汇总 · Resumo'
    assert '核查结果 · Conferência' in [c.value for c in wb[wb.sheetnames[1]][1]]
