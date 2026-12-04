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

SCENES=$(grep -E '"scene"|"source"|"start"' "$TIMELINE" | paste -d ' ' - - - | sed 's/.*"scene": "\([^"]*\)".*"source": "\([^"]*\)".*"start": \([0-9.]*\).*/\1|\2|\3/')

echo "$SCENES" | while IFS='|' read -r SCENE SOURCE START; do
  if [ ! -f "$SOURCE" ]; then
    echo "Warning: Source not found: $SOURCE"
    continue
  fi
  
  NEXT_START=$(echo "$SCENES" | grep -A1 "^${SCENE}|" | tail -1 | cut -d'|' -f3)
  
  if [ -z "$NEXT_START" ] || [ "$NEXT_START" = "$START" ]; then
    DURATION=""
  else
    DURATION=$(echo "$NEXT_START - $START" | bc)
  fi
  
  TRIMMED="$TEMP_DIR/${SCENE}.mp4"
  
  if [ -n "$DURATION" ]; then
    ffmpeg -i "$SOURCE" -t "$DURATION" -c:v libx264 -preset medium -crf 23 -r 30 -an -y "$TRIMMED"
  else
    ffmpeg -i "$SOURCE" -c:v libx264 -preset medium -crf 23 -r 30 -an -y "$TRIMMED"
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
  -y "$TEMP_DIR/concat.mp4"

echo "Step 3: Adding audio..."
if [ -f "$VOICE" ]; then
  VOICE_DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$VOICE")
  VIDEO_DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$TEMP_DIR/concat.mp4")
  
  if (( $(echo "$VOICE_DURATION > $VIDEO_DURATION" | bc -l) )); then
    FINAL_DURATION="$VOICE_DURATION"
  else
    FINAL_DURATION="$VIDEO_DURATION"
  fi
  
  ffmpeg -stream_loop -1 -i "$TEMP_DIR/concat.mp4" -i "$VOICE" \
    -t "$FINAL_DURATION" \
    -map 0:v -map 1:a \
    -c:v libx264 -preset medium -crf 23 -r 30 \
    -c:a aac -b:a 192k \
    -shortest \
    -y "$OUTPUT"
else
  echo "Warning: voice.wav not found, creating silent output"
  cp "$TEMP_DIR/concat.mp4" "$OUTPUT"
fi

rm -rf "$TEMP_DIR"

echo "Draft assembled: $OUTPUT"


