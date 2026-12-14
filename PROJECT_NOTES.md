# Protheus Transfers 批量调动自动化 — 项目笔记

> 公开版：员工工号、姓名和系统地址已替换成代号（工号01、同事A、<protheus-host>）。

网址：https://<protheus-host>/webapp/ （菜单 Transfers）
架构：把脚本粘贴进用户已登录的 Chrome DevTools 控制台运行（不用 Playwright/CDP），和 protheus-rescisao / protheus-dependentes 是同一套做法。

## v2（2026-12-14）：双语 exe、可配置、补做 —— 现在用这一版
设计：docs/specs/2026-12-14-v2-design.md；计划：docs/superpowers/plans/2026-12-14-transfer-tool-v2.md
- 打包：`python build_exe.py` → dist\ProtheusTransfer.exe（单文件，约 35 MB）。自检：`ProtheusTransfer.exe --selftest <文件夹>`。
- 程序：app.pyw（界面）+ texts.py（中葡文字）+ settings.py（%APPDATA%\ProtheusTransfer\settings.json：语言 / 弹窗规则 / 流程步骤）+ manual.py（说明书，可导出 Word）+ transfer_core.py。默认葡语。
- JS：common.js（公共函数 + LANG/T() + CFG，生成时替换）+ tick_template / go / fill_template / autoyes（按规则点：yes=Yes|Sim、no、continue、ok、confirm、cancel、stop 或按钮原文；没规则的弹窗一律停，__y.resume() 继续）/ submit / run（8 个步骤可设 auto/manual，manual 时 __run.next() 或检测到下一页面自动继续；Transfer of Processes 固定人工）/ verify_template。
- 默认规则：Confirm transfer? yes；Dismissed.Continue? **stop**（离职不用转）；pending approval yes；NCC yes。
- 补做：「生成补做组」按类别（默认两种 ❌）选人，组号接着往后排，存在 state['redo_groups']；✅ 永远不进。「重查待确认」只核查 ⚠/❓ 的人。
- 测试：`python -m pytest tests -q`；`cd tests/js && npm i && node --test`（jsdom 模拟页面）。
- 旧文件 tick.js / fill.js / tick_mini* / build*.py / probes/ 含真实工号，已写进 .gitignore，永不提交。

## 以下是 v1 的历史记录

## 流程（每组 20 人，系统上限是 “Number of Codes Reserved is higher than 20”）
1. **过滤**：把 `SRA->RA_CIC =='CPF' .OR.` 表达式粘贴进 Protheus 的过滤框（不是控制台）。最后一行不加 `.OR.`。
2. **勾选**（Transfers 弹窗，表格是 `wa-tmsselbr`）：tick 脚本运行 `await __t.start()`（试运行用 `{dry:true}`）。逐行先单击选中再双击；`lbok` 表示已勾。最多勾 20 个，不在名单里的人不勾（比如 工号01 这种同一 CPF 的旧工号）。然后用户自己点 Confirm。
3. **填写**（Transfer Data 页，Source 和 Target 都是 `wa-tgetdados`，下面那张是 Target）：fill 脚本运行 `await __f.start({limit:1})`，确认没问题后再运行 `await __f.start()`。顺序：Branch = Filial PARA → Cost Center = Centro de custo PARA → Dep. Code 填回原值 → ProcessCode 填回原值（改 Branch 后系统会把后面这几列清空）。每人约 9 秒。然后用户自己点 Confirm。
- 中途停止：`__t.stop()` / `__f.stop()`，等当前这个人处理完才停。再运行 `start()` 会跳过已经完成的人。

## 文件
| 文件 | 作用 |
|---|---|
| tick_template.js (v5) / fill_template.js (v1) | 模板，名单占位符分别是 `/*__LIST__*/{}`、`/*__MAP__*/{}` |
| build.py `<xlsx>` | 生成 tick.js / fill.js，包含全部 200 个工号 |
| build_groups.py `<xlsx> <输出目录> <起始组> <结束组> [起始行=14]` | 每组生成 4 个可直接粘贴的 txt：G##_1 过滤、G##_2 勾选、G##_3 填写、G##_4 自动点 Yes（20 人一组）。已核对过，和桌面上的文件逐字一致 |
| tick_mini_template.js + build_mini.py | 精简版勾选脚本（4.8k 字符，中葡双语），用于聊天时会截断长文本的情况 |
| autoyes.js（桌面 Transfer_4_确认后自动点Yes_AUTO_SIM.txt） | Confirm 后的 Transfer in Lot 过程中，自动点 Yes/Sim，只点两种弹窗：pending approval…Continue?（Yes）和 NCC fornecedores…Deseja atualizar?（Sim），这是用户同意的做法，别的弹窗不点，只提示。粘贴后自动开始，`__y.stop()` 停止。v2 还没在页面上验证过 |
| probes/ | 页面结构探测脚本 |

桌面：`Transfer_我的_第2-5组\`、`Transfer_同事A_第7-10组\`、`protheus-transfer-skill\`（+ .zip，给同事的 ChatGPT 用；模板改了以后要重新复制进去再打包）。

## 数据（Downloads\名单A.xlsx，第 2-201 行，共 200 人）
CPF 带点和横线 → 只保留数字，补齐 11 位。Matricula 补齐 6 位，Filial PARA 补齐 4 位。
分组（从第 14 行开始）：G1 14-33 … G5 94-113（用户本人），G6 114-133 … G10 194-201（8 人，同事 同事A）。第 2-13 行（12 人，第一个是 工号02）还没分配。

## Batch 2：Downloads\TRANSFERENCIA.xlsx（2026-12-11，全部由用户本人做）
280 人（第 2-281 行），14 组：`python build_groups.py TRANSFERENCIA.xlsx <桌面\Transfer_batch2_TRANSFERENCIA_第1-14组> 1 14 2`。目录里有 00_总览.txt。
全部 01C3 → 0117；CC PARA 多数是 314001 / 316111。行 4（工号03）和行 10（工号04）的工资也有变化，调动页面不改工资，已提醒用户。和 名单A 没有重复工号。

## 进度（2026-12-11）
- G1 已完成。G2 进行中：用户之前手动勾了 工号01，建议 Cancel 后用 G02 文件重做。工号01 不调动。
- G3：用户自己排除了 工号05、工号06、工号07，做剩下 17 人。（工号05 转到 0117 时报错“There is an employee associated with the entered registration”）
- 同事：G6 状态未知，G7-10 还没做。

## Batch 2 进度（2026-12-11，详细名单见桌面 Transfer_batch2_TRANSFERENCIA_第1-14组/00_进度_PROGRESSO.txt）
- 已完成整组：G5、G6、G9、G12、G13、G14（用户确认；G12 是第一次用新流程 tick v6 → go v3 → fill → autoyes v4 + submit 跑完，16:00 出报告）
- G10：先不管，按“没做”算（20 人都算没做；之前虽然操作过 11 人，用户要求按没做记录）
- G11：只完成 4 人（工号08 工号09 工号10 工号11），另外 16 人没做：工号12 工号13 工号14 工号15 工号16 工号17 工号18 工号19 工号20 工号21 工号22 工号23 工号24 工号25 工号26 工号27（CPF 过滤后不在可调动列表里，原因待查）
- 没确认的组：G1-G4、G7、G8
- 待办（用户说最后再做，不急）：全部做完后写一个控制台核对脚本，在 Transfers 主列表页用 CPF 过滤后，自动翻页读 Branch / Registration / Cost Center，核对每个工号都有 0117 记录、CC 等于 CC PARA，列出不符的人。

## 全流程自动化（2026-12-11 用户提出，进行中）
目标：一组从头到尾自动跑完，系统记录每组的结果。步骤是：过滤 → 全勾，记下名单里有但列表里没显示的人 → 自动 Confirm 进 Transfer Data → 填写；报错的人记下来，自动 Cancel 回去取消勾选，再 Confirm 重新填写 → Confirm → 所有 Yes/Sim 弹窗都点掉 → 下一组过滤。
- 用户决定：Filter 由用户自己手动填，脚本从“全勾”开始做（全勾 → Confirm → 填写 → 报错的人自动 Cancel、取消勾选、重新填写）。
- 已完成：tick_template v6（桌面 batch2 的 G01-G14 _2_ 文件已重新生成）。扫完列表后，把名单里有但列表里没显示的人记到 localStorage 的 transfer_missing（按组累计，同一组重跑会覆盖）。用 copy(__t.report()) 导出所有组的汇总，用 __t.clearReport() 清空。只有扫完整个列表或勾满 20 人时才记录；dry 试运行和中途停止都不记。
- 第 1 步：recorder.js（只记录，不点击），让用户手动走一遍完整流程，包括 工号28 报错后取消勾选那一段，然后用 copy(__rec.dump()) 把记录发回来。
- G12 的 工号28：填写时 branch 写不进去（显示 01C3 ≠ 0117）。

### Confirm 之后的弹窗顺序（G12 录制，2026-12-11）
1. Confirm transfer?（不可撤销）→ Yes（autoyes v3 起自动点）
2. There are employees with status Dismissed.Continue? → Yes（autoyes v4 起自动点）
3. 进度框 Preparing files for transfer. Wait…（只有 Cancel 按钮，等它自己消失）
4. **Transfer of Processes** 窗口（wa-tgetdados，表头 Proc. From / Period From / Payment Nr. From / Schedule From / Proc. To / Period To / Payment Nr. To / Branch / Table / Table Descr. / Destination Company）。Period To 和 Payment Nr. To 为空的行（例如 Period From 202611 那一行）要填，**用户手动填 202612 / 01，需要人工判断**，然后点 Confirm。
   - 将来自动化：每组开跑前先跟用户确认 Period To / Payment Nr. To 填什么（例如 202612 / 01），再让脚本填空着的格子；**不要自己猜**。目前先手动。
5. 后面的步骤待录制。

### 一键脚本 run.js v1（2026-12-11，还没在页面上跑过）
build_groups 现在会多生成一个 G##_0_一键全流程_RUN.txt，里面依次是 tick + go + fill + autoyes + submit + run。用法：用户自己过滤好，然后 await __run.start()。
- 流程：勾选 → go（Confirm + 核对 Target 人数）→ fill。fill 有人报错时：记下这个人，按 Esc，点 Transfer Data 的 Cancel，等 Removing selection 结束回到勾选页，带着 skip 重新勾选（最多 5 轮）。回来后如果列表里看不到这组的人，说明过滤没了，就停下来，提示用户重新过滤后运行 __run.start({skip:[...]})。
- 填完后用 submit 点 Confirm。autoyes 会点 Confirm transfer? / Dismissed / pending approval / NCC。Transfer of Processes 那页**暂停等用户手动填**。打印对话框（OK/Param.）自动点 OK。Printing Manager 出现后等 3 秒再点 Exit。
- 结果存到 localStorage 的 transfer_runs，用 copy(__run.report()) 导出，格式是“行 工号 姓名 新CC”加上 second one Nbatch done，另外列出被排除的人和 pending approval 的人。
- 录制得到的事实：勾选页显示 "maximum number of records for selection is:50"（之前认为上限是 20）。Transfer Data 页点 Cancel 和报告 Exit 之后，系统都会做 Removing selection，把勾选全部清空。G12 的 工号29 有 HR 待审批申请（pending approval），这部分数据不会转过去。

## 排除名单（用户自己判断不做的人，只记录，不追问原因）
| 组 | 工号 | 日期 |
|---|---|---|
| G2 | 工号01（旧工号，不在 Excel 名单里） | 2026-12-11 |
| G3 | 工号05、工号06、工号07 | 2026-12-11 |

## 注意事项 / 待验证
- 葡语界面下的 Transfer Data 表头没有验证过。如果同事反馈“没找到 Source/Target 两张表”，要改 fill_template 里 COL 的正则。
- 控制台过滤框里留着旧文字的话，输出会被隐藏。日志前缀是 `[t]` / `[f]`。
- 聊天软件会截断长脚本，所以要发文件；完整的脚本以 `})();` 结尾。
- Chrome 第一次粘贴时要先输入 `permitir colar`。

## 桌面工具 app.pyw（2026-12-11）
- 桌面快捷方式「Protheus 调动脚本生成器」→ pythonw app.pyw；核心逻辑 transfer_core.py
- 选 Excel 或粘贴表格（csv 解析，名字里有 \t 的格子 Excel 会加引号）→ 20 人一组 → 校验（6 位工号/11 位 CPF/Filial PARA/CC PARA 非空/无重复）
- 工作文件夹 Desktop\Transfer_<Excel名>\：每组 G##_1 过滤器、G##_0 一键脚本（末尾自动 await __run.start({skip})）、状态_state.json
- 写回：控制台 copy(__run.json()) / copy(__v.json()) → 「粘贴结果 → 写回 Excel」→ <名>_状态.xlsx（原表复制 + 5 列：组号/执行结果/核查结果/核查依据/核查时间），原 Excel 不动
- verify_template.js v0：主页面逐个工号搜索（搜索框代码沿用家属项目），记录行+图例；有 0117 行就比 CC；只有原网点的 → LEGEND 映射，没配就“❓待判断”
- 待办：用 probes/probe_main.js 探测主页面（工号30 G12 已转，搜出来只有 01C3 紫色图例）+ View 录制，补 LEGEND/判定规则
- verify v1（2026-12-11）：__v.start({groups:[8,12]}) / ({regs:[...]})，已 ✅ 的跳过；控制台绿/红；copy(__v.report()) 每组统计+没转成功名单。图例默认规则 DEFAULT_LEGEND（pink/violet/roxo/purple=已转，verde/green=未转）是猜的，待对照确认
- 写回 Excel 第一页「汇总 · Resumo」：每组 人数/已提交/✅/❌/⚠❓/未查/完成率 + 合计 + 没转成功名单。原表宽到 XFA 列，写一次约 1 分钟
- app：组列表 Ctrl/Shift 多选、全选；“只查这些工号”可跨组
- verify 实测（2026-12-11 G4）：主页面搜索框 placeholder="Search (Column): Registration*"（顶部还有全局菜单搜索，别用）。搜工号会出来两条：0117 新记录（图例 br_verde/br_vermelho）+ 01C3 旧记录（br_pink_mdi = 已转出）；有 CC 列，工号31/工号32 CC 核对一致。规则已改：有 0117 行按 0117 判断+比 CC；只有 pink → ⚠转出但没新记录；只有 verde/vermelho → ❌未转。没搜到自动等 3 秒重搜一次；搜索列不是 Registration 就停
- 2026-12-11 二次核查 G4、G5：40/40 ✅（0117 新记录+CC 一致）。G4 由“没确认”改为已完成。工号33 新旧记录都是 br_vermelho（离职状态的人转过去也照样有 0117 记录）
- 导出 Excel 中葡双语（2026-12-11）：汇总页标题/表头/状态全部“中文 · Português”，原表 5 列的值也双语（bi_verify/bi_exec/bi_evid）
- 2026-12-11 17:40 全部 280 人核查：238 ✅ / 42 ❌。整组完成 G2 G4-G9 G12-G14；G1 18（工号34 工号35 离职未转）；G3 0；G10 16（工号36 工号37 工号38 工号39 未转；工号38 有 0192 旧转出粉色记录+01C3 绿色在用）；G11 4。图例：verde 在职、vermelho 离职、amarelo 离岗/休假、pink 已转出；判断顺序先绿红黄后粉。双语结果 Desktop\TRANSFERENCIA_调动核查_Conferencia_2026-12-11.xlsx（没有 __run 记录时汇总页不显示“已提交”列）
- 2026-12-11 补做 42 人：Desktop\Transfer_batch2_补做42人_G15-G17（G15 20 / G16 20 / G17 2，编号接 G15 避免和 G1-14 的 localStorage 记录冲突）
- 用户规则（2026-12-14 改）：红色（离职，只有原网点记录）不用转，记 ➖已离职不用转、算完成；离岗/休假、在职仍要转（12-11 的“离职也要转”作废）

- 2026-12-14 复核 280 人：278 ✅ + 2 ➖离职不用转（工号34 G1、工号12 G11），完成率 100%。工具加 vstatus()（旧的 ❌已离职 / ❓待判断+红色 自动改判）、汇总页加“说明”规则、app 加“➖离职不用转”列、verify_template 把 ➖ 算完成。新 Excel：Desktop\TRANSFERENCIA_调动核查_Conferencia_2026-12-14.xlsx
