#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

printf '\n== RUNTIME VERSIONS ==\n'
node --version
python3 --version

printf '\n== WORKER JAVASCRIPT SYNTAX ==\n'
for file in worker/*.js worker/*.mjs; do
  node --check "$file"
done
printf 'PASS: worker JavaScript syntax\n'
node --check app.js
printf 'PASS: public application JavaScript syntax\n'
printf '\n== GENERATED AGENT SKILLS ==\n'
node scripts/generate-agent-skills.mjs --check

printf '\n== INLINE HTML JAVASCRIPT SYNTAX ==\n'
python3 - "$TMP_DIR" <<'PY'
from html.parser import HTMLParser
from pathlib import Path
import sys

out = Path(sys.argv[1])
class ScriptExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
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
                target = out / f"inline-{len(self.files)}.js"
                target.write_text("\n".join(self.parts), encoding="utf-8")
                self.files.append(target)
            self.in_script = False
            self.external = False
            self.parts = []

for name in ("index.html", "admin.html"):
    parser = ScriptExtractor()
    parser.feed(Path(name).read_text(encoding="utf-8"))
    parser.close()
    for file in parser.files:
        print(f"Checking {name}:{file.name}")
PY
for file in "$TMP_DIR"/*.js; do
  [ -f "$file" ] || continue
  node --check "$file"
done
printf 'PASS: inline HTML JavaScript syntax\n'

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
