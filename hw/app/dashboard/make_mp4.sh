#!/usr/bin/env bash
set -euo pipefail
cd "$HOME/evidence/evidence/live/timelapse"
if (( $# == 0 )); then set -- train eval; fi
for phase in "$@"; do
  case "$phase" in train|eval) ;; *) exit 2 ;; esac
  frames=(frames/"${phase}"_????.jpg)
  (( ${#frames[@]} <= 180 )) || exit 1
  for i in "${!frames[@]}"; do
    printf -v name 'frames/%s_%04d.jpg' "$phase" "$((i+1))"
    [[ -f "$name" ]] || { echo "Missing $name" >&2; exit 1; }
  done
  tmp=$(mktemp ".${phase}.XXXXXX.mp4")
  trap 'rm -f "$tmp"' EXIT
  for crf in 28 32 36; do
    ffmpeg -v error -y -framerate 1 -start_number 1 -i "frames/${phase}_%04d.jpg" \
      -vf scale=1280:720 -c:v libx264 -crf "$crf" -preset slow -pix_fmt yuv420p -movflags +faststart "$tmp"
    if (( $(wc -c < "$tmp") <= 10000000 )); then break; fi
  done
  (( $(wc -c < "$tmp") <= 10000000 )) || exit 1
  mv "$tmp" "$phase.mp4"
  trap - EXIT
done
