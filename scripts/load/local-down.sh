#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=common.sh
source "$SCRIPT_DIR/common.sh"

load_require_docker
printf 'Stopping CR-06B containers without deleting the database volume...\n'
load_compose down --remove-orphans
printf 'Stopped. Use local-reset.sh with the explicit reset ACK to delete/recreate the capacity-test volume.\n'
