#!/usr/bin/env bash
# Usage: run_group.sh GPU [PROCESSES [MAX_BATCH]] (foreground, one session per GPU)
# c1: run_group.sh 0 1 1     c2: run_group.sh 0 1 32
# c3: run_group.sh 0 &       run_group.sh 1 &
# Stop GPU 1: kill -TERM -- "-$(cat /root/hw/results/serving/gpu1.pgid)"
set -euo pipefail

if [[ ${1:-} != --leader ]]; then
    exec setsid --wait bash "$0" --leader "$@"
fi
shift
gpu=${1:-}
count=${2:-4}
batch=${3:-${MAX_BATCH:-32}}
if (( $# > 3 )) || [[ ! $gpu =~ ^[01]$ || ! $count =~ ^[1-4]$ || ! $batch =~ ^[1-9][0-9]*$ ]]; then
    echo "Usage: $0 GPU(0|1) [PROCESSES(1-4) [MAX_BATCH]]" >&2
    exit 2
fi

serving=${SERVING_DIR:-/root/hw/results/serving}
mkdir -p "$serving"
pgid_file="$serving/gpu$gpu.pgid"
exec 9>"$pgid_file.lock"
flock -n 9 || { echo "GPU $gpu group already running" >&2; exit 1; }

export CUDA_VISIBLE_DEVICES="$gpu" MAX_BATCH="$batch" MAX_WAIT_MS="${MAX_WAIT_MS:-5}"
export OMP_NUM_THREADS="${OMP_NUM_THREADS:-1}"
app_dir=$(cd -- "$(dirname -- "$0")" && pwd)
children=()
cleanup() {
    trap '' TERM INT HUP
    if (( ${#children[@]} )); then
        kill -TERM "${children[@]}" 2>/dev/null || true
        wait || true
    fi
    rm -f -- "$pgid_file"
}
trap cleanup EXIT
trap 'exit 143' TERM INT HUP
echo "$$" > "$pgid_file"
echo "GPU $gpu PGID=$$ workers=$count MAX_BATCH=$MAX_BATCH MAX_WAIT_MS=$MAX_WAIT_MS"
for ((i = 1; i <= count; i++)); do
    port=$((8100 + gpu * 100 + i))
    PORT="$port" python3 -m uvicorn app:app --app-dir "$app_dir" \
        --host 127.0.0.1 --port "$port" --workers 1 --no-access-log 9>&- &
    children+=("$!")
done

# A failed worker must not leave a partially running group behind.
wait -n
exit 1
