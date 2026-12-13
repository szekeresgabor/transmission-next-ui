#!/bin/sh
# Use the common Git directory to find a sibling even in a linked web checkout.
set -eu
web=$(CDPATH= cd -- "$(dirname "$0")" && pwd -P)
common=$(git -C "$web" rev-parse --path-format=absolute --git-common-dir)
native=${TRANSMISSION_SOURCE:-"$(dirname "$(dirname "$common")")/transmission"}
if [ ! -x "$native/update-transmission.sh" ]; then
  echo "Set TRANSMISSION_SOURCE to your native Mac fork checkout." >&2
  exit 1
fi
exec "$native/update-transmission.sh" --web-ui "$web" "$@"
