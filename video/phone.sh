#!/bin/zsh
set -e

if [ $# -lt 2 ]; then
  echo "Usage: ./phone.sh <input.mp4> <output.mp4> [caption]"
  echo "  Converts a portrait phone clip to 1920x1080 with blurred background"
  echo "  Optional caption appears on the right side"
  exit 1
fi

INPUT="$1"
OUTPUT="$2"
CAPTION="${3:-}"

if [ ! -f "$INPUT" ]; then
  echo "Error: Input file not found: $INPUT"
  exit 1
fi

TEMP_BG="out/temp-bg.mp4"
TEMP_COMPOSITE="out/temp-composite.mp4"

echo "Creating blurred background..."
ffmpeg -i "$INPUT" \
  -vf "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=40:10" \
  -c:v libx264 -preset medium -crf 23 -r 30 -an \
  -y "$TEMP_BG"

echo "Compositing portrait video on background..."
if [ -n "$CAPTION" ]; then
  ffmpeg -i "$TEMP_BG" -i "$INPUT" \
    -filter_complex "[1:v]scale=-1:1080[portrait];[0:v][portrait]overlay=(W-w)/2:(H-h)/2,drawtext=text='$CAPTION':fontfile=/System/Library/Fonts/Supplemental/Arial.ttf:fontsize=48:fontcolor=white:x=1400:y=h-200:shadowcolor=black:shadowx=2:shadowy=2" \
    -c:v libx264 -preset medium -crf 23 -r 30 -an \
    -y "$OUTPUT"
else
  ffmpeg -i "$TEMP_BG" -i "$INPUT" \
    -filter_complex "[1:v]scale=-1:1080[portrait];[0:v][portrait]overlay=(W-w)/2:(H-h)/2" \
    -c:v libx264 -preset medium -crf 23 -r 30 -an \
    -y "$OUTPUT"
fi

rm -f "$TEMP_BG"

echo "Done: $OUTPUT"
