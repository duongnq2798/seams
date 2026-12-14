#!/usr/bin/env bash
# Runs one Forge CLI command for the Marketplace listing app instead of the Codegeist entry.
# Usage: bash apps/forge/scripts/deploy-listing.sh deploy -e production --non-interactive
# The two apps run the same code; only app.id differs. The manifest in git always carries the
# entry's ID (test/listing-app.test.ts). The ID is swapped for this one command and restored on
# exit, also on Ctrl+C or a failed command.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$(cd "$here/.." && pwd)"
root="$(cd "$app/../.." && pwd)"
entry_id="e5166bc4-8bd1-45c8-9ab9-5618ae8f761b"
listing_id="$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')).appId)" "$app/listing.json")"
manifest="$app/manifest.yml"
forge="${FORGE_BIN:-$root/node_modules/.bin/forge}"

if ! git -C "$root" diff --quiet -- "$manifest"; then
  echo "manifest.yml has uncommitted changes; commit or discard them first." >&2
  exit 2
fi
if ! grep -q "^  id: ari:cloud:ecosystem::app/$entry_id\$" "$manifest"; then
  echo "manifest.yml does not carry the entry's app ID; refusing to swap." >&2
  exit 2
fi

backup="$(mktemp)"
cp "$manifest" "$backup"
restore() { cp "$backup" "$manifest"; rm -f "$backup"; }
trap restore EXIT

sed -i "s#^  id: ari:cloud:ecosystem::app/$entry_id\$#  id: ari:cloud:ecosystem::app/$listing_id#" "$manifest"
echo "Entry app:   $entry_id (untouched)"
echo "Listing app: $listing_id -> forge $*"
cd "$app"
"$forge" "$@"
