#!/bin/zsh
set -e

EDIT_LIST="edit-list.txt"
CAPTIONS="captions.srt"
VOICE="out/voice.wav"
TEMP_XFADE="out/temp-xfade.mp4"
OUTPUT="out/draft.mp4"

if [ ! -f "$EDIT_LIST" ]; then
  echo "Error: edit-list.txt not found"
  exit 1
fi

VIDEO_INPUTS=()
while IFS= read -r line; do
  if [ -z "$line" ]; then
    continue
  fi
  
  CLIP_PATH=$(echo "$line" | awk '{print $1}')
  
  if [ ! -f "$CLIP_PATH" ]; then
    echo "Error: Clip not found: $CLIP_PATH"
    exit 1
  fi
  
  VIDEO_INPUTS+=("$CLIP_PATH")
done < "$EDIT_LIST"

NUM_VIDEOS=${#VIDEO_INPUTS[@]}

echo "Step 1: Creating crossfade between clips..."
if [ $NUM_VIDEOS -eq 2 ]; then
  ffmpeg -i "${VIDEO_INPUTS[1]}" -i "${VIDEO_INPUTS[2]}" \
    -filter_complex "[0:v][1:v]xfade=transition=fade:duration=0.4:offset=4.6" \
    -c:v libx264 -preset medium -crf 23 -r 30 -y "$TEMP_XFADE"
elif [ $NUM_VIDEOS -eq 1 ]; then
  cp "${VIDEO_INPUTS[1]}" "$TEMP_XFADE"
else
  echo "Error: Edit script currently supports 1-2 video clips"
  exit 1
fi

echo "Step 2: Adding audio..."
if [ -f "$VOICE" ]; then
  ffmpeg -i "$TEMP_XFADE" -i "$VOICE" \
    -map 0:v -map 1:a \
    -c:v copy -c:a aac -b:a 192k -shortest \
    -y "$OUTPUT"
else
  echo "Warning: voice.wav not found, creating silent output"
  cp "$TEMP_XFADE" "$OUTPUT"
fi

rm -f "$TEMP_XFADE"

echo "Draft assembled: $OUTPUT"
echo "Note: Caption burning not implemented yet due to filter syntax complexity"
