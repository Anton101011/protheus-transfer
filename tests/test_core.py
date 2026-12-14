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


# ---------- v2：配置、补做 ----------
import copy
import subprocess

import pytest

import settings


def test_bad_regex_rejected():
    cfg = copy.deepcopy(settings.DEFAULT)
    cfg['rules'].append({'re': '(', 'action': 'yes', 'zh': 'x', 'pt': 'x'})
    with pytest.raises(ValueError, match='5'):
        core.run_script(1, make_people(3), cfg=cfg)


def test_run_script_embeds_cfg_lang(tmp_path):
    js = core.run_script(1, make_people(3), cfg=settings.DEFAULT, lang='zh')
    assert "const LANG = \"zh\"" in js and '"action": "stop"' in js and '"top": "manual"' in js
    f = tmp_path / 'g.js'
    f.write_text(js, encoding='utf-8')
    subprocess.run(['node', '--check', str(f)], check=True)
    assert 'const LANG = "pt"' in core.verify_script(make_people(2), {p['reg']: 1 for p in make_people(2)})


def _st(n=4):
    ps = make_people(n)
    return {'people': ps, 'groups_of': {p['reg']: 1 for p in ps}, 'status': {}}


def test_redo_candidates():
    st = _st(6)
    r = [p['reg'] for p in st['people']]
    st['status'] = {r[0]: {'verify': '✅已转岗'}, r[1]: {'verify': '❌未转岗（只有原网点，在职）'},
                    r[2]: {'verify': '❌未转岗（只有原网点，离岗/休假）'}, r[3]: {'verify': '➖已离职，不用转'},
                    r[4]: {'verify': '⚠成本中心不符'}, r[5]: {'verify': '❓没搜到'}}
    c = core.redo_candidates(st)
    got = {k: [p['reg'] for p in v] for k, v in c.items()}
    assert got == {'❌在职': [r[1]], '❌离岗休假': [r[2]], '⚠成本中心不符': [r[4]], '❓待确认': [r[5]], '➖离职': [r[3]]}


def test_make_redo_groups_numbering():
    ps = make_people(280)
    st = {'people': ps, 'groups_of': {p['reg']: i // 20 + 1 for i, p in enumerate(ps)}, 'status': {}}
    assert core.make_redo_groups(st, ps[:42]) == [15, 16, 17]
    assert [len(st['redo_groups'][str(g)]) for g in (15, 16, 17)] == [20, 20, 2]
    assert core.make_redo_groups(st, ps[42:43]) == [18]
    assert [p['reg'] for p in core.group_people(st, 16)] == [p['reg'] for p in ps[20:40]]


def test_old_state_without_redo():
    st = _st(4)
    assert 'redo_groups' not in st
    assert len(core.group_people(st, 1)) == 4
    assert core.make_redo_groups(st, st['people'][:1]) == [2]
