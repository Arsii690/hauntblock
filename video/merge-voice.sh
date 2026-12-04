#!/bin/zsh
set -e

TIMELINE="video/timeline.json"
OUTPUT="video/out/voice.wav"
TEMP_DIR="video/out/temp-voice"

if [ ! -f "$TIMELINE" ]; then
  echo "Error: timeline.json not found"
  exit 1
fi

rm -rf "$TEMP_DIR"
mkdir -p "$TEMP_DIR"

echo "Building narration track from timeline..."

FILTER_PARTS=()
INPUT_FILES=()
STREAM_INDEX=0

while IFS= read -r line; do
  if echo "$line" | grep -q '"narration":'; then
    NARRATION=$(echo "$line" | sed 's/.*"narration": "\(.*\)".*/\1/')
    
    if [ "$NARRATION" != "null" ] && [ -n "$NARRATION" ]; then
      START_LINE=$(echo "$line" | grep -o '"start": [0-9.]*' || echo "")
      if [ -n "$START_LINE" ]; then
        START=$(echo "$START_LINE" | awk '{print $2}' | tr -d ',')
        DELAY=$(echo "$START + 0.3" | bc)
        
        if [ -f "$NARRATION" ]; then
          INPUT_FILES+=("-i" "$NARRATION")
          FILTER_PARTS+=("[${STREAM_INDEX}:a]adelay=${DELAY}s:all=1[a${STREAM_INDEX}]")
          STREAM_INDEX=$((STREAM_INDEX + 1))
        fi
      fi
    fi
  fi
done < "$TIMELINE"

if [ ${#INPUT_FILES[@]} -eq 0 ]; then
  echo "Warning: No narration files found in timeline"
  ffmpeg -f lavfi -i anullsrc=r=48000:cl=stereo -t 1 -y "$OUTPUT"
  exit 0
fi

AMIX_INPUTS=""
for i in {0..$((STREAM_INDEX - 1))}; do
  AMIX_INPUTS="${AMIX_INPUTS}[a${i}]"
done

FILTER_COMPLEX="${FILTER_PARTS[@]};${AMIX_INPUTS}amix=inputs=${STREAM_INDEX}:duration=longest:normalize=0[out]"

echo "Merging ${STREAM_INDEX} narration clips..."
ffmpeg "${INPUT_FILES[@]}" \
  -filter_complex "$FILTER_COMPLEX" \
  -map "[out]" \
  -y "$OUTPUT"

rm -rf "$TEMP_DIR"

echo "Voice track created: $OUTPUT"
