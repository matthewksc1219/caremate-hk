#!/usr/bin/env python3
"""一鍵流水線：測試 → 三語/私隱/密鑰掃描 → 打包 zip + SHA-256 → manifest → 合併報告。
用法：python3 scripts/automate.py [--skip-browser]"""
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
NAME = "CareMateHK"
DELIVER = ROOT.parent / "your_files" / NAME
ZIP_PATH = ROOT.parent / "your_files" / f"{NAME}.zip"

def run(cmd):
    print("$", " ".join(cmd))
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    print(r.stdout[-3000:])
    if r.returncode != 0:
        print(r.stderr[-2000:])
        raise SystemExit(f"FAILED: {' '.join(cmd)}")
    return r.stdout

report = []
# 1) unit tests (includes i18n completeness + privacy static checks)
out = run(["node", "tests/run-tests.js"])
m = re.search(r"(\d+)/(\d+) tests passed", out)
report.append(f"單元測試：{m.group(0) if m else '完成'}")

# 2) browser test + screenshots (local only)
if "--skip-browser" not in sys.argv:
    out = run([sys.executable, "tests/browser_test.py"])
    m = re.search(r"(\d+)/(\d+) browser checks passed", out)
    report.append(f"瀏覽器測試：{m.group(0) if m else '完成'}（截圖只留本機）")
else:
    report.append("瀏覽器測試：已略過（--skip-browser）")

# 3) secret / privacy scan
secret_re = re.compile(r"(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][A-Za-z0-9_\-]{12,}", re.I)
ads_re = re.compile(r"googletagmanager|google-analytics|adsbygoogle|doubleclick", re.I)
bad = []
for p in ROOT.rglob("*"):
    if p.is_file() and p.suffix in {".html", ".js", ".md", ".yml", ".json", ".webmanifest"} \
            and "screenshots" not in p.parts and "tests" not in p.parts and ".github" not in p.parts:
        text = p.read_text(encoding="utf-8", errors="ignore")
        if secret_re.search(text) or ads_re.search(text):
            bad.append(str(p.relative_to(ROOT)))
if bad:
    raise SystemExit(f"FAILED: secret/ads scan hits {bad}")
report.append("密鑰／廣告／追蹤掃描：乾淨")

# 4) package deliverable (runtime + docs, no screenshots)
DELIVER.mkdir(parents=True, exist_ok=True)
include = ["index.html", "manifest.webmanifest", "sw.js", "README.md", "README.zh-CN.md",
           "README.en.md", "產品比較.md", "測試報告.md", "CHANGELOG.md", "LICENSE"]
files = []
for rel in include:
    src = ROOT / rel
    if src.exists():
        (DELIVER / rel).write_bytes(src.read_bytes())
        files.append(rel)
for p in sorted((ROOT / "assets").glob("*")):
    (DELIVER / "assets").mkdir(exist_ok=True)
    (DELIVER / "assets" / p.name).write_bytes(p.read_bytes())
    files.append(f"assets/{p.name}")
with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED) as z:
    for rel in files:
        z.write(DELIVER / rel, f"{NAME}/{rel}")
sha = hashlib.sha256(ZIP_PATH.read_bytes()).hexdigest()
pathlib.Path(str(ZIP_PATH) + ".sha256").write_text(f"{sha}  {ZIP_PATH.name}\n")
manifest = {"name": NAME, "version": "1.0.0", "files": files, "zip": ZIP_PATH.name, "sha256": sha}
pathlib.Path(str(ROOT.parent / "your_files" / f"{NAME}.manifest.json")).write_text(
    json.dumps(manifest, ensure_ascii=False, indent=2))
report.append(f"打包：{ZIP_PATH.name}（{ZIP_PATH.stat().st_size} bytes）SHA-256 {sha[:16]}…")
report.append(f"交付目錄：{DELIVER}（{len(files)} 檔）")

print("\n===== 合併報告 =====")
for line in report:
    print("-", line)
print("- 未驗：真機（iPhone/iPad/Android）、廣東話朗讀質素、PWA 加入主畫面、真列印。")
print("- 待批准：GitHub Pages 公開部署、正式名稱（商標/域名/社交查核）。")
