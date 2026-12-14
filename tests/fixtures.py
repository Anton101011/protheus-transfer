"""测试用的假名单（不含真实数据）。"""
from pathlib import Path

import openpyxl

HEADER = ['Matricula', 'CPF', 'Nome completo', 'Filial PARA', 'Centro de custo PARA']


def make_people(n):
    return [{'row': i + 2, 'reg': f'{900000 + i}', 'cpf': f'{10000000000 + i}', 'name': f'PESSOA TESTE {i}',
             'fil': '0117', 'cc': '316111'} for i in range(n)]


def make_xlsx(path: Path, n: int) -> Path:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(HEADER)
    for p in make_people(n):
        ws.append([p['reg'], p['cpf'], p['name'], p['fil'], p['cc']])
    wb.save(path)
    return path
