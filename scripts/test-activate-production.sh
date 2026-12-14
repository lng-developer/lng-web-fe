#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
script="$tmp/activate.sh"
sed 's|^base=/srv/lng-web-fe$|base=$PWD|' scripts/activate-production.sh > "$script"
grep -Fxq 'base=$PWD' "$script"
cd "$tmp"
mkdir -p releases/main-{111111111111,222222222222,333333333333}/assets releases/main-keep
ln -s "$tmp/releases/main-111111111111" current
echo old > current/index.html
echo old > current/assets/old.js
echo keep > releases/main-222222222222/assets/recent.css
echo gone > releases/main-333333333333/assets/expired.js
touch -d '10 days ago' current/ releases/main-333333333333 releases/main-keep
export DEPLOY_RUN_ID=1
stage() {
  DEPLOY_SHA=$(printf '%040d' 0 | tr 0 "$1")
  export DEPLOY_SHA
  staging="releases/.staging-${DEPLOY_SHA:0:12}-1"
  mkdir -p "$staging/assets"
  echo new > "$staging/index.html"
  echo version > "$staging/release.json"
  echo new > "$staging/assets/new.js"
}
curl() { if [[ ${fail:-} == true ]];then return 7;fi; local url="${!#}"; cat "current/${url##*/}"; }
export -f curl
stage 4
bash "$script"
test -f current/_retained/assets/old.js
test -f current/_retained/assets/recent.css
test ! -e current/_retained/assets/expired.js
test ! -d releases/main-333333333333
test -d releases/main-keep
test -f previous/assets/old.js
stage 5
if fail=true bash "$script";then exit 1;fi
test "$(readlink -f current)" = "$tmp/releases/main-444444444444"
stage 5
bash "$script"
test -f current/_retained/assets/new.js
test "$(readlink -f previous)" = "$tmp/releases/main-444444444444"
echo 'retention, safe pruning, rollback and retry OK'
