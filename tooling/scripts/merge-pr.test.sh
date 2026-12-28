#!/usr/bin/env bash
set -eu
here=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
cd "$t"
mkdir bin
cat > bin/gh <<'EOF'
#!/bin/bash
case "$1 $2" in
'auth status') exit 0;;
'pr view') echo abcd;;
'pr diff') echo README.md;;
'pr checks')
 printf 'early\tpass\t1s\n'
 [[ $CASE == missing ]] && exit 0
 printf 'test\tpass\t2s\n'
 [[ $CASE == delayed && ! -f waited ]] && exit 0
 [[ $CASE == fail ]] && { printf 'visual-gate\tfail\t3s\n'; exit 1; }
 printf 'visual-gate\tpass\t3s\n';;
'pr merge') [[ "$*" == *"--match-head-commit abcd" ]] && touch merged;;
esac
EOF
printf '#!/bin/bash\ntouch waited\n' > bin/sleep
chmod +x bin/*
export PATH="$t/bin:/usr/bin:/bin"
printf '#!/bin/bash\nexit 1\n' > bin/git
chmod +x bin/git
for c in missing fail delayed pass; do
 rm -f waited merged
 result=0
 CASE=$c bash "$here/merge-pr.sh" 123 > log 2>&1 || result=$?
 if [[ $c == missing || $c == fail ]]; then test $result = 1 && test ! -f merged || exit 1; else test $result = 0; test -f merged; fi
 if [[ $c == delayed ]]; then test -f waited; fi
 echo "$c passed"
done
