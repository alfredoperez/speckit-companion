#!/usr/bin/env python3
"""check-specs.py <plan.md> — refuses acceptance checks that say how instead of what. Exit 1 with one line per problem."""
import re, sys
t = "\n" + open(sys.argv[1]).read()
m = re.search(r"\n## Acceptance checks\n(.*?)(?=\n## |\Z)", t, flags=re.S)
if not m: print("no '## Acceptance checks' section"); sys.exit(1)
rows = [l for l in m.group(1).splitlines() if re.match(r"\|\s*AC-\d+", l)]
bad = []
camel = re.compile(r"`[^`]+`|\b\w+\.(tsx?|jsx?|py|css|json|md)\b|\b[a-z]+[A-Z]\w*\b|\b\w+\(\)")
words = re.compile(r"\b(onError|onSuccess|dispatch|store|slice|reducer|mutation|query|component|hook|props|localStorage|redux|axios|api|endpoint|selector|render|mock)\b", re.I)
class _Both:
    def search(self, s): return camel.search(s) or words.search(s)
code = _Both()
for r in rows:
    cells = [c.strip() for c in r.strip().strip("|").split("|")]
    if len(cells) < 6: bad.append(f"{cells[0]}: expected Check | Should | Given | When | Then | Proves | Checked by"); continue
    cid, should, given, when, then = cells[0], cells[1], cells[2], cells[3], cells[4]
    checked = cells[-1]
    for name, cell in (("Should", should), ("Given", given), ("When", when), ("Then", then)):
        hit = code.search(cell)
        if hit: bad.append(f"{cid}: '{hit.group(0)}' in {name} names how the code works; say what a person or caller sees")
    if not should.lower().startswith("should "): bad.append(f"{cid}: the Should cell starts with 'should'")
    if len((given + " " + when + " " + then).split()) > 45: bad.append(f"{cid}: over 45 words across Given, When, Then; split it, one outcome a check")
    if re.match(r"hand\b", checked, flags=re.I) and not re.search(r"hand\s*[:—-]\s*\S", checked, flags=re.I): bad.append(f"{cid}: 'hand' needs a reason, as 'hand: <why no test can prove it>'")
for b in bad: print(b)
print(f"{len(rows)} checks, {len(bad)} problems"); sys.exit(1 if bad else 0)
