#!/bin/bash
cd "$(dirname "$0")" || exit 1
node setup-trailer.cjs
read -r -p "Press Enter to close..."
