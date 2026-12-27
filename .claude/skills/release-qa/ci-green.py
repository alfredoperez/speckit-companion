#!/usr/bin/env python3
"""Passes only when GitHub's checks passed on every pull request in the release and on the commit under test.

usage: ci-green.py [<checkout>]
Prints one `ci-green PASS|FAIL: <note>` line, then one line per pull request or run that is not green. Exits 1 on FAIL.
"""
import json
import re
import subprocess
import sys

GREEN = {"SUCCESS", "SKIPPED", "NEUTRAL"}


def run(args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, check=True).stdout


def open_checks(rollup):
    """The checks that failed or never finished. A pull request nothing ran on counts as one."""
    if not rollup:
        return ["no checks ran"]
    return [
        f"{check.get('name') or check.get('context')}: {state.lower()}"
        for check in rollup
        if (state := check.get("conclusion") or check.get("state") or check.get("status") or "PENDING") not in GREEN
    ]


def pull_numbers(subjects):
    """Squash merges end with their pull request number."""
    return sorted({int(found.group(1)) for subject in subjects if (found := re.search(r"\(#(\d+)\)$", subject))})


def main(argv):
    repo = argv[1] if len(argv) > 1 else "."
    tag = run(["git", "describe", "--tags", "--abbrev=0", "--match", "v[0-9]*"], repo).strip()
    head = run(["git", "rev-parse", "HEAD"], repo).strip()
    numbers = pull_numbers(run(["git", "log", f"{tag}..HEAD", "--format=%s"], repo).splitlines())
    since = run(["git", "log", "-1", "--format=%cs", tag], repo).strip()
    listed = json.loads(run(["gh", "pr", "list", "--state", "merged", "--search", f"merged:>={since}", "--limit", "1000", "--json", "number,statusCheckRollup"], repo))
    rollups = {pull["number"]: pull["statusCheckRollup"] for pull in listed}

    problems = []
    for number in numbers:
        if number not in rollups:
            rollups[number] = json.loads(run(["gh", "pr", "view", str(number), "--json", "statusCheckRollup"], repo))["statusCheckRollup"]
        if bad := open_checks(rollups[number]):
            problems.append(f"#{number}: {', '.join(bad)}")

    runs = json.loads(run(["gh", "run", "list", "--commit", head, "--json", "workflowName,status,conclusion"], repo))
    ci = [found for found in runs if found["workflowName"] == "CI"]
    if not ci:
        problems.append(f"{head[:8]}: no CI run, push the commit first")
    problems += [f"{head[:8]}: CI {found['conclusion'] or found['status']}" for found in ci if found["conclusion"] != "success"]

    if problems:
        print(f"ci-green FAIL: {len(problems)} not green since {tag}")
        print("\n".join(problems))
        return 1
    print(f"ci-green PASS: {len(numbers)} pull requests since {tag} and CI on {head[:8]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
