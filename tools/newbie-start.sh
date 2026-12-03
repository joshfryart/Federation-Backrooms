#!/bin/bash
# tools/newbie-start.sh PORT OUTDIR SEED [flags...]  -> starts a newbie-bot daemon in the background and waits until it answers
P=$1; OUT=$2; SEED=$3; shift 3; mkdir -p "$OUT"; cd "$(dirname "$0")/.."
NODE_PATH=$(npm root -g) nohup node tools/newbie-bot.mjs --port "$P" --out "$OUT" --seed "$SEED" "$@" > "$OUT/daemon.log" 2>&1 &
for i in $(seq 1 120); do grep -q "^ready" "$OUT/daemon.log" 2>/dev/null && { echo "ready on $P"; exit 0; }; grep -q "Error" "$OUT/daemon.log" 2>/dev/null && { cat "$OUT/daemon.log" | head -5; exit 1; }; sleep 3; done; echo "timeout"; exit 1
