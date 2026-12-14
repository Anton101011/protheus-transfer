"""使用说明书 · Manual de uso：程序「说明」页显示当前语言；导出 Word 时葡语在前、中文在后。
每节 = (标题, [段落文字 或 表格（行的列表，第一行是表头）])"""
from pathlib import Path

import docx

MANUAL = {
    'pt': [
        ('1. O que esta ferramenta faz', [
            'Automatiza as transferências em lote do Protheus (Personnel Management → Transfers, GPEA180) a partir de uma lista Excel: '
            'divide em grupos de 20, gera o filtro e um script que marca, preenche e confirma, confere pessoa por pessoa se a transferência '
            'deu certo e grava o resultado no Excel (com resumo em chinês e português).',
            'O script roda no console do Chrome (F12). Ele nunca clica em janelas que não conhece: para e explica o que fazer.',
        ]),
        ('2. Preparação', [
            'A lista Excel precisa das colunas: Matricula, CPF, Nome…, Filial PARA, Centro de custo PARA.',
            'Clique em "Escolher Excel…" (ou copie a tabela inteira com cabeçalho e clique em "Colar tabela"). '
            'O programa valida matrícula (6 dígitos), CPF (11 dígitos), filial/CC preenchidos e duplicados.',
            'Os arquivos de cada grupo ficam em Área de trabalho\\Transfer_<nome da lista>\\.',
            'Primeira vez: o Windows pode mostrar "O Windows protegeu o computador" (o programa não tem assinatura digital). '
            'Clique em "Mais informações" → "Executar assim mesmo".',
        ]),
        ('3. Cada grupo, passo a passo', [
            '① Selecione o grupo → "Copiar filtro" → no Protheus, Transfers, cole na expressão de filtro e abra a tela de seleção.',
            '② "Copiar script completo" → Chrome F12 → Console → Ctrl+V → Enter. O script começa sozinho: '
            'marca → Confirm → confere a quantidade → preenche Branch/CC/Dep./Process → se alguém der erro, Cancel, exclui e recomeça → Confirm → pop-ups → relatório → Exit.',
            '③ Transfer of Processes: o script PARA e espera. Preencha Period To / Payment Nr. To e clique em Confirm; o script continua sozinho.',
            '④ No fim: copy(__run.json()) no console → "Colar resultado → gravar no Excel" no programa.',
            'Para excluir alguém do grupo, preencha "Excluir matrículas" antes de copiar o script.',
        ]),
        ('4. Confirm ou Cancel: o que clicar em cada tela', [
            [['Tela / janela', 'Normal', 'Quando clicar no outro'],
             ['Seleção (Transfers)', 'Confirm (o script clica) → Transfer Data', 'Quantidade errada ou marcou errado → o script para; clique em Cancel e refaça o filtro'],
             ['Transfer Data', 'Tudo preenchido sem erro → Confirm', 'Alguém deu erro → Esc + Cancel (o sistema desmarca tudo); exclua a pessoa e marque de novo'],
             ['Confirm transfer? (irreversível)', 'Yes', 'Lista ou dados errados → No (decisão sua; o script nunca clica No sozinho)'],
             ['Dismissed. Continue?', 'Padrão: o script PARA e pergunta. Desligados não precisam ser transferidos', 'Transferir mesmo assim: Yes e rode __y.resume(). Não transferir: No e rode __run.stop() (depois refaça o grupo excluindo essa pessoa)'],
             ['pending approval… Continue?', 'Yes (os dados pendentes de aprovação não são transferidos)', ''],
             ['NCC fornecedores… atualizar?', 'Sim', ''],
             ['Preparing files… Wait', 'Espere sumir. NÃO clique em Cancel', ''],
             ['Transfer of Processes', 'Preencha Period To / Payment Nr. To → Confirm (sempre manual)', ''],
             ['Diálogo de impressão', 'OK', ''],
             ['Printing Manager', 'Veja o relatório → Exit', ''],
             ['Janela desconhecida', 'O script para. Tire um print, decida, e se for repetir, crie uma regra', '']],
        ]),
        ('5. Configuração: regras de pop-up e etapas', [
            'Aba "Configuração". Regras de pop-up: palavra-chave (expressão regular, sem diferenciar maiúsculas) → ação. '
            'Ações: yes (Yes/Sim), no (No/Não), continue (Continue/Continuar), ok, confirm, cancel, stop (parar e perguntar) '
            'ou o texto exato do botão. Janelas sem regra sempre param.',
            'Etapas: cada uma pode ser "automático" ou "aguardar você". Em "aguardar", o script explica o que clicar e continua '
            'sozinho quando detecta a próxima tela (ou rode __run.next()). Transfer of Processes é sempre manual.',
            'As regras podem ser exportadas/importadas (JSON) para toda a equipe usar a mesma configuração. '
            'Mudou a configuração? Copie o script de novo.',
            'Quando o script parar num pop-up: resolva na tela e rode __y.resume() no console.',
        ]),
        ('6. Como é decidido o resultado da conferência', [
            'Na tela principal de Transfers o script busca cada matrícula (o campo de busca precisa estar em Registration/Matrícula: clique em ||| à esquerda).',
            [['Resultado', 'Como é decidido'],
             ['✅ Transferido', 'Existe registro na Filial PARA e o centro de custo confere. Normalmente: filial nova bolinha verde, origem bolinha rosa (br_pink)'],
             ['➖ Desligado, não transferir', 'Só existe o registro na filial de origem e ele está desligado (bolinha vermelha, br_vermelho). Conta como concluído'],
             ['❌ Não transferido', 'Só existe o registro na filial de origem, ativo (br_verde) ou afastado/férias (br_amarelo). Precisa transferir'],
             ['⚠ Centro de custo divergente', 'Existe registro na filial nova, mas o CC é diferente do Excel'],
             ['❓ Não encontrado / a verificar', 'A busca não achou a matrícula, ou a legenda não é conhecida. Verificar manualmente']],
            'Ordem da legenda: primeiro verde/vermelho/amarelo (registro em uso), depois rosa. Ex.: rosa antigo + verde na origem = ❌.',
        ]),
        ('7. Conferência e gravação no Excel', [
            'Volte à tela principal de Transfers. "Copiar conferência" (grupos selecionados, todos, ou só as matrículas digitadas) → console → Ctrl+V → Enter.',
            'await __v.start({ limit: 3 }) para testar; depois await __v.start(). Quem já está ✅/➖ é pulado (redo: true confere todos de novo).',
            'No fim: copy(__v.json()) → "Colar resultado → gravar no Excel". O programa lê a área de transferência sozinho.',
        ]),
        ('8. Refazer', [
            '"Gerar grupos de refazer…": escolha as categorias (padrão: os dois ❌), acrescente ou exclua matrículas e confirme. '
            'Os novos grupos (ex.: G15, G16) aparecem na lista marcados "Refazer", com filtro e script. ✅ nunca entram.',
            '"Reconferir pendentes (⚠/❓)": gera a conferência só para essas pessoas antes de decidir.',
        ]),
        ('9. Quando o script para', [
            [['Mensagem', 'O que fazer'],
             ['A busca está por "…"', 'Clique em ||| à esquerda da busca e escolha Registration/Matrícula'],
             ['Ninguém foi marcado', 'Confira o filtro e se está na tela de seleção'],
             ['Quantidade não confere', 'Veja [go]: quem faltou/sobrou. Cancel e refaça'],
             ['Filtro perdido', 'Refaça o filtro e rode o comando mostrado (com skip)'],
             ['Janela desconhecida / regra stop', 'Resolva na tela e rode __y.resume()'],
             ['Erro no preenchimento', 'O script exclui a pessoa e recomeça (até 5 rodadas)']],
            'Não tire print entre copiar e colar: o print substitui a área de transferência.',
        ]),
        ('10. Colunas do Excel gerado', [
            [['Coluna', 'Conteúdo'],
             ['Resumo (1ª aba)', 'Por grupo: total, ✅, ➖, ❌, ⚠/❓, não conferidos, % concluído = (✅ + ➖) ÷ total; lista de pendentes; regras'],
             ['Grupo', 'Número do grupo de 20'],
             ['Execução', 'Enviado pelo script (data) ou excluído'],
             ['Conferência', 'Resultado (verde = transferido, cinza = desligado, vermelho = não transferido, amarelo = verificar)'],
             ['Evidência', 'Filial e legenda encontradas na busca'],
             ['Data da conferência', 'Quando foi conferido']],
        ]),
    ],
    'zh': [
        ('1. 这个工具做什么', [
            '按 Excel 名单批量做 Protheus 转岗（Personnel Management → Transfers，GPEA180）：自动 20 人一组，生成过滤器和一键脚本'
            '（勾选、填写、确认），逐个工号核查是否转成功，结果写回 Excel（带中葡双语汇总）。',
            '脚本在 Chrome 的控制台（F12）里运行。遇到不认识的弹窗绝不乱点，会停下来说明该怎么做。',
        ]),
        ('2. 准备工作', [
            '名单 Excel 需要这些列：Matricula、CPF、Nome…、Filial PARA、Centro de custo PARA。',
            '点「选择 Excel…」（或在 Excel 里连表头复制整张表，点「粘贴 Excel 表格」）。程序会校验工号 6 位、CPF 11 位、网点/成本中心不为空、没有重复。',
            '每组的文件放在 桌面\\Transfer_<名单名>\\。',
            '第一次打开时 Windows 可能提示「Windows 已保护你的电脑」（程序没有数字签名）：点「更多信息」→「仍要运行」。',
        ]),
        ('3. 每一组怎么做', [
            '① 选中一组 →「复制过滤器」→ Protheus Transfers 里粘贴到过滤表达式，进入勾选页。',
            '②「复制一键脚本」→ Chrome F12 → Console → Ctrl+V → 回车。脚本自动开始：勾选 → Confirm → 核对人数 → 填 Branch/CC/Dep./Process'
            ' → 有人报错就 Cancel、排除他、重来 → Confirm → 处理弹窗 → 报告 → Exit。',
            '③ Transfer of Processes：脚本会停下等你。手动填 Period To / Payment Nr. To，点 Confirm，脚本自动继续。',
            '④ 做完：控制台 copy(__run.json()) → 程序里点「粘贴结果 → 写回 Excel」。',
            '要排除某些人：复制一键脚本前，先在「排除工号」里填好。',
        ]),
        ('4. Confirm 还是 Cancel：每个页面点什么', [
            [['页面 / 弹窗', '正常情况', '什么情况点另一个'],
             ['勾选页 Transfers', 'Confirm（脚本点）→ 进入 Transfer Data', '人数不对或勾错 → 脚本停下；你点 Cancel，重新过滤'],
             ['Transfer Data', '全部填好、没报错 → Confirm', '有人报错 → Esc + Cancel（系统会清空勾选），排除这个人后重新勾'],
             ['Confirm transfer?（不可撤销）', 'Yes', '名单或数据不对 → No（你自己判断，脚本不会主动点 No）'],
             ['Dismissed. Continue?', '默认：脚本停下问你。离职的人不用转', '要转：点 Yes，再运行 __y.resume()。不转：点 No，运行 __run.stop()，之后排除这个人重做这一组'],
             ['pending approval… Continue?', 'Yes（待审批的 HR 数据不会一起转）', ''],
             ['NCC fornecedores… atualizar?', 'Sim', ''],
             ['Preparing files… Wait', '等它自己消失，别点 Cancel', ''],
             ['Transfer of Processes', '填 Period To / Payment Nr. To → Confirm（固定人工）', ''],
             ['打印对话框', 'OK', ''],
             ['Printing Manager', '看一眼报告 → Exit', ''],
             ['没见过的弹窗', '脚本停下。截图、判断；以后还会出现的话，加一条规则', '']],
        ]),
        ('5. 配置：弹窗规则和流程步骤', [
            '「配置」页。弹窗规则：关键字（正则，不区分大小写）→ 动作。动作：yes（Yes/Sim）、no（No/Não）、continue（Continue/Continuar）、'
            'ok、confirm、cancel、stop（停下问我），或者按钮上的原文。没匹配上规则的弹窗一律停下。',
            '流程步骤：每一步可选「自动」或「停下等我」。选停下等我时，脚本告诉你该点什么，检测到下一页面后自动继续（或运行 __run.next()）。'
            'Transfer of Processes 固定人工。',
            '规则可以导出/导入（JSON），全组用同一套。改了配置要重新复制脚本。',
            '脚本因为弹窗停下时：在页面上处理好，控制台运行 __y.resume()。',
        ]),
        ('6. 核查结论怎么判定', [
            '在 Transfers 主页面按工号逐个搜索（搜索框必须按 Registration/Matrícula 搜：点搜索框左边的 ||| 选择）。',
            [['结论', '判定方法'],
             ['✅ 已转岗', '有 Filial PARA 的记录，成本中心一致。通常新网点是绿点，原网点变粉点（br_pink）'],
             ['➖ 已离职，不用转', '只有原网点记录，状态是离职（红点，br_vermelho）。算已完成'],
             ['❌ 未转岗', '只有原网点记录，在职（br_verde）或离岗/休假（br_amarelo）。还要转'],
             ['⚠ 成本中心不符', '有新网点记录，但成本中心和 Excel 不一样'],
             ['❓ 没搜到 / 待判断', '搜不到这个工号，或图例不认识。人工看']],
            '图例顺序：先看绿/红/黄（在用的记录），再看粉色。例：旧的粉色记录 + 原网点绿点 = ❌。',
        ]),
        ('7. 核查和写回 Excel', [
            '回到 Transfers 主页面。「复制核查脚本」（选中的组、全部、或只查填写的工号）→ 控制台 Ctrl+V → 回车。',
            '先 await __v.start({ limit: 3 }) 试；再 await __v.start()。已经 ✅/➖ 的会跳过（redo: true 全部重查）。',
            '查完：copy(__v.json()) →「粘贴结果 → 写回 Excel」。程序直接读剪贴板。',
        ]),
        ('8. 补做', [
            '「生成补做组…」：勾选类别（默认两种 ❌），可以另外加入或排除工号，确定。新组（例如 G15、G16）出现在列表里，标「补做」，有过滤器和一键脚本。✅ 的人永远不进。',
            '「重查待确认（⚠/❓）」：先只把这些人再核查一遍，再决定。',
        ]),
        ('9. 脚本停下时怎么办', [
            [['提示', '怎么处理'],
             ['搜索框现在按「…」搜', '点搜索框左边 ||| 改成 Registration'],
             ['一个都没勾上', '检查过滤器、是否在勾选页'],
             ['人数对不上', '看 [go] 里丢了谁、多了谁，Cancel 后重做'],
             ['过滤可能没了', '重新过滤，运行提示里的命令（带 skip）'],
             ['没见过的弹窗 / 规则是停下', '在页面上处理，运行 __y.resume()'],
             ['填写报错', '脚本自动排除这个人重来（最多 5 轮）']],
            '复制之后、粘贴之前不要截图：截图会覆盖剪贴板。',
        ]),
        ('10. 生成的 Excel 每一列', [
            [['列', '内容'],
             ['汇总（第一页）', '每组：人数、✅、➖、❌、⚠/❓、未查，完成率 = (✅ + ➖) ÷ 人数；没转成功名单；规则说明'],
             ['组号', '20 人一组的编号'],
             ['执行结果', '脚本提交的时间，或排除'],
             ['核查结果', '结论（绿 = 已转，灰 = 离职不用转，红 = 未转，黄 = 待确认）'],
             ['核查依据', '搜到的网点和图例'],
             ['核查时间', '什么时候查的']],
        ]),
    ],
}
TITLE = {'pt': 'Manual — Ferramenta de Transferências Protheus', 'zh': '使用说明 — Protheus 转岗工具'}


def _table_text(rows):
    return '\n'.join(' | '.join(c for c in r if c) for r in rows)


def text(lang):
    out = [TITLE[lang], '']
    for title, parts in MANUAL[lang]:
        out += [title, *[_table_text(p) if isinstance(p, list) else p for p in parts], '']
    return '\n'.join(out)


def export_docx(path, langs=('pt', 'zh')):
    d = docx.Document()
    for lang in langs:
        d.add_heading(TITLE[lang], 0)
        for title, parts in MANUAL[lang]:
            d.add_heading(title, 1)
            for p in parts:
                if isinstance(p, list):
                    tb = d.add_table(rows=0, cols=len(p[0]))
                    tb.style = 'Table Grid'
                    for i, r in enumerate(p):
                        cells = tb.add_row().cells
                        for c, v in zip(cells, r):
                            c.text = v
                            if i == 0:
                                c.paragraphs[0].runs[0].bold = True
                else:
                    d.add_paragraph(p)
        if lang != langs[-1]:
            d.add_page_break()
    d.save(path)
    return Path(path)
