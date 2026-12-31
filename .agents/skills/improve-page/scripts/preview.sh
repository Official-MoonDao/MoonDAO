#!/usr/bin/env bash
# Runs ui/ locally without production secrets: public mainnet settings plus
# placeholder client IDs. Sign-in, wallets and chain reads will not work.
# Call it from anywhere inside the repo.
#   preview.sh [port]            development server
#   preview.sh [port] --prod     serve a production build (run --build first)
#   preview.sh --build           make the production build (several minutes)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/ui"

port=3000 mode=dev
for arg in "$@"; do
  case $arg in
    --prod) mode=start ;;
    --build) mode=build ;;
    *[!0-9]* | '') echo "Unknown argument: $arg" >&2; exit 2 ;;
    *) port=$arg ;;
  esac
done

set -a; . ./.env.mainnet; set +a
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_THIRDWEB_CLIENT_ID=${NEXT_PUBLIC_THIRDWEB_CLIENT_ID:-unit-test-client}
export NEXT_PUBLIC_PRIVY_APP_ID=${NEXT_PUBLIC_PRIVY_APP_ID:-cl00000000000000000000000}
# A throwaway key: some server code refuses to load without one.
export TABLELAND_PRIVATE_KEY=0x$(openssl rand -hex 32)

case $mode in
  build) NODE_OPTIONS=--max-old-space-size=8192 exec node_modules/.bin/next build ;;
  # A small heap leaves room for a browser or a test suite beside the server.
  *) NODE_OPTIONS=--max-old-space-size=4096 exec node_modules/.bin/next "$mode" --hostname 127.0.0.1 --port "$port" ;;
esac
