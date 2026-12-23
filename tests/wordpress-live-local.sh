#!/usr/bin/env bash
# Run only against a fresh, disposable local fixture; never accept a public URL.
set -euo pipefail
cd "$(dirname "$0")/.."
cli="${NOVA_WP_PLAYGROUND_CLI:-wp-playground-cli}"
command -v "$cli" >/dev/null || { echo 'Install @wp-playground/cli@3.1.72 into a disposable directory first.' >&2; exit 2; }
run="$(mktemp -d)"
chmod 700 "$run"
mkdir -m 700 "$run/secrets"
port=9481
# The cache may be reused if explicitly supplied; account state stays ephemeral.
HOME="${NOVA_WP_PLAYGROUND_HOME:-$run}" "$cli" server --port="$port" --workers=1 --wp=6.9 --php=8.3 --mount="$run/secrets:/qa-secrets" --blueprint="$PWD/tests/fixtures/wordpress-playground-blueprint.json" >"$run/server.log" 2>&1 &
wp_pid=$!
cleanup() { kill "$wp_pid" 2>/dev/null || true; wait "$wp_pid" 2>/dev/null || true; rm -rf "$run"; }
trap cleanup EXIT
for i in $(seq 1 180); do
 if grep -q 'Ready! WordPress is running' "$run/server.log"; then break; fi
 if ! kill -0 "$wp_pid" 2>/dev/null; then tail -40 "$run/server.log"; exit 1; fi
 sleep 1
done
test -f "$run/secrets/credentials.json"
chmod 600 "$run/secrets/credentials.json"
NOVA_WP_FIXTURE_URL="http://127.0.0.1:$port" NOVA_WP_FIXTURE_CREDENTIALS="$run/secrets/credentials.json" node tests/wordpress-live-local.mjs
