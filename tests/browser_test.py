#!/usr/bin/env python3
"""Browser test + screenshots using headless Chromium (no Playwright dependency).
Finds chrome-headless-shell / chromium, loads index.html?demo=1&autotest=1,
checks the in-page autotest results, and captures mobile/tablet/desktop/print shots.
Screenshots stay local (not pushed to GitHub)."""
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = ROOT / "screenshots"
SHOTS.mkdir(exist_ok=True)
URL = (ROOT / "index.html").as_uri() + "?demo=1"

CANDIDATES = [
    pathlib.Path.home() / ".cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
    pathlib.Path(shutil.which("chromium") or "/nonexistent"),
    pathlib.Path(shutil.which("chromium-browser") or "/nonexistent"),
    pathlib.Path(shutil.which("google-chrome") or "/nonexistent"),
]
CHROME = next((str(p) for p in CANDIDATES if p.exists()), None)
if not CHROME:
    print("FAIL - no headless Chromium found")
    sys.exit(1)

checks = []
def ok(cond, name):
    checks.append((bool(cond), name))
    print(("  ok - " if cond else "  FAIL - ") + name)

def run_chrome(args, timeout=60):
    return subprocess.run([CHROME, "--headless", "--disable-gpu", "--no-sandbox",
                           "--hide-scrollbars", "--virtual-time-budget=5000"] + args,
                          capture_output=True, text=True, timeout=timeout)

# in-page autotest
res = run_chrome(["--dump-dom", URL + "&autotest=1"])
dom = res.stdout
m = re.search(r"AUTOTEST (\d+)/(\d+) :: ([^<]+)", dom)
ok(m is not None, "autotest results present in DOM")
if m:
    print("   ", m.group(0)[:500])
    ok(m.group(1) == m.group(2) and "FAIL" not in m.group(3), f"all in-page autotest checks pass ({m.group(1)}/{m.group(2)})")
ok("陳婆婆" in dom, "demo elder rendered")
ok("182183" in dom or "照顧者" in dom, "resources/hotline content rendered")

for name, size in [("desktop", "1280,900"), ("tablet", "834,1112"), ("mobile", "390,844")]:
    out = SHOTS / f"{name}.png"
    r = run_chrome([f"--window-size={size}", f"--screenshot={out}", URL])
    ok(out.exists() and out.stat().st_size > 5000, f"{name} screenshot captured ({out.stat().st_size if out.exists() else 0} bytes)")

# print preview PDF (emergency/appointment print CSS exercised via --print-to-pdf)
pdf = SHOTS / "print-preview.pdf"
r = run_chrome([f"--print-to-pdf={pdf}", "--no-pdf-header-footer", URL + "&print=emergency"])
ok(pdf.exists() and pdf.stat().st_size > 3000, f"print PDF generated ({pdf.stat().st_size if pdf.exists() else 0} bytes)")

failed = [n for c, n in checks if not c]
print(f"\n{len(checks) - len(failed)}/{len(checks)} browser checks passed")
sys.exit(1 if failed else 0)
