"""Protheus 调动（Transfers）脚本生成器 — 桌面小工具。

选 Excel 或粘贴表格 → 自动 20 人一组并校验 → 每组复制过滤器 / 一键全流程脚本
→ 全部做完后复制核查脚本 → 把控制台结果粘贴回来，写进 Excel。
"""
import json
import os
import subprocess
import tkinter as tk
from datetime import datetime
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

import transfer_core as core

DESK = Path.home() / 'Desktop'
F = ('Microsoft YaHei UI', 10)
FB = ('Microsoft YaHei UI', 11, 'bold')

GUIDE = """【每一组】
① 左边选组 → 点「复制过滤器」→ Protheus Transfers 里粘贴到过滤表达式，进入勾选页
② 点「复制一键脚本」→ Chrome F12 控制台 Ctrl+V 回车，脚本自动开始：
   勾选 → Confirm → 核对人数 → 填 Branch/CC → 有人报错自动 Cancel、排除他、重来
   → Confirm → 自动点 Yes/Sim → 打印报告 OK → Exit
③ Transfer of Processes 窗口：脚本会停下等你，
   手动填 Period To / Payment Nr. To → Confirm，脚本自动继续
④ 任何异常（弹窗、人数不对、过滤丢了）脚本都会停下并在控制台说明，
   截图给 Claude 确认后再继续
⑤ 做完一组：控制台 copy(__run.json()) → 回到这里点「粘贴结果 → 写回 Excel」
   （开了多个浏览器就每个浏览器各复制一次）
   要排除某些人：先在「排除工号」填好，再复制一键脚本

【全部做完后：核查】
⑥ 关掉 Transfers 弹窗，回到主页面
⑦ 点「复制核查脚本」→ 控制台粘贴回车 → await __v.start({ limit: 3 })
   没问题再 await __v.start()（一个工号一个工号搜，遇到弹窗就停）
   之前查过是 ✅/➖ 的人会自动跳过（所以第二次可能只查几个人）；要全部重查：await __v.start({ redo: true })
   可选几组（Ctrl/Shift 多选）或填工号（可跨组），再复制核查脚本
   控制台每个人一行：绿色=已转岗/➖离职不用转，红色=没转成功/要确认
   copy(__v.report()) 可复制汇总 + 没转成功名单
⑧ copy(__v.json()) → 回这里点「粘贴结果 → 写回 Excel」
   生成 原名_状态.xlsx：
   · 第一页「汇总」：每组人数/已提交/✅已转岗/❌未转岗/⚠❓待确认/未查 + 合计 + 没转成功名单
   · 原表后加 5 列：组号 / 执行结果 / 核查结果（绿=已转 红=未转 黄=待确认）/ 依据 / 时间

⚠ 复制后、粘贴前不要截图（截图会覆盖剪贴板）
"""


def to_clip(text, path):
    path.write_text(text, encoding='utf-8')
    subprocess.run(['powershell', '-NoProfile', '-Command', f"Get-Content -Raw -Encoding UTF8 -LiteralPath '{path}' | Set-Clipboard"],
                   check=True, creationflags=subprocess.CREATE_NO_WINDOW)


class App:
    def __init__(self, root):
        self.root = root
        self.state = None
        self.work = None
        root.title('Protheus 调动脚本生成器')
        root.geometry('1180x700')

        left = ttk.Frame(root, padding=12)
        left.pack(side='left', fill='both', expand=True)
        right = ttk.Frame(root, padding=(0, 12, 12, 12))
        right.pack(side='left', fill='y')

        ttk.Label(left, text='1. 名单', font=FB).pack(anchor='w')
        r1 = ttk.Frame(left)
        r1.pack(anchor='w', pady=4)
        ttk.Button(r1, text='选择 Excel…', command=self.pick).pack(side='left')
        ttk.Button(r1, text='粘贴 Excel 表格（连表头复制）', command=self.paste_table).pack(side='left', padx=6)
        ttk.Label(r1, text='从第').pack(side='left', padx=(12, 2))
        self.start = tk.StringVar(value='2')
        ttk.Entry(r1, textvariable=self.start, width=5).pack(side='left')
        ttk.Label(r1, text='行开始分组').pack(side='left', padx=2)
        self.info = ttk.Label(left, text='表头需包含：Matricula、CPF、Nome…、Filial PARA、Centro de custo PARA',
                              foreground='#666', wraplength=680, font=F)
        self.info.pack(anchor='w', pady=(2, 8))

        ttk.Label(left, text='2. 分组（每组 20 人）', font=FB).pack(anchor='w')
        cols = ('g', 'rows', 'n', 'first', 'exec', 'ok', 'dis', 'no', 'q', 'none')
        self.tree = ttk.Treeview(left, columns=cols, show='headings', height=14, selectmode='extended')
        for c, t, w in zip(cols, ['组', 'Excel 行', '人数', '第一个', '已提交', '✅已转岗', '➖离职不用转', '❌未转岗', '⚠❓待确认', '未查'],
                           [55, 80, 45, 250, 60, 70, 85, 70, 75, 50]):
            self.tree.heading(c, text=t)
            self.tree.column(c, width=w, anchor='w' if c == 'first' else 'center')
        self.tree.tag_configure('bad', background='#ffd7dc')
        self.tree.tag_configure('good', background='#d7f2dc')
        self.tree.pack(fill='both', expand=True, pady=4)
        r0 = ttk.Frame(left)
        r0.pack(anchor='w', fill='x')
        ttk.Label(r0, text='按住 Ctrl 点选多组，Shift 选连续多组', foreground='#666').pack(side='left')
        ttk.Button(r0, text='全选', command=lambda: self.tree.selection_set(self.tree.get_children())).pack(side='left', padx=6)
        ttk.Button(r0, text='取消选择', command=lambda: self.tree.selection_set(())).pack(side='left')
        self.total = ttk.Label(r0, text='', font=F)
        self.total.pack(side='left', padx=12)

        r2 = ttk.Frame(left)
        r2.pack(anchor='w', fill='x', pady=4)
        ttk.Button(r2, text='复制过滤器', command=self.copy_filter).pack(side='left')
        ttk.Button(r2, text='复制一键脚本', command=self.copy_run).pack(side='left', padx=6)
        ttk.Label(r2, text='排除工号：').pack(side='left', padx=(12, 2))
        self.skip = tk.StringVar()
        ttk.Entry(r2, textvariable=self.skip, width=36).pack(side='left')

        ttk.Label(left, text='3. 核查 + 写回', font=FB).pack(anchor='w', pady=(10, 0))
        r3 = ttk.Frame(left)
        r3.pack(anchor='w', pady=4)
        ttk.Button(r3, text='复制核查脚本（选中的组）', command=lambda: self.copy_verify(True)).pack(side='left')
        ttk.Button(r3, text='复制核查脚本（全部）', command=lambda: self.copy_verify(False)).pack(side='left', padx=6)
        r4 = ttk.Frame(left)
        r4.pack(anchor='w', pady=2)
        ttk.Label(r4, text='或只查这些工号（可跨组，空格分隔；填了就优先用它）：').pack(side='left')
        self.vregs = tk.StringVar()
        ttk.Entry(r4, textvariable=self.vregs, width=50).pack(side='left')
        tk.Button(r3, text='粘贴结果 → 写回 Excel', command=self.writeback, font=FB, bg='#0a7d32', fg='white',
                  activebackground='#086528', activeforeground='white', relief='flat', padx=14).pack(side='left', padx=12)
        self.msg = ttk.Label(left, text='', foreground='#0a7d32', wraplength=680, font=F)
        self.msg.pack(anchor='w', pady=4)

        ttk.Label(right, text='操作指引', font=FB).pack(anchor='w')
        g = tk.Text(right, wrap='word', font=F, width=52, relief='solid', borderwidth=1, padx=10, pady=8, background='#fafafa')
        g.insert('1.0', GUIDE)
        g.configure(state='disabled')
        g.pack(fill='y', expand=True, pady=4)

    # ---------- 读名单 ----------
    def pick(self):
        f = filedialog.askopenfilename(title='选择调动名单 Excel', initialdir=str(Path.home() / 'Downloads'), filetypes=[('Excel', '*.xlsx')])
        if not f:
            return
        try:
            start = int(self.start.get())
            people = core.load_xlsx(f, start)
        except Exception as e:
            return messagebox.showerror('读取失败', str(e))
        self.open_state(Path(f).stem, people, src=f, header=None, start=start)

    def paste_table(self):
        try:
            header, people = core.load_pasted(self.root.clipboard_get())
            start = int(self.start.get())
        except Exception as e:
            return messagebox.showerror('读取失败', f'{e}\n\n请在 Excel 里选中整张表（含表头）Ctrl+C 后再点')
        people = [p for p in people if p['row'] >= start]
        self.open_state(f'粘贴名单_{datetime.now():%Y%m%d_%H%M}', people, src=None, header=header, start=start)

    def open_state(self, stem, people, src, header, start):
        if not people:
            return messagebox.showerror('没有数据', '名单是空的')
        bad = core.check(people)
        if bad and not messagebox.askyesno('名单有问题', '\n'.join(bad[:30]) + ('\n…' if len(bad) > 30 else '') +
                                          '\n\n这些人所在的组标 ⚠，建议先改 Excel。仍然继续吗？'):
            return
        groups = core.split(people)
        work = DESK / f'Transfer_{stem}'
        work.mkdir(exist_ok=True)
        sf = work / '状态_state.json'
        old = json.loads(sf.read_text(encoding='utf-8')) if sf.exists() else {}
        self.state = {'stem': stem, 'src': src, 'header': header, 'start': start, 'people': people,
                      'groups_of': {p['reg']: g for g, grp in enumerate(groups, 1) for p in grp},
                      'status': old.get('status', {}), 'bad': bad}
        self.work, self.groups = work, groups
        for g, grp in enumerate(groups, 1):   # 每组文件也存一份（多开浏览器时方便）
            (work / f'G{g:02d}_1_过滤表达式_FILTRO.txt').write_text(core.filter_expr(grp), encoding='utf-8')
            (work / f'G{g:02d}_0_一键全流程_RUN.txt').write_text(core.run_script(g, grp), encoding='utf-8')
        self.save()
        self.refresh()
        sizes = [len(x) for x in groups]
        self.info.configure(foreground='#333', text=f'共 {len(people)} 人（Excel 第 {people[0]["row"]}~{people[-1]["row"]} 行），'
                            f'分 {len(groups)} 组；最后一组 {sizes[-1]} 人。{"⚠ 有 " + str(len(bad)) + " 个问题" if bad else "✔ 校验通过（工号/CPF/网点/成本中心/无重复）"}'
                            f'\n文件夹：{work}')

    def save(self):
        (self.work / '状态_state.json').write_text(json.dumps(self.state, ensure_ascii=False, indent=1), encoding='utf-8')

    def refresh(self):
        keep = self.tree.selection()
        self.tree.delete(*self.tree.get_children())
        badregs = {b.split()[1] for b in self.state['bad']}
        summ, bad = core.summarize(self.state)
        tot = {k: 0 for k in core.SUM_COLS}
        for g, grp in enumerate(self.groups, 1):
            c = summ[g]
            for k in tot:
                tot[k] += c[k]
            warn = '⚠ ' if any(p['reg'] in badregs for p in grp) else ''
            tag = 'bad' if c['❌未转岗'] or c['⚠/❓待确认'] else 'good' if c['✅已转岗'] + c['➖离职不用转'] == c['人数'] else ''
            self.tree.insert('', 'end', iid=str(g), tags=(tag,), values=(
                f'{warn}G{g}', f"{grp[0]['row']}-{grp[-1]['row']}", len(grp), f"{grp[0]['reg']} {grp[0]['name'][:28]}",
                *[c[k] or '' for k in core.SUM_COLS[1:]]))
        self.tree.selection_set([i for i in keep if self.tree.exists(i)])
        self.total.configure(text=f"合计 {tot['人数']} 人：已提交 {tot['已提交']}，✅ {tot['✅已转岗']}，➖离职 {tot['➖离职不用转']}，❌ {tot['❌未转岗']}，"
                                  f"⚠❓ {tot['⚠/❓待确认']}，未查 {tot['未查']}")

    # ---------- 复制 ----------
    def sel(self, one=True):
        if not self.state:
            messagebox.showinfo('提示', '先选 Excel 或粘贴表格')
            return None
        s = [int(i) for i in self.tree.selection()]
        if not s:
            messagebox.showinfo('提示', '先在列表里点选一组')
            return None
        if one and len(s) > 1:
            messagebox.showinfo('提示', '一次只能选一组')
            return None
        return s

    def copy_filter(self):
        s = self.sel()
        if s:
            g = s[0]
            to_clip(core.filter_expr(self.groups[g - 1]), self.work / f'G{g:02d}_1_过滤表达式_FILTRO.txt')
            self.msg.configure(text=f'✔ 已复制第 {g} 组过滤器（{len(self.groups[g - 1])} 个 CPF）{datetime.now():%H:%M:%S}')

    def copy_run(self):
        s = self.sel()
        if not s:
            return
        g, grp = s[0], self.groups[s[0] - 1]
        skip = [x.zfill(6) for x in self.skip.get().replace(',', ' ').split() if x.strip()]
        notin = [x for x in skip if x not in {p['reg'] for p in grp}]
        if notin and not messagebox.askyesno('排除工号不在本组', f'{" ".join(notin)} 不在第 {g} 组。继续吗？'):
            return
        done = [p['reg'] for p in grp if self.state['status'].get(p['reg'], {}).get('exec', '').startswith('已提交')]
        if done and not messagebox.askyesno('这组有人已提交过', f'第 {g} 组已有 {len(done)} 人记录为已提交：\n{" ".join(done)}\n\n还要复制吗？'):
            return
        to_clip(core.run_script(g, grp, skip), self.work / f'G{g:02d}_0_一键全流程_RUN.txt')
        self.msg.configure(text=f'✔ 已复制第 {g} 组一键脚本（粘贴后自动开始）{"，排除 " + " ".join(skip) if skip else ""}  {datetime.now():%H:%M:%S}\n'
                                '先确认过滤好、在勾选页，再去控制台 Ctrl+V 回车')

    def copy_verify(self, selected):
        if not self.state:
            return messagebox.showinfo('提示', '先选 Excel 或粘贴表格')
        want = [x.zfill(6) for x in self.vregs.get().replace(',', ' ').split()]
        if want:
            byreg = {p['reg']: p for p in self.state['people']}
            miss = [x for x in want if x not in byreg]
            if miss and not messagebox.askyesno('有工号不在名单', f'{" ".join(miss)} 不在名单里，会跳过。继续吗？'):
                return
            people = [byreg[x] for x in dict.fromkeys(want) if x in byreg]
            s = sorted({self.state['groups_of'][p['reg']] for p in people})
        elif selected:
            s = self.sel(one=False)
            if not s:
                return
            people = [p for g in sorted(s) for p in self.groups[g - 1]]
        else:
            s = range(1, len(self.groups) + 1)
            people = [p for g in s for p in self.groups[g - 1]]
        if not people:
            return messagebox.showinfo('提示', '没有要查的人')
        to_clip(core.verify_script(people, self.state['groups_of']), self.work / '00_核查脚本_VERIFY.txt')
        self.msg.configure(text=f'✔ 已复制核查脚本：{len(people)} 人（第 {", ".join(map(str, s))} 组）。回到 Transfers 主页面，控制台粘贴回车，'
                                f'再 await __v.start({{ limit: 3 }})，没问题再 await __v.start()')

    # ---------- 写回 ----------
    def writeback(self):
        if not self.state:
            return messagebox.showinfo('提示', '先选 Excel 或粘贴表格')
        try:
            info = core.merge_result(self.state, self.root.clipboard_get())
        except Exception as e:
            return messagebox.showerror('粘贴失败', f'{e}\n\n控制台运行 copy(__v.json()) 或 copy(__run.json())，然后直接点这个按钮')
        self.save()
        self.refresh()
        out = self.work / f"{self.state['stem']}_状态.xlsx"
        self.msg.configure(text=f'⏳ {info}，正在写入 Excel（原表很宽，约 1 分钟，窗口会暂时没反应，别关）…', foreground='#c98b10')
        self.root.update()
        try:
            core.write_excel(self.state, out)
        except PermissionError:
            self.msg.configure(text='', foreground='#0a7d32')
            return messagebox.showerror('文件被占用', f'请先关掉 Excel 里的 {out.name}，再点一次')
        self.msg.configure(text=f'✔ {info}，已写入 {out.name}  {datetime.now():%H:%M:%S}', foreground='#0a7d32')
        if messagebox.askyesno('写回完成', f'{info}\n已写入：{out}\n\n现在打开吗？'):
            os.startfile(out)


if __name__ == '__main__':
    try:
        from ctypes import windll
        windll.shcore.SetProcessDpiAwareness(1)
    except Exception:
        pass
    root = tk.Tk()
    App(root)
    root.mainloop()
