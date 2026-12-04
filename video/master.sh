#!/bin/zsh
set -e

INPUT="video/out/draft.mp4"
OUTPUT="video/out/hauntblock-demo.mp4"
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

if (( $(echo "$INPUT_LOUDNESS_VALUE < -30" | bc -l) )); then
  echo "Error: Input is silent or too quiet (integrated loudness: ${INPUT_LOUDNESS} LUFS, threshold: -30 LUFS)"
  exit 1
fi

echo "Input integrated loudness: ${INPUT_LOUDNESS} LUFS"

echo "First pass: measuring loudness..."
MEASURE_JSON=$(ffmpeg -i "$INPUT" -af loudnorm=I=-14:TP=-2:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')

MEASURED_I=$(echo "$MEASURE_JSON" | grep "input_i" | awk -F'"' '{print $4}')
MEASURED_TP=$(echo "$MEASURE_JSON" | grep "input_tp" | awk -F'"' '{print $4}')
MEASURED_LRA=$(echo "$MEASURE_JSON" | grep "input_lra" | awk -F'"' '{print $4}')
MEASURED_THRESH=$(echo "$MEASURE_JSON" | grep "input_thresh" | awk -F'"' '{print $4}')
OFFSET=$(echo "$MEASURE_JSON" | grep "target_offset" | awk -F'"' '{print $4}')

if [ -z "$MEASURED_I" ] || [ -z "$MEASURED_TP" ] || [ -z "$MEASURED_LRA" ] || [ -z "$MEASURED_THRESH" ] || [ -z "$OFFSET" ]; then
  echo "Error: Could not extract loudness measurements"
  exit 1
fi

echo "Measured I: ${MEASURED_I} LUFS"
echo "Measured TP: ${MEASURED_TP} dBTP"
echo "Measured LRA: ${MEASURED_LRA} LU"
echo "Measured thresh: ${MEASURED_THRESH} LUFS"
echo "Offset: ${OFFSET} LU"

echo "Second pass: applying loudness normalization and limiter..."
ffmpeg -i "$INPUT" -c:v copy -af "loudnorm=I=-14:TP=-2:LRA=11:measured_I=${MEASURED_I}:measured_TP=${MEASURED_TP}:measured_LRA=${MEASURED_LRA}:measured_thresh=${MEASURED_THRESH}:offset=${OFFSET}:linear=true,alimiter=limit=0.79:level=disabled" -ar 48000 -y "$OUTPUT"

DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$OUTPUT")
echo "Duration: ${DURATION} seconds"

if (( $(echo "$DURATION > 179.4" | bc -l) )); then
  echo "Error: Video exceeds 179.4 seconds (2:59.4)"
  exit 1
fi

echo "Measuring final loudness..."
FINAL_STATS=$(ffmpeg -i "$OUTPUT" -af loudnorm=print_format=summary -f null - 2>&1)
FINAL_LOUDNESS=$(echo "$FINAL_STATS" | grep "Input Integrated:" | awk '{print $3}')
FINAL_TRUEPEAK=$(echo "$FINAL_STATS" | grep "Input True Peak:" | awk '{print $4}')

echo "Final integrated loudness: ${FINAL_LOUDNESS} LUFS"
echo "Final true peak: ${FINAL_TRUEPEAK} dBTP"

if (( $(echo "$FINAL_TRUEPEAK > -1.5" | bc -l) )); then
  echo "Error: True peak ${FINAL_TRUEPEAK} dBTP exceeds -1.5 dBTP threshold"
  exit 1
fi

if (( $(echo "$FINAL_LOUDNESS < -15.5" | bc -l) )) || (( $(echo "$FINAL_LOUDNESS > -12.5" | bc -l) )); then
  echo "Error: Integrated loudness ${FINAL_LOUDNESS} LUFS is outside -15.5 to -12.5 LUFS range"
  exit 1
fi

ffmpeg -i "$OUTPUT" -vf "select='not(mod(n,60))',scale=320:-1,tile=10x10" -frames:v 1 -y "$CONTACT_SHEET"
echo "Contact sheet: $CONTACT_SHEET"

echo "Master complete: $OUTPUT"
