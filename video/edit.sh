#!/bin/zsh
set -e

TIMELINE="video/timeline.json"
VOICE="video/out/voice.wav"
TEMP_DIR="video/out/temp-edit"
CONCAT_LIST="video/out/concat-list.txt"
OUTPUT="video/out/draft.mp4"

if [ ! -f "$TIMELINE" ]; then
  echo "Error: timeline.json not found"
  exit 1
fi

rm -rf "$TEMP_DIR"
mkdir -p "$TEMP_DIR"

echo "Step 1: Trimming clips to their timeline slots..."
> "$CONCAT_LIST"

SCENE_COUNT=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$TIMELINE', 'utf-8')).length)")

for ((i=0; i<SCENE_COUNT; i++)); do
  SCENE=$(node -e "const t=JSON.parse(require('fs').readFileSync('$TIMELINE', 'utf-8')); console.log(t[$i].scene)")
  SOURCE=$(node -e "const t=JSON.parse(require('fs').readFileSync('$TIMELINE', 'utf-8')); console.log(t[$i].source)")
  START=$(node -e "const t=JSON.parse(require('fs').readFileSync('$TIMELINE', 'utf-8')); console.log(t[$i].start)")
  
  if [ ! -f "$SOURCE" ]; then
    echo "Warning: Source not found: $SOURCE"
    continue
  fi
  
  if [ $i -lt $((SCENE_COUNT - 1)) ]; then
    NEXT_START=$(node -e "const t=JSON.parse(require('fs').readFileSync('$TIMELINE', 'utf-8')); console.log(t[$((i + 1))].start)")
    DURATION=$(echo "$NEXT_START - $START" | bc)
  else
    DURATION=""
  fi
  
  TRIMMED="$TEMP_DIR/${SCENE}.mp4"
  
  if [ -n "$DURATION" ]; then
    ffmpeg -i "$SOURCE" -t "$DURATION" -c:v libx264 -preset medium -crf 23 -r 30 -an -y "$TRIMMED" 2>&1 | grep -E "time=|Output|^$" || true
  else
    ffmpeg -i "$SOURCE" -c:v libx264 -preset medium -crf 23 -r 30 -an -y "$TRIMMED" 2>&1 | grep -E "time=|Output|^$" || true
  fi
  
  echo "file '$(pwd)/$TRIMMED'" >> "$CONCAT_LIST"
done

NUM_CLIPS=$(wc -l < "$CONCAT_LIST" | tr -d ' ')
echo "Found ${NUM_CLIPS} video clips"

if [ "$NUM_CLIPS" -eq 0 ]; then
  echo "Error: No video sources found"
  exit 1
fi

echo "Step 2: Concatenating all clips..."
ffmpeg -f concat -safe 0 -i "$CONCAT_LIST" \
  -c:v libx264 -preset medium -crf 23 -r 30 \
  -y "$TEMP_DIR/concat.mp4" 2>&1 | grep -E "time=|Output|^$" || true

echo "Step 3: Adding audio..."
if [ -f "$VOICE" ]; then
  VIDEO_DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$TEMP_DIR/concat.mp4")
  
  ffmpeg -i "$TEMP_DIR/concat.mp4" -i "$VOICE" \
    -t "$VIDEO_DURATION" \
    -map 0:v -map 1:a \
    -c:v libx264 -preset medium -crf 23 -r 30 \
    -c:a aac -b:a 192k \
    -y "$OUTPUT" 2>&1 | grep -E "time=|Output|^$" || true
else
  echo "Warning: voice.wav not found, creating silent output"
  cp "$TEMP_DIR/concat.mp4" "$OUTPUT"
fi

rm -rf "$TEMP_DIR"

echo "Draft assembled: $OUTPUT"


