#!/usr/bin/env bash
# Squash-merges a pull request once every check has passed. A pull request that changes what a person sees is refused until the owner has looked.
# usage: tooling/scripts/merge-pr.sh <PR> [--seen]
#   --seen   the owner has looked at this change and said so in the conversation. Never pass it on your own judgement.
# exit: 0 merged, 1 a conflict, a check that did not pass, or missing test or visual-gate within five minutes, 2 bad usage, 3 visual change not yet seen
set -euo pipefail

VISUAL='^(apps/website/src/(pages|components|layouts|styles)/|packages/viewer/src/view/.*\.tsx$|apps/vscode/webview/src/.*\.tsx$|apps/vscode/webview/.*\.css$|apps/vscode/src/features/.*(Pane|PaneProvider|Explorer|Provider)\.ts$|apps/copilot-canvas/public/|content/media/|docs/screenshots/|assets/)'

pr="${1:-}"
seen="${2:-}"
if [ -z "$pr" ] || { [ -n "$seen" ] && [ "$seen" != "--seen" ]; }; then
  echo "usage: tooling/scripts/merge-pr.sh <PR> [--seen]" >&2
  exit 2
fi

head_sha="$(gh pr view "$pr" --json headRefOid --jq .headRefOid)"
files="$(gh pr diff "$pr" --name-only)"
visual="$(grep -E "$VISUAL" <<<"$files" || true)"
if [ -n "$visual" ] && [ -z "$seen" ]; then
  echo "Not merged: #$pr changes what a person sees, and nobody has said they looked." >&2
  echo "$visual" | sed 's/^/  /' >&2
  echo "Show the owner the change (a note with screenshots), and re-run with --seen once they approve." >&2
  exit 3
fi

# Wait here and merge only when every check has passed: auto-merge waits for required checks only, and the test job is not one.
# Both jobs register after changes. A passing early check alone is insufficient.
registered() {
  grep -q $'^test\t' <<<"$1" && grep -q $'^visual-gate\t' <<<"$1"
}
for _ in $(seq 1 20); do
  if [ "$(gh pr view "$pr" --json mergeable --jq .mergeable)" = CONFLICTING ]; then
    echo "Not merged: #$pr conflicts with its base, so GitHub runs no tests on it." >&2
    exit 1
  fi
  # Not a pipe: gh exits non-zero while a check is pending, and pipefail would hide the match.
  checks="$(gh pr checks "$pr" 2>/dev/null || true)"
  registered "$checks" && break
  sleep 15
done
registered "$checks" || { echo "Not merged: test or visual-gate is missing." >&2; exit 1; }
gh pr checks "$pr" --watch --interval 30 >/dev/null 2>&1 || true
checks="$(gh pr checks "$pr" 2>/dev/null || true)"
if ! registered "$checks" || grep -qv $'^[^\t]*\tpass\t' <<<"$checks"; then
  echo "Not merged: #$pr has no test check yet or a check that did not pass." >&2
  echo "$checks" | grep -v $'\tpass\t' >&2 || true
  exit 1
fi
branch="$(gh pr view "$pr" --json headRefName --jq .headRefName)"
gh pr merge "$pr" --squash --match-head-commit "$head_sha"
git push -q origin --delete "$branch" 2>/dev/null || true
echo "#$pr merged."
