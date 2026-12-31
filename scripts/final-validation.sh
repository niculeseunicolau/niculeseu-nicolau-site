#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

printf '\n== RUNTIME VERSIONS ==\n'
node --version
python3 --version
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
test "$NODE_MAJOR" = "26"
test "$(cat .nvmrc)" = "26"
test "$(cat .node-version)" = "26"
printf 'PASS: Node.js 26 LTS is pinned\n'

printf '\n== WORKER JAVASCRIPT SYNTAX ==\n'
for file in worker/*.js worker/*.mjs; do
  node --check "$file"
done
printf 'PASS: worker JavaScript syntax\n'
node --check app.js
node --check "functions/api/[[path]].js"
node --check assets/js/demo-menu.js
printf 'PASS: public JavaScript syntax\n'
printf '\n== GENERATED AGENT SKILLS ==\n'
node scripts/generate-agent-skills.mjs --check

printf '\n== INLINE HTML JAVASCRIPT SYNTAX ==\n'
python3 - "$TMP_DIR" <<'PY'
from html.parser import HTMLParser
from pathlib import Path
import sys

out = Path(sys.argv[1])
class ScriptExtractor(HTMLParser):
    def __init__(self, prefix):
        super().__init__()
        self.prefix = prefix
        self.in_script = False
        self.external = False
        self.parts = []
        self.files = []
    def handle_starttag(self, tag, attrs):
        if tag.lower() == "script":
            self.in_script = True
            self.external = any(k.lower() == "src" for k, _ in attrs)
            self.parts = []
    def handle_data(self, data):
        if self.in_script and not self.external:
            self.parts.append(data)
    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.in_script:
            if not self.external and "".join(self.parts).strip():
                target = out / f"{self.prefix}-inline-{len(self.files)}.js"
                target.write_text("\n".join(self.parts), encoding="utf-8")
                self.files.append(target)
            self.in_script = False
            self.external = False
            self.parts = []

for name in sorted(Path(".").glob("*.html")):
    parser = ScriptExtractor(name.stem)
    parser.feed(name.read_text(encoding="utf-8"))
    parser.close()
    for file in parser.files:
        print(f"Checking {name}:{file.name}")
PY
for file in "$TMP_DIR"/*.js; do
  [ -f "$file" ] || continue
  node --check "$file"
done
printf 'PASS: inline JavaScript in all root HTML pages\n'

printf '\n== PUBLIC SITE SECURITY CONFIGURATION ==\n'
grep -q 'X-Content-Type-Options: nosniff' _headers
grep -q 'Content-Security-Policy:' _headers
grep -q 'X-Robots-Tag: noindex' _headers
grep -q 'Disallow: /admin.html' robots.txt
grep -q 'Disallow: /webchat.html' robots.txt
printf 'PASS: static security headers and crawler exclusions exist\n'

printf '\n== PUBLIC HTML QUALITY AUDIT ==\n'
python3 scripts/validate_public_html.py
printf 'PASS: public HTML quality audit\n'

printf '\n== CLOUDFLARE CONFIGURATION SYNTAX ==\n'
python3 - <<'PY'
import tomllib
from pathlib import Path
with Path("wrangler.toml").open("rb") as handle:
    config = tomllib.load(handle)
assert isinstance(config.get("vars"), dict)
assert isinstance(config.get("previews", {}).get("vars"), dict)
print("PASS: wrangler.toml parses and production/preview vars exist")
PY
bash -n scripts/final-validation.sh
printf 'PASS: final validation shell syntax\n'

printf '\n== NODE RUNTIME TESTS ==\n'
node --test tests/*.test.mjs

printf '\n== PYTHON REGRESSION SUITE ==\n'
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -v

printf '\n== PYTHON TEST SOURCE COMPILATION ==\n'
python3 - <<'PY'
import ast
from pathlib import Path
for source in Path("tests").glob("*.py"):
    ast.parse(source.read_text(encoding="utf-8"), filename=str(source))
print("PASS: Python test sources")
PY

printf '\n== DIFF WHITESPACE VALIDATION ==\n'
git diff --check
printf 'PASS: git diff --check\n'

printf '\nFINAL VALIDATION PASSED. No deploy, migration or external API call was performed.\n'
