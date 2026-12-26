"""Verify the project and produce one offline HTML file. Python 3.11+ and Node 22+."""
from pathlib import Path
import os
import subprocess
import train

ROOT = Path(__file__).resolve().parent
os.chdir(ROOT)
if Path("model.js").read_text(encoding="utf8") != train.source():
    raise SystemExit("The model is stale. Run python train.py first.")
subprocess.run(["node", "--test"], check=True)
html = Path("index.html").read_text(encoding="utf8")
for file in ("style.css", "engine.js", "model.js", "assistant.js", "app.js"):
    if file.endswith(".js"):
        subprocess.run(["node", "--check", file], check=True)
        tag = "script"
        old = f'<script src="{file}"></script>'
    else:
        tag = "style"
        old = f'<link rel="stylesheet" href="{file}">'
    content = Path(file).read_text(encoding="utf8")
    if html.count(old) != 1 or f"</{tag}>" in content:
        raise SystemExit("Check the asset reference for " + file)
    html = html.replace(old, f"<{tag}>\n{content}\n</{tag}>")
Path("dist").mkdir(exist_ok=True)
Path("dist/DataPulse.html").write_bytes(html.encode())
print("Verified and packaged dist/DataPulse.html")
