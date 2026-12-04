#!/bin/zsh
set -e

INPUT="video/out/draft.mp4"
OUTPUT="video/out/hauntblock-demo.mp4"
TEMP_AUDIO="video/out/temp-audio.wav"
CONTACT_SHEET="video/out/contact-sheet.png"

if [ ! -f "$INPUT" ]; then
  echo "Error: draft.mp4 not found"
  exit 1
fi

echo "Checking input loudness..."
INPUT_LOUDNESS=$(ffmpeg -i "$INPUT" -af loudnorm=print_format=summary -f null - 2>&1 | grep "Input Integrated:" | awk '{print $3}')

if [ -z "$INPUT_LOUDNESS" ]; then
  echo "Error: Could not measure input loudness"
  exit 1
fi

INPUT_LOUDNESS_VALUE=$(echo "$INPUT_LOUDNESS" | bc)

if (( $(echo "$INPUT_LOUDNESS_VALUE < -20" | bc -l) )); then
  echo "Error: Input is silent or too quiet (integrated loudness: ${INPUT_LOUDNESS} LUFS, threshold: -20 LUFS)"
  exit 1
fi

echo "Input integrated loudness: ${INPUT_LOUDNESS} LUFS"

echo "Applying audio normalization and limiting..."
ffmpeg -i "$INPUT" -vn -af "loudnorm=I=-14:TP=-2:LRA=11,alimiter=level=disabled" -y "$TEMP_AUDIO"

ffmpeg -i "$INPUT" -i "$TEMP_AUDIO" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -y "$OUTPUT"

rm -f "$TEMP_AUDIO"

DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$OUTPUT")
echo "Duration: ${DURATION} seconds"

if (( $(echo "$DURATION > 179.4" | bc -l) )); then
  echo "Error: Video exceeds 179.4 seconds (2:59.4)"
  exit 1
fi

echo "Measuring final loudness..."
FINAL_STATS=$(ffmpeg -i "$OUTPUT" -af loudnorm=print_format=summary -f null - 2>&1)
FINAL_LOUDNESS=$(echo "$FINAL_STATS" | grep "Output Integrated:" | awk '{print $3}')
FINAL_TRUEPEAK=$(echo "$FINAL_STATS" | grep "Output True Peak:" | awk '{print $4}')

echo "Final integrated loudness: ${FINAL_LOUDNESS} LUFS"
echo "Final true peak: ${FINAL_TRUEPEAK} dBTP"

ffmpeg -i "$OUTPUT" -vf "select='not(mod(n,60))',scale=320:-1,tile=10x10" -frames:v 1 -y "$CONTACT_SHEET"
echo "Contact sheet: $CONTACT_SHEET"

echo "Master complete: $OUTPUT"
