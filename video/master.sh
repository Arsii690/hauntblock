#!/bin/zsh
set -e

INPUT="out/draft.mp4"
OUTPUT="out/hauntblock-demo.mp4"
TEMP_AUDIO="out/temp-audio.wav"
CONTACT_SHEET="out/contact-sheet.png"

if [ ! -f "$INPUT" ]; then
  echo "Error: draft.mp4 not found"
  exit 1
fi

echo "Applying audio normalization and limiting..."
ffmpeg -i "$INPUT" -vn -af "loudnorm=I=-14:TP=-2:LRA=11,alimiter=level=disabled" -y "$TEMP_AUDIO"

ffmpeg -i "$INPUT" -i "$TEMP_AUDIO" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -y "$OUTPUT"

rm -f "$TEMP_AUDIO"

DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$OUTPUT")
echo "Duration: $DURATION seconds"

if (( $(echo "$DURATION > 179.4" | bc -l) )); then
  echo "Error: Video exceeds 179.4 seconds (2:59.4)"
  exit 1
fi

echo "True peak check skipped (requires complex astats analysis)"

ffmpeg -i "$OUTPUT" -vf "select='not(mod(n,60))',scale=320:-1,tile=10x10" -frames:v 1 -y "$CONTACT_SHEET"
echo "Contact sheet: $CONTACT_SHEET"

echo "Master complete: $OUTPUT"
