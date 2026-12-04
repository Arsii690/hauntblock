#!/bin/zsh
set -e

TIMELINE="video/timeline.json"
VOICE="video/out/voice.wav"
TEMP_DIR="video/out/temp-edit"
OUTPUT="video/out/draft.mp4"

if [ ! -f "$TIMELINE" ]; then
  echo "Error: timeline.json not found"
  exit 1
fi

rm -rf "$TEMP_DIR"
mkdir -p "$TEMP_DIR"

echo "Step 1: Extracting video sources from timeline..."
VIDEO_SOURCES=()
while IFS= read -r line; do
  if echo "$line" | grep -q '"source":'; then
    SOURCE=$(echo "$line" | sed 's/.*"source": "\(.*\)".*/\1/')
    if [ -n "$SOURCE" ] && [ "$SOURCE" != "null" ]; then
      if [ ! -f "$SOURCE" ]; then
        echo "Error: Video source not found: $SOURCE"
        exit 1
      fi
      VIDEO_SOURCES+=("$SOURCE")
    fi
  fi
done < "$TIMELINE"

NUM_VIDEOS=${#VIDEO_SOURCES[@]}
echo "Found ${NUM_VIDEOS} video clips"

if [ $NUM_VIDEOS -eq 0 ]; then
  echo "Error: No video sources in timeline"
  exit 1
fi

echo "Step 2: Concatenating videos with crossfades..."

if [ $NUM_VIDEOS -eq 1 ]; then
  cp "${VIDEO_SOURCES[1]}" "$TEMP_DIR/concat.mp4"
elif [ $NUM_VIDEOS -eq 2 ]; then
  DURATION1=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${VIDEO_SOURCES[1]}")
  OFFSET=$(echo "$DURATION1 - 0.4" | bc)
  
  ffmpeg -i "${VIDEO_SOURCES[1]}" -i "${VIDEO_SOURCES[2]}" \
    -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.4:offset=${OFFSET}[v]" \
    -map "[v]" \
    -c:v libx264 -preset medium -crf 23 -r 30 \
    -y "$TEMP_DIR/concat.mp4"
else
  CONCAT_LIST="$TEMP_DIR/concat-list.txt"
  > "$CONCAT_LIST"
  
  for i in {1..$NUM_VIDEOS}; do
    echo "file '$(realpath "${VIDEO_SOURCES[$i]}")'" >> "$CONCAT_LIST"
  done
  
  ffmpeg -f concat -safe 0 -i "$CONCAT_LIST" \
    -c:v libx264 -preset medium -crf 23 -r 30 \
    -y "$TEMP_DIR/concat.mp4"
fi

echo "Step 3: Adding audio..."
if [ -f "$VOICE" ]; then
  VOICE_DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$VOICE")
  VIDEO_DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$TEMP_DIR/concat.mp4")
  
  FINAL_DURATION=$(echo "if ($VOICE_DURATION > $VIDEO_DURATION) $VOICE_DURATION else $VIDEO_DURATION" | bc)
  
  ffmpeg -i "$TEMP_DIR/concat.mp4" -i "$VOICE" \
    -filter_complex "[0:v]loop=-1:1,setpts=N/FRAME_RATE/TB[v];[1:a]apad[a]" \
    -map "[v]" -map "[a]" \
    -t "$FINAL_DURATION" \
    -c:v libx264 -preset medium -crf 23 -r 30 \
    -c:a aac -b:a 192k \
    -y "$OUTPUT"
else
  echo "Warning: voice.wav not found, creating silent output"
  cp "$TEMP_DIR/concat.mp4" "$OUTPUT"
fi

rm -rf "$TEMP_DIR"

echo "Draft assembled: $OUTPUT"

