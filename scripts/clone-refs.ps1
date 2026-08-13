# Clone / update P0 refs into ../opentavi-refs
# Usage: .\scripts\clone-refs.ps1 [--p1|--p2|--all|--dry-run]
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
& node (Join-Path $here "clone-refs.mjs") @args
exit $LASTEXITCODE
