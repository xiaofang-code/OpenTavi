#!/usr/bin/env bash
# Clone / update P0 refs into ../opentavi-refs
set -euo pipefail
exec node "$(dirname "$0")/clone-refs.mjs" "$@"
