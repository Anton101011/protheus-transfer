"""打包成单个 exe · Gera o executável：python build_exe.py → dist\ProtheusTransfer.exe"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
JS = ['common.js', 'tick_template.js', 'go.js', 'fill_template.js', 'autoyes.js', 'submit.js', 'run.js', 'verify_template.js']

subprocess.run([sys.executable, '-m', 'PyInstaller', '--noconfirm', '--onefile', '--windowed', '--name', 'ProtheusTransfer',
                *[a for f in JS for a in ('--add-data', f'{HERE / f};.')], str(HERE / 'app.pyw')], cwd=HERE, check=True)
print(HERE / 'dist' / 'ProtheusTransfer.exe')
