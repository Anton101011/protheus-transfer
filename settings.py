"""配置 · Configuração：语言、弹窗规则、流程步骤。存在 %APPDATA%\\ProtheusTransfer\\settings.json。"""
import copy
import json
import os
import re
from pathlib import Path

FILE = Path(os.environ.get('APPDATA') or Path.home()) / 'ProtheusTransfer' / 'settings.json'

# 动作：前 6 个是按钮（英文/葡语界面都认，例如 yes = Yes 或 Sim），stop = 停下问我；也可以填按钮上的原文
ACTIONS = ['yes', 'no', 'continue', 'ok', 'confirm', 'cancel', 'stop']
STEPS = ['tick', 'confirm_sel', 'fill', 'retry', 'submit', 'top', 'print_ok', 'exit']

DEFAULT = {
    'lang': 'pt',
    'rules': [
        {'re': r'Confirm transfer\?|Confirma(r)? (a )?transfer[eê]ncia', 'action': 'yes',
         'zh': 'Confirm transfer?（确认调动，不可撤销）', 'pt': 'Confirmar transferência (irreversível)'},
        {'re': r'employees with status Dismissed\.?\s*Continue\?|funcion[aá]rios? com situa[cç][aã]o demitid', 'action': 'stop',
         'zh': '有离职(Dismissed)员工，是否继续', 'pt': 'Há funcionários demitidos; continuar?'},
        {'re': r'pending approval|aprova[cç][aã]o pendente|pendentes? de aprova', 'action': 'yes',
         'zh': 'pending approval（待审批数据不会转）', 'pt': 'Aprovação pendente (dados pendentes não são transferidos)'},
        {'re': r'NCC.*fornecedores.*atualizar', 'action': 'yes',
         'zh': 'NCC 供应商代码不一致 → 更新', 'pt': 'NCC fornecedores → atualizar'},
    ],
    'steps': {k: ('manual' if k == 'top' else 'auto') for k in STEPS},
}


def _fix(cfg):
    out = copy.deepcopy(DEFAULT)
    if cfg.get('lang') in ('pt', 'zh'):
        out['lang'] = cfg['lang']
    if isinstance(cfg.get('rules'), list):
        out['rules'] = [{k: str(r.get(k, '')) for k in ('re', 'action', 'zh', 'pt')} for r in cfg['rules'] if isinstance(r, dict)]
    for k, v in (cfg.get('steps') or {}).items():
        if k in out['steps'] and v in ('auto', 'manual'):
            out['steps'][k] = v
    out['steps']['top'] = 'manual'   # Transfer of Processes 永远人工
    return out


def load(path=None):
    path = Path(path or FILE)
    if not path.exists():
        return copy.deepcopy(DEFAULT)
    try:
        return _fix(json.loads(path.read_text(encoding='utf-8')))
    except (ValueError, AttributeError):
        path.replace(path.with_name(path.name + '.bak'))
        return copy.deepcopy(DEFAULT)


def save(cfg, path=None):
    path = Path(path or FILE)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(_fix(cfg), ensure_ascii=False, indent=1), encoding='utf-8')


def export_rules(cfg, path):
    Path(path).write_text(json.dumps(cfg['rules'], ensure_ascii=False, indent=1), encoding='utf-8')


def import_rules(path):
    return _fix({'rules': json.loads(Path(path).read_text(encoding='utf-8'))})['rules']


def validate(cfg):
    """返回问题列表（中文 · 葡语），空 = 没问题"""
    errs = []
    for i, r in enumerate(cfg['rules'], 1):
        try:
            re.compile(r['re'])
        except re.error as e:
            errs.append(f'第 {i} 条规则关键字不是合法正则 · Regra {i}: expressão inválida ({e})')
        if not r['re'].strip() or not r['action'].strip():
            errs.append(f'第 {i} 条规则关键字或动作为空 · Regra {i}: palavra-chave ou ação vazia')
    return errs
