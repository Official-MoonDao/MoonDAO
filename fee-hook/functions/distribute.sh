#!/usr/bin/env bash
# Calls distributeFees() on each chain in $CHAINS ("1 42161"). Tries every chain,
# then exits 1 if any of them failed.
#
# Needs CHAINS, PRIVATE_KEY and THIRDWEB_CLIENT_ID. RPC_URL_<chainId> overrides
# the endpoint, for running against a fork.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
declare -A names=([1]=ethereum [42161]=arbitrum [8453]=base)
failed=0

for chain in $CHAINS; do
  name="${names[$chain]}"
  hook="$(jq -r .FeeHook "$root/contracts/deployments/$name.json")"
  override="RPC_URL_$chain"
  url="${!override:-https://$chain.rpc.thirdweb.com/${THIRDWEB_CLIENT_ID:-}}"

  # `cast send` estimates gas first, so a call that would revert is never sent.
  # A mined transaction can still have failed, so check its status too.
  if receipt="$(cast send "$hook" 'distributeFees()' \
      --rpc-url "$url" --private-key "$PRIVATE_KEY" --json)" &&
    [ "$(jq -r .status <<<"$receipt")" = "0x1" ]; then
    echo "$name: paid in $(jq -r .transactionHash <<<"$receipt")"
  else
    echo "::error::$name: distributeFees() failed"
    failed=1
  fi
done

exit "$failed"
