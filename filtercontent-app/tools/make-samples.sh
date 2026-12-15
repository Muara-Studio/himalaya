#!/bin/sh
# Makes the three sample MP4s in public/samples/: 10 s (too short), 30 s (good), 75 s (too long).
# Each is a still colour card with a thin orange base line, 1080x1920 (75 s is 1920x1080), no audio.
set -e
cd "$(dirname "$0")/.."
OUT=public/samples
TMP=$(mktemp -d)
mkdir -p "$OUT"
python3 tools/make-samples.py "$TMP"
for pair in "sample-10s:10" "sample-30s:30" "sample-75s:75"; do
  name=${pair%%:*}; dur=${pair##*:}
  ffmpeg -y -loglevel error -loop 1 -framerate 5 -i "$TMP/$name.png" -t "$dur" \
    -vf "drawbox=x=0:y=ih-16:w=iw:h=16:color=0xFE7F22:t=fill,format=yuv420p" \
    -c:v libx264 -preset veryslow -tune stillimage -crf 34 -r 5 -movflags +faststart -an "$OUT/$name.mp4"
done
rm -rf "$TMP"
ls -l "$OUT"
