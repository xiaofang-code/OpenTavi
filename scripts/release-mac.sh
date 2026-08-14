#!/usr/bin/env bash
# Package + publish one mac arch. Signs and notarizes only when MAC_CERTS is set.
# Empty secrets keep the F3 unsigned path (identity=null).
set -euo pipefail

ARCH="${1:?usage: release-mac.sh arm64|x64}"

if [[ -n "${MAC_CERTS:-}" ]]; then
  KEYCHAIN_PATH="${RUNNER_TEMP:-/tmp}/opentavi-build.keychain-db"
  KEYCHAIN_PASSWORD="$(openssl rand -base64 32)"
  security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
  security set-keychain-settings -lut 21600 "$KEYCHAIN_PATH"
  security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
  CERT_PATH="${RUNNER_TEMP:-/tmp}/opentavi-cert.p12"
  echo "$MAC_CERTS" | base64 --decode > "$CERT_PATH"
  security import "$CERT_PATH" -P "${MAC_CERTS_PASSWORD:-}" -A -t cert -f pkcs12 -k "$KEYCHAIN_PATH"
  security set-key-partition-list -S apple-tool:,apple: -k "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
  security list-keychain -d user -s "$KEYCHAIN_PATH"
  rm -f "$CERT_PATH"
  export CSC_IDENTITY_AUTO_DISCOVERY=true
  IDENTITY_ARGS=()
else
  echo "MAC_CERTS empty — packing unsigned (identity=null). Fill repo secrets to sign + notarize."
  export CSC_IDENTITY_AUTO_DISCOVERY=false
  IDENTITY_ARGS=(--config.mac.identity=null)
fi

SLEEP=10
if [[ "$ARCH" == "x64" ]]; then
  SLEEP=15
fi

cd "$(dirname "$0")/../apps/desktop"
for i in 1 2 3; do
  if npx electron-builder --mac "--${ARCH}" --publish always "${IDENTITY_ARGS[@]}"; then
    exit 0
  fi
  if [[ "$i" -lt 3 ]]; then
    echo "Attempt $i failed, retrying in ${SLEEP}s..."
    sleep "$SLEEP"
  fi
done
echo "macOS ${ARCH} packaging failed after 3 attempts"
exit 1
