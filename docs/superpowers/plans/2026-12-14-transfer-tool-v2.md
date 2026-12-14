# Protheus 转岗工具 v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal：** 把现有的 tkinter 生成器升级成双语、可配置、能补做的单文件 exe，中国和巴西同事拿到就能用。

**Architecture：**
- Python（transfer_core + app）负责读名单、生成脚本、写回 Excel。
- 浏览器控制台里跑的 JS 由几个模板拼起来，最前面是新增的 `common.js`，里面放公共工具函数、语言开关 `LANG`/`T()` 和配置 `CFG`。
- 配置（弹窗规则、流程步骤、语言）存在 `%APPDATA%\ProtheusTransfer\settings.json`，生成脚本时把配置写进脚本。

**Tech Stack：** Python 3.12、tkinter、openpyxl、python-docx、PyInstaller；JS（Chrome 控制台）；测试用 pytest，JS 用 node 26 + jsdom 模拟页面。

**Spec：** `docs/specs/2026-12-14-v2-design.md`

## Global Constraints
- 默认语言葡语（`'pt'`），可以切换中文（`'zh'`）。Excel 输出保持"中文 · Português"双语，不随界面语言切换。
- 弹窗没匹配上任何规则 → 永远停下问人，这一条不能配置。
- Transfer of Processes 这一步固定"停下等我"（manual），不能改成自动。
- `Dismissed.Continue?` 规则默认动作是 `stop`。
- ✅ 的人永远不进补做组。补做组默认勾选 ❌在职、❌离岗/休假。
- 一组最多 20 人（`SIZE = 20`）。
- 新功能不依赖网络。exe 是单个文件，不需要装 Python。
- 代码精简：JS 公共函数只在 `common.js` 里写一次。

## Review Focus
1. 旧的 `状态_state.json` 没有 `redo_groups` 字段 → 打开时当作空处理，不报错。测试：Task 5 `test_old_state_without_redo`。
2. settings.json 损坏或缺字段 → 用默认值补齐，不崩溃。测试：Task 5 `test_settings_bad_file`。
3. 弹窗规则里的关键字写成了非法正则 → 复制脚本时提示是哪一行，不生成坏脚本。测试：Task 5 `test_bad_regex_rejected`。
4. 一个弹窗里同时有 Yes 和 No，但规则要点的按钮（比如 Continue）不存在 → 停下，不能乱点别的按钮。测试：Task 3 `button missing → stop`。
5. 葡语版 Protheus 显示 Sim / Não / Continuar → 动作 `yes` 也能点到 Sim。测试：Task 3 `yes matches Sim`。

---

### Task 1: 建 git 仓库和现有核心功能的测试（安全网）

**Files:**
- Create: `.gitignore`（`__pycache__/ build/ dist/ tests/js/node_modules/ *.spec`）
- Create: `tests/test_core.py`
- Create: `tests/fixtures.py`：`make_people(n)` 生成假名单，`make_xlsx(path, n)` 生成一个带表头的小 xlsx，表头 `Matricula, CPF, Nome completo, Filial PARA, Centro de custo PARA`

**Interfaces:**
- Produces：`tests/fixtures.py: make_people(n:int)->list[dict]`，`make_xlsx(path:Path, n:int)->Path`

- [ ] **Step 1：** `git init`，加 `.gitignore`，首次提交现有文件。
  - 旧文件里有真实工号：`tick.js fill.js tick_mini.js probes/ build*.py`。这些先写进 `.gitignore`，**永远不提交**。
  - `PROJECT_NOTES.md` 等脱敏以后再提交。
  - 这样仓库公开后，Git 历史里也不会有员工数据。
- [ ] **Step 2：** 写测试（测的是现有功能，应该直接通过）：
  - `test_load_xlsx`：25 行 → 25 人，`reg` 6 位，`cpf` 11 位；
  - `test_split_sizes`：45 人 → 分组大小 `[20, 20, 5]`；
  - `test_check_dup_reg`：工号重复时，结果里有 "重复"；
  - `test_vstatus_dismissed`：`{'verify':'❓待判断','evidence':'01C3 图例:br_vermelho_mdi'}` → `'➖已离职，不用转'`；
  - `test_vstatus_green_wins`：evidence 同时有 `br_vermelho` 和 `br_verde` → 保持原样；
  - `test_write_excel_roundtrip`：小 xlsx 加状态后写出，"汇总 · Resumo" 是第一个 sheet，第 1 行有 `核查结果 · Conferência` 列。
- [ ] **Step 3：** `python -m pytest tests -q`。预期：全部 PASS（pytest 没装就先 `pip install pytest`）。
- [ ] **Step 4：** `git commit -m "test: baseline core tests"`

### Task 2: common.js，所有 JS 提示中葡双语

**Files:**
- Create: `common.js`
- Modify: `tick_template.js`、`go.js`、`fill_template.js`、`autoyes.js`、`submit.js`、`run.js`、`verify_template.js`：删掉文件里重复定义的 `sleep/txt/deepAll/vis/cap/fire/click/dialogOf/dlgs/dlgT/btnsIn/waitFor`，改用 `common.js` 里的；所有 `console.log` 的文字改成 `T('中文','PT')`
- Create: `tests/js/package.json`（devDependency 只有 `jsdom`）
- Create: `tests/js/smoke.test.mjs`

**Interfaces:**
- Produces：`common.js` 定义全局 `window.__c = { LANG, CFG, T, sleep, txt, deepAll, vis, cap, click, dialogOf, dlgs, dlgT, btnsIn, waitFor }`。
  - 占位符：`/*__LANG__*/'pt'`、`/*__CFG__*/{}`，生成脚本时替换。
  - `T(zh, pt)`：返回当前语言那一句。
  - `waitFor(fn, ms, stopFlag)`：每 500 ms 检查一次 `fn()`，超时返回 `null`；`stopFlag()` 为真时提前返回 `null`。
- 状态值在不同模块之间传递（例如 `'成功'`、`'原本已勾'`）。这些是数据不是提示，**保持中文常量不翻译**。

- [ ] **Step 1：** 写 `smoke.test.mjs`（`node --test`）：
  - 拼好的 `common.js + 各模板` 在 jsdom 里能执行不报错；
  - 加载后 `window.__t / __go / __f / __y / __sub / __run` 都存在；
  - `LANG='zh'` 时，`__run` 加载提示里有 "已加载"；`LANG='pt'` 时有 "carregado"。
- [ ] **Step 2：** `cd tests/js && npm i && node --test`。预期：FAIL（还没有 common.js）。
- [ ] **Step 3：** 实现 common.js，改好 7 个模板。`__v.start` 查完后，在控制台提示下一步：运行 `copy(__v.json())`，然后到程序里点「写回 Excel」（按 spec 第 5 节）。`core.run_script` / `verify_script` 先临时在拼接时把 `common.js` 放在最前面（参数到 Task 5 再改）。
- [ ] **Step 4：** `node --test` PASS；`python -m pytest tests -q` PASS；生成的 G01 脚本 `node --check` PASS。
- [ ] **Step 5：** `git commit -m "refactor: common.js + bilingual console messages"`

### Task 3: 弹窗规则驱动的 autoyes

**Files:**
- Modify: `autoyes.js`
- Test: `tests/js/autoyes.test.mjs`

**Interfaces:**
- Consumes：`__c.CFG.rules = [{ re: string, action: string, zh: string, pt: string }]`。
- `action` 的取值：
  - 语义值：`'yes'`（匹配 Yes|Sim）、`'no'`（No|Não）、`'continue'`（Continue|Continuar）、`'ok'`、`'confirm'`（Confirm|Confirmar）、`'cancel'`（Cancel|Cancelar）、`'stop'`；
  - 其他任意文字：按钮标题完全一致（不区分大小写）才点。
- Produces：`window.__y = { stop(), log: string[], halted: null|string }`。
  - 遇到 `stop` 规则、没匹配上的弹窗、或者要点的按钮不存在时，设置 `halted = 弹窗文字`，不点任何按钮。`run.js` 读这个字段来停下。
- 识别弹窗：页面上看得见的 `WA-DIALOG`，里面有按钮，而且文字里有 `?` 或匹配某条规则。打印对话框、Printing Manager、Transfer of Processes、Preparing files 这几个由 run.js 处理，autoyes 跳过它们。

- [ ] **Step 1：** 写测试，用 jsdom 造假的 `<wa-dialog>` 和带 caption 的 `<wa-button>`：
  - `yes rule clicks Yes`
  - `yes matches Sim`
  - `stop rule halts without click`
  - `unknown dialog halts`
  - `button missing → stop`：规则要点 `continue`，弹窗里只有 Yes/No
  - `custom caption 'Prosseguir' clicked`
- [ ] **Step 2：** `node --test` → FAIL。
- [ ] **Step 3：** 实现。
- [ ] **Step 4：** `node --test` → PASS。
- [ ] **Step 5：** `git commit -m "feat: rule-driven popup handling"`

### Task 4: 流程步骤可配置（自动 / 停下等我）

**Files:**
- Modify: `run.js`、`go.js`、`submit.js`
- Test: `tests/js/run.test.mjs`

**Interfaces:**
- Consumes：`__c.CFG.steps = { tick, confirm_sel, fill, retry, submit, top, print_ok, exit }`，值为 `'auto'` 或 `'manual'`，`top` 永远是 `'manual'`。
- Produces：`__run.next()`。用户手动做完一步后，可以运行它让脚本继续。
- `manual` 的行为：在控制台打出 `T()` 提示，说明现在该点什么；然后等到"下一步的页面出现"或者用户运行了 `__run.next()`，再继续。每一步怎么判断下一步出现了：

  | 步骤 | 判断方式 |
  |---|---|
  | `tick` | 只等 `next()` |
  | `confirm_sel` | 出现 Target Data 表 |
  | `fill` | 只等 `next()` |
  | `retry` | 回到勾选页 |
  | `submit` | Target Data 表消失 |
  | `print_ok` | 打印对话框消失 |
  | `exit` | Printing Manager 消失 |

- `__y.halted` 有值 → `run` 停下，打出弹窗文字和处理提示。用户在页面上处理完后，运行 `__y.resume()` 继续（autoyes 要加这个方法）。

- [ ] **Step 1：** 写测试（jsdom，把 `__t/__go/__f/__sub` 换成假的）：
  - `confirm_sel manual waits until grid appears`
  - `next() releases tick wait`
  - `halted popup stops run with message`
  - `all auto runs to 完成`
- [ ] **Step 2：** FAIL → 实现 → PASS。
- [ ] **Step 3：** `git commit -m "feat: configurable flow steps"`

### Task 5: core — 配置、带配置生成脚本、补做组

**Files:**
- Create: `settings.py`
- Modify: `transfer_core.py`
- Test: `tests/test_settings.py`、`tests/test_core.py`（新增用例）

**Interfaces:**
- `settings.py`：
  - `DEFAULT = {'lang':'pt', 'rules':[...], 'steps':{...}}`。默认的 4 条规则沿用现有 autoyes 的正则；Dismissed 那条 `action='stop'`，其余三条 `'yes'`（NCC 那条也写 `'yes'`，因为 `yes` 也匹配 Sim）。steps 全部 `'auto'`，只有 `top` 是 `'manual'`。
  - `load() -> dict`：读 `%APPDATA%\ProtheusTransfer\settings.json`，缺的字段用 DEFAULT 补；文件坏了就用 DEFAULT，并把坏文件备份成 `.bak`。
  - `save(cfg:dict) -> None`。
  - `export_rules(cfg, path)` / `import_rules(path) -> list`。
  - `validate(cfg) -> list[str]`：检查每条规则的 `re` 能不能被 Python `re` 编译，`action` 不能为空。返回问题列表。
- `transfer_core.py`：
  - `run_script(g, grp, skip=(), cfg=None, lang='pt') -> str`：`cfg` 为 None 时用 `settings.DEFAULT`；替换 `common.js` 的占位符；`validate` 有问题就 `raise ValueError`。
  - `verify_script(people, groups_of, lang='pt') -> str`。
  - `redo_candidates(state) -> dict[str, list[dict]]`：key 是 `'❌在职' '❌离岗休假' '⚠成本中心不符' '❓待确认' '➖离职'`；用 `vstatus` 分类，✅ 的不放进去。
  - `make_redo_groups(state, people:list[dict]) -> list[int]`：按 20 人一组，写进 `state['redo_groups'] = {str(g): [reg,...]}`，编号从"原组数 + 已有补做组数 + 1"开始；返回新组号。
  - `group_people(state, g) -> list[dict]`：原组和补做组都能取到人。
  - `summarize` 不变：补做的人仍然按原组统计。

- [ ] **Step 1：** 写测试：
  - `test_settings_defaults`：dismissed 规则的 action 是 `'stop'`，`steps['top']=='manual'`，`lang=='pt'`；
  - `test_settings_bad_file`：写入 `"{bad"` → `load()` 返回 DEFAULT，并且生成了 `.bak`；
  - `test_bad_regex_rejected`：`run_script(..., cfg 里 re='(')` 抛出 ValueError，提示里有规则序号；
  - `test_run_script_embeds_cfg_lang`：脚本里有 `'zh'`，有规则 JSON；`node --check` 通过；
  - `test_redo_candidates`：造 ✅、❌在职、❌休假、➖、⚠ 各 1 人 → 分类正确，✅ 不在任何类别里；
  - `test_make_redo_groups_numbering`：14 组、42 人 → 新组号 `[15, 16, 17]`，人数 `[20, 20, 2]`；
  - `test_old_state_without_redo`：state 里没有 `redo_groups` 时，`make_redo_groups` 和 `group_people` 正常工作。
- [ ] **Step 2：** FAIL → 实现 → PASS（`python -m pytest tests -q`）。
- [ ] **Step 3：** `git commit -m "feat: settings, cfg-driven scripts, redo groups"`

### Task 6: 界面 — 语言切换、配置面板、补做对话框

**Files:**
- Create: `texts.py`：`TX = {key: (zh, pt)}`，以及函数 `t(key, lang) -> str`。界面上所有文字、提示框文字都放这里。
- Modify: `app.pyw`

**Interfaces:**
- Consumes：`settings.load/save/validate/export_rules/import_rules`、`core.run_script(..., cfg, lang)`、`core.verify_script(..., lang)`、`core.redo_candidates`、`core.make_redo_groups`、`core.group_people`。
- 界面布局：
  - 右上角下拉框选 `Português / 中文`，切换后整个界面重建，并存进 settings。
  - 右边改成 Notebook，两个页签：「配置 · Config」和「说明 · Manual」（说明内容在 Task 7 接入）。
  - 配置页：
    - 弹窗规则表（Treeview：关键字、动作、说明），支持增、改、删、导入、导出；动作用下拉框选（yes/no/continue/ok/confirm/cancel/stop），也可以手填文字；
    - 流程步骤 8 行，每行一个"自动 / 停下等我"下拉框，`top` 那一行不能改。
  - 「复制一键脚本」复制前先 `validate`，有问题就弹框提示，不复制。
  - 组列表：补做组显示成 `G15 补做 · Refazer`。
  - 新按钮「生成补做组」：弹框列出每个类别、勾选框和人数（默认勾两种 ❌），再加两个输入框"另外加入的工号"、"排除的工号"。点确定后调用 `make_redo_groups`，保存，刷新，并把每组的过滤器和一键脚本文件写进工作文件夹。
  - 新按钮「重查待确认」：用 ⚠ 和 ❓ 的人生成核查脚本，复制到剪贴板。
- [ ] **Step 1：** 手动冒烟：`python app.pyw`，用 `tests/fixtures.make_xlsx` 生成 45 人的名单，然后：
  1. 读入名单 → 分 3 组；
  2. 切到中文再切回葡语，文字跟着变；
  3. 把 Dismissed 规则改成 yes，复制 G1 一键脚本，用 `node --check` 检查剪贴板内容，并且里面有 `"action": "yes"`；
  4. 规则关键字填 `(` → 弹出错误提示；
  5. 改 state，给 3 个人加上 ❌ → 生成补做组 → 出现 G4，并生成了 G04 的两个文件。
- [ ] **Step 2：** `python -m pytest tests -q` PASS。
- [ ] **Step 3：** `git commit -m "feat: bilingual UI, config panel, redo dialog"`

### Task 7: 说明书（程序里显示 + 导出 Word）

**Files:**
- Create: `manual.py`：`MANUAL = {'zh': [(标题, 正文), ...], 'pt': [...]}`；`export_docx(path, lang) -> Path`，用 python-docx 导出。
- Modify: `app.pyw`：在「说明」页签显示当前语言的说明，加一个按钮「导出 Word」。导出的 Word 包含葡语和中文两部分，葡语在前。

**内容（按 spec 原文写，两种语言各一份）：**
1. 这个工具做什么；
2. 准备工作（名单 Excel 要有哪些表头）；
3. 每组怎么操作（过滤 → 一键脚本 → Transfer of Processes 手动填 → 结束）；
4. Confirm / Cancel 场景表（照抄 spec 第 4 节的表）；
5. 弹窗规则和流程步骤怎么配置；
6. 判定规则（✅ / ➖ / ❌ / ⚠ / ❓，按 spec 原文）；
7. 核查和写回；
8. 补做；
9. 常见停止原因和处理；
10. Excel 每一列的含义。

- [ ] **Step 1：** 写测试 `test_manual_export`：导出的 docx 至少有 10 个标题，里面同时有 "Cancel" 和 "br_vermelho"；`zh` 和 `pt` 的章节数一样。
- [ ] **Step 2：** FAIL → 实现 → PASS。
- [ ] **Step 3：** `git commit -m "docs: bilingual in-app manual + Word export"`

### Task 8: 打包 exe

**Files:**
- Create: `build_exe.py`：调用 PyInstaller 打包 `app.pyw`，参数 `--onefile --windowed --name ProtheusTransfer`，用 `--add-data` 把 `*.js` 一起打进去。
- Modify: `transfer_core.py`：`HERE` 在打包后的 exe 里改用 `sys._MEIPASS`。
- 产出：`dist\ProtheusTransfer.exe`。

- [ ] **Step 1：** `pip install pyinstaller python-docx`（需要联网，用户已同意装）。
- [ ] **Step 2：** `python build_exe.py`。预期：生成 `dist\ProtheusTransfer.exe`，小于 60 MB。
- [ ] **Step 3：** 冒烟测试：双击 exe，读入 45 人的测试名单，复制 G1 脚本，用 `node --check` 检查通过；点写回（剪贴板里放 `{"kind":"transfer_verify","data":{}}`），能生成 `_状态.xlsx`；导出 Word 成功。
- [ ] **Step 4：** 把桌面快捷方式改成指向 exe；`git commit -m "build: single-file exe"`

### Task 9: 清理和收尾

- [ ] **Step 1：** 列出要删除的旧文件，先问用户确认：`tick.js tick_mini.js tick_mini_template.js fill.js build.py build_groups.py build_mini.py probes/`。确认后用 `git rm` 删除。
- [ ] **Step 2：** `python -m pytest tests -q`、`node --test` 全部 PASS；重新生成 G01 和核查脚本，`node --check` 通过。
- [ ] **Step 3：** 更新 PROJECT_NOTES.md（v2 用法和文件说明）和 memory；把 exe 和 Word 说明复制到桌面 `ProtheusTransfer_v2\`。
- [ ] **Step 4：** 整体代码审查，修复发现的问题。
- [ ] **Step 5：** `git commit -m "chore: cleanup, notes"`
- [ ] **Step 5b：GitHub（用户决定：个人账号下的公开仓库 `protheus-transfer`，PROJECT_NOTES 也上传）**
  1. 用 `winget install GitHub.cli` 安装 gh，再运行 `gh auth login --web`，把一次性验证码给用户，用户在浏览器里完成登录。
  2. 推送前把 PROJECT_NOTES.md 里的员工姓名和工号换成代号（例如"员工A"），系统地址换成 `<protheus-host>`。
  3. 全仓库扫描：`git grep -nE "\b[0-9]{11}\b|\b0[0-9]{5}\b|cloudtotvs"` 必须没有结果。查的是 11 位 CPF、0 开头的 6 位工号和系统地址。
  4. `gh repo create protheus-transfer --public --source . --push`。
- [ ] **Step 6（用户在真页面做）：** 在 Protheus 跑一个补做组。第一次运行时把 `confirm_sel` 和 `submit` 设成"停下等我"，确认每一步都没问题。
