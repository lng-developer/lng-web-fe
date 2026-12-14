#!/usr/bin/env bash
set -euo pipefail
[[ ${DEPLOY_SHA:?} =~ ^[0-9a-f]{40}$ && ${DEPLOY_RUN_ID:?} =~ ^[0-9]+$ ]]
base=/srv/lng-web-fe
releases="$base/releases"
current="$base/current"
previous=$(readlink -e "$current")
release="$releases/main-${DEPLOY_SHA:0:12}"
staging="$releases/.staging-${DEPLOY_SHA:0:12}-$DEPLOY_RUN_ID"
[[ "$previous" == "$releases"/main-* && -f "$previous/index.html" ]]
[[ -d "$staging" && ! -L "$staging" && ! -L "$release" ]]
test -f "$staging/index.html"
test -s "$staging/release.json"
test -d "$staging/assets"
switched=false
finish() {
  status=$?
  if [[ $status != 0 && $switched == true ]]; then
    ln -sfn "$previous" "$base/current.next"
    mv -Tf "$base/current.next" "$current"
  fi
  rm -rf -- "$staging"
  exit "$status"
}
trap finish EXIT

# Start retention at deactivation, even if a build served for several weeks.
touch "$previous"
if [[ ! -d "$release" ]]; then
  mkdir -p "$staging/_retained/assets"
  for old in "$releases"/main-*; do
    [[ -d "$old/assets" && ! -L "$old" && ! -L "$old/assets" ]] || continue
    [[ -z $(find "$old" -maxdepth 0 -mtime +6 -print) ]] || continue
    cp -al --update=none "$old/assets/." "$staging/_retained/assets/"
  done
  mv -T "$staging" "$release"
fi
test -s "$release/release.json"
touch "$release"
ln -sfn "$release" "$base/current.next"
switched=true
mv -Tf "$base/current.next" "$current"

for file in index.html release.json; do
  curl -fsS --max-time 10 --resolve ecomatrix.lngmerch.co:443:127.0.0.1 \
    "https://ecomatrix.lngmerch.co/$file" | cmp - "$release/$file"
done
if [[ "$previous" != "$release" ]]; then
  ln -sfn "$previous" "$base/previous.next"
  mv -Tf "$base/previous.next" "$base/previous"
fi
switched=false

# Only prune completed production releases. Keep the rollback target and all staging paths.
rollback=$(readlink -e "$base/previous" || true)
for old in "$releases"/main-*; do
  [[ ${old##*/} =~ ^main-[0-9a-f]{12}$ && -d "$old" && ! -L "$old" ]] || continue
  [[ "$old" != "$release" && "$old" != "$rollback" ]] || continue
  [[ -n $(find "$old" -maxdepth 0 -mtime +6 -print) ]] || continue
  rm -rf -- "$old"
done
