#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

load_require_docker
load_assert_backend_release_parity
mkdir -p "$LOAD_ROOT_DIR/.load-artifacts"

printf 'CR-06B: building current application release backend and isolated PostgreSQL...\n'
load_compose up -d --build db backend
load_wait_for_db
load_wait_for_backend

exec bash "$SCRIPT_DIR/local-verify.sh"
